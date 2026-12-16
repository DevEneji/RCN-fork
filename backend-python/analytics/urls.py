from django.urls import path

from analytics.views import AttendanceAnalyticsCreateView, AttendanceAnalyticsDetailView

urlpatterns = [
    path("attendance", AttendanceAnalyticsCreateView.as_view(), name="attendance-create"),
    path(
        "attendance/<uuid:job_id>",
        AttendanceAnalyticsDetailView.as_view(),
        name="attendance-detail",
    ),
]
