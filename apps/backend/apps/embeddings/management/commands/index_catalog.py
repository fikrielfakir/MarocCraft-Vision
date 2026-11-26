from django.core.management.base import BaseCommand

from apps.catalog.models import ProductImage
from apps.embeddings import services


class Command(BaseCommand):
    help = "Compute (missing) embeddings for every catalog image, in batches."

    def add_arguments(self, parser):
        parser.add_argument("--models", nargs="*", help="Model versions (default: CBIR_INDEXED_MODELS)")
        parser.add_argument("--force", action="store_true", help="Recompute existing embeddings")

    def handle(self, *args, **options):
        versions = options["models"] or services.indexed_models()
        images = list(ProductImage.objects.select_related("product").order_by("id"))
        for version in versions:
            self.stdout.write(f"Indexing {len(images)} images with {version}...")
            count = services.index_images_batch(images, version, force=options["force"])
            self.stdout.write(self.style.SUCCESS(f"  {count} embeddings written for {version}"))
