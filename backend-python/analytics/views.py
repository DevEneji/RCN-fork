from drf_spectacular.utils import extend_schema

from analytics.models import AnalyticsResult
from analytics.serializers import (
    AnalyticsResultSerializer,
    AttendanceAnalyticsRequestSerializer,
)
from jobs.api import JobCreateView, JobDetailView


@extend_schema(
    request=AttendanceAnalyticsRequestSerializer, responses={202: AnalyticsResultSerializer}
)
class AttendanceAnalyticsCreateView(JobCreateView):
    model = AnalyticsResult
    request_serializer = AttendanceAnalyticsRequestSerializer
    response_serializer = AnalyticsResultSerializer


@extend_schema(responses=AnalyticsResultSerializer)
class AttendanceAnalyticsDetailView(JobDetailView):
    model = AnalyticsResult
    response_serializer = AnalyticsResultSerializer
