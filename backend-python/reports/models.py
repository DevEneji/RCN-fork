from jobs.models import JobBase


class ReportJob(JobBase):
    class Meta(JobBase.Meta):
        db_table = "report_jobs"
