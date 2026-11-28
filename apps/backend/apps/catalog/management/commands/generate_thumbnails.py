from django.core.management.base import BaseCommand

from apps.catalog.models import ProductImage


class Command(BaseCommand):
    help = "Create the 300 px thumbnails (cahier EF-B21) for images that do not have one yet."

    def add_arguments(self, parser):
        parser.add_argument("--force", action="store_true", help="Regenerate existing thumbnails")

    def handle(self, *args, **options):
        done = 0
        for image in ProductImage.objects.all():
            if image.thumbnail and not options["force"]:
                continue
            if image.thumbnail:
                image.thumbnail.delete(save=False)
            image.make_thumbnail()
            image.save(update_fields=["thumbnail"])
            done += 1
        self.stdout.write(self.style.SUCCESS(f"{done} thumbnail(s) generated."))
