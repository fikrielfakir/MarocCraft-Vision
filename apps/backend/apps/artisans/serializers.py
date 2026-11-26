from rest_framework import serializers

from apps.catalog.serializers import absolute_media_url

from .models import Artisan


class ArtisanListSerializer(serializers.ModelSerializer):
    photo_url = serializers.SerializerMethodField()
    creations_count = serializers.IntegerField(read_only=True, default=0)

    class Meta:
        model = Artisan
        fields = ["id", "name", "slug", "craft", "city", "initials", "photo_url", "is_verified", "rating",
                  "reviews_count", "creations_count", "is_featured"]

    def get_photo_url(self, obj):
        return absolute_media_url(self.context.get("request"), obj.photo)


class ArtisanDetailSerializer(ArtisanListSerializer):
    products = serializers.SerializerMethodField()

    class Meta(ArtisanListSerializer.Meta):
        fields = ArtisanListSerializer.Meta.fields + ["biography", "years_experience", "contact_email",
                                                      "contact_phone", "products"]

    def get_products(self, obj):
        from apps.catalog.serializers import ProductListSerializer
        from apps.catalog.views import published_products

        products = published_products().filter(artisan=obj)[:12]
        return ProductListSerializer(products, many=True, context=self.context).data
