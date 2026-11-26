from django.conf import settings
from django.db import models
from django.utils.text import slugify


class Artisan(models.Model):
    owner = models.OneToOneField(settings.AUTH_USER_MODEL, null=True, blank=True, on_delete=models.SET_NULL,
                                 related_name="artisan_profile")
    name = models.CharField(max_length=120)
    slug = models.SlugField(max_length=140, unique=True)
    craft = models.CharField("savoir-faire", max_length=120)
    city = models.CharField(max_length=80)
    biography = models.TextField(blank=True)
    years_experience = models.PositiveSmallIntegerField(default=0)
    photo = models.ImageField(upload_to="artisans/", blank=True)
    is_verified = models.BooleanField(default=False)
    rating = models.DecimalField(max_digits=2, decimal_places=1, default=0)
    reviews_count = models.PositiveIntegerField(default=0)
    contact_email = models.EmailField(blank=True)
    contact_phone = models.CharField(max_length=30, blank=True)
    is_featured = models.BooleanField(default=False)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ["-is_featured", "name"]
        indexes = [models.Index(fields=["city"])]

    def __str__(self) -> str:
        return self.name

    def save(self, *args, **kwargs):
        if not self.slug:
            self.slug = slugify(self.name)[:140]
        super().save(*args, **kwargs)

    @property
    def initials(self) -> str:
        return "".join(p[0] for p in self.name.split()[:2]).upper()
