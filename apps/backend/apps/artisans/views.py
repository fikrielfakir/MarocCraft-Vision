from django.db.models import Count, Q
from rest_framework import viewsets

from apps.catalog.models import Product
from apps.catalog.views import FavoriteContextMixin

from .models import Artisan
from .serializers import ArtisanDetailSerializer, ArtisanListSerializer


class ArtisanViewSet(FavoriteContextMixin, viewsets.ReadOnlyModelViewSet):
    search_fields = ["name", "city", "craft"]
    ordering_fields = ["name", "rating"]
    filterset_fields = ["city", "is_verified"]

    def get_queryset(self):
        return Artisan.objects.annotate(
            creations_count=Count("products", filter=Q(products__status=Product.Status.PUBLISHED))
        ).order_by("-is_featured", "name")

    def get_serializer_class(self):
        return ArtisanDetailSerializer if self.action == "retrieve" else ArtisanListSerializer
