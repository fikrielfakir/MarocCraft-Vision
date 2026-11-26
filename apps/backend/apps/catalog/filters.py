import django_filters

from .models import Product


class ProductFilter(django_filters.FilterSet):
    category = django_filters.CharFilter(method="filter_category")
    price_min = django_filters.NumberFilter(field_name="price_mad", lookup_expr="gte")
    price_max = django_filters.NumberFilter(field_name="price_mad", lookup_expr="lte")
    region = django_filters.CharFilter(field_name="region", lookup_expr="iexact")
    artisan = django_filters.NumberFilter(field_name="artisan_id")
    ids = django_filters.CharFilter(method="filter_ids", help_text="Comma separated product ids")

    class Meta:
        model = Product
        fields = ["category", "price_min", "price_max", "region", "artisan", "ids"]

    def filter_ids(self, queryset, name, value):
        ids = [int(v) for v in value.split(",") if v.strip().isdigit()][:100]
        return queryset.filter(pk__in=ids)

    def filter_category(self, queryset, name, value):
        """Accept a category id or slug; several values separated by commas."""
        ids, slugs = [], []
        for item in value.split(","):
            item = item.strip()
            (ids if item.isdigit() else slugs).append(item)
        from django.db.models import Q

        return queryset.filter(Q(category_id__in=ids) | Q(category__slug__in=slugs))
