import logging

from django.db import transaction
from django.utils import timezone

from jobs.models import JobStatus
from jobs.registry import JobNotImplemented, get_handler, registered_models

logger = logging.getLogger(__name__)


def claim_next(model):
    """Atomically take the oldest queued job. `skip_locked` lets several workers coexist
    on PostgreSQL without double-processing (it is a no-op on SQLite, used only in tests)."""
    with transaction.atomic():
        job = (
            model.objects.select_for_update(skip_locked=True)
            .filter(status=JobStatus.QUEUED)
            .order_by("created_at")
            .first()
        )
        if job is None:
            return None
        job.status = JobStatus.RUNNING
        job.attempts += 1
        job.started_at = timezone.now()
        job.save(update_fields=["status", "attempts", "started_at"])
        return job


def process(job) -> None:
    """Run one claimed job to completion, failure, or re-queue for retry."""
    handler = get_handler(type(job))
    try:
        job.result = handler(job)
        job.status = JobStatus.COMPLETED
        job.error_code = job.error_message = ""
    except JobNotImplemented as exc:
        _fail(job, "NOT_IMPLEMENTED", str(exc))
    except Exception as exc:  # noqa: BLE001 - a worker must survive any handler error
        logger.exception("Job %s failed (attempt %s)", job.pk, job.attempts)
        if job.attempts < job.max_attempts:
            job.status = JobStatus.QUEUED  # retry
            job.error_code, job.error_message = "PROCESSING_ERROR", str(exc)[:1000]
            job.save(update_fields=["status", "error_code", "error_message"])
            return
        _fail(job, "PROCESSING_ERROR", str(exc))
    else:
        job.finished_at = timezone.now()
        job.save(
            update_fields=["status", "result", "error_code", "error_message", "finished_at"]
        )


def _fail(job, code: str, message: str) -> None:
    job.status = JobStatus.FAILED
    job.error_code, job.error_message = code, message[:1000]
    job.finished_at = timezone.now()
    job.save(update_fields=["status", "error_code", "error_message", "finished_at"])


def run_pending() -> int:
    """Process every queued job once. Returns how many were handled."""
    handled = 0
    for model in registered_models():
        while (job := claim_next(model)) is not None:
            process(job)
            handled += 1
    return handled
