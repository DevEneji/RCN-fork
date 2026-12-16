import pytest

from analytics.models import AnalyticsResult
from jobs import registry, runner
from jobs.models import JobStatus
from reports.models import ReportJob

pytestmark = pytest.mark.django_db
REPORTS = "/internal/v1/reports"
ANALYTICS = "/internal/v1/analytics/attendance"
VALID_REPORT = {"report_type": "monthly_attendance", "output_format": "pdf", "month": "2026-10"}


def test_create_report_returns_202_and_is_queued(client):
    r = client.post(REPORTS, VALID_REPORT, format="json")
    assert r.status_code == 202
    data = r.json()["data"]
    assert data["status"] == "queued" and data["error"] is None
    assert ReportJob.objects.get(pk=data["job_id"]).requested_by == "user-123"

    status = client.get(f"{REPORTS}/{data['job_id']}")
    assert status.status_code == 200 and status.json()["data"]["job_id"] == data["job_id"]


def test_idempotency_key_prevents_duplicates(client):
    first = client.post(REPORTS, VALID_REPORT, format="json", headers={"Idempotency-Key": "abc"})
    second = client.post(REPORTS, VALID_REPORT, format="json", headers={"Idempotency-Key": "abc"})
    assert first.status_code == 202 and second.status_code == 200
    assert first.json()["data"]["job_id"] == second.json()["data"]["job_id"]
    assert ReportJob.objects.count() == 1


def test_report_validation(client):
    bad = {"report_type": "department_summary", "output_format": "docx", "month": "2026-13"}
    r = client.post(REPORTS, bad, format="json")
    assert r.status_code == 400
    assert {"output_format", "month"} <= set(r.json()["error"]["details"])
    r2 = client.post(REPORTS, {**VALID_REPORT, "report_type": "department_summary"}, format="json")
    assert "department_id" in r2.json()["error"]["details"]


def test_analytics_job_roundtrip_and_validation(client):
    ok = client.post(ANALYTICS, {"date_from": "2026-01-01", "date_to": "2026-06-30"}, format="json")
    assert ok.status_code == 202
    assert ok.json()["data"]["parameters"]["granularity"] == "weekly"  # default applied, dates JSON-safe
    bad = client.post(ANALYTICS, {"date_from": "2026-06-30", "date_to": "2026-01-01"}, format="json")
    assert bad.status_code == 400


def test_unknown_job_is_404(client):
    assert client.get(f"{REPORTS}/00000000-0000-0000-0000-000000000000").status_code == 404


def test_unauthenticated_cannot_create_jobs(anon_client):
    assert anon_client.post(REPORTS, VALID_REPORT, format="json").status_code == 401


def test_unbuilt_feature_fails_cleanly_not_forever_queued(client):
    import jobs.handlers  # noqa: F401  registers placeholders

    client.post(REPORTS, VALID_REPORT, format="json")
    assert runner.run_pending() == 1
    job = ReportJob.objects.get()
    assert job.status == JobStatus.FAILED and job.error_code == "NOT_IMPLEMENTED"
    assert job.attempts == 1  # not retried


def test_success_and_retry_flow(monkeypatch):
    calls = {"n": 0}

    def flaky(job):
        calls["n"] += 1
        if calls["n"] < 2:
            raise RuntimeError("temporary glitch")
        return {"file": "reports/x.pdf"}

    monkeypatch.setitem(registry._HANDLERS, ReportJob, flaky)
    monkeypatch.setitem(registry._HANDLERS, AnalyticsResult, lambda j: {})
    job = ReportJob.objects.create(parameters=VALID_REPORT)

    runner.run_pending()
    job.refresh_from_db()
    assert job.status == JobStatus.COMPLETED
    assert job.attempts == 2 and job.result == {"file": "reports/x.pdf"} and job.error_code == ""


def test_gives_up_after_max_attempts(monkeypatch):
    def always_fails(job):
        raise RuntimeError("boom")

    monkeypatch.setitem(registry._HANDLERS, ReportJob, always_fails)
    monkeypatch.setitem(registry._HANDLERS, AnalyticsResult, lambda j: {})
    job = ReportJob.objects.create(parameters=VALID_REPORT, max_attempts=2)
    runner.run_pending()
    job.refresh_from_db()
    assert job.status == JobStatus.FAILED and job.attempts == 2 and job.error_code == "PROCESSING_ERROR"


@pytest.mark.django_db(transaction=True)
def test_concurrent_workers_never_claim_the_same_job():
    """Needs real row locking (PostgreSQL); skipped on SQLite."""
    import threading

    from django.db import connection, connections

    if connection.vendor != "postgresql":
        pytest.skip("requires PostgreSQL row locking")

    for _ in range(20):
        ReportJob.objects.create(parameters=VALID_REPORT)
    claimed, lock = [], threading.Lock()

    def worker():
        try:
            while (job := runner.claim_next(ReportJob)) is not None:
                with lock:
                    claimed.append(job.pk)
        finally:
            connections.close_all()

    threads = [threading.Thread(target=worker) for _ in range(4)]
    [t.start() for t in threads]
    [t.join() for t in threads]
    assert len(claimed) == 20 and len(set(claimed)) == 20
