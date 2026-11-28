import django_filters

from .models import Product


class ProductFilter(django_filters.FilterSet):
    category = django_filters.CharFilter(method="filter_category")
    price_min = django_filters.NumberFilter(field_name="price_mad", lookup_expr="gte")
    price_max = django_filters.NumberFilter(field_name="price_mad", lookup_expr="lte")
    region = django_filters.CharFilter(field_name="region", lookup_expr="iexact")
    artisan = django_filters.NumberFilter(field_name="artisan_id")
    ids = django_filters.CharFilter(method="filter_ids", help_text="Comma separated product ids")
    subcategory = django_filters.CharFilter(field_name="subcategory", lookup_expr="iexact")
    brand = django_filters.CharFilter(field_name="brand", lookup_expr="iexact")
    in_stock = django_filters.BooleanFilter(method="filter_in_stock")

    class Meta:
        model = Product
        fields = ["category", "subcategory", "brand", "price_min", "price_max", "region", "artisan", "in_stock", "ids"]

    def filter_in_stock(self, queryset, name, value):
        return queryset.filter(stock__gt=0) if value else queryset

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
