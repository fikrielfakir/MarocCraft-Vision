from rest_framework import status
from rest_framework.decorators import api_view, permission_classes
from rest_framework.parsers import FormParser, MultiPartParser
from rest_framework.permissions import AllowAny
from rest_framework.response import Response
from rest_framework.throttling import ScopedRateThrottle
from rest_framework.views import APIView

from ai_engine.registry import MODEL_SPECS
from apps.catalog.models import ProductImage
from apps.catalog.serializers import ProductListSerializer
from apps.catalog.views import favorite_ids_for, published_products
from apps.embeddings.models import AIModel, ImageEmbedding

from . import services
from .models import SearchQuery
from .serializers import VisualSearchRequestSerializer


class VisualSearchView(APIView):
    """POST /api/v1/search/visual/ — public (guest) visual search."""

    permission_classes = [AllowAny]
    parser_classes = [MultiPartParser, FormParser]
    throttle_classes = [ScopedRateThrottle]
    throttle_scope = "visual_search"

    def post(self, request):
        serializer = VisualSearchRequestSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        data = serializer.validated_data
        outcome = services.visual_search(
            data.get("image"), model_version=data["model"], top_k=data["top_k"], filters=serializer.filters(),
            user=request.user, query_text=(data.get("q") or "").strip(),
        )
        context = {"request": request, "favorite_ids": favorite_ids_for(request)}
        model = outcome["model"]
        return Response({
            "query_id": str(outcome["query"].id) if outcome["query"] else None,
            "mode": outcome["mode"],
            "reason": outcome["reason"],
            "model": {"name": model.name, "version": model.version} if model else None,
            "search": {
                "returned_count": len(outcome["ranked"]),
                "top_k": data["top_k"],
                "duration_ms": outcome["latency_ms"],
                "inference_ms": outcome["inference_ms"],
                "filters": serializer.filters(),
            },
            "analysis": outcome["analysis"],
            "results": _rows(outcome["ranked"], context),
            # Closest products when nothing passed the threshold (reason = no_relevant_result); empty otherwise.
            "nearest": _rows(outcome.get("nearest", []), context),
        }, status=status.HTTP_200_OK)


def _rows(ranked, context) -> list[dict]:
    return [
        {
            "rank": rank,
            "product": ProductListSerializer(item.product, context=context).data,
            "visual_similarity": round(item.score, 4) if item.score is not None else None,
            "matched_image_id": item.matched_image_id,
        }
        for rank, item in enumerate(ranked, start=1)
    ]


@api_view(["GET"])
@permission_classes([AllowAny])
def text_search(request):
    query = (request.query_params.get("q") or "").strip()[:200]
    products = services.filtered_products({**request.query_params.dict(), "q": query})[:40] if query else []
    SearchQuery.objects.create(
        user=request.user if request.user.is_authenticated else None, kind=SearchQuery.Kind.TEXT,
        query_text=query, returned_count=len(products),
    )
    context = {"request": request, "favorite_ids": favorite_ids_for(request)}
    return Response({"query": query, "count": len(products),
                     "results": ProductListSerializer(products, many=True, context=context).data})


@api_view(["GET"])
@permission_classes([AllowAny])
def available_models(request):
    """Models a client may select, with how many catalog images each has indexed."""
    total_images = ProductImage.objects.filter(product__in=published_products().values("pk")).count()
    rows = []
    for version, spec in MODEL_SPECS.items():
        model = AIModel.objects.filter(version=version).first()
        indexed = ImageEmbedding.objects.filter(model=model).count() if model else 0
        rows.append({"version": version, "name": spec.name, "embedding_dimension": spec.embedding_dimension,
                     "description": spec.description, "indexed_images": indexed, "catalog_images": total_images,
                     "searchable": indexed > 0})
    return Response(rows)
