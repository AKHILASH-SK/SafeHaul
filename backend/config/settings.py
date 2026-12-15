"""SafeHaul API settings.

Stateless JSON API: no database, no users, no sessions. Everything that differs
between your laptop and production comes from environment variables
(see ../.env.example).
"""

import os
from pathlib import Path

BASE_DIR = Path(__file__).resolve().parent.parent


def _load_dotenv(path: Path) -> None:
    """Tiny .env reader for local development (real env vars always win)."""
    if not path.is_file():
        return
    for line in path.read_text(encoding="utf-8").splitlines():
        line = line.strip()
        if line and not line.startswith("#") and "=" in line:
            key, _, value = line.partition("=")
            os.environ.setdefault(key.strip(), value.strip().strip("'\""))


_load_dotenv(BASE_DIR / ".env")


def env_list(name: str, default: str = "") -> list[str]:
    return [v.strip() for v in os.environ.get(name, default).split(",") if v.strip()]


DEBUG = os.environ.get("DJANGO_DEBUG", "0") == "1"

# Required in production (Render sets RENDER=true). Locally a placeholder is fine.
SECRET_KEY = os.environ.get("DJANGO_SECRET_KEY", "")
if not SECRET_KEY:
    if os.environ.get("RENDER"):
        raise RuntimeError("DJANGO_SECRET_KEY must be set in production")
    SECRET_KEY = "dev-only-not-a-secret"

ALLOWED_HOSTS = env_list("DJANGO_ALLOWED_HOSTS", "localhost,127.0.0.1,.onrender.com")

# Frontend origins allowed to call the API (comma separated).
CORS_ALLOWED_ORIGINS = env_list("CORS_ALLOWED_ORIGINS", "http://localhost:5190,http://127.0.0.1:5190")
CORS_ALLOW_METHODS = ["GET", "POST", "OPTIONS"]

INSTALLED_APPS = [
    "corsheaders",
    "rest_framework",
    "trips",
]

MIDDLEWARE = [
    "django.middleware.security.SecurityMiddleware",
    "django.middleware.gzip.GZipMiddleware",
    "corsheaders.middleware.CorsMiddleware",
    "django.middleware.common.CommonMiddleware",
]

ROOT_URLCONF = "config.urls"
WSGI_APPLICATION = "config.wsgi.application"

DATABASES = {}  # stateless: nothing is stored

REST_FRAMEWORK = {
    "DEFAULT_AUTHENTICATION_CLASSES": [],
    "DEFAULT_PERMISSION_CLASSES": [],
    "DEFAULT_RENDERER_CLASSES": ["rest_framework.renderers.JSONRenderer"],
    "DEFAULT_PARSER_CLASSES": ["rest_framework.parsers.JSONParser"],
    "DEFAULT_THROTTLE_CLASSES": ["rest_framework.throttling.AnonRateThrottle"],
    "DEFAULT_THROTTLE_RATES": {"anon": "60/min"},
    "UNAUTHENTICATED_USER": None,
}

LANGUAGE_CODE = "en-us"
TIME_ZONE = "UTC"
USE_TZ = True

# Third-party services
MAPBOX_TOKEN = os.environ.get("MAPBOX_TOKEN", "")

# Behind Render's proxy
SECURE_PROXY_SSL_HEADER = ("HTTP_X_FORWARDED_PROTO", "https")

# Saved trips: Firebase sign-in tokens are verified against this project, trips live in MongoDB.
# Both are optional; without them the /api/trips/ endpoints answer 503 and the rest still works.
FIREBASE_PROJECT_ID = os.environ.get("FIREBASE_PROJECT_ID", "")
MONGODB_URI = os.environ.get("MONGODB_URI", "")
MONGODB_DB = os.environ.get("MONGODB_DB", "safehaul")

# When true, trip and heatmap requests need a signed-in person with a verified email.
# Keeps the Mapbox and weather quotas for real users. Off by default so local work needs no Firebase.
REQUIRE_SIGN_IN = os.environ.get("REQUIRE_SIGN_IN", "").strip().lower() in ("1", "true", "yes")

TEST_RUNNER = "config.test_runner.IsolatedRunner"
