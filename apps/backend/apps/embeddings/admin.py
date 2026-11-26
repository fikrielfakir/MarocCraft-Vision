from django.contrib import admin

from .models import AIModel, IndexingJob


@admin.register(AIModel)
class AIModelAdmin(admin.ModelAdmin):
    list_display = ["name", "version", "embedding_dimension", "is_active"]


@admin.register(IndexingJob)
class IndexingJobAdmin(admin.ModelAdmin):
    list_display = ["id", "image", "model", "status", "attempts", "created_at"]
    list_filter = ["status", "model"]
