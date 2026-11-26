"""Catalog indexing (pipeline A) and the vector store used by search.

Embeddings are computed once per (image, model version) and reused for every
search; the query pipeline only runs inference on the uploaded image.
"""
from __future__ import annotations

import logging
import threading
from dataclasses import dataclass, field

import numpy as np
from django.conf import settings
from django.db import connection, transaction
from django.db.models import Count, Max
from django.utils import timezone

from ai_engine.backends.numpy_index import Hit, NumpyIndex
from ai_engine.preprocessing import load_image
from ai_engine.registry import MODEL_SPECS, ModelRegistry
from apps.catalog.models import ProductImage

from .models import AIModel, ImageEmbedding, IndexingJob

logger = logging.getLogger(__name__)


# ---------------------------------------------------------------------------
# Model registry (database side)
# ---------------------------------------------------------------------------
def get_or_create_model(version: str) -> AIModel:
    spec = ModelRegistry.spec(version)
    model, _ = AIModel.objects.get_or_create(
        version=version,
        defaults={"name": spec.name, "embedding_dimension": spec.embedding_dimension, "description": spec.description},
    )
    return model


def _record_preprocessing(model: AIModel, version: str) -> None:
    config = ModelRegistry.get(version).preprocessing_config
    if model.preprocessing_config != config:
        model.preprocessing_config = config
        model.save(update_fields=["preprocessing_config"])


def indexed_models() -> list[str]:
    return [v for v in settings.CBIR["INDEXED_MODELS"] if v in MODEL_SPECS]


# ---------------------------------------------------------------------------
# Pipeline A — indexing
# ---------------------------------------------------------------------------
def _open_image(product_image: ProductImage):
    product_image.image.open("rb")
    try:
        return load_image(product_image.image.read(), settings.CBIR["MAX_IMAGE_PIXELS"])
    finally:
        product_image.image.close()


def _store_embeddings(model: AIModel, items: list[tuple[ProductImage, np.ndarray]]) -> None:
    from . import pgvector_backend

    for image, vector in items:
        ImageEmbedding.objects.update_or_create(
            image=image, model=model, defaults={"vector": ImageEmbedding.to_bytes(vector)}
        )
    if pgvector_backend.enabled():
        pgvector_backend.upsert(model.version, [(im.pk, vec) for im, vec in items])


def refresh_index_status(image_ids) -> None:
    """INDEXED when every configured model has a vector, FAILED if a job failed."""
    versions = indexed_models()
    for image in ProductImage.objects.filter(pk__in=list(image_ids)):
        have = set(image.embeddings.values_list("model__version", flat=True))
        if all(v in have for v in versions):
            status = ProductImage.IndexStatus.INDEXED
        elif image.indexing_jobs.filter(status=IndexingJob.Status.FAILED).exists():
            status = ProductImage.IndexStatus.FAILED
        else:
            status = ProductImage.IndexStatus.PENDING
        if image.index_status != status:
            image.index_status = status
            image.save(update_fields=["index_status"])


def run_indexing_job(job_id: int, final_attempt: bool = True) -> IndexingJob:
    """Execute one job. Idempotent: re-running overwrites the same embedding row."""
    job = IndexingJob.objects.select_related("image", "model").get(pk=job_id)
    if job.status == IndexingJob.Status.COMPLETED:
        return job
    job.status = IndexingJob.Status.PROCESSING
    job.attempts += 1
    job.started_at = timezone.now()
    job.save(update_fields=["status", "attempts", "started_at"])
    try:
        extractor = ModelRegistry.get(job.model.version)
        _record_preprocessing(job.model, job.model.version)
        vector = extractor.extract(_open_image(job.image))
        _store_embeddings(job.model, [(job.image, vector)])
        job.status, job.error_message = IndexingJob.Status.COMPLETED, ""
    except Exception as exc:
        logger.warning("Indexing job %s failed: %s", job.pk, exc)
        job.status = IndexingJob.Status.FAILED if final_attempt else IndexingJob.Status.RETRYING
        job.error_message = f"{type(exc).__name__}: {exc}"[:2000]
        raise
    finally:
        job.finished_at = timezone.now()
        job.save(update_fields=["status", "error_message", "finished_at"])
        refresh_index_status([job.image_id])
        VectorStore.invalidate(job.model.version)
    return job


def queue_image_indexing(image: ProductImage, versions: list[str] | None = None) -> list[IndexingJob]:
    """Create jobs and enqueue them *after* the surrounding transaction commits."""
    from .tasks import generate_embeddings

    jobs = []
    for version in versions or indexed_models():
        model = get_or_create_model(version)
        job = IndexingJob.objects.create(image=image, model=model)
        jobs.append(job)
        transaction.on_commit(lambda job_id=job.pk: generate_embeddings.delay(job_id))
    if image.index_status != ProductImage.IndexStatus.PENDING:
        image.index_status = ProductImage.IndexStatus.PENDING
        image.save(update_fields=["index_status"])
    return jobs


def index_images_batch(images: list[ProductImage], version: str, batch_size: int = 16, force: bool = False) -> int:
    """Synchronous batched indexing used by management commands (seed / rebuild)."""
    model = get_or_create_model(version)
    if not force:
        done = set(ImageEmbedding.objects.filter(model=model).values_list("image_id", flat=True))
        images = [im for im in images if im.pk not in done]
    if not images:
        return 0
    extractor = ModelRegistry.get(version)
    _record_preprocessing(model, version)
    count = 0
    for start in range(0, len(images), batch_size):
        chunk = images[start:start + batch_size]
        vectors = extractor.extract_batch([_open_image(im) for im in chunk])
        with transaction.atomic():
            _store_embeddings(model, list(zip(chunk, vectors)))
            now = timezone.now()
            IndexingJob.objects.bulk_create([
                IndexingJob(image=im, model=model, status=IndexingJob.Status.COMPLETED, attempts=1,
                            started_at=now, finished_at=now)
                for im in chunk
            ])
        count += len(chunk)
    refresh_index_status([im.pk for im in images])
    VectorStore.invalidate(version)
    return count


# ---------------------------------------------------------------------------
# Vector store (pipeline B uses it)
# ---------------------------------------------------------------------------
@dataclass
class _Snapshot:
    stamp: tuple
    index: NumpyIndex
    image_to_product: dict[int, int] = field(default_factory=dict)


class VectorStore:
    """Process-local cache of a model's catalog matrix.

    The cache key ("stamp") is the count / last update of the model's rows, so
    vectors written by a Celery worker in another process are picked up on the
    next search without manual invalidation.
    """

    _snapshots: dict[str, _Snapshot] = {}
    _lock = threading.Lock()

    @classmethod
    def invalidate(cls, version: str | None = None) -> None:
        with cls._lock:
            if version is None:
                cls._snapshots.clear()
            else:
                cls._snapshots.pop(version, None)

    @staticmethod
    def _stamp(version: str) -> tuple:
        agg = ImageEmbedding.objects.filter(model__version=version).aggregate(n=Count("id"), last=Max("updated_at"))
        return agg["n"], agg["last"]

    @classmethod
    def snapshot(cls, version: str) -> _Snapshot:
        stamp = cls._stamp(version)
        current = cls._snapshots.get(version)
        if current and current.stamp == stamp:
            return current
        rows = list(ImageEmbedding.objects.filter(model__version=version)
                    .values_list("image_id", "image__product_id", "vector"))
        keys = [r[0] for r in rows]
        matrix = (np.stack([np.frombuffer(bytes(r[2]), dtype=np.float32) for r in rows])
                  if rows else np.zeros((0, 1), np.float32))
        index_cls = NumpyIndex
        if settings.CBIR["SEARCH_BACKEND"] == "faiss":  # pragma: no cover - optional
            from ai_engine.backends.numpy_index import FaissIndex
            index_cls = FaissIndex
        snap = _Snapshot(stamp, index_cls(keys, matrix), {r[0]: r[1] for r in rows})
        with cls._lock:
            cls._snapshots[version] = snap
        return snap

    @classmethod
    def search(cls, version: str, query: np.ndarray, top_k: int, allowed_images: set[int] | None) -> tuple[list[Hit], dict]:
        from . import pgvector_backend

        if settings.CBIR["SEARCH_BACKEND"] == "pgvector" and pgvector_backend.enabled():
            hits = pgvector_backend.search(version, query, top_k, allowed_images)
            mapping = dict(ProductImage.objects.filter(pk__in=[h.key for h in hits]).values_list("id", "product_id"))
            return hits, mapping
        snap = cls.snapshot(version)
        return snap.index.search(query, top_k, allowed_images), snap.image_to_product


def database_is_postgres() -> bool:
    return connection.vendor == "postgresql"
