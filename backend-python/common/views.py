import logging
from django.db import connection
from drf_spectacular.utils import extend_schema
from rest_framework.permissions import AllowAny
from rest_framework.response import Response
from rest_framework.views import APIView

from common.exceptions import error_body
from common.serializers import HealthSerializer

logger = logging.getLogger(__name__)


class HealthView(APIView):
    """Unauthenticated liveness/readiness probe for Render. Exposes no data."""

    authentication_classes: list = []
    permission_classes = [AllowAny]

    @extend_schema(auth=[], responses=HealthSerializer)
    def get(self, request):
        try:
            with connection.cursor() as cursor:
                cursor.execute("SELECT 1")
        except Exception:
            logger.exception("Django database health check failed")
            return Response(error_body("DB_UNAVAILABLE", "Database unavailable"), status=503)
            
        return Response({"status": "ok"})
