from .base import *  # noqa: F401,F403
from .base import SECRET_KEY

DEBUG = False
if SECRET_KEY.startswith("dev-"):
    raise RuntimeError("Set DJANGO_SECRET_KEY in production.")
SECURE_PROXY_SSL_HEADER = ("HTTP_X_FORWARDED_PROTO", "https")
SESSION_COOKIE_SECURE = True
CSRF_COOKIE_SECURE = True
SECURE_CONTENT_TYPE_NOSNIFF = True
