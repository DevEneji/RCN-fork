import os

# Must be set before config.settings is imported.
os.environ["DJANGO_DEBUG"] = "false"
os.environ["DJANGO_SECRET_KEY"] = "test-secret-key"
os.environ["SERVICE_JWT_SECRET"] = "test-service-secret-at-least-32-bytes-long"
os.environ.setdefault("TEST_DATABASE_URL", "sqlite://:memory:")
os.environ["DATABASE_URL"] = os.environ["TEST_DATABASE_URL"]

from .settings import *  # noqa: E402,F401,F403

DATABASES = {
    "default": {
        "ENGINE": "django.db.backends.sqlite3",
        "NAME": ":memory:",
    }
}

EXPOSE_API_DOCS = True
