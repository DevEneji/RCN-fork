import time

import jwt
import pytest
from django.conf import settings

from tests.conftest import make_token

pytestmark = pytest.mark.django_db
URL = "/internal/v1/sermons/transcripts/search?q=grace"


def test_health_is_public_and_enveloped(anon_client):
    r = anon_client.get("/health")
    assert r.status_code == 200
    assert r.json() == {"success": True, "message": "Request completed successfully", "data": {"status": "ok"}}


def test_missing_token_is_401_envelope(anon_client):
    r = anon_client.get(URL)
    assert r.status_code == 401
    body = r.json()
    assert body["success"] is False and body["error"]["code"] == "UNAUTHENTICATED"


@pytest.mark.parametrize(
    "overrides",
    [
        {"aud": "someone-else"},
        {"iss": "attacker"},
        {"exp": int(time.time()) - 3600, "iat": int(time.time()) - 3700},  # expired
        {"exp": int(time.time()) + 86400},  # lifetime far above the 5-minute cap
    ],
)
def test_bad_tokens_rejected(anon_client, overrides):
    anon_client.credentials(HTTP_AUTHORIZATION=f"Bearer {make_token(**overrides)}")
    assert anon_client.get(URL).status_code == 401


def test_wrong_secret_rejected(anon_client):
    now = int(time.time())
    forged = jwt.encode(
        {"iss": settings.SERVICE_JWT_ISSUER, "aud": settings.SERVICE_JWT_AUDIENCE, "iat": now, "exp": now + 60},
        "not-the-real-secret-but-long-enough-32-bytes!!",
        algorithm="HS256",
    )
    anon_client.credentials(HTTP_AUTHORIZATION=f"Bearer {forged}")
    assert anon_client.get(URL).status_code == 401


def test_alg_none_rejected(anon_client):
    now = int(time.time())
    unsigned = jwt.encode(
        {"iss": settings.SERVICE_JWT_ISSUER, "aud": settings.SERVICE_JWT_AUDIENCE, "iat": now, "exp": now + 60},
        None,
        algorithm="none",
    )
    anon_client.credentials(HTTP_AUTHORIZATION=f"Bearer {unsigned}")
    assert anon_client.get(URL).status_code == 401


def test_valid_token_ok(client):
    r = client.get(URL)
    assert r.status_code == 200
    assert r.json()["success"] is True


def test_unknown_route_is_json_404(client):
    r = client.get("/internal/v1/nope")
    assert r.status_code == 404


def test_api_docs_page_renders(anon_client):
    """Swagger UI needs the TEMPLATES setting; this caught a real 500 once."""
    r = anon_client.get("/internal/v1/docs")
    assert r.status_code == 200
    assert b"swagger" in r.content.lower()
    assert anon_client.get("/internal/v1/schema").status_code == 200
