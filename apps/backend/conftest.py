import io
import shutil
from decimal import Decimal

import pytest
from django.conf import settings
from django.core.files.uploadedfile import SimpleUploadedFile
from PIL import Image
from rest_framework.test import APIClient

from apps.embeddings.services import VectorStore


def make_image_bytes(color, size=(96, 96), fmt="PNG", shape="square") -> bytes:
    """Synthetic product photo: a coloured object on a white background."""
    im = Image.new("RGB", size, (255, 255, 255))
    w, h = size
    box = (w // 5, h // 5, 4 * w // 5, 4 * h // 5)
    from PIL import ImageDraw

    draw = ImageDraw.Draw(im)
    if shape == "circle":
        draw.ellipse(box, fill=color)
    else:
        draw.rectangle(box, fill=color)
    buf = io.BytesIO()
    im.save(buf, fmt)
    return buf.getvalue()


def upload(name="photo.png", color=(30, 60, 200), **kw) -> SimpleUploadedFile:
    return SimpleUploadedFile(name, make_image_bytes(color, **kw), content_type="image/png")


@pytest.fixture(autouse=True)
def _isolated_media(settings, tmp_path):
    settings.MEDIA_ROOT = tmp_path / "media"
    VectorStore.invalidate()
    yield
    VectorStore.invalidate()
    shutil.rmtree(tmp_path / "media", ignore_errors=True)


@pytest.fixture
def api():
    return APIClient()


@pytest.fixture
def users(db):
    from apps.accounts.models import User

    return {
        "admin": User.objects.create_user("admin@test.local", "Pass-word-123", role=User.Role.ADMIN),
        "user": User.objects.create_user("user@test.local", "Pass-word-123"),
        "artisan": User.objects.create_user("artisan@test.local", "Pass-word-123", role=User.Role.ARTISAN),
        "researcher": User.objects.create_user("lab@test.local", "Pass-word-123", role=User.Role.RESEARCHER),
    }


@pytest.fixture
def catalog(db, users):
    """Two categories, four products with one indexed image each (colour-histogram model)."""
    from apps.artisans.models import Artisan
    from apps.catalog.models import Category, Product, ProductImage
    from apps.embeddings.services import index_images_batch

    pottery = Category.objects.create(name="Poterie", slug="poterie", icon="pottery")
    rugs = Category.objects.create(name="Tapis", slug="tapis", icon="rug")
    artisan = Artisan.objects.create(name="Mohamed El Fassi", craft="Poterie", city="Fès", owner=users["artisan"],
                                     is_featured=True)
    specs = [
        ("Tagine bleu", pottery, (25, 50, 190), "Fès", "320"),
        ("Assiette bleue", pottery, (40, 70, 210), "Fès", "280"),
        ("Tapis rouge", rugs, (190, 30, 30), "Marrakech", "1200"),
        ("Tapis orange", rugs, (220, 120, 30), "Marrakech", "900"),
    ]
    products = {}
    for name, category, color, region, price in specs:
        product = Product.objects.create(name=name, category=category, artisan=artisan, region=region,
                                         price_mad=Decimal(price), is_featured=True)
        image = ProductImage(product=product, is_primary=True)
        image.image.save(f"{product.slug}.png", SimpleUploadedFile("x.png", make_image_bytes(color)), save=True)
        products[name] = product
    index_images_batch(list(ProductImage.objects.all()), settings.CBIR["DEFAULT_MODEL"])
    return products
