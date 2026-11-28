"""Load the local demonstration catalog (development only).

    python manage.py seed_demo            # create data, then index with CBIR_INDEXED_MODELS
    python manage.py seed_demo --no-index # data only
    python manage.py seed_demo --reset    # wipe catalog first
"""
import json
import os
from decimal import Decimal
from pathlib import Path

from django.conf import settings
from django.core.files import File
from django.core.management.base import BaseCommand
from django.db import transaction

from apps.accounts.models import User
from apps.artisans.models import Artisan
from apps.catalog.models import Category, Product, ProductImage
from apps.embeddings import services as embedding_services

SEED_DIR = Path(settings.BASE_DIR) / "seed_data"


class Command(BaseCommand):
    help = "Create demo categories, artisans, products, images and users, then index the images."

    def add_arguments(self, parser):
        parser.add_argument("--reset", action="store_true")
        parser.add_argument("--no-index", action="store_true")

    def handle(self, *args, **options):
        data = json.loads((SEED_DIR / "catalog.json").read_text(encoding="utf-8"))
        if options["reset"]:
            for image in ProductImage.objects.all():
                image.image.delete(save=False)
            Product.objects.all().delete()
            Artisan.objects.all().delete()
            Category.objects.all().delete()

        with transaction.atomic():
            self._users()
            categories = self._categories(data["categories"])
            artisans = self._artisans(data["artisans"])
            created = self._products(data["products"], categories, artisans)
        self.stdout.write(self.style.SUCCESS(f"Catalog ready ({created} new products)."))

        if not options["no_index"]:
            images = list(ProductImage.objects.order_by("id"))
            for version in embedding_services.indexed_models():
                self.stdout.write(f"Indexing with {version}...")
                n = embedding_services.index_images_batch(images, version)
                self.stdout.write(self.style.SUCCESS(f"  {n} new embeddings"))

    def _users(self):
        accounts = [
            (os.environ.get("SEED_ADMIN_EMAIL"), os.environ.get("SEED_ADMIN_PASSWORD"), User.Role.ADMIN, "Administrateur"),
            (os.environ.get("SEED_USER_EMAIL"), os.environ.get("SEED_USER_PASSWORD"), User.Role.USER, "Salma Benani"),
        ]
        for email, password, role, name in accounts:
            if not email or not password or User.objects.filter(email=email).exists():
                continue
            if role == User.Role.ADMIN:
                User.objects.create_superuser(email, password, display_name=name)
            else:
                User.objects.create_user(email, password, role=role, display_name=name)
            self.stdout.write(f"Created {role} account {email} (password from .env)")

    def _categories(self, rows):
        out = {}
        for row in rows:
            out[row["slug"]], _ = Category.objects.update_or_create(
                slug=row["slug"], defaults={"name": row["name"], "icon": row["icon"], "position": row["position"]})
        return out

    def _artisans(self, rows):
        out = {}
        for row in rows:
            artisan, created = Artisan.objects.update_or_create(
                name=row["name"],
                defaults={k: row.get(k) for k in ("craft", "city", "biography", "years_experience", "is_verified")}
                | {"is_featured": row.get("is_featured", False), "rating": Decimal(row["rating"]),
                   "reviews_count": row["reviews_count"]},
            )
            if row.get("photo") and not artisan.photo:
                with open(SEED_DIR / "images" / row["photo"], "rb") as fh:
                    artisan.photo.save(row["photo"], File(fh), save=True)
            out[row["key"]] = artisan
        return out

    def _products(self, rows, categories, artisans):
        created_count = 0
        for row in rows:
            product, created = Product.objects.get_or_create(
                name=row["name"],
                defaults={
                    "category": categories[row["category"]], "artisan": artisans.get(row["artisan"]),
                    "price_mad": Decimal(row["price"]), "region": row["region"], "materials": row["materials"],
                    "description": row["description"], "tags": row["tags"], "is_featured": row["featured"],
                    "status": Product.Status.PUBLISHED, "stock": 3,
                    "subcategory": row.get("subcategory", ""), "brand": row.get("brand", ""),
                },
            )
            if not created:
                # Keep older databases in sync with fields added later (subcategory, brand).
                updates = {k: row.get(k, "") for k in ("subcategory", "brand") if getattr(product, k) != row.get(k, "")}
                if updates:
                    Product.objects.filter(pk=product.pk).update(**updates)
                continue
            created_count += 1
            for position, filename in enumerate(row["images"]):
                with open(SEED_DIR / "images" / filename, "rb") as fh:
                    image = ProductImage(product=product, is_primary=position == 0, position=position,
                                         source="MarocCraft Vision design kit (illustration)", license="Démo locale")
                    image.image.save(filename, File(fh), save=False)
                    image.checksum = image.compute_checksum()
                    image.save()
            cover = product.images.first()
            category = product.category
            if product.is_featured and cover and not category.cover:
                category.cover.name = cover.image.name  # reuse the stored file
                category.save(update_fields=["cover"])
        for category in Category.objects.filter(cover=""):
            first = ProductImage.objects.filter(product__category=category, is_primary=True).first()
            if first:
                category.cover.name = first.image.name
                category.save(update_fields=["cover"])
        return created_count
