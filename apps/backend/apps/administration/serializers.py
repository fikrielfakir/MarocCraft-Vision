from rest_framework import serializers

from apps.artisans.models import Artisan
from apps.catalog.models import REGIONS, Category, Product
from apps.catalog.serializers import ProductDetailSerializer
from apps.core.permissions import role_of
from apps.embeddings.models import IndexingJob
from apps.evaluation.models import EvaluationRun

from .models import AuditLog


class AdminProductSerializer(ProductDetailSerializer):
    category_id = serializers.PrimaryKeyRelatedField(queryset=Category.objects.all(), source="category",
                                                     write_only=True)
    artisan_id = serializers.PrimaryKeyRelatedField(queryset=Artisan.objects.all(), source="artisan",
                                                    write_only=True, required=False, allow_null=True)
    region = serializers.ChoiceField(choices=REGIONS, required=False, allow_blank=True)
    price_mad = serializers.DecimalField(max_digits=10, decimal_places=2, min_value=0)

    class Meta(ProductDetailSerializer.Meta):
        fields = ProductDetailSerializer.Meta.fields + ["category_id", "artisan_id", "is_featured", "updated_at"]
        read_only_fields = ["slug", "images", "created_at", "updated_at"]

    def validate(self, attrs):
        user = self.context["request"].user
        if role_of(user) == "artisan":
            # Artisans only create/edit their own products, which need admin approval.
            attrs["artisan"] = getattr(user, "artisan_profile", None)
            if attrs["artisan"] is None:
                raise serializers.ValidationError("Aucun profil artisan n'est associé à ce compte.")
            attrs["status"] = Product.Status.PENDING
            attrs.pop("is_featured", None)
        return attrs


class ProductImageUploadSerializer(serializers.Serializer):
    image = serializers.ImageField()
    is_primary = serializers.BooleanField(default=False)
    source = serializers.CharField(required=False, allow_blank=True, max_length=200)
    license = serializers.CharField(required=False, allow_blank=True, max_length=120)


class IndexingJobSerializer(serializers.ModelSerializer):
    model = serializers.CharField(source="model.version")
    product = serializers.CharField(source="image.product.name")
    product_id = serializers.IntegerField(source="image.product_id")

    class Meta:
        model = IndexingJob
        fields = ["id", "image_id", "product", "product_id", "model", "status", "attempts", "error_message",
                  "created_at", "started_at", "finished_at"]


class EvaluationRunSerializer(serializers.ModelSerializer):
    model_name = serializers.CharField(source="model.name", read_only=True)
    model_version = serializers.CharField(source="model.version", read_only=True)

    class Meta:
        model = EvaluationRun
        fields = ["id", "model_name", "model_version", "dataset_version", "backend", "status", "query_count",
                  "metrics", "breakdown", "config", "error_message", "created_at", "finished_at"]


class EvaluationRunCreateSerializer(serializers.Serializer):
    model = serializers.CharField()
    dataset_version = serializers.CharField(default="v1", max_length=40)

    def validate_model(self, value):
        from ai_engine.registry import MODEL_SPECS

        if value not in MODEL_SPECS:
            raise serializers.ValidationError("Modèle inconnu.")
        return value


class AuditLogSerializer(serializers.ModelSerializer):
    actor = serializers.CharField(source="actor.__str__", default=None)

    class Meta:
        model = AuditLog
        fields = ["id", "actor", "action", "object_type", "object_id", "summary", "created_at"]
