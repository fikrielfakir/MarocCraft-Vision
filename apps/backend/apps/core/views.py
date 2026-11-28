from django.conf import settings
from django.db import connection
from rest_framework.decorators import api_view, permission_classes
from rest_framework.permissions import AllowAny
from rest_framework.response import Response

from ai_engine.registry import ModelRegistry


@api_view(["GET"])
@permission_classes([AllowAny])
def health(request):
    db_ok = True
    try:
        with connection.cursor() as cursor:
            cursor.execute("SELECT 1")
    except Exception:  # pragma: no cover - only when the DB is down
        db_ok = False
    default_model = settings.CBIR["DEFAULT_MODEL"]
    from apps.embeddings.models import ImageEmbedding

    indexed = ImageEmbedding.objects.filter(model__version=default_model)
    indexed_images = indexed.count() if db_ok else 0
    indexed_products = indexed.values("image__product").distinct().count() if db_ok else 0
    return Response({
        "status": "ok" if db_ok else "degraded",
        "database": {"ok": db_ok, "vendor": connection.vendor},
        "cbir": {
            "default_model": default_model,
            "default_model_loaded": ModelRegistry.is_loaded(default_model),
            "indexed_images": indexed_images,
            "indexed_products": indexed_products,
            "search_backend": settings.CBIR["SEARCH_BACKEND"],
        },
        "celery_eager": settings.CELERY_TASK_ALWAYS_EAGER,
    }, status=200 if db_ok else 503)
