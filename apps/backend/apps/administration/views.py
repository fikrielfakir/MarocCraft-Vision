from django.db import transaction
from django.db.models import Avg, Count, Q
from django.db.models.functions import TruncDate
from django.utils import timezone
from rest_framework import mixins, status, viewsets
from rest_framework.decorators import action, api_view, permission_classes
from rest_framework.parsers import FormParser, JSONParser, MultiPartParser
from rest_framework.response import Response

from ai_engine.errors import CBIRError
from ai_engine.preprocessing import load_image
from apps.artisans.models import Artisan
from apps.catalog.models import REGIONS, Category, Product, ProductImage
from apps.core.errors import cbir_error_to_api
from apps.core.permissions import IsAdminRole, IsCatalogManager, IsResearcherOrAdmin, role_of
from apps.embeddings.models import ImageEmbedding, IndexingJob
from apps.embeddings.services import queue_image_indexing
from apps.evaluation.models import EvaluationRun
from apps.evaluation.services import create_run
from apps.search.models import SearchQuery

from .models import AuditLog, audit
from .serializers import (AdminProductSerializer, AuditLogSerializer, EvaluationRunCreateSerializer,
                          EvaluationRunSerializer, IndexingJobSerializer, ProductImageUploadSerializer)


@api_view(["GET"])
@permission_classes([IsAdminRole])
def dashboard(request):
    images = ProductImage.objects.all()
    jobs = IndexingJob.objects.all()
    finished = jobs.filter(status__in=[IndexingJob.Status.COMPLETED, IndexingJob.Status.FAILED])
    completed = finished.filter(status=IndexingJob.Status.COMPLETED).count()
    return Response({
        "products": Product.objects.exclude(status=Product.Status.ARCHIVED).count(),
        "categories": Category.objects.count(),
        "artisans": Artisan.objects.count(),
        "images_total": images.count(),
        "images_indexed": images.filter(index_status=ProductImage.IndexStatus.INDEXED).count(),
        "jobs_pending": jobs.filter(status__in=[IndexingJob.Status.PENDING, IndexingJob.Status.PROCESSING,
                                               IndexingJob.Status.RETRYING]).count(),
        "jobs_failed": jobs.filter(status=IndexingJob.Status.FAILED).count(),
        "indexing_success_rate": round(completed / finished.count(), 4) if finished.count() else None,
        "products_pending_review": Product.objects.filter(status=Product.Status.PENDING).count(),
        "recent_activity": AuditLogSerializer(AuditLog.objects.select_related("actor")[:8], many=True).data,
    })


@api_view(["GET"])
@permission_classes([IsCatalogManager])
def form_options(request):
    artisans = Artisan.objects.all()
    if role_of(request.user) == "artisan":
        artisans = artisans.filter(owner=request.user)
    return Response({
        "categories": list(Category.objects.values("id", "name", "slug")),
        "regions": REGIONS,
        "artisans": list(artisans.values("id", "name", "city")),
        "statuses": [{"value": v, "label": label} for v, label in Product.Status.choices],
    })


class AdminProductViewSet(viewsets.ModelViewSet):
    serializer_class = AdminProductSerializer
    permission_classes = [IsCatalogManager]
    parser_classes = [JSONParser, MultiPartParser, FormParser]
    search_fields = ["name", "artisan__name"]
    filterset_fields = ["status", "category"]
    http_method_names = ["get", "post", "patch", "delete"]

    def get_queryset(self):
        qs = Product.objects.select_related("category", "artisan").prefetch_related("images")
        if role_of(self.request.user) == "artisan":
            qs = qs.filter(artisan__owner=self.request.user)
        return qs

    def perform_create(self, serializer):
        product = serializer.save()
        audit(self.request.user, "product.create", product, f"Nouveau produit : {product.name}")

    def perform_update(self, serializer):
        product = serializer.save()
        audit(self.request.user, "product.update", product, f"Produit modifié : {product.name}")

    def perform_destroy(self, instance):
        # Archive instead of deleting: keeps search logs and evaluation labels consistent.
        instance.status = Product.Status.ARCHIVED
        instance.save(update_fields=["status"])
        audit(self.request.user, "product.archive", instance, f"Produit archivé : {instance.name}")

    @action(detail=True, methods=["post"], parser_classes=[MultiPartParser, FormParser])
    def images(self, request, pk=None):
        product = self.get_object()
        serializer = ProductImageUploadSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        upload = serializer.validated_data["image"]
        try:
            load_image(upload.read())  # real content check (format, size, decodable)
        except CBIRError as exc:
            raise cbir_error_to_api(exc) from exc
        upload.seek(0)
        with transaction.atomic():
            image = ProductImage(product=product, image=upload, is_primary=serializer.validated_data["is_primary"]
                                 or not product.images.exists(), source=serializer.validated_data.get("source", ""),
                                 license=serializer.validated_data.get("license", ""),
                                 position=product.images.count())
            image.checksum = image.compute_checksum()
            duplicate = ProductImage.objects.filter(product=product, checksum=image.checksum).first()
            if duplicate:
                return Response({"id": duplicate.pk, "duplicate": True, "index_status": duplicate.index_status})
            if image.is_primary:
                product.images.update(is_primary=False)
            image.save()
            jobs = queue_image_indexing(image)
            audit(request.user, "image.upload", image, f"Image ajoutée : {product.name}")
        image.refresh_from_db()
        return Response({"id": image.pk, "index_status": image.index_status, "jobs": [j.pk for j in jobs]},
                        status=status.HTTP_201_CREATED)

    @action(detail=True, methods=["post"])
    def reindex(self, request, pk=None):
        product = self.get_object()
        jobs = []
        with transaction.atomic():
            for image in product.images.all():
                ImageEmbedding.objects.filter(image=image).delete()
                jobs += queue_image_indexing(image)
            audit(request.user, "product.reindex", product, f"Réindexation : {product.name}")
        return Response({"queued_jobs": [j.pk for j in jobs]}, status=status.HTTP_202_ACCEPTED)


class IndexingJobViewSet(mixins.ListModelMixin, viewsets.GenericViewSet):
    serializer_class = IndexingJobSerializer
    permission_classes = [IsAdminRole]
    filterset_fields = ["status"]

    def get_queryset(self):
        return IndexingJob.objects.select_related("image__product", "model")


class EvaluationRunViewSet(mixins.ListModelMixin, mixins.RetrieveModelMixin, mixins.CreateModelMixin,
                           viewsets.GenericViewSet):
    permission_classes = [IsResearcherOrAdmin]
    queryset = EvaluationRun.objects.select_related("model")

    def get_serializer_class(self):
        return EvaluationRunCreateSerializer if self.action == "create" else EvaluationRunSerializer

    def create(self, request, *args, **kwargs):
        from apps.evaluation.tasks import run_model_evaluation

        serializer = EvaluationRunCreateSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        run = create_run(serializer.validated_data["model"], serializer.validated_data["dataset_version"],
                         request.user)
        audit(request.user, "evaluation.start", run, f"Évaluation {run.model.name}")
        transaction.on_commit(lambda: run_model_evaluation.delay(run.pk))
        run.refresh_from_db()
        return Response(EvaluationRunSerializer(run).data, status=status.HTTP_202_ACCEPTED)

    @action(detail=False, methods=["get"])
    def summary(self, request):
        """Latest completed run per model for a dataset — feeds the AI laboratory screen."""
        dataset = request.query_params.get("dataset", "v1")
        latest = {}
        for run in self.get_queryset().filter(status=EvaluationRun.Status.COMPLETED, dataset_version=dataset):
            latest.setdefault(run.model.version, run)
        return Response({"dataset_version": dataset,
                         "runs": EvaluationRunSerializer(latest.values(), many=True).data})


@api_view(["GET"])
@permission_classes([IsAdminRole])
def analytics(request):
    since = timezone.now() - timezone.timedelta(days=30)
    searches = SearchQuery.objects.filter(created_at__gte=since)
    visual = searches.filter(kind__in=[SearchQuery.Kind.VISUAL, SearchQuery.Kind.HYBRID])
    return Response({
        "period_days": 30,
        "searches_total": searches.count(),
        "visual_searches": visual.count(),
        "empty_result_rate": (round(visual.filter(returned_count=0).count() / visual.count(), 4)
                              if visual.exists() else None),
        "latency_by_model": list(visual.values("model__version").annotate(
            searches=Count("id"), avg_latency_ms=Avg("latency_ms"), avg_inference_ms=Avg("inference_ms"))),
        "predicted_categories": list(visual.exclude(predicted_category=None)
                                     .values("predicted_category__name").annotate(count=Count("id"))
                                     .order_by("-count")[:6]),
        "per_day": list(searches.annotate(day=TruncDate("created_at")).values("day")
                        .annotate(count=Count("id"), visual=Count("id", filter=Q(kind="visual"))).order_by("day")),
    })
