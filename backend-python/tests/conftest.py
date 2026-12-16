import time

import jwt
import pytest
from django.conf import settings
from rest_framework.test import APIClient


def make_token(**overrides) -> str:
    now = int(time.time())
    claims = {
        "iss": settings.SERVICE_JWT_ISSUER,
        "aud": settings.SERVICE_JWT_AUDIENCE,
        "iat": now,
        "exp": now + 60,
        "sub": "user-123",
        "role": "admin",
    }
    claims.update(overrides)
    claims = {k: v for k, v in claims.items() if v is not None}
    return jwt.encode(claims, overrides.pop("_secret", settings.SERVICE_JWT_SECRET), algorithm="HS256")


@pytest.fixture
def client() -> APIClient:
    """Client authenticated as the Express service."""
    c = APIClient()
    c.credentials(HTTP_AUTHORIZATION=f"Bearer {make_token()}")
    return c


@pytest.fixture
def anon_client() -> APIClient:
    return APIClient()
