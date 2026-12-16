import uuid

from django.db import models


class JobStatus(models.TextChoices):
    QUEUED = "queued"
    RUNNING = "running"
    COMPLETED = "completed"
    FAILED = "failed"
    CANCELLED = "cancelled"


class JobBase(models.Model):
    """Shared shape for every long-running task (reports, analytics, later media jobs).

    Each concrete subclass gets its OWN table, matching the ownership list in the
    architecture report (report_jobs, analytics_results, ...).
    """

    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    status = models.CharField(max_length=16, choices=JobStatus, default=JobStatus.QUEUED)
    requested_by = models.CharField(max_length=64, blank=True, default="")
    # Lets Express safely retry a POST without creating duplicate jobs.
    idempotency_key = models.CharField(max_length=128, null=True, blank=True, unique=True)
    parameters = models.JSONField(default=dict)
    result = models.JSONField(null=True, blank=True)
    error_code = models.CharField(max_length=64, blank=True, default="")
    error_message = models.TextField(blank=True, default="")
    attempts = models.PositiveSmallIntegerField(default=0)
    max_attempts = models.PositiveSmallIntegerField(default=3)
    created_at = models.DateTimeField(auto_now_add=True)
    started_at = models.DateTimeField(null=True, blank=True)
    finished_at = models.DateTimeField(null=True, blank=True)

    class Meta:
        abstract = True
        ordering = ["-created_at"]
        indexes = [models.Index(fields=["status", "created_at"], name="%(class)s_status_idx")]
