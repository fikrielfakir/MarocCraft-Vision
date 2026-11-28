from rest_framework import serializers

from .models import Category, Product, ProductImage


def absolute_media_url(request, field) -> str | None:
    if not field:
        return None
    url = field.url
    return request.build_absolute_uri(url) if request else url


class CategorySerializer(serializers.ModelSerializer):
    cover_url = serializers.SerializerMethodField()
    product_count = serializers.IntegerField(read_only=True, required=False)

    class Meta:
        model = Category
        fields = ["id", "name", "slug", "icon", "cover_url", "parent", "product_count"]

    def get_cover_url(self, obj):
        return absolute_media_url(self.context.get("request"), obj.cover)


class CategoryMiniSerializer(serializers.ModelSerializer):
    class Meta:
        model = Category
        fields = ["id", "name", "slug", "icon"]


class ProductImageSerializer(serializers.ModelSerializer):
    url = serializers.SerializerMethodField()

    class Meta:
        model = ProductImage
        fields = ["id", "url", "thumbnail_url", "is_primary", "position", "index_status", "source", "license"]

    thumbnail_url = serializers.SerializerMethodField()

    def get_url(self, obj):
        return absolute_media_url(self.context.get("request"), obj.image)

    def get_thumbnail_url(self, obj):
        return absolute_media_url(self.context.get("request"), obj.thumbnail or obj.image)


class ArtisanMiniSerializer(serializers.Serializer):
    id = serializers.IntegerField()
    name = serializers.CharField()
    slug = serializers.CharField()
    craft = serializers.CharField()
    city = serializers.CharField()
    initials = serializers.CharField()
    is_verified = serializers.BooleanField()
    photo_url = serializers.SerializerMethodField()

    def get_photo_url(self, obj):
        return absolute_media_url(self.context.get("request"), obj.photo)


class ProductListSerializer(serializers.ModelSerializer):
    category = CategoryMiniSerializer(read_only=True)
    artisan = ArtisanMiniSerializer(read_only=True)
    image_url = serializers.SerializerMethodField()
    thumbnail_url = serializers.SerializerMethodField()
    is_favorite = serializers.SerializerMethodField()

    class Meta:
        model = Product
        fields = ["id", "name", "slug", "category", "subcategory", "brand", "artisan", "price_mad", "stock", "region",
                  "image_url", "thumbnail_url", "is_favorite", "tags"]

    def get_image_url(self, obj):
        image = obj.primary_image
        return absolute_media_url(self.context.get("request"), image.image) if image else None

    def get_thumbnail_url(self, obj):
        image = obj.primary_image
        if not image:
            return None
        return absolute_media_url(self.context.get("request"), image.thumbnail or image.image)

    def get_is_favorite(self, obj) -> bool:
        return obj.pk in self.context.get("favorite_ids", set())


class ProductDetailSerializer(ProductListSerializer):
    images = ProductImageSerializer(many=True, read_only=True)

    class Meta(ProductListSerializer.Meta):
        fields = ProductListSerializer.Meta.fields + ["description", "materials", "images", "status", "created_at"]
