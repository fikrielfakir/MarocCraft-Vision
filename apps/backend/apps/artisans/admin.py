from django.contrib import admin

from .models import Artisan


@admin.register(Artisan)
class ArtisanAdmin(admin.ModelAdmin):
    list_display = ["name", "craft", "city", "is_verified", "rating"]
    search_fields = ["name", "city"]
