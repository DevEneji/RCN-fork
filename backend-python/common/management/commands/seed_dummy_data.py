import re
from datetime import date, timedelta

from django.core.management.base import BaseCommand, CommandError
from django.conf import settings
from django.utils import timezone

from analytics.models import AnalyticsResult
from jobs import runner
from jobs.models import JobStatus
from reports.models import ReportJob
from sermons.models import SermonTranscript, TranscriptSource

SEED_PREFIX = "seed:"       # idempotency_key prefix that marks seeded jobs
SAMPLE_SERMON_PREFIX = "sample-"

SERMONS = {
    "sample-sermon-001": (
        "Grace That Meets Us",
        "Grace is not something we earn. It meets us where we are. Today we look at how God "
        "extends grace before we ever ask for it. When we understand grace, we stop performing "
        "and start trusting. Grace changes how we treat the people around us. We give freely "
        "because we have been given freely.",
    ),
    "sample-sermon-002": (
        "The Freedom of Forgiveness",
        "Forgiveness is a decision before it is a feeling. Holding on to bitterness is like "
        "carrying a weight that was never ours. We forgive because we have been forgiven. "
        "Forgiving others does not excuse what happened. It releases us from its grip. "
        "Forgiveness takes time, and God is patient with that process.",
    ),
    "sample-sermon-003": (
        "Learning to Pray",
        "Prayer is simply a conversation with a Father who listens. You do not need perfect "
        "words. Start with honesty, then make room for silence. Pray in the morning, pray in "
        "the middle of the day, and pray when you are afraid. Persistent prayer shapes the "
        "person praying as much as it moves circumstances.",
    ),
    "sample-sermon-004": (
        "Faithful Stewardship",
        "Everything we have is entrusted to us. Stewardship covers our time, our talents and "
        "our money. A faithful steward is generous, careful and joyful. Giving is an act of "
        "worship, not a transaction. When we hold our resources loosely, we are free to bless "
        "others and build the church together.",
    ),
    "sample-sermon-005": (
        "Hope in Difficult Seasons",
        "Hope is not wishful thinking. It is confidence in a faithful God. Seasons of waiting "
        "test what we really believe. Remember the promises that carried you before. Lean on "
        "your community, because hope is easier to carry together. Morning always follows "
        "the night.",
    ),
}


def _segments(text: str, seconds_per_sentence: float = 6.0) -> list[dict]:
    sentences = [s.strip() for s in re.split(r"(?<=[.!?])\s+", text) if s.strip()]
    return [
        {"start": round(i * seconds_per_sentence, 2),
         "end": round((i + 1) * seconds_per_sentence, 2), "text": s}
        for i, s in enumerate(sentences)
    ]


class Command(BaseCommand):
    help = "Create sample transcripts and jobs for manual testing. Safe to re-run."

    def add_arguments(self, parser):
        parser.add_argument("--reset", action="store_true", help="Delete previously seeded data first")
        parser.add_argument("--force", action="store_true", help="Allow running when DEBUG is false")

    def handle(self, *args, **opts):
        if not settings.DEBUG and not opts["force"]:
            raise CommandError("Refusing to seed data when DEBUG is false (use --force if you mean it).")
        import jobs.handlers  # noqa: F401  (registers job handlers)

        if opts["reset"]:
            self._reset()

        for sermon_id, (title, text) in SERMONS.items():
            SermonTranscript.objects.update_or_create(
                sermon_id=sermon_id, language="en",
                defaults={"source": TranscriptSource.MANUAL, "text": text,
                          "segments": _segments(text), "word_count": len(text.split())},
            )
        self.stdout.write(self.style.SUCCESS(f"Transcripts: {len(SERMONS)} (sermon IDs {', '.join(SERMONS)})"))

        today = date.today()
        month = (today.replace(day=1) - timedelta(days=1)).strftime("%Y-%m")
        # (name, model, process_now, expected_final_status, parameters)
        jobs = [
            ("analytics-weekly-90d", AnalyticsResult, True, JobStatus.COMPLETED,
             {"date_from": (today - timedelta(days=90)).isoformat(), "date_to": today.isoformat(),
              "granularity": "weekly"}),
            ("analytics-monthly-ytd", AnalyticsResult, True, JobStatus.COMPLETED,
             {"date_from": today.replace(month=1, day=1).isoformat(), "date_to": today.isoformat(),
              "granularity": "monthly"}),
            ("analytics-youth-queued", AnalyticsResult, False, JobStatus.QUEUED,
             {"date_from": (today - timedelta(days=30)).isoformat(), "date_to": today.isoformat(),
              "granularity": "weekly", "department_id": "youth"}),
            ("report-queued", ReportJob, False, JobStatus.QUEUED,
             {"report_type": "monthly_attendance", "output_format": "pdf", "month": month}),
            # Reports are not built yet, so this one is EXPECTED to end as failed/NOT_IMPLEMENTED.
            ("report-failed", ReportJob, True, JobStatus.FAILED,
             {"report_type": "monthly_attendance", "output_format": "xlsx", "month": month}),
        ]
        problems = 0
        for name, model, process_now, expected, params in jobs:
            job, created = model.objects.get_or_create(
                idempotency_key=SEED_PREFIX + name,
                defaults={"parameters": params, "requested_by": "seed-user"},
            )
            # Re-process on every run unless already completed, so a stale failure from an
            # older version of the code can never linger. attempts == max_attempts makes a
            # failure final immediately instead of silently re-queuing it.
            if process_now and job.status != JobStatus.COMPLETED:
                job.parameters = params
                job.status, job.started_at = JobStatus.RUNNING, timezone.now()
                job.attempts = job.max_attempts
                job.error_code = job.error_message = ""
                job.result = None
                job.save()
                runner.process(job)
                job.refresh_from_db()

            note = "" if job.status == expected else f"  <-- WARNING: expected {expected}"
            problems += job.status != expected
            self.stdout.write(f"  {model.__name__:15} {job.status:10} {job.pk}  ({name}){note}")
            if job.error_code:
                self.stdout.write(f"      error: {job.error_code}: {job.error_message}")

        if problems:
            self.stdout.write(self.style.WARNING(
                f"{problems} job(s) did not end in the expected state. Read the messages above; "
                "if they mention old code, make sure you copied the latest files, then re-run."))
        else:
            self.stdout.write(self.style.SUCCESS("Done. Use the job IDs above with the GET endpoints."))

    def _reset(self):
        n_jobs = sum(
            m.objects.filter(idempotency_key__startswith=SEED_PREFIX).delete()[0]
            for m in (AnalyticsResult, ReportJob)
        )
        n_tr = SermonTranscript.objects.filter(sermon_id__startswith=SAMPLE_SERMON_PREFIX).delete()[0]
        self.stdout.write(f"Reset: removed {n_jobs} seeded job(s), {n_tr} sample transcript(s).")
