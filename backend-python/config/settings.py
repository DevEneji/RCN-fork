"""Django settings for the church specialist service.

Deliberately minimal: no django.contrib.auth/admin/sessions. End-user identity lives in
Supabase Auth and is enforced by Express; this service only trusts signed service tokens.
That also means Django creates no auth/session tables in the shared database.
"""
import os
from pathlib import Path

import dj_database_url
from django.core.exceptions import ImproperlyConfigured

try:
    from dotenv import load_dotenv
except ImportError:  # pragma: no cover
    load_dotenv = None

BASE_DIR = Path(__file__).resolve().parent.parent
if load_dotenv:
    load_dotenv(BASE_DIR / ".env")


def env_bool(name: str, default: bool = False) -> bool:
    return os.environ.get(name, str(default)).strip().lower() in {"1", "true", "yes", "on"}


def env_list(name: str, default: str = "") -> list[str]:
    return [v.strip() for v in os.environ.get(name, default).split(",") if v.strip()]


DEBUG = env_bool("DJANGO_DEBUG", False)

SECRET_KEY = os.environ.get("DJANGO_SECRET_KEY", "")
if not SECRET_KEY:
    if DEBUG:
        SECRET_KEY = "dev-only-insecure-key"
    else:
        raise ImproperlyConfigured("DJANGO_SECRET_KEY must be set when DEBUG is false.")

ALLOWED_HOSTS = env_list("DJANGO_ALLOWED_HOSTS", "localhost,127.0.0.1")

INSTALLED_APPS = [
    "rest_framework",
    "drf_spectacular",
    "common",
    "jobs",
    "sermons",
    "reports",
    "analytics",
]

MIDDLEWARE = [
    "django.middleware.security.SecurityMiddleware",
    "django.middleware.common.CommonMiddleware",
]

# Needed only to render the Swagger UI page (drf-spectacular ships an HTML template).
TEMPLATES = [
    {
        "BACKEND": "django.template.backends.django.DjangoTemplates",
        "DIRS": [],
        "APP_DIRS": True,
        "OPTIONS": {"context_processors": ["django.template.context_processors.request"]},
    }
]

ROOT_URLCONF = "config.urls"
WSGI_APPLICATION = "config.wsgi.application"
APPEND_SLASH = False  # Endpoints are defined without trailing slashes (see API report §6).

DATABASES = {
    "default": dj_database_url.config(
        default=os.environ.get("DATABASE_URL"),
        conn_max_age=600,
    )
}

# Add the custom schema search_path so Django uses `specialist`
DATABASES["default"].setdefault("OPTIONS", {})["options"] = "-c search_path=specialist,public"

if DATABASES["default"]["ENGINE"].endswith("postgresql"):
    # Required when connecting through a transaction-mode pooler (e.g. Supabase).
    DATABASES["default"]["DISABLE_SERVER_SIDE_CURSORS"] = True

DEFAULT_AUTO_FIELD = "django.db.models.BigAutoField"
USE_TZ = True
TIME_ZONE = "UTC"

# ---- Service-to-service authentication (Express -> Django) -------------------------------
SERVICE_JWT_SECRET = os.environ.get("SERVICE_JWT_SECRET", "")
SERVICE_JWT_ISSUER = os.environ.get("SERVICE_JWT_ISSUER", "church-express")
SERVICE_JWT_AUDIENCE = os.environ.get("SERVICE_JWT_AUDIENCE", "church-django")
SERVICE_JWT_MAX_LIFETIME_SECONDS = 300  # reject tokens valid for longer than this
SERVICE_JWT_LEEWAY_SECONDS = 10         # tolerate small clock drift between hosts
if not DEBUG and not SERVICE_JWT_SECRET:
    raise ImproperlyConfigured("SERVICE_JWT_SECRET must be set when DEBUG is false.")

# ---- Django REST Framework ------------------------------------------------------------------
REST_FRAMEWORK = {
    "DEFAULT_AUTHENTICATION_CLASSES": ["common.auth.ServiceJWTAuthentication"],
    "DEFAULT_PERMISSION_CLASSES": ["common.auth.IsInternalService"],
    "DEFAULT_RENDERER_CLASSES": ["common.renderers.EnvelopeJSONRenderer"],
    "DEFAULT_PARSER_CLASSES": ["rest_framework.parsers.JSONParser"],
    "EXCEPTION_HANDLER": "common.exceptions.api_exception_handler",
    "DEFAULT_SCHEMA_CLASS": "drf_spectacular.openapi.AutoSchema",
    "UNAUTHENTICATED_USER": None,  # django.contrib.auth is not installed
    "UNAUTHENTICATED_TOKEN": None,
}

SPECTACULAR_SETTINGS = {
    "TITLE": "Church Web App - Specialist Service (Django)",
    "DESCRIPTION": (
        "Internal API called by the Express backend. All responses are wrapped in "
        "{success, message, data}; the schemas below describe the contents of `data`."
    ),
    "VERSION": "0.1.0",
    "SERVE_INCLUDE_SCHEMA": False,
    "POSTPROCESSING_HOOKS": ["common.schema.wrap_success_in_envelope"],
}
EXPOSE_API_DOCS = DEBUG or env_bool("EXPOSE_API_DOCS", False)

# ---- Attendance data source (see analytics/sources.py) ---------------------------------------
# Defaults to generated sample data until the team decides on the real source.
ATTENDANCE_SOURCE = os.environ.get("ATTENDANCE_SOURCE", "analytics.sources.DummyAttendanceSource")

# ---- Background jobs -------------------------------------------------------------------------
JOB_POLL_INTERVAL_SECONDS = 5

LOGGING = {
    "version": 1,
    "disable_existing_loggers": False,
    "handlers": {"console": {"class": "logging.StreamHandler"}},
    "root": {"handlers": ["console"], "level": "INFO"},
}
