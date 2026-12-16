"""Pure functions: records in, JSON-ready summary out. No database, easy to test."""
from collections import defaultdict
from datetime import date, timedelta


def _period_start(day: date, granularity: str) -> date:
    return day - timedelta(days=day.weekday()) if granularity == "weekly" else day.replace(day=1)


def _next_period(start: date, granularity: str) -> date:
    if granularity == "weekly":
        return start + timedelta(days=7)
    return date(start.year + (start.month == 12), start.month % 12 + 1, 1)


def _label(start: date, granularity: str) -> str:
    return start.isoformat() if granularity == "weekly" else start.strftime("%Y-%m")


def _avg(total: int, count: int) -> float:
    return round(total / count, 1) if count else 0.0


def compute_attendance_summary(records, date_from: date, date_to: date, granularity: str) -> dict:
    # Pre-build every period (including empty ones) so charts get a continuous series.
    buckets: dict[date, dict] = {}
    cursor, last = _period_start(date_from, granularity), _period_start(date_to, granularity)
    while cursor <= last:
        buckets[cursor] = {"total": 0, "services": 0}
        cursor = _next_period(cursor, granularity)

    by_type: dict[str, dict] = defaultdict(lambda: {"total": 0, "services": 0})
    for r in records:
        bucket = buckets[_period_start(r.service_date, granularity)]
        bucket["total"] += r.attendance
        bucket["services"] += 1
        by_type[r.service_type]["total"] += r.attendance
        by_type[r.service_type]["services"] += 1

    series = [
        {"period": _label(start, granularity), "total": b["total"], "services": b["services"],
         "average": _avg(b["total"], b["services"])}
        for start, b in buckets.items()
    ]
    total = sum(r.attendance for r in records)
    active = [p for p in series if p["services"]]

    change = None
    if len(series) >= 2 and series[-2]["total"] > 0:
        change = round((series[-1]["total"] - series[-2]["total"]) / series[-2]["total"] * 100, 1)

    return {
        "range": {"date_from": date_from.isoformat(), "date_to": date_to.isoformat()},
        "granularity": granularity,
        "summary": {
            "total_attendance": total,
            "gatherings": len(records),
            "average_per_gathering": _avg(total, len(records)),
        },
        "by_service_type": sorted(
            ({"service_type": k, "total": v["total"], "gatherings": v["services"],
              "average": _avg(v["total"], v["services"])} for k, v in by_type.items()),
            key=lambda row: -row["total"],
        ),
        "series": series,
        "trend": {
            "peak_period": max(active, key=lambda p: p["total"])["period"] if active else None,
            "lowest_period": min(active, key=lambda p: p["total"])["period"] if active else None,
            # last period vs the one before; the last period may be only partly elapsed
            "change_pct_last_vs_previous": change,
        },
    }
