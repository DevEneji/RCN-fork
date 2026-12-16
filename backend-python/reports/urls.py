from django.urls import path

from reports.views import ReportCreateView, ReportDetailView

urlpatterns = [
    path("reports", ReportCreateView.as_view(), name="report-create"),
    path("reports/<uuid:job_id>", ReportDetailView.as_view(), name="report-detail"),
]
