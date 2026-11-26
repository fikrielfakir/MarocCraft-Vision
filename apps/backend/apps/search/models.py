import uuid

from django.conf import settings
from django.db import models


class SearchQuery(models.Model):
    """One search request. Uploaded photos are NOT stored (privacy)."""

    class Kind(models.TextChoices):
        VISUAL = "visual", "Visuelle"
        TEXT = "text", "Texte"
        HYBRID = "hybrid", "Hybride"

    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    user = models.ForeignKey(settings.AUTH_USER_MODEL, null=True, blank=True, on_delete=models.SET_NULL,
                             related_name="searches")
    kind = models.CharField(max_length=10, choices=Kind.choices)
    model = models.ForeignKey("embeddings.AIModel", null=True, blank=True, on_delete=models.SET_NULL)
    query_text = models.CharField(max_length=200, blank=True)
    filters = models.JSONField(default=dict, blank=True)
    top_k = models.PositiveSmallIntegerField(default=20)
    returned_count = models.PositiveSmallIntegerField(default=0)
    inference_ms = models.PositiveIntegerField(default=0)
    latency_ms = models.PositiveIntegerField(default=0)
    predicted_category = models.ForeignKey("catalog.Category", null=True, blank=True, on_delete=models.SET_NULL)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ["-created_at"]
        indexes = [models.Index(fields=["kind", "created_at"])]


class SearchResult(models.Model):
    query = models.ForeignKey(SearchQuery, on_delete=models.CASCADE, related_name="results")
    product = models.ForeignKey("catalog.Product", on_delete=models.CASCADE, related_name="search_hits")
    rank = models.PositiveSmallIntegerField()
    score = models.FloatField(null=True)

    class Meta:
        ordering = ["query", "rank"]
