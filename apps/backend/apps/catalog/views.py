from django.conf import settings
from django.db.models import Count, Max, Min, Prefetch, Q
from rest_framework import viewsets
from rest_framework.decorators import action, api_view, permission_classes
from rest_framework.permissions import AllowAny
from rest_framework.response import Response

from apps.artisans.models import Artisan
from apps.artisans.serializers import ArtisanListSerializer

from .filters import ProductFilter
from .models import Category, Product, ProductImage
from .serializers import CategorySerializer, ProductDetailSerializer, ProductListSerializer


def published_products():
    return (Product.objects.filter(status=Product.Status.PUBLISHED)
            .select_related("category", "artisan")
            .prefetch_related(Prefetch("images", queryset=ProductImage.objects.order_by("-is_primary", "position", "id"))))


def favorite_ids_for(request) -> set[int]:
    user = request.user
    if not user.is_authenticated:
        return set()
    return set(user.favorites.values_list("product_id", flat=True))


class FavoriteContextMixin:
    def get_serializer_context(self):
        context = super().get_serializer_context()
        context["favorite_ids"] = favorite_ids_for(self.request)
        return context


class CategoryViewSet(viewsets.ReadOnlyModelViewSet):
    serializer_class = CategorySerializer
    pagination_class = None
    queryset = Category.objects.annotate(
        product_count=Count("products", filter=Q(products__status=Product.Status.PUBLISHED))
    ).order_by("position", "name")


class ProductViewSet(FavoriteContextMixin, viewsets.ReadOnlyModelViewSet):
    filterset_class = ProductFilter
    search_fields = ["name", "description", "materials", "category__name", "artisan__name", "region"]
    ordering_fields = ["price_mad", "created_at", "name"]

    def get_queryset(self):
        return published_products()

    def get_serializer_class(self):
        return ProductDetailSerializer if self.action == "retrieve" else ProductListSerializer

    @action(detail=False, methods=["get"])
    def facets(self, request):
        """Counts used by the filter sheet (categories, regions, price range)."""
        qs = self.filter_queryset(self.get_queryset())
        price = qs.aggregate(min=Min("price_mad"), max=Max("price_mad"))
        return Response({
            "count": qs.count(),
            "categories": list(qs.values("category_id", "category__name").annotate(count=Count("id"))
                               .order_by("-count")),
            "regions": list(qs.exclude(region="").values("region").annotate(count=Count("id")).order_by("-count")),
            "price": price,
        })

    @action(detail=True, methods=["get"])
    def similar(self, request, pk=None):
        """Visually similar products using the stored embedding of the primary image."""
        from apps.search.services import similar_products

        product = self.get_object()
        model_version = request.query_params.get("model", settings.CBIR["DEFAULT_MODEL"])
        results = similar_products(product, model_version, top_k=int(request.query_params.get("top_k", 6)))
        context = self.get_serializer_context()
        return Response({
            "model": model_version,
            "results": [
                {"product": ProductListSerializer(p, context=context).data, "visual_similarity": round(score, 4)}
                for p, score in results
            ],
        })


@api_view(["GET"])
@permission_classes([AllowAny])
def home(request):
    context = {"request": request, "favorite_ids": favorite_ids_for(request)}
    categories = CategoryViewSet.queryset.filter(product_count__gt=0)[:8]
    inspirations = published_products().filter(is_featured=True)[:6]
    featured = Artisan.objects.filter(is_featured=True).annotate(
        creations_count=Count("products", filter=Q(products__status=Product.Status.PUBLISHED))
    ).first()
    return Response({
        "categories": CategorySerializer(categories, many=True, context=context).data,
        "inspirations": ProductListSerializer(inspirations, many=True, context=context).data,
        "featured_artisan": ArtisanListSerializer(featured, context=context).data if featured else None,
        "catalog_size": published_products().count(),
    })
