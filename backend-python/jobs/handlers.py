"""Job handlers. Importing this module registers them.

Each handler is added when its feature is built. Until then the job type is registered
with a placeholder so queued jobs end as FAILED/NOT_IMPLEMENTED instead of sitting
in the queue forever.
"""
from datetime import date

from analytics.computation import compute_attendance_summary
from analytics.models import AnalyticsResult
from analytics.sources import get_attendance_source
from jobs.registry import JobNotImplemented, register
from reports.models import ReportJob


@register(ReportJob)
def build_report(job: ReportJob) -> dict:
    raise JobNotImplemented("Report generation is not built yet.")  # TODO: Week 3-4


@register(AnalyticsResult)
def build_attendance_analytics(job: AnalyticsResult) -> dict:
    p = job.parameters
    date_from, date_to = date.fromisoformat(p["date_from"]), date.fromisoformat(p["date_to"])
    source = get_attendance_source()
    records = source.fetch(date_from, date_to, p.get("department_id"))
    result = compute_attendance_summary(records, date_from, date_to, p["granularity"])
    # Always label where the numbers came from, so sample data can never pass as real.
    result["data_source"] = {"name": source.name, "is_sample": source.is_sample}
    return result
