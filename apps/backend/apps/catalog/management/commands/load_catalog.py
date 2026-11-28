"""Import a catalog from CSV (cahier deliverable "catalog.csv + load_catalog").

    python manage.py load_catalog data/catalog.csv --images data/images [--index] [--dry-run]

CSV columns (UTF-8, header row, ';'-separated lists):

    sku, name, category, subcategory, brand, artisan, region, price_mad, stock, materials, description,
    images, image_source, image_license, image_author

* ``category``  — slug of an existing category (created if missing, with the slug as name).
* ``artisan``   — artisan name (created if missing) or empty.
* ``images``    — file names relative to --images, separated by ';' (first = primary).
* ``image_*``   — provenance stored on every image (required for the report's SOURCES.md).

Idempotent: rows are matched on ``sku`` (stored in the product slug), images on their SHA-256 checksum.
"""
import csv
from decimal import Decimal, InvalidOperation
from pathlib import Path

from django.core.files import File
from django.core.management.base import BaseCommand, CommandError
from django.db import transaction
from django.utils.text import slugify

from apps.artisans.models import Artisan
from apps.catalog.models import Category, Product, ProductImage

REQUIRED = ["sku", "name", "category", "price_mad", "images"]


class Command(BaseCommand):
    help = "Create/update products and images from a CSV file."

    def add_arguments(self, parser):
        parser.add_argument("csv_path")
        parser.add_argument("--images", required=True, help="Folder containing the image files")
        parser.add_argument("--index", action="store_true", help="Compute embeddings afterwards (CBIR_INDEXED_MODELS)")
        parser.add_argument("--dry-run", action="store_true")

    def handle(self, *args, **opts):
        csv_path, image_dir = Path(opts["csv_path"]), Path(opts["images"])
        if not csv_path.exists():
            raise CommandError(f"{csv_path} not found")
        with csv_path.open(encoding="utf-8-sig", newline="") as fh:
            rows = list(csv.DictReader(fh))
        missing = [c for c in REQUIRED if rows and c not in rows[0]]
        if missing:
            raise CommandError(f"Missing column(s): {', '.join(missing)}")

        errors, created, updated, images_added = [], 0, 0, 0
        for line, row in enumerate(rows, start=2):
            try:
                price = Decimal(row["price_mad"])
            except InvalidOperation:
                errors.append(f"line {line}: invalid price {row['price_mad']!r}")
                continue
            files = [image_dir / f.strip() for f in row["images"].split(";") if f.strip()]
            absent = [str(f) for f in files if not f.exists()]
            if not files or absent:
                errors.append(f"line {line}: missing image(s) {absent or '(none listed)'}")
                continue
            if opts["dry_run"]:
                continue
            with transaction.atomic():
                category, _ = Category.objects.get_or_create(
                    slug=slugify(row["category"]), defaults={"name": row["category"].strip().capitalize()})
                artisan = None
                if row.get("artisan", "").strip():
                    artisan, _ = Artisan.objects.get_or_create(
                        name=row["artisan"].strip(), defaults={"craft": category.name, "city": row.get("region", "")})
                slug = slugify(f"{row['name']}-{row['sku']}")[:180]
                product, was_created = Product.objects.update_or_create(slug=slug, defaults={
                    "name": row["name"].strip(), "category": category, "artisan": artisan,
                    "subcategory": row.get("subcategory", "").strip().lower(), "brand": row.get("brand", "").strip(),
                    "region": row.get("region", "").strip(), "price_mad": price,
                    "stock": int(row.get("stock") or 0), "materials": row.get("materials", "").strip(),
                    "description": row.get("description", "").strip(), "status": Product.Status.PUBLISHED,
                })
                created += was_created
                updated += not was_created
                for position, path in enumerate(files):
                    image = ProductImage(product=product, position=position, is_primary=position == 0,
                                         source=f"{row.get('image_source', '')} — {row.get('image_author', '')}".strip(" —")[:200],
                                         license=row.get("image_license", "")[:120])
                    with path.open("rb") as fh:
                        image.image.save(path.name, File(fh), save=False)
                    image.checksum = image.compute_checksum()
                    if ProductImage.objects.filter(product=product, checksum=image.checksum).exists():
                        image.image.delete(save=False)
                        continue
                    image.save()
                    images_added += 1

        for message in errors:
            self.stderr.write(self.style.WARNING(message))
        verb = "Checked" if opts["dry_run"] else "Imported"
        self.stdout.write(self.style.SUCCESS(
            f"{verb} {len(rows) - len(errors)}/{len(rows)} rows — {created} created, {updated} updated, "
            f"{images_added} image(s) added, {len(errors)} error(s)."))

        if opts["index"] and not opts["dry_run"]:
            from apps.embeddings import services
            images = list(ProductImage.objects.order_by("id"))
            for version in services.indexed_models():
                n = services.index_images_batch(images, version)
                self.stdout.write(f"  {version}: {n} new embedding(s)")
