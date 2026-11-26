import hashlib
import uuid
from pathlib import Path

from django.db import models
from django.utils.text import slugify

REGIONS = [
    "Fès", "Marrakech", "Safi", "Essaouira", "Tétouan", "Tiznit", "Khénifra", "Meknès", "Rabat", "Chefchaouen",
]


class Category(models.Model):
    name = models.CharField(max_length=80, unique=True)
    slug = models.SlugField(max_length=90, unique=True)
    parent = models.ForeignKey("self", null=True, blank=True, on_delete=models.SET_NULL, related_name="children")
    icon = models.CharField(max_length=40, blank=True, help_text="Clé d'icône côté mobile (pottery, rug...)")
    cover = models.ImageField(upload_to="categories/", blank=True)
    position = models.PositiveSmallIntegerField(default=0)

    class Meta:
        ordering = ["position", "name"]
        verbose_name_plural = "categories"

    def __str__(self) -> str:
        return self.name

    def save(self, *args, **kwargs):
        if not self.slug:
            self.slug = slugify(self.name)
        super().save(*args, **kwargs)


class Product(models.Model):
    class Status(models.TextChoices):
        DRAFT = "draft", "Brouillon"
        PENDING = "pending", "En attente de validation"
        PUBLISHED = "published", "Publié"
        ARCHIVED = "archived", "Archivé"

    artisan = models.ForeignKey("artisans.Artisan", null=True, blank=True, on_delete=models.SET_NULL,
                                related_name="products")
    category = models.ForeignKey(Category, on_delete=models.PROTECT, related_name="products")
    name = models.CharField(max_length=160)
    slug = models.SlugField(max_length=180, unique=True)
    description = models.TextField(blank=True)
    price_mad = models.DecimalField(max_digits=10, decimal_places=2)
    stock = models.PositiveIntegerField(default=1)
    materials = models.CharField(max_length=160, blank=True)
    region = models.CharField(max_length=60, blank=True)
    tags = models.JSONField(default=list, blank=True)
    status = models.CharField(max_length=12, choices=Status.choices, default=Status.PUBLISHED)
    is_featured = models.BooleanField(default=False)
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        ordering = ["-created_at"]
        indexes = [
            models.Index(fields=["status", "category"]),
            models.Index(fields=["region"]),
            models.Index(fields=["price_mad"]),
        ]

    def __str__(self) -> str:
        return self.name

    def save(self, *args, **kwargs):
        if not self.slug:
            base = slugify(self.name)[:160] or "produit"
            slug, n = base, 2
            while Product.objects.filter(slug=slug).exclude(pk=self.pk).exists():
                slug, n = f"{base}-{n}", n + 1
            self.slug = slug
        super().save(*args, **kwargs)

    @property
    def primary_image(self):
        images = list(self.images.all())  # uses prefetch cache when available
        return next((im for im in images if im.is_primary), images[0] if images else None)


def product_image_path(instance, filename: str) -> str:
    # Never trust the client filename: unique key + normalised extension.
    ext = Path(filename).suffix.lower()
    if ext not in {".jpg", ".jpeg", ".png", ".webp"}:
        ext = ".jpg"
    return f"products/{uuid.uuid4().hex}{ext}"


class ProductImage(models.Model):
    class IndexStatus(models.TextChoices):
        PENDING = "pending", "En attente"
        INDEXED = "indexed", "Indexée"
        FAILED = "failed", "Échec"

    product = models.ForeignKey(Product, on_delete=models.CASCADE, related_name="images")
    image = models.ImageField(upload_to=product_image_path)
    checksum = models.CharField(max_length=64, blank=True, db_index=True)
    is_primary = models.BooleanField(default=False)
    position = models.PositiveSmallIntegerField(default=0)
    source = models.CharField(max_length=200, blank=True, help_text="Origine de l'image")
    license = models.CharField(max_length=120, blank=True)
    index_status = models.CharField(max_length=10, choices=IndexStatus.choices, default=IndexStatus.PENDING)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ["-is_primary", "position", "id"]

    def __str__(self) -> str:
        return f"Image {self.pk} — {self.product}"

    def compute_checksum(self) -> str:
        digest = hashlib.sha256()
        self.image.open("rb")
        for chunk in self.image.chunks():
            digest.update(chunk)
        self.image.seek(0)
        return digest.hexdigest()
