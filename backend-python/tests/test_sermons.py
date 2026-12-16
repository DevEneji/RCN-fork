import pytest

from sermons.parsing import CaptionParseError, parse_captions

pytestmark = pytest.mark.django_db
PUT = "/internal/v1/sermons/{}/transcript"

SRT = """1
00:00:01,000 --> 00:00:04,500
Grace is not earned.

2
00:00:04,500 --> 00:00:09,000
It is <i>freely</i> given.
"""

VTT = """WEBVTT

NOTE a comment

00:01.000 --> 00:03.250 align:start position:0%
Faith comes by hearing.

00:03.250 --> 00:05.000
Faith comes by hearing.

01:00:00.000 --> 01:00:02.000
Amen.
"""


def test_parse_srt():
    segs = parse_captions(SRT)
    assert segs == [
        {"start": 1.0, "end": 4.5, "text": "Grace is not earned."},
        {"start": 4.5, "end": 9.0, "text": "It is freely given."},
    ]


def test_parse_vtt_skips_header_notes_settings_and_duplicates():
    segs = parse_captions(VTT)
    assert [s["text"] for s in segs] == ["Faith comes by hearing.", "Amen."]
    assert segs[0]["end"] == 3.25 and segs[1]["start"] == 3600.0


def test_parse_garbage_raises():
    with pytest.raises(CaptionParseError):
        parse_captions("just some words, no cues")


def test_import_text_then_get(client):
    r = client.put(PUT.format("sermon-1"), {"content": "Grace and peace to you."}, format="json")
    assert r.status_code == 201
    assert r.json()["data"]["word_count"] == 5
    got = client.get(PUT.format("sermon-1"))
    assert got.status_code == 200 and got.json()["data"]["text"] == "Grace and peace to you."


def test_import_is_idempotent_upsert(client):
    client.put(PUT.format("s2"), {"content": "first"}, format="json")
    r = client.put(PUT.format("s2"), {"content": "second version"}, format="json")
    assert r.status_code == 200
    assert client.get(PUT.format("s2")).json()["data"]["text"] == "second version"


def test_import_srt_stores_segments_and_youtube_id(client):
    r = client.put(
        PUT.format("s3"),
        {"format": "srt", "content": SRT, "source": "youtube_captions", "youtube_video_id": "dQw4w9WgXcQ"},
        format="json",
    )
    data = r.json()["data"]
    assert r.status_code == 201
    assert len(data["segments"]) == 2 and data["source"] == "youtube_captions"
    assert data["text"] == "Grace is not earned. It is freely given."


def test_validation_errors_use_envelope(client):
    r = client.put(PUT.format("s4"), {"format": "srt", "content": "nope", "youtube_video_id": "bad"}, format="json")
    assert r.status_code == 400
    body = r.json()
    assert body["success"] is False and body["error"]["code"] == "VALIDATION_ERROR"
    assert "youtube_video_id" in body["error"]["details"]


def test_cannot_set_paid_pipeline_source(client):
    r = client.put(PUT.format("s5"), {"content": "x", "source": "speech_to_text"}, format="json")
    assert r.status_code == 400


def test_get_missing_is_404(client):
    r = client.get(PUT.format("ghost"))
    assert r.status_code == 404 and r.json()["error"]["code"] == "NOT_FOUND"


def test_search_finds_and_snips(client):
    client.put(PUT.format("a"), {"content": "Today we speak about the amazing grace of God " * 3}, format="json")
    client.put(PUT.format("b"), {"content": "A message about stewardship and giving"}, format="json")
    r = client.get("/internal/v1/sermons/transcripts/search", {"q": "grace"})
    data = r.json()["data"]
    assert r.status_code == 200
    assert data["pagination"]["total"] == 1
    assert data["items"][0]["sermon_id"] == "a"
    assert "grace" in data["items"][0]["snippet"].lower()
    assert "text" not in data["items"][0]  # list view must not leak full transcripts


def test_search_requires_query(client):
    assert client.get("/internal/v1/sermons/transcripts/search").status_code == 400


@pytest.mark.skipif(
    __import__("django.db", fromlist=["connection"]).connection.vendor != "postgresql",
    reason="PostgreSQL full-text search only",
)
def test_postgres_search_uses_stemming_and_ranks(client):
    client.put(PUT.format("p1"), {"content": "He preached about forgiving others and forgiveness."}, format="json")
    client.put(PUT.format("p2"), {"content": "Forgive us our debts. " * 5 + "Forgiveness matters."}, format="json")
    client.put(PUT.format("p3"), {"content": "Completely unrelated message on prayer."}, format="json")
    r = client.get("/internal/v1/sermons/transcripts/search", {"q": "forgive"})
    ids = [i["sermon_id"] for i in r.json()["data"]["items"]]
    assert set(ids) == {"p1", "p2"}  # stemming: "forgive" matches "forgiving"/"forgiveness"
