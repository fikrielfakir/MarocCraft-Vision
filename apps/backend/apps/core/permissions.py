"""Role-based permissions, always enforced server-side."""
from rest_framework.permissions import BasePermission


def role_of(user) -> str:
    if not user or not user.is_authenticated:
        return "guest"
    if user.is_superuser:
        return "admin"
    return getattr(user, "role", "user")


class IsAdminRole(BasePermission):
    message = "Accès réservé aux administrateurs."

    def has_permission(self, request, view):
        return role_of(request.user) == "admin"


class IsCatalogManager(BasePermission):
    """Administrators manage every product; artisans only their own."""

    message = "Accès réservé aux administrateurs et artisans."

    def has_permission(self, request, view):
        return role_of(request.user) in {"admin", "artisan"}

    def has_object_permission(self, request, view, obj):
        if role_of(request.user) == "admin":
            return True
        product = getattr(obj, "product", obj)
        return product.artisan is not None and product.artisan.owner_id == request.user.id


class IsResearcherOrAdmin(BasePermission):
    message = "Accès réservé aux chercheurs et administrateurs."

    def has_permission(self, request, view):
        return role_of(request.user) in {"admin", "researcher"}
