import pytest
from django.core.files.uploadedfile import SimpleUploadedFile

from apps.catalog.models import Product
from apps.search.models import SearchQuery
from conftest import make_image_bytes, upload

URL = "/api/v1/search/visual/"


@pytest.mark.django_db
def test_guest_visual_search_ranks_most_similar_product_first(api, catalog):
    response = api.post(URL, {"image": upload(color=(28, 52, 195))}, format="multipart")
    assert response.status_code == 200, response.json()
    body = response.json()
    names = [r["product"]["name"] for r in body["results"]]
    assert names[0] == "Tagine bleu"
    assert names.index("Assiette bleue") < names.index("Tapis rouge")
    scores = [r["visual_similarity"] for r in body["results"]]
    assert scores == sorted(scores, reverse=True)
    assert body["model"]["version"] == "color_hist_v1"
    assert body["analysis"]["predicted_category"]["slug"] == "poterie"
    assert body["search"]["returned_count"] == len(body["results"])
    # the query is logged, the photo is not stored
    log = SearchQuery.objects.get(pk=body["query_id"])
    assert log.results.count() == len(body["results"])


@pytest.mark.django_db
def test_visual_search_applies_filters(api, catalog):
    response = api.post(URL, {"image": upload(color=(28, 52, 195)), "category": "tapis", "price_max": "1000"},
                        format="multipart")
    names = [r["product"]["name"] for r in response.json()["results"]]
    assert names == ["Tapis orange"]


@pytest.mark.django_db
def test_unpublished_products_never_returned(api, catalog):
    Product.objects.filter(name="Tagine bleu").update(status=Product.Status.ARCHIVED)
    response = api.post(URL, {"image": upload(color=(28, 52, 195))}, format="multipart")
    assert "Tagine bleu" not in [r["product"]["name"] for r in response.json()["results"]]


@pytest.mark.django_db
@pytest.mark.parametrize("payload,code,status", [
    # cahier EF-B04: undecodable file -> 422
    (SimpleUploadedFile("x.png", b"definitely not an image", content_type="image/png"), "INVALID_IMAGE", 422),
    # cahier EF-B03: real format not JPEG/PNG/WebP (a GIF renamed .png) -> 415
    (SimpleUploadedFile("x.gif", make_image_bytes((1, 2, 3), fmt="GIF"), content_type="image/png"),
     "UNSUPPORTED_FORMAT", 415),
])
def test_invalid_uploads_return_standard_errors(api, catalog, payload, code, status):
    response = api.post(URL, {"image": payload}, format="multipart")
    assert response.status_code == status
    assert response.json()["error"]["code"] == code


@pytest.mark.django_db
def test_too_large_upload(api, catalog, settings):
    settings.CBIR = {**settings.CBIR, "MAX_UPLOAD_MB": 0}  # cahier default is 5 MB
    response = api.post(URL, {"image": upload()}, format="multipart")
    assert response.status_code == 413
    assert response.json()["error"]["code"] == "IMAGE_TOO_LARGE"


@pytest.mark.django_db
def test_unindexed_model_returns_empty_catalog_reason(api, catalog):
    # cahier EF-B19: nothing indexed -> 200 with an empty list and a reason, not a server error
    response = api.post(URL, {"image": upload(), "model": "resnet50_v1"}, format="multipart")
    assert response.status_code == 200
    body = response.json()
    assert body["results"] == [] and body["reason"] == "empty_catalog"


@pytest.mark.django_db
def test_threshold_gives_no_relevant_result_reason(api, catalog, settings):
    settings.CBIR = {**settings.CBIR, "MIN_SIMILARITY": 0.9999}
    body = api.post(URL, {"image": upload(color=(240, 240, 20), shape="circle")}, format="multipart").json()
    assert body["results"] == [] and body["reason"] == "no_relevant_result"
    # Lens-like fallback: the closest products are still returned, flagged separately and best first
    scores = [row["visual_similarity"] for row in body["nearest"]]
    assert 0 < len(scores) <= 6 and scores == sorted(scores, reverse=True)
    settings.CBIR = {**settings.CBIR, "MIN_SIMILARITY": 0.0}
    found = api.post(URL, {"image": upload(color=(240, 240, 20), shape="circle")}, format="multipart").json()
    assert found["results"] and found["nearest"] == []  # nearest is only filled when there is no match


@pytest.mark.django_db
def test_text_only_and_combined_search(api, catalog):
    text = api.post(URL, {"q": "tapis"}, format="multipart").json()
    assert text["mode"] == "text" and {r["product"]["name"] for r in text["results"]} == {"Tapis rouge", "Tapis orange"}
    assert all(r["visual_similarity"] is None for r in text["results"])
    combined = api.post(URL, {"image": upload(color=(28, 52, 195)), "q": "tapis"}, format="multipart").json()
    assert combined["mode"] == "hybrid"
    assert {r["product"]["category"]["slug"] for r in combined["results"]} == {"tapis"}
    empty = api.post(URL, {}, format="multipart")
    assert empty.status_code == 400


@pytest.mark.django_db
def test_default_top_k_is_12(api, catalog):
    body = api.post(URL, {"image": upload()}, format="multipart").json()
    assert body["search"]["top_k"] == 12


@pytest.mark.django_db
def test_similar_products_endpoint_excludes_itself(api, catalog):
    product = catalog["Tagine bleu"]
    body = api.get(f"/api/v1/products/{product.pk}/similar/").json()
    names = [r["product"]["name"] for r in body["results"]]
    assert "Tagine bleu" not in names
    assert names[0] == "Assiette bleue"
