from rest_framework import serializers

from analytics.models import AnalyticsResult
from jobs.api import JobSerializer


class AttendanceAnalyticsRequestSerializer(serializers.Serializer):
    """PROPOSED request body for POST /internal/v1/analytics/attendance."""

    date_from = serializers.DateField()
    date_to = serializers.DateField()
    granularity = serializers.ChoiceField(choices=["weekly", "monthly"], default="weekly")
    department_id = serializers.CharField(max_length=64, required=False)

    def validate(self, attrs):
        if attrs["date_from"] > attrs["date_to"]:
            raise serializers.ValidationError({"date_to": "Must not be before date_from."})
        if (attrs["date_to"] - attrs["date_from"]).days > 366 * 2:
            raise serializers.ValidationError({"date_to": "Range may not exceed two years."})
        return attrs


class AnalyticsResultSerializer(JobSerializer):
    class Meta(JobSerializer.Meta):
        model = AnalyticsResult
