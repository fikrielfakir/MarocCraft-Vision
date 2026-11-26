from .base import *  # noqa: F401,F403
from .base import env_bool

DEBUG = env_bool("DJANGO_DEBUG", True)
CORS_ALLOW_ALL_ORIGINS = True  # Expo dev server / phone on the LAN
ALLOWED_HOSTS = ["*"]
