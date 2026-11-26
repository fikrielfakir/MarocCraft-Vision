from celery import shared_task

from . import services


@shared_task(bind=True, max_retries=3, default_retry_delay=10, name="embeddings.generate_embeddings")
def generate_embeddings(self, job_id: int) -> str:
    final = self.request.retries >= self.max_retries or self.request.is_eager
    try:
        job = services.run_indexing_job(job_id, final_attempt=final)
    except Exception as exc:
        if final:
            return "failed"
        raise self.retry(exc=exc)
    return job.status


@shared_task(name="embeddings.rebuild_vector_index")
def rebuild_vector_index(version: str) -> int:
    from apps.catalog.models import ProductImage

    images = list(ProductImage.objects.select_related("product"))
    return services.index_images_batch(images, version, force=True)
