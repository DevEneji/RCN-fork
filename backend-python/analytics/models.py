from jobs.models import JobBase


class AnalyticsResult(JobBase):
    """A requested analysis plus its saved result (the `analytics_results` table)."""

    class Meta(JobBase.Meta):
        db_table = "analytics_results"
