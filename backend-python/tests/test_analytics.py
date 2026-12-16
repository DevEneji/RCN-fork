from datetime import date, timedelta
from io import StringIO

import pytest
from django.core.management import call_command
from django.core.management.base import CommandError
from django.test import override_settings

from analytics.computation import compute_attendance_summary
from analytics.models import AnalyticsResult
from analytics.sources import AttendanceRecord, DummyAttendanceSource
from jobs import runner
from jobs.models import JobStatus
from reports.models import ReportJob
from sermons.models import SermonTranscript

pytestmark = pytest.mark.django_db
ANALYTICS = "/internal/v1/analytics/attendance"


def rec(d, kind="sunday_service", dept="", n=100):
    return AttendanceRecord(date.fromisoformat(d), kind, dept, n)


# ---------- pure computation ----------
def test_weekly_summary_with_gap_week_filled():
    records = [rec("2026-10-04", n=100), rec("2026-10-07", "midweek_service", n=50),
               rec("2026-10-18", n=130)]  # week of 10-12 has nothing
    out = compute_attendance_summary(records, date(2026, 10, 1), date(2026, 10, 18), "weekly")
    assert [p["period"] for p in out["series"]] == ["2026-09-28", "2026-10-05", "2026-10-12"]
    assert [p["total"] for p in out["series"]] == [100, 50, 130]  # 10-04 is Sunday of week 09-28
    assert out["summary"] == {"total_attendance": 280, "gatherings": 3, "average_per_gathering": 93.3}
    assert out["by_service_type"][0]["service_type"] == "sunday_service"
    assert out["trend"]["peak_period"] == "2026-10-12"


def test_monthly_buckets_cross_year_boundary():
    out = compute_attendance_summary([rec("2026-12-27"), rec("2027-01-03", n=120)],
                                     date(2026, 12, 1), date(2027, 1, 31), "monthly")
    assert [p["period"] for p in out["series"]] == ["2026-12", "2027-01"]
    assert out["trend"]["change_pct_last_vs_previous"] == 20.0


def test_empty_range_is_safe():
    out = compute_attendance_summary([], date(2026, 1, 1), date(2026, 1, 31), "weekly")
    assert out["summary"]["total_attendance"] == 0 and out["trend"]["peak_period"] is None
    assert out["trend"]["change_pct_last_vs_previous"] is None


# ---------- dummy source ----------
def test_dummy_source_is_deterministic_and_range_independent():
    src = DummyAttendanceSource()
    a = src.fetch(date(2026, 9, 1), date(2026, 9, 30))
    b = src.fetch(date(2026, 9, 15), date(2026, 9, 30))
    assert a == src.fetch(date(2026, 9, 1), date(2026, 9, 30))
    assert [r for r in a if r.service_date >= date(2026, 9, 15)] == b


def test_dummy_source_department_filter():
    rows = DummyAttendanceSource().fetch(date(2026, 9, 1), date(2026, 9, 30), "youth")
    assert rows and {r.department_id for r in rows} == {"youth"}
    assert DummyAttendanceSource().fetch(date(2026, 9, 1), date(2026, 9, 30), "nope") == []


# ---------- end to end through the API + worker ----------
def test_analytics_endpoint_end_to_end(client):
    created = client.post(ANALYTICS, {"date_from": "2026-09-01", "date_to": "2026-09-30",
                                      "granularity": "weekly"}, format="json")
    job_id = created.json()["data"]["job_id"]
    import jobs.handlers  # noqa: F401
    runner.run_pending()

    data = client.get(f"{ANALYTICS}/{job_id}").json()["data"]
    assert data["status"] == "completed" and data["error"] is None
    result = data["result"]
    assert result["data_source"] == {"name": "dummy", "is_sample": True}  # never passes as real
    assert result["summary"]["total_attendance"] > 0
    assert len(result["series"]) == 5  # weeks starting 08-31 .. 09-28


def test_department_filter_changes_result(client):
    import jobs.handlers  # noqa: F401
    body = {"date_from": "2026-09-01", "date_to": "2026-09-30"}
    ids = [client.post(ANALYTICS, {**body, **extra}, format="json").json()["data"]["job_id"]
           for extra in ({}, {"department_id": "youth"})]
    runner.run_pending()
    church, youth = (AnalyticsResult.objects.get(pk=i).result["summary"] for i in ids)
    assert 0 < youth["total_attendance"] < church["total_attendance"]


# ---------- developer commands ----------
def test_seed_refuses_without_debug_and_is_idempotent():
    with pytest.raises(CommandError):
        call_command("seed_dummy_data", stdout=StringIO())
    call_command("seed_dummy_data", force=True, stdout=StringIO())
    counts = (SermonTranscript.objects.count(), AnalyticsResult.objects.count(), ReportJob.objects.count())
    call_command("seed_dummy_data", force=True, stdout=StringIO())  # second run adds nothing
    assert counts == (5, 3, 2)
    assert (SermonTranscript.objects.count(), AnalyticsResult.objects.count(), ReportJob.objects.count()) == counts

    statuses = {j.idempotency_key: j.status for j in [*AnalyticsResult.objects.all(), *ReportJob.objects.all()]}
    assert statuses["seed:analytics-weekly-90d"] == JobStatus.COMPLETED
    assert statuses["seed:analytics-youth-queued"] == JobStatus.QUEUED
    assert statuses["seed:report-failed"] == JobStatus.FAILED


def test_seed_reset_removes_only_seeded_rows():
    SermonTranscript.objects.create(sermon_id="real-sermon", text="keep me")
    call_command("seed_dummy_data", force=True, stdout=StringIO())
    call_command("seed_dummy_data", force=True, reset=True, stdout=StringIO())
    assert SermonTranscript.objects.filter(sermon_id="real-sermon").exists()
    assert SermonTranscript.objects.count() == 6


def test_seeded_transcripts_are_searchable(client):
    call_command("seed_dummy_data", force=True, stdout=StringIO())
    r = client.get("/internal/v1/sermons/transcripts/search", {"q": "forgiveness"})
    assert [i["sermon_id"] for i in r.json()["data"]["items"]] == ["sample-sermon-002"]
    seg = client.get("/internal/v1/sermons/sample-sermon-001/transcript").json()["data"]["segments"]
    assert seg[0] == {"start": 0.0, "end": 6.0, "text": seg[0]["text"]}


def test_dev_token_command_debug_only_and_works(client):
    with pytest.raises(CommandError):
        call_command("make_dev_token", stdout=StringIO(), stderr=StringIO())
    out = StringIO()
    with override_settings(DEBUG=True):
        call_command("make_dev_token", stdout=out, stderr=StringIO())
    client.credentials(HTTP_AUTHORIZATION=f"Bearer {out.getvalue().strip()}")
    assert client.get("/internal/v1/sermons/transcripts/search", {"q": "grace"}).status_code == 200


def test_seed_repairs_stale_failed_jobs_and_shows_errors():
    """A job left failed by older code must be re-processed, not reported as-is."""
    AnalyticsResult.objects.create(
        idempotency_key="seed:analytics-weekly-90d", parameters={}, status=JobStatus.FAILED,
        error_code="NOT_IMPLEMENTED", error_message="stale failure from old code", attempts=1,
    )
    out = StringIO()
    call_command("seed_dummy_data", force=True, stdout=out)
    text = out.getvalue()

    fixed = AnalyticsResult.objects.get(idempotency_key="seed:analytics-weekly-90d")
    assert fixed.status == JobStatus.COMPLETED and fixed.error_code == "" and fixed.result
    assert "stale failure" not in text
    # the intentionally failing report shows WHY it failed, and is not flagged as a problem
    assert "error: NOT_IMPLEMENTED: Report generation is not built yet." in text
    assert "WARNING: expected" not in text and "Done." in text


def test_seed_flags_unexpected_outcomes(monkeypatch):
    from jobs import registry

    def broken(job):
        raise RuntimeError("database exploded")

    import jobs.handlers  # noqa: F401  (register real handlers first, then override one)

    monkeypatch.setitem(registry._HANDLERS, AnalyticsResult, broken)
    out = StringIO()
    call_command("seed_dummy_data", force=True, stdout=out)
    text = out.getvalue()
    assert "error: PROCESSING_ERROR: database exploded" in text
    assert "WARNING: expected completed" in text
    assert "did not end in the expected state" in text
