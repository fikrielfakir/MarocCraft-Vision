from .base import *  # noqa: F401,F403
from .base import BASE_DIR

DEBUG = False
DATABASES = {"default": {"ENGINE": "django.db.backends.sqlite3", "NAME": ":memory:"}}
MEDIA_ROOT = BASE_DIR / ".test-media"
PASSWORD_HASHERS = ["django.contrib.auth.hashers.MD5PasswordHasher"]
CELERY_TASK_ALWAYS_EAGER = True
CELERY_BROKER_URL = "memory://"
CELERY_RESULT_BACKEND = None
# Tests use the lightweight NumPy colour-histogram extractor so they never
# download CNN weights. CNN extractors have their own opt-in tests.
CBIR = {**CBIR, "DEFAULT_MODEL": "color_hist_v1", "INDEXED_MODELS": ["color_hist_v1"],  # noqa: F405
        "SEARCH_BACKEND": "numpy", "MIN_SIMILARITY": 0.0,
        "MIN_SIMILARITY_BY_MODEL": {}}
REST_FRAMEWORK = {**REST_FRAMEWORK, "DEFAULT_THROTTLE_RATES": {"visual_search": "1000/min", "auth": "1000/min"}}  # noqa: F405
