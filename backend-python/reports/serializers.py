from rest_framework import serializers

from jobs.api import JobSerializer
from reports.models import ReportJob


class ReportRequestSerializer(serializers.Serializer):
    """PROPOSED request body for POST /internal/v1/reports (confirm with Gabriel)."""

    REPORT_TYPES = ["monthly_attendance", "department_summary"]

    report_type = serializers.ChoiceField(choices=REPORT_TYPES)
    output_format = serializers.ChoiceField(choices=["pdf", "xlsx"])
    month = serializers.RegexField(r"^\d{4}-(0[1-9]|1[0-2])$", help_text="YYYY-MM")
    department_id = serializers.CharField(max_length=64, required=False)

    def validate(self, attrs):
        if attrs["report_type"] == "department_summary" and "department_id" not in attrs:
            raise serializers.ValidationError(
                {"department_id": "Required for department_summary reports."}
            )
        return attrs


class ReportJobSerializer(JobSerializer):
    class Meta(JobSerializer.Meta):
        model = ReportJob
