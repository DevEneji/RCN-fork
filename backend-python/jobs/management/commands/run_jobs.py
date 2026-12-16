import time

from django.conf import settings
from django.core.management.base import BaseCommand

from jobs import runner


class Command(BaseCommand):
    help = "Process queued jobs. Run as a separate worker process (or with --once from cron)."

    def add_arguments(self, parser):
        parser.add_argument("--once", action="store_true", help="Process the queue once, then exit.")

    def handle(self, *args, **options):
        import jobs.handlers  # noqa: F401  (registers handlers)

        if options["once"]:
            self.stdout.write(f"Handled {runner.run_pending()} job(s).")
            return
        self.stdout.write("Worker started. Ctrl+C to stop.")
        while True:
            if runner.run_pending() == 0:
                time.sleep(settings.JOB_POLL_INTERVAL_SECONDS)
