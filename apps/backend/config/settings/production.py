"""Production settings (Docker / any host). Every secret comes from the environment — see .env.prod.example."""
from .base import *  # noqa: F401,F403
from .base import MIDDLEWARE, SECRET_KEY, env, env_bool, env_list

DEBUG = False

if SECRET_KEY.startswith("dev-") or len(SECRET_KEY) < 50:
    raise RuntimeError("Set DJANGO_SECRET_KEY (50+ random characters) in production.")
if not env("DJANGO_ALLOWED_HOSTS"):
    raise RuntimeError("Set DJANGO_ALLOWED_HOSTS (your API domain) in production.")

ALLOWED_HOSTS = env_list("DJANGO_ALLOWED_HOSTS")
CSRF_TRUSTED_ORIGINS = env_list("DJANGO_CSRF_TRUSTED_ORIGINS", "")
# The mobile app is not a browser: CORS only matters for the Expo web build / admin tools.
CORS_ALLOWED_ORIGINS = env_list("CORS_ALLOWED_ORIGINS", "")

# Static files (Django admin, DRF browsable API) served by WhiteNoise from the app container.
MIDDLEWARE = [MIDDLEWARE[0], MIDDLEWARE[1], "whitenoise.middleware.WhiteNoiseMiddleware", *MIDDLEWARE[2:]]
STORAGES = {
    "default": {"BACKEND": "django.core.files.storage.FileSystemStorage"},
    "staticfiles": {"BACKEND": "whitenoise.storage.CompressedManifestStaticFilesStorage"},
}

# Media (product photos, thumbnails) are served by the reverse proxy (Caddy) from the shared volume.
# On a host without a proxy (Render, Railway…) set SERVE_MEDIA=true to let Django serve /media/.
SERVE_MEDIA = env_bool("SERVE_MEDIA", False)

# HTTPS behind a TLS-terminating proxy (Caddy, Render, Fly…). `manage.py check --deploy` is clean.
SECURE_PROXY_SSL_HEADER = ("HTTP_X_FORWARDED_PROTO", "https")
SECURE_SSL_REDIRECT = env_bool("SECURE_SSL_REDIRECT", True)
SECURE_REDIRECT_EXEMPT = [r"^api/v1/health/$"]  # container health checks run over plain HTTP
SECURE_HSTS_SECONDS = int(env("SECURE_HSTS_SECONDS", str(60 * 60 * 24 * 30)))
SECURE_HSTS_INCLUDE_SUBDOMAINS = env_bool("SECURE_HSTS_INCLUDE_SUBDOMAINS", False)
SECURE_HSTS_PRELOAD = False
# Subdomain HSTS and preload-list submission affect the whole parent domain and are hard to undo:
# opt-in only (SECURE_HSTS_INCLUDE_SUBDOMAINS=true), so their reminders are silenced here on purpose.
SILENCED_SYSTEM_CHECKS = ["security.W021"] + ([] if SECURE_HSTS_INCLUDE_SUBDOMAINS else ["security.W005"])
SESSION_COOKIE_SECURE = True
CSRF_COOKIE_SECURE = True
SECURE_CONTENT_TYPE_NOSNIFF = True
SECURE_REFERRER_POLICY = "same-origin"
X_FRAME_OPTIONS = "DENY"

LOGGING["root"]["level"] = env("LOG_LEVEL", "INFO")  # noqa: F405
