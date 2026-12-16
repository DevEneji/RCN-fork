import logging

from rest_framework import exceptions, status
from rest_framework.response import Response
from rest_framework.views import exception_handler as drf_exception_handler

logger = logging.getLogger(__name__)

_CODES = {
    status.HTTP_400_BAD_REQUEST: "BAD_REQUEST",
    status.HTTP_401_UNAUTHORIZED: "UNAUTHENTICATED",
    status.HTTP_403_FORBIDDEN: "FORBIDDEN",
    status.HTTP_404_NOT_FOUND: "NOT_FOUND",
    status.HTTP_405_METHOD_NOT_ALLOWED: "METHOD_NOT_ALLOWED",
    status.HTTP_406_NOT_ACCEPTABLE: "NOT_ACCEPTABLE",
    status.HTTP_415_UNSUPPORTED_MEDIA_TYPE: "UNSUPPORTED_MEDIA_TYPE",
    status.HTTP_429_TOO_MANY_REQUESTS: "THROTTLED",
}


def error_body(code: str, message: str, details=None) -> dict:
    error = {"code": code}
    if details is not None:
        error["details"] = details
    return {"success": False, "message": message, "error": error}


def api_exception_handler(exc, context):
    """Return every error in the agreed {success, message, error: {code}} shape."""
    response = drf_exception_handler(exc, context)

    if response is None:  # unhandled exception: log it, never leak internals
        logger.exception("Unhandled error in %s", context.get("view"))
        return Response(
            error_body("INTERNAL_ERROR", "Unexpected server error"),
            status=status.HTTP_500_INTERNAL_SERVER_ERROR,
        )

    if isinstance(exc, exceptions.ValidationError):
        response.data = error_body("VALIDATION_ERROR", "Validation failed", response.data)
    else:
        code = _CODES.get(response.status_code, "API_ERROR")
        message = str(getattr(exc, "detail", "Request failed"))
        response.data = error_body(code, message)
    return response
