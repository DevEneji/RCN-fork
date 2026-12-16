from drf_spectacular.utils import extend_schema

from jobs.api import JobCreateView, JobDetailView
from reports.models import ReportJob
from reports.serializers import ReportJobSerializer, ReportRequestSerializer


@extend_schema(request=ReportRequestSerializer, responses={202: ReportJobSerializer})
class ReportCreateView(JobCreateView):
    model = ReportJob
    request_serializer = ReportRequestSerializer
    response_serializer = ReportJobSerializer


@extend_schema(responses=ReportJobSerializer)
class ReportDetailView(JobDetailView):
    model = ReportJob
    response_serializer = ReportJobSerializer
