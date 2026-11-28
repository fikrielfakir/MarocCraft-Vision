import pytest

from apps.catalog.models import Product


@pytest.mark.django_db
def test_health(api):
    body = api.get("/api/v1/health/").json()
    assert body["status"] == "ok"


@pytest.mark.django_db
def test_product_list_filters_and_search(api, catalog):
    assert api.get("/api/v1/products/").json()["count"] == 4
    assert api.get("/api/v1/products/?category=tapis").json()["count"] == 2
    assert api.get("/api/v1/products/?price_max=500").json()["count"] == 2
    assert api.get("/api/v1/products/?search=tagine").json()["results"][0]["name"] == "Tagine bleu"
    ordered = api.get("/api/v1/products/?ordering=-price_mad").json()["results"]
    assert ordered[0]["name"] == "Tapis rouge"


@pytest.mark.django_db
def test_archived_products_hidden(api, catalog):
    Product.objects.filter(name="Tapis rouge").update(status=Product.Status.ARCHIVED)
    assert api.get("/api/v1/products/").json()["count"] == 3
    assert api.get(f"/api/v1/products/{catalog['Tapis rouge'].pk}/").status_code == 404


@pytest.mark.django_db
def test_product_detail_has_images_and_artisan(api, catalog):
    body = api.get(f"/api/v1/products/{catalog['Tagine bleu'].pk}/").json()
    assert body["images"][0]["url"].startswith("http://testserver/media/products/")
    assert body["artisan"]["name"] == "Mohamed El Fassi"
    assert body["is_favorite"] is False


@pytest.mark.django_db
def test_home_categories_and_facets(api, catalog):
    home = api.get("/api/v1/home/").json()
    assert {c["slug"] for c in home["categories"]} == {"poterie", "tapis"}
    assert home["featured_artisan"]["creations_count"] == 4
    facets = api.get("/api/v1/products/facets/?category=poterie").json()
    assert facets["count"] == 2 and facets["regions"] == [{"region": "Fès", "count": 2}]


@pytest.mark.django_db
def test_artisans(api, catalog):
    artisans = api.get("/api/v1/artisans/").json()["results"]
    assert artisans[0]["creations_count"] == 4
    detail = api.get(f"/api/v1/artisans/{artisans[0]['id']}/").json()
    assert len(detail["products"]) == 4


@pytest.mark.django_db
def test_text_search(api, catalog):
    body = api.get("/api/v1/search/text/?q=tapis").json()
    assert body["count"] == 2


@pytest.mark.django_db
def test_random_is_balanced_across_categories(api, catalog):
    body = api.get("/api/v1/products/random/?n=4").json()
    assert body["count"] == 4 and body["categories"] == 2
    names = [p["name"] for p in body["results"]]
    assert len(set(names)) == 4


@pytest.mark.django_db
def test_thumbnails_generated_and_served(api, catalog):
    from apps.catalog.models import ProductImage

    image = ProductImage.objects.first()
    assert image.thumbnail and max(image.thumbnail.width, image.thumbnail.height) <= 300
    item = api.get("/api/v1/products/").json()["results"][0]
    assert "_300" in item["thumbnail_url"]


@pytest.mark.django_db
def test_brand_subcategory_and_stock_filters(api, catalog):
    from apps.catalog.models import Product

    Product.objects.filter(name="Tagine bleu").update(brand="Atelier El Fassi", subcategory="tagine", stock=0)
    assert api.get("/api/v1/products/?brand=atelier el fassi").json()["count"] == 1
    assert api.get("/api/v1/products/?subcategory=tagine").json()["count"] == 1
    assert api.get("/api/v1/products/?in_stock=true").json()["count"] == 3


@pytest.mark.django_db
def test_health_reports_index_size(api, catalog):
    cbir = api.get("/api/v1/health/").json()["cbir"]
    assert cbir["indexed_images"] == 4 and cbir["indexed_products"] == 4
