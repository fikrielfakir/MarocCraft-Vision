from django.conf import settings
from django.conf.urls.static import static
from django.contrib import admin
from django.urls import include, path
from rest_framework.routers import DefaultRouter

from apps.accounts import views as account_views
from apps.administration import views as admin_views
from apps.artisans.views import ArtisanViewSet
from apps.catalog import views as catalog_views
from apps.core.views import health
from apps.favorites import views as favorite_views
from apps.search import views as search_views

router = DefaultRouter()
router.register("categories", catalog_views.CategoryViewSet, basename="category")
router.register("products", catalog_views.ProductViewSet, basename="product")
router.register("artisans", ArtisanViewSet, basename="artisan")
router.register("admin/products", admin_views.AdminProductViewSet, basename="admin-product")
router.register("admin/indexing-jobs", admin_views.IndexingJobViewSet, basename="admin-indexing-job")
router.register("admin/evaluation-runs", admin_views.EvaluationRunViewSet, basename="admin-evaluation-run")

api_v1 = [
    path("health/", health, name="health"),
    path("home/", catalog_views.home, name="home"),
    # search
    path("search/visual/", search_views.VisualSearchView.as_view(), name="search-visual"),
    path("search/hybrid/", search_views.VisualSearchView.as_view(), name="search-hybrid"),
    path("search/text/", search_views.text_search, name="search-text"),
    path("search/models/", search_views.available_models, name="search-models"),
    # auth & users
    path("auth/register/", account_views.RegisterView.as_view(), name="auth-register"),
    path("auth/login/", account_views.LoginView.as_view(), name="auth-login"),
    path("auth/refresh/", account_views.RefreshView.as_view(), name="auth-refresh"),
    path("auth/logout/", account_views.LogoutView.as_view(), name="auth-logout"),
    path("users/me/", account_views.MeView.as_view(), name="users-me"),
    path("favorites/", favorite_views.FavoriteListView.as_view(), name="favorites"),
    path("favorites/<int:product_id>/", favorite_views.FavoriteDetailView.as_view(), name="favorite-detail"),
    # administration
    path("admin/dashboard/", admin_views.dashboard, name="admin-dashboard"),
    path("admin/analytics/", admin_views.analytics, name="admin-analytics"),
    path("admin/form-options/", admin_views.form_options, name="admin-form-options"),
    path("", include(router.urls)),
]

urlpatterns = [
    path("django-admin/", admin.site.urls),
    path("api/v1/", include(api_v1)),
]

if settings.DEBUG:
    urlpatterns += static(settings.MEDIA_URL, document_root=settings.MEDIA_ROOT)
elif getattr(settings, "SERVE_MEDIA", False):
    # Hosts without a reverse proxy (Render, Railway…): let Django serve uploaded media.
    from django.urls import re_path
    from django.views.static import serve

    urlpatterns += [re_path(r"^media/(?P<path>.*)$", serve, {"document_root": settings.MEDIA_ROOT})]
