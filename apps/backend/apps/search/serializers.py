from django.conf import settings
from rest_framework import serializers

from ai_engine.registry import MODEL_SPECS

ALLOWED_CONTENT_TYPES = {"image/jpeg", "image/png", "image/webp", "image/jpg", "application/octet-stream", ""}
FILTER_FIELDS = ("category", "subcategory", "brand", "price_min", "price_max", "region", "in_stock", "q")


class VisualSearchRequestSerializer(serializers.Serializer):
    """POST /search/visual/ — image, text or both (combined search, EF-B16 / EF-M19)."""

    image = serializers.FileField(required=False, allow_null=True)
    model = serializers.ChoiceField(choices=list(MODEL_SPECS), required=False)
    top_k = serializers.IntegerField(min_value=1, max_value=50, required=False)
    category = serializers.CharField(required=False, allow_blank=True)
    subcategory = serializers.CharField(required=False, allow_blank=True)
    brand = serializers.CharField(required=False, allow_blank=True)
    price_min = serializers.DecimalField(max_digits=10, decimal_places=2, required=False)
    price_max = serializers.DecimalField(max_digits=10, decimal_places=2, required=False)
    region = serializers.CharField(required=False, allow_blank=True)
    in_stock = serializers.BooleanField(required=False, default=False)
    q = serializers.CharField(required=False, allow_blank=True, max_length=200)

    def validate_image(self, file):
        if file is None:
            return None
        # The real format is verified by decoding in ai_engine.preprocessing.load_image.
        content_type = (getattr(file, "content_type", "") or "").lower()
        if content_type not in ALLOWED_CONTENT_TYPES:
            raise serializers.ValidationError("Formats acceptés : JPEG, PNG, WebP.")
        return file

    def validate(self, attrs):
        if not attrs.get("image") and not (attrs.get("q") or "").strip():
            raise serializers.ValidationError("Ajoutez une photo ou un texte à rechercher.")
        attrs.setdefault("model", settings.CBIR["DEFAULT_MODEL"])
        attrs["top_k"] = attrs.get("top_k") or settings.CBIR["DEFAULT_TOP_K"]
        return attrs

    def filters(self) -> dict:
        data = self.validated_data
        out = {k: str(data[k]) for k in FILTER_FIELDS if data.get(k) not in (None, "", False)}
        if data.get("in_stock"):
            out["in_stock"] = "true"
        return out
