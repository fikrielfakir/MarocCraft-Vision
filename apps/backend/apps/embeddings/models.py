import numpy as np
from django.db import models


class AIModel(models.Model):
    """Registry entry of a versioned embedding space."""

    version = models.CharField(max_length=60, unique=True)
    name = models.CharField(max_length=80)
    embedding_dimension = models.PositiveIntegerField()
    preprocessing_config = models.JSONField(default=dict, blank=True)
    description = models.TextField(blank=True)
    is_active = models.BooleanField(default=True)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ["name"]
        verbose_name = "modèle IA"

    def __str__(self) -> str:
        return f"{self.name} ({self.version})"


class ImageEmbedding(models.Model):
    """L2-normalised float32 feature vector of one catalog image for one model.

    Stored as raw bytes so the same schema works on SQLite and PostgreSQL. When
    the pgvector backend is enabled vectors are also mirrored into native
    ``vector``/``halfvec`` columns (see ``apps.embeddings.pgvector_backend``).
    """

    image = models.ForeignKey("catalog.ProductImage", on_delete=models.CASCADE, related_name="embeddings")
    model = models.ForeignKey(AIModel, on_delete=models.CASCADE, related_name="embeddings")
    vector = models.BinaryField()
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        constraints = [models.UniqueConstraint(fields=["image", "model"], name="unique_embedding_per_model")]

    def as_array(self) -> np.ndarray:
        return np.frombuffer(bytes(self.vector), dtype=np.float32)

    @staticmethod
    def to_bytes(vector: np.ndarray) -> bytes:
        return np.asarray(vector, dtype=np.float32).tobytes()


class IndexingJob(models.Model):
    class Status(models.TextChoices):
        PENDING = "pending", "En attente"
        PROCESSING = "processing", "En cours"
        RETRYING = "retrying", "Nouvelle tentative"
        COMPLETED = "completed", "Terminé"
        FAILED = "failed", "Échec"

    image = models.ForeignKey("catalog.ProductImage", on_delete=models.CASCADE, related_name="indexing_jobs")
    model = models.ForeignKey(AIModel, on_delete=models.CASCADE, related_name="indexing_jobs")
    status = models.CharField(max_length=12, choices=Status.choices, default=Status.PENDING)
    attempts = models.PositiveSmallIntegerField(default=0)
    error_message = models.TextField(blank=True)
    created_at = models.DateTimeField(auto_now_add=True)
    started_at = models.DateTimeField(null=True, blank=True)
    finished_at = models.DateTimeField(null=True, blank=True)

    class Meta:
        ordering = ["-created_at"]
        indexes = [models.Index(fields=["status"])]
