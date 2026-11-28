import pytest

from apps.catalog.models import Product, ProductImage
from apps.embeddings.models import ImageEmbedding, IndexingJob
from apps.evaluation.models import EvaluationRun
from apps.evaluation.services import build_dataset
from conftest import upload


@pytest.mark.django_db
@pytest.mark.parametrize("role,expected", [(None, 401), ("user", 403), ("artisan", 403), ("admin", 200)])
def test_dashboard_permissions(api, users, role, expected):
    if role:
        api.force_authenticate(users[role])
    assert api.get("/api/v1/admin/dashboard/").status_code == expected


@pytest.mark.django_db
def test_admin_creates_product_uploads_image_and_it_gets_indexed(api, catalog, users, django_capture_on_commit_callbacks):
    api.force_authenticate(users["admin"])
    category = catalog["Tagine bleu"].category
    created = api.post("/api/v1/admin/products/", {"name": "Bol vert", "category_id": category.pk,
                                                   "price_mad": "150", "region": "Safi"}, format="json")
    assert created.status_code == 201, created.json()
    pid = created.json()["id"]

    with django_capture_on_commit_callbacks(execute=True):
        up = api.post(f"/api/v1/admin/products/{pid}/images/", {"image": upload(color=(20, 160, 60))},
                      format="multipart")
    assert up.status_code == 201, up.json()
    image = ProductImage.objects.get(pk=up.json()["id"])
    assert image.is_primary and image.checksum
    # Celery runs eagerly in tests: job completed and vector stored
    assert IndexingJob.objects.filter(image=image, status=IndexingJob.Status.COMPLETED).exists()
    assert ImageEmbedding.objects.filter(image=image).exists()
    assert image.index_status == ProductImage.IndexStatus.INDEXED

    # duplicate upload is detected by checksum
    dup = api.post(f"/api/v1/admin/products/{pid}/images/", {"image": upload(color=(20, 160, 60))}, format="multipart")
    assert dup.json()["duplicate"] is True

    # the new product is immediately searchable
    api.force_authenticate(None)
    result = api.post("/api/v1/search/visual/", {"image": upload(color=(22, 158, 62))}, format="multipart").json()
    assert result["results"][0]["product"]["name"] == "Bol vert"

    api.force_authenticate(users["admin"])
    dashboard = api.get("/api/v1/admin/dashboard/").json()
    assert dashboard["images_indexed"] == 5
    assert dashboard["recent_activity"][0]["action"] == "image.upload"


@pytest.mark.django_db
def test_admin_rejects_non_image_upload(api, catalog, users):
    from django.core.files.uploadedfile import SimpleUploadedFile

    api.force_authenticate(users["admin"])
    pid = catalog["Tagine bleu"].pk
    bad = SimpleUploadedFile("x.png", b"<?php echo 1; ?>", content_type="image/png")
    response = api.post(f"/api/v1/admin/products/{pid}/images/", {"image": bad}, format="multipart")
    assert response.status_code in (400, 422)  # Django's ImageField or our decoder rejects it


@pytest.mark.django_db
def test_delete_archives_product(api, catalog, users):
    api.force_authenticate(users["admin"])
    pid = catalog["Tapis rouge"].pk
    assert api.delete(f"/api/v1/admin/products/{pid}/").status_code == 204
    assert Product.objects.get(pk=pid).status == Product.Status.ARCHIVED


@pytest.mark.django_db
def test_artisan_only_manages_own_products(api, catalog, users):
    from apps.accounts.models import User

    other = User.objects.create_user("other@test.local", "Pass-word-123", role=User.Role.ARTISAN)
    api.force_authenticate(other)
    assert api.get("/api/v1/admin/products/").json()["count"] == 0
    assert api.patch(f"/api/v1/admin/products/{catalog['Tagine bleu'].pk}/", {"price_mad": "1"},
                     format="json").status_code == 404

    api.force_authenticate(users["artisan"])
    created = api.post("/api/v1/admin/products/", {"name": "Plat", "category_id": catalog["Tagine bleu"].category_id,
                                                   "price_mad": "90", "status": "published"}, format="json")
    assert created.status_code == 201
    assert created.json()["status"] == "pending"  # needs admin validation


@pytest.mark.django_db
def test_evaluation_run_via_api(api, catalog, users, django_capture_on_commit_callbacks):
    build_dataset("t1", perturbations=["crop", "low_light"])
    api.force_authenticate(users["user"])
    assert api.post("/api/v1/admin/evaluation-runs/", {"model": "color_hist_v1", "dataset_version": "t1"},
                    format="json").status_code == 403
    api.force_authenticate(users["researcher"])
    with django_capture_on_commit_callbacks(execute=True):
        response = api.post("/api/v1/admin/evaluation-runs/", {"model": "color_hist_v1", "dataset_version": "t1"},
                            format="json")
    assert response.status_code == 202
    run = EvaluationRun.objects.get(pk=response.json()["id"])
    assert run.status == EvaluationRun.Status.COMPLETED, run.error_message
    assert run.query_count == 8
    for key in ("precision_at_5", "recall_at_10", "mrr", "ndcg_at_10", "latency_p95_ms"):
        assert 0 <= run.metrics[key]
    assert run.metrics["mrr"] > 0.5  # synthetic colours are easy for the colour baseline
    assert set(run.breakdown) == {"crop", "low_light"}
    summary = api.get("/api/v1/admin/evaluation-runs/summary/?dataset=t1").json()
    assert summary["runs"][0]["model_version"] == "color_hist_v1"
