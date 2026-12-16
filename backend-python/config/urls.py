from django.conf import settings
from django.http import JsonResponse
from django.urls import include, path

from common.views import HealthView


def _json_error(status: int, code: str, message: str):
    return JsonResponse(
        {"success": False, "message": message, "error": {"code": code}}, status=status
    )


def handler404(request, exception=None):
    return _json_error(404, "NOT_FOUND", "Resource not found")


def handler500(request):
    return _json_error(500, "INTERNAL_ERROR", "Unexpected server error")


urlpatterns = [
    path("health", HealthView.as_view(), name="health"),
    path("internal/v1/sermons/", include("sermons.urls")),
    path("internal/v1/", include("reports.urls")),
    path("internal/v1/analytics/", include("analytics.urls")),
]

if settings.EXPOSE_API_DOCS:
    from drf_spectacular.views import SpectacularAPIView, SpectacularSwaggerView
    from rest_framework.permissions import AllowAny

    # Docs describe the contract only; they contain no data, so no service token is needed.
    _open = {"authentication_classes": [], "permission_classes": [AllowAny]}
    urlpatterns += [
        path("internal/v1/schema", SpectacularAPIView.as_view(**_open), name="schema"),
        path(
            "internal/v1/docs",
            SpectacularSwaggerView.as_view(url_name="schema", **_open),
            name="docs",
        ),
    ]
