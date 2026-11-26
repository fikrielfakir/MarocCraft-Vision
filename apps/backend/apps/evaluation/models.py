from django.conf import settings
from django.db import models


class EvaluationQuery(models.Model):
    """A query image of a versioned evaluation dataset.

    Queries are derived from catalog images with a named perturbation
    (crop, rotation, low light, background, blur+JPEG) so ground truth is known.
    """

    dataset_version = models.CharField(max_length=40, db_index=True)
    image = models.ImageField(upload_to="evaluation/")
    source_image = models.ForeignKey("catalog.ProductImage", null=True, on_delete=models.SET_NULL)
    product = models.ForeignKey("catalog.Product", on_delete=models.CASCADE, related_name="evaluation_queries")
    perturbation = models.CharField(max_length=30)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ["dataset_version", "id"]


class RelevanceLabel(models.Model):
    """Graded relevance: 2 = same product, 1 = same category."""

    query = models.ForeignKey(EvaluationQuery, on_delete=models.CASCADE, related_name="labels")
    product = models.ForeignKey("catalog.Product", on_delete=models.CASCADE)
    grade = models.PositiveSmallIntegerField()

    class Meta:
        constraints = [models.UniqueConstraint(fields=["query", "product"], name="unique_label")]


class EvaluationRun(models.Model):
    class Status(models.TextChoices):
        PENDING = "pending", "En attente"
        RUNNING = "running", "En cours"
        COMPLETED = "completed", "Terminé"
        FAILED = "failed", "Échec"

    model = models.ForeignKey("embeddings.AIModel", on_delete=models.CASCADE, related_name="evaluation_runs")
    dataset_version = models.CharField(max_length=40)
    backend = models.CharField(max_length=20, default="numpy")
    status = models.CharField(max_length=10, choices=Status.choices, default=Status.PENDING)
    query_count = models.PositiveIntegerField(default=0)
    metrics = models.JSONField(default=dict, blank=True)
    breakdown = models.JSONField(default=dict, blank=True, help_text="Metrics per perturbation")
    config = models.JSONField(default=dict, blank=True)
    error_message = models.TextField(blank=True)
    created_by = models.ForeignKey(settings.AUTH_USER_MODEL, null=True, blank=True, on_delete=models.SET_NULL)
    created_at = models.DateTimeField(auto_now_add=True)
    finished_at = models.DateTimeField(null=True, blank=True)

    class Meta:
        ordering = ["-created_at"]
