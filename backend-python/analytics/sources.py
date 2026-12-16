"""Where attendance data comes from.

The handler depends only on `AttendanceSource`. The real source (read-only DB view, or
data supplied by Express) is still undecided, so for now `DummyAttendanceSource` generates
realistic, deterministic sample data. Switch with the ATTENDANCE_SOURCE setting.

Records are AGGREGATED counts per gathering, so this service never needs member names.
"""
import random
from abc import ABC, abstractmethod
from dataclasses import dataclass
from datetime import date, timedelta

from django.conf import settings
from django.utils.module_loading import import_string


@dataclass(frozen=True)
class AttendanceRecord:
    service_date: date
    service_type: str
    department_id: str  # "" means church-wide
    attendance: int


class AttendanceSource(ABC):
    name: str = "unknown"
    is_sample: bool = False

    @abstractmethod
    def fetch(
        self, date_from: date, date_to: date, department_id: str | None = None
    ) -> list[AttendanceRecord]:
        """Return one record per gathering in [date_from, date_to] (inclusive)."""


class DummyAttendanceSource(AttendanceSource):
    """Deterministic fake data: same date => same number, whatever range is requested."""

    name = "dummy"
    is_sample = True

    EPOCH = date(2026, 1, 1)
    WEEKLY_GROWTH = 0.004  # ~0.4% more people each week
    # weekday (Mon=0) -> [(service_type, department_id, typical attendance)]
    SCHEDULE = {
        2: [("midweek_service", "", 90)],
        3: [("choir_rehearsal", "choir", 28)],
        4: [("prayer_meeting", "", 40)],
        5: [("youth_meeting", "youth", 55)],
        6: [("sunday_service", "", 220), ("children_church", "children", 45)],
    }
    SEASONAL = {12: 1.15, 8: 0.9}  # December bump, August holidays dip

    def fetch(self, date_from, date_to, department_id=None):
        records, day = [], date_from
        while day <= date_to:
            for service_type, dept, base in self.SCHEDULE.get(day.weekday(), []):
                if department_id and dept != department_id:
                    continue
                rng = random.Random(f"{day.isoformat()}:{service_type}")
                weeks = (day - self.EPOCH).days / 7
                value = base * (1 + self.WEEKLY_GROWTH * weeks)
                value *= self.SEASONAL.get(day.month, 1.0) * rng.uniform(0.85, 1.15)
                records.append(AttendanceRecord(day, service_type, dept, max(0, round(value))))
            day += timedelta(days=1)
        return records


def get_attendance_source() -> AttendanceSource:
    return import_string(settings.ATTENDANCE_SOURCE)()
