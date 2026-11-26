from django.conf import settings
from rest_framework import serializers

from ai_engine.registry import MODEL_SPECS

ALLOWED_CONTENT_TYPES = {"image/jpeg", "image/png", "image/webp", "image/jpg", "application/octet-stream", ""}


class VisualSearchRequestSerializer(serializers.Serializer):
    image = serializers.FileField()
    model = serializers.ChoiceField(choices=list(MODEL_SPECS), required=False)
    top_k = serializers.IntegerField(min_value=1, max_value=50, default=20)
    category = serializers.CharField(required=False, allow_blank=True)
    price_min = serializers.DecimalField(max_digits=10, decimal_places=2, required=False)
    price_max = serializers.DecimalField(max_digits=10, decimal_places=2, required=False)
    region = serializers.CharField(required=False, allow_blank=True)
    q = serializers.CharField(required=False, allow_blank=True, max_length=200)

    def validate_image(self, file):
        # The real format is verified by decoding in ai_engine.preprocessing.load_image.
        content_type = (getattr(file, "content_type", "") or "").lower()
        if content_type not in ALLOWED_CONTENT_TYPES:
            raise serializers.ValidationError("Formats acceptés : JPEG, PNG, WebP.")
        return file

    def validate(self, attrs):
        attrs.setdefault("model", settings.CBIR["DEFAULT_MODEL"])
        return attrs

    def filters(self) -> dict:
        data = self.validated_data
        return {k: str(data[k]) for k in ("category", "price_min", "price_max", "region", "q") if data.get(k) not in (None, "")}
