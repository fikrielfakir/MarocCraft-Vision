from django.shortcuts import get_object_or_404
from rest_framework import status
from rest_framework.permissions import IsAuthenticated
from rest_framework.response import Response
from rest_framework.views import APIView

from apps.catalog.models import Product
from apps.catalog.serializers import ProductListSerializer
from apps.catalog.views import published_products

from .models import Favorite


class FavoriteListView(APIView):
    permission_classes = [IsAuthenticated]

    def get(self, request):
        ids = list(request.user.favorites.values_list("product_id", flat=True))
        products = {p.pk: p for p in published_products().filter(pk__in=ids)}
        ordered = [products[i] for i in ids if i in products]
        context = {"request": request, "favorite_ids": set(ids)}
        return Response({"count": len(ordered), "results": ProductListSerializer(ordered, many=True, context=context).data})

    def post(self, request):
        product = get_object_or_404(Product, pk=request.data.get("product_id"), status=Product.Status.PUBLISHED)
        _, created = Favorite.objects.get_or_create(user=request.user, product=product)
        return Response({"product_id": product.pk, "is_favorite": True},
                        status=status.HTTP_201_CREATED if created else status.HTTP_200_OK)


class FavoriteDetailView(APIView):
    permission_classes = [IsAuthenticated]

    def delete(self, request, product_id: int):
        Favorite.objects.filter(user=request.user, product_id=product_id).delete()
        return Response(status=status.HTTP_204_NO_CONTENT)
