"""Base Django settings for MarocCraft Vision.

Configuration comes from environment variables (optionally loaded from
``apps/backend/.env``). See ``.env.example`` for the documented variables.
"""
from __future__ import annotations

import os
from datetime import timedelta
from pathlib import Path
from urllib.parse import urlparse

BASE_DIR = Path(__file__).resolve().parent.parent.parent
REPO_ROOT = BASE_DIR.parent.parent


def _load_dotenv(path: Path) -> None:
    """Minimal .env loader (KEY=VALUE lines) so no extra dependency is needed."""
    if not path.exists():
        return
    for raw in path.read_text(encoding="utf-8").splitlines():
        line = raw.strip()
        if not line or line.startswith("#") or "=" not in line:
            continue
        key, value = line.split("=", 1)
        os.environ.setdefault(key.strip(), value.strip().strip('"').strip("'"))


_load_dotenv(BASE_DIR / ".env")


def env(key: str, default: str | None = None) -> str | None:
    return os.environ.get(key, default)


def env_bool(key: str, default: bool = False) -> bool:
    value = os.environ.get(key)
    if value is None:
        return default
    return value.strip().lower() in {"1", "true", "yes", "on"}


def env_list(key: str, default: str = "") -> list[str]:
    return [item.strip() for item in env(key, default).split(",") if item.strip()]


SECRET_KEY = env("DJANGO_SECRET_KEY", "dev-insecure-change-me-7f3a9c2e81d4b6")
DEBUG = env_bool("DJANGO_DEBUG", False)
ALLOWED_HOSTS = env_list("DJANGO_ALLOWED_HOSTS", "localhost,127.0.0.1,0.0.0.0")

INSTALLED_APPS = [
    "django.contrib.admin",
    "django.contrib.auth",
    "django.contrib.contenttypes",
    "django.contrib.sessions",
    "django.contrib.messages",
    "django.contrib.staticfiles",
    # third party
    "rest_framework",
    "rest_framework_simplejwt",
    "rest_framework_simplejwt.token_blacklist",
    "corsheaders",
    "django_filters",
    # domain apps
    "apps.core",
    "apps.accounts",
    "apps.artisans",
    "apps.catalog",
    "apps.favorites",
    "apps.embeddings",
    "apps.search",
    "apps.evaluation",
    "apps.administration",
]

MIDDLEWARE = [
    "corsheaders.middleware.CorsMiddleware",
    "django.middleware.security.SecurityMiddleware",
    "django.contrib.sessions.middleware.SessionMiddleware",
    "django.middleware.common.CommonMiddleware",
    "django.middleware.csrf.CsrfViewMiddleware",
    "django.contrib.auth.middleware.AuthenticationMiddleware",
    "django.contrib.messages.middleware.MessageMiddleware",
    "django.middleware.clickjacking.XFrameOptionsMiddleware",
]

ROOT_URLCONF = "config.urls"

TEMPLATES = [
    {
        "BACKEND": "django.template.backends.django.DjangoTemplates",
        "DIRS": [],
        "APP_DIRS": True,
        "OPTIONS": {
            "context_processors": [
                "django.template.context_processors.request",
                "django.contrib.auth.context_processors.auth",
                "django.contrib.messages.context_processors.messages",
            ],
        },
    },
]

WSGI_APPLICATION = "config.wsgi.application"
ASGI_APPLICATION = "config.asgi.application"


def _database_from_url(url: str | None) -> dict:
    if not url or url.startswith("sqlite"):
        name = BASE_DIR / "db.sqlite3"
        if url and url.startswith("sqlite:///") and len(url) > len("sqlite:///"):
            name = url[len("sqlite:///"):]
        return {"ENGINE": "django.db.backends.sqlite3", "NAME": name}
    parsed = urlparse(url)
    return {
        "ENGINE": "django.db.backends.postgresql",
        "NAME": parsed.path.lstrip("/"),
        "USER": parsed.username or "",
        "PASSWORD": parsed.password or "",
        "HOST": parsed.hostname or "localhost",
        "PORT": str(parsed.port or 5432),
        "CONN_MAX_AGE": 60,
    }


DATABASES = {"default": _database_from_url(env("DATABASE_URL"))}

AUTH_USER_MODEL = "accounts.User"
DEFAULT_AUTO_FIELD = "django.db.models.BigAutoField"

AUTH_PASSWORD_VALIDATORS = [
    {"NAME": "django.contrib.auth.password_validation.UserAttributeSimilarityValidator"},
    {"NAME": "django.contrib.auth.password_validation.MinimumLengthValidator", "OPTIONS": {"min_length": 8}},
    {"NAME": "django.contrib.auth.password_validation.CommonPasswordValidator"},
    {"NAME": "django.contrib.auth.password_validation.NumericPasswordValidator"},
]

LANGUAGE_CODE = "fr"
TIME_ZONE = "Africa/Casablanca"
USE_I18N = True
USE_TZ = True

STATIC_URL = "static/"
STATIC_ROOT = BASE_DIR / "staticfiles"
MEDIA_URL = "/media/"
MEDIA_ROOT = Path(env("MEDIA_ROOT", str(BASE_DIR / "media")))

# ---------------------------------------------------------------------------
# REST framework / auth
# ---------------------------------------------------------------------------
REST_FRAMEWORK = {
    "DEFAULT_AUTHENTICATION_CLASSES": [
        "rest_framework_simplejwt.authentication.JWTAuthentication",
    ],
    "DEFAULT_PERMISSION_CLASSES": ["rest_framework.permissions.AllowAny"],
    "DEFAULT_FILTER_BACKENDS": [
        "django_filters.rest_framework.DjangoFilterBackend",
        "rest_framework.filters.SearchFilter",
        "rest_framework.filters.OrderingFilter",
    ],
    "DEFAULT_PAGINATION_CLASS": "apps.core.pagination.StandardPagination",
    "PAGE_SIZE": 20,
    "EXCEPTION_HANDLER": "apps.core.errors.api_exception_handler",
    "DEFAULT_THROTTLE_CLASSES": [],
    "DEFAULT_THROTTLE_RATES": {
        "visual_search": env("THROTTLE_VISUAL_SEARCH", "30/min"),
        "auth": env("THROTTLE_AUTH", "20/min"),
    },
}

SIMPLE_JWT = {
    "ACCESS_TOKEN_LIFETIME": timedelta(minutes=int(env("JWT_ACCESS_MINUTES", "30"))),
    "REFRESH_TOKEN_LIFETIME": timedelta(days=int(env("JWT_REFRESH_DAYS", "14"))),
    "ROTATE_REFRESH_TOKENS": True,
    "BLACKLIST_AFTER_ROTATION": True,
    "AUTH_HEADER_TYPES": ("Bearer",),
}

CORS_ALLOWED_ORIGINS = env_list(
    "CORS_ALLOWED_ORIGINS",
    "http://localhost:8081,http://127.0.0.1:8081,http://localhost:19006",
)

# ---------------------------------------------------------------------------
# Celery (Redis broker). Without REDIS_URL tasks run eagerly in-process so the
# project works on a laptop without extra services.
# ---------------------------------------------------------------------------
REDIS_URL = env("REDIS_URL")
CELERY_BROKER_URL = REDIS_URL or "memory://"
CELERY_RESULT_BACKEND = REDIS_URL or None
CELERY_TASK_ALWAYS_EAGER = env_bool("CELERY_TASK_ALWAYS_EAGER", default=not bool(REDIS_URL))
CELERY_TASK_EAGER_PROPAGATES = False
CELERY_TASK_ACKS_LATE = True
CELERY_TIMEZONE = TIME_ZONE

# ---------------------------------------------------------------------------
# AI / CBIR engine
# ---------------------------------------------------------------------------
CBIR = {
    # Model used by public visual search when the client does not choose one.
    "DEFAULT_MODEL": env("CBIR_DEFAULT_MODEL", "mobilenet_v2_v1"),
    # Models indexed automatically when a catalog image is created/changed.
    "INDEXED_MODELS": env_list("CBIR_INDEXED_MODELS", "mobilenet_v2_v1,resnet50_v1,color_hist_v1"),
    # "numpy" (exact cosine, works everywhere), "pgvector" (PostgreSQL only) or "faiss".
    "SEARCH_BACKEND": env("CBIR_SEARCH_BACKEND", "numpy"),
    # Where FAISS indexes are persisted (one .faiss file per model version).
    "INDEX_DIR": env("CBIR_INDEX_DIR", str(BASE_DIR / "var" / "indexes")),
    # Load the default model + index when the server starts (set in production / gunicorn --preload).
    "WARMUP": env_bool("CBIR_WARMUP", False),
    "MAX_UPLOAD_MB": int(env("CBIR_MAX_UPLOAD_MB", "5")),             # cahier EF-B02
    "MAX_IMAGE_PIXELS": int(env("CBIR_MAX_IMAGE_PIXELS", str(25_000_000))),  # cahier EF-B04
    "DEFAULT_TOP_K": int(env("CBIR_DEFAULT_TOP_K", "12")),            # cahier EF-B13
    # Results whose cosine similarity is below this value are not returned (cahier EF-B14 starts at 0.5).
    "MIN_SIMILARITY": float(env("CBIR_MIN_SIMILARITY", "0.5")),
    # Score scales differ per embedding space: SigLIP/CLIP give ~0.6-0.8 to unrelated products where CNNs give
    # ~0.45-0.55 (ai-research/reports/evaluation_v1.md). Provisional values, to tune on the out-of-catalog queries.
    # Override with JSON, e.g. CBIR_MIN_SIMILARITY_BY_MODEL='{"siglip_vit_b16_v1": 0.85}'.
    "MIN_SIMILARITY_BY_MODEL": {
        "siglip_vit_b16_v1": 0.85, "clip_vit_b32_v1": 0.75, "dinov2_vit_b14_v1": 0.5,
        **__import__("json").loads(env("CBIR_MIN_SIMILARITY_BY_MODEL", "{}")),
    },
    "THUMBNAIL_SIZE": int(env("CBIR_THUMBNAIL_SIZE", "300")),         # cahier EF-B21
}

LOGGING = {
    "version": 1,
    "disable_existing_loggers": False,
    "formatters": {"simple": {"format": "%(asctime)s %(levelname)s %(name)s: %(message)s"}},
    "handlers": {"console": {"class": "logging.StreamHandler", "formatter": "simple"}},
    "root": {"handlers": ["console"], "level": env("LOG_LEVEL", "INFO")},
    "loggers": {"django.db.backends": {"level": "WARNING"}},
}
