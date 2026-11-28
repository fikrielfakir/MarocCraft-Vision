"""Reproducible retrieval experiments (Precision@5, Recall@10, MRR, nDCG@10).

Relevance definition
--------------------
* grade 2 — the query was derived from an image of this exact product;
* grade 1 — the product belongs to the same category.

Precision@5 and Recall@10 count grade >= 1 as relevant (a visually similar
craft of the same type is a useful answer). MRR uses grade 2 only: the rank at
which the exact source product is returned. nDCG@10 uses the graded labels.
"""
from __future__ import annotations

import io
import statistics
import time
from collections import defaultdict

from django.conf import settings
from django.core.files.base import ContentFile
from django.db import transaction
from django.utils import timezone

from ai_engine import metrics
from ai_engine.augment import PERTURBATIONS, perturb
from ai_engine.preprocessing import load_image
from ai_engine.registry import ModelRegistry
from apps.catalog.models import Product, ProductImage
from apps.embeddings.services import get_or_create_model
from apps.search.services import rank_products

from .models import EvaluationQuery, EvaluationRun, RelevanceLabel

K_PRECISION, K_RECALL, K_NDCG = 5, 10, 10


def build_dataset(dataset_version: str, seed: int = 2026, perturbations: list[str] | None = None,
                  rebuild: bool = False) -> int:
    perturbations = perturbations or list(PERTURBATIONS)
    existing = EvaluationQuery.objects.filter(dataset_version=dataset_version)
    if existing.exists():
        if not rebuild:
            return existing.count()
        for query in existing:
            query.image.delete(save=False)
        existing.delete()

    products = list(Product.objects.filter(status=Product.Status.PUBLISHED).select_related("category"))
    by_category: dict[int, list[int]] = defaultdict(list)
    for p in products:
        by_category[p.category_id].append(p.pk)

    count = 0
    images = ProductImage.objects.filter(product__in=products).select_related("product").order_by("id")
    with transaction.atomic():
        for image in images:
            image.image.open("rb")
            try:
                source = load_image(image.image.read())
            finally:
                image.image.close()
            for i, name in enumerate(perturbations):
                variant = perturb(source, name, seed=seed * 1000 + image.pk * 10 + i)
                buffer = io.BytesIO()
                variant.save(buffer, "JPEG", quality=90)
                query = EvaluationQuery(dataset_version=dataset_version, source_image=image,
                                        product=image.product, perturbation=name)
                query.image.save(f"{dataset_version}_{image.pk}_{name}.jpg", ContentFile(buffer.getvalue()), save=False)
                query.save()
                labels = [RelevanceLabel(query=query, product_id=pid, grade=2 if pid == image.product_id else 1)
                          for pid in by_category[image.product.category_id]]
                RelevanceLabel.objects.bulk_create(labels)
                count += 1
    return count


def _summarise(rows: list[dict]) -> dict:
    if not rows:
        return {}
    latencies = sorted(r["latency_ms"] for r in rows)
    p95_index = max(0, int(round(0.95 * len(latencies))) - 1)
    return {
        "precision_at_5": round(statistics.fmean(r["p5"] for r in rows), 4),
        "recall_at_10": round(statistics.fmean(r["r10"] for r in rows), 4),
        "mrr": round(statistics.fmean(r["rr"] for r in rows), 4),
        "ndcg_at_10": round(statistics.fmean(r["ndcg"] for r in rows), 4),
        "top1_exact_accuracy": round(statistics.fmean(1.0 if r["rr"] == 1.0 else 0.0 for r in rows), 4),
        "latency_mean_ms": round(statistics.fmean(latencies), 1),
        "latency_p95_ms": round(latencies[p95_index], 1),
        "queries": len(rows),
    }


def run_evaluation(run: EvaluationRun) -> EvaluationRun:
    run.status = EvaluationRun.Status.RUNNING
    run.save(update_fields=["status"])
    try:
        version = run.model.version
        extractor = ModelRegistry.get(version)
        queries = list(EvaluationQuery.objects.filter(dataset_version=run.dataset_version).prefetch_related("labels"))
        if not queries:
            raise ValueError(f"Jeu de données « {run.dataset_version} » vide : lancez build_dataset d'abord.")
        rows = []
        for query in queries:
            grades = {label.product_id: label.grade for label in query.labels.all()}
            relevant = {pid for pid, g in grades.items() if g >= 1}
            exact = {pid for pid, g in grades.items() if g == 2}
            query.image.open("rb")
            try:
                pil = load_image(query.image.read())
            finally:
                query.image.close()
            t0 = time.perf_counter()
            vector = extractor.extract(pil)
            ranked_items = rank_products(version, vector, top_k=K_RECALL, min_similarity=-1.0)
            ranked = [r.product.pk for r in ranked_items]
            latency = (time.perf_counter() - t0) * 1000
            rows.append({
                "perturbation": query.perturbation,
                "p5": metrics.precision_at_k(ranked, relevant, K_PRECISION),
                "r10": metrics.recall_at_k(ranked, relevant, K_RECALL),
                "rr": metrics.reciprocal_rank(ranked, exact),
                "ndcg": metrics.ndcg_at_k(ranked, grades, K_NDCG),
                "latency_ms": latency,
                # kept for failure analysis (report / notebook)
                "query_id": query.pk, "query_image": query.image.name, "expected": query.product.name,
                "expected_category": query.product.category.name,
                "top3": [{"name": r.product.name, "category": r.product.category.name, "score": round(r.score, 3)}
                         for r in ranked_items[:3]],
            })
        by_perturbation = defaultdict(list)
        for row in rows:
            by_perturbation[row["perturbation"]].append(row)

        run.metrics = _summarise(rows)
        run.breakdown = {name: _summarise(items) for name, items in sorted(by_perturbation.items())}
        run.query_count = len(rows)
        run.backend = settings.CBIR["SEARCH_BACKEND"]
        # Worst queries first: missed the exact product (low reciprocal rank), then low P@5.
        failures = sorted(rows, key=lambda r: (r["rr"], r["p5"]))[:10]
        run.config = {
            "failures": [{k: f[k] for k in ("query_id", "query_image", "perturbation", "expected", "expected_category",
                                              "rr", "p5", "top3")} for f in failures],
            "model_version": version,
            "embedding_dimension": extractor.embedding_dimension,
            "preprocessing": extractor.preprocessing_config,
            "index_method": f"{settings.CBIR['SEARCH_BACKEND']} exact cosine",
            "relevance": "grade2=same product, grade1=same category",
            "k": {"precision": K_PRECISION, "recall": K_RECALL, "ndcg": K_NDCG},
            "catalog_products": Product.objects.filter(status=Product.Status.PUBLISHED).count(),
        }
        run.status = EvaluationRun.Status.COMPLETED
        run.error_message = ""
    except Exception as exc:
        run.status = EvaluationRun.Status.FAILED
        run.error_message = f"{type(exc).__name__}: {exc}"[:2000]
    run.finished_at = timezone.now()
    run.save()
    return run


def create_run(model_version: str, dataset_version: str, user=None) -> EvaluationRun:
    model = get_or_create_model(model_version)
    return EvaluationRun.objects.create(model=model, dataset_version=dataset_version,
                                        created_by=user if user and user.is_authenticated else None)
