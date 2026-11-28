"""Standardised API error responses.

Every error leaves the API as::

    {"error": {"code": "IMAGE_TOO_LARGE", "message": "...", "details": {...}}}
"""
from __future__ import annotations

import logging

from rest_framework import exceptions, status
from rest_framework.response import Response
from rest_framework.views import exception_handler

from ai_engine.errors import CBIRError, ImageTooLarge, InvalidImage, ModelUnavailable, UnsupportedFormat

logger = logging.getLogger(__name__)


class ApiError(exceptions.APIException):
    status_code = status.HTTP_400_BAD_REQUEST
    default_code = "BAD_REQUEST"

    def __init__(self, code: str, message: str, status_code: int | None = None, details: dict | None = None):
        super().__init__(detail=message, code=code)
        self.error_code = code
        self.details = details or {}
        if status_code:
            self.status_code = status_code


_CODE_BY_EXCEPTION = {
    exceptions.NotAuthenticated: "UNAUTHORIZED",
    exceptions.AuthenticationFailed: "UNAUTHORIZED",
    exceptions.PermissionDenied: "FORBIDDEN",
    exceptions.NotFound: "NOT_FOUND",
    exceptions.Throttled: "RATE_LIMITED",
    exceptions.ValidationError: "VALIDATION_ERROR",
    exceptions.MethodNotAllowed: "METHOD_NOT_ALLOWED",
    exceptions.ParseError: "PARSE_ERROR",
    exceptions.UnsupportedMediaType: "UNSUPPORTED_MEDIA_TYPE",
}


def cbir_error_to_api(exc: CBIRError) -> ApiError:
    status_code = status.HTTP_400_BAD_REQUEST
    if isinstance(exc, ImageTooLarge):
        status_code = status.HTTP_413_REQUEST_ENTITY_TOO_LARGE
    elif isinstance(exc, UnsupportedFormat):
        status_code = status.HTTP_415_UNSUPPORTED_MEDIA_TYPE
    elif isinstance(exc, InvalidImage):
        status_code = status.HTTP_422_UNPROCESSABLE_ENTITY
    elif isinstance(exc, ModelUnavailable):
        status_code = status.HTTP_503_SERVICE_UNAVAILABLE
    return ApiError(exc.code, str(exc), status_code)


def api_exception_handler(exc, context):
    if isinstance(exc, CBIRError):
        exc = cbir_error_to_api(exc)

    response = exception_handler(exc, context)
    if response is None:
        logger.exception("Unhandled API error", exc_info=exc)
        return Response(
            {"error": {"code": "SERVER_ERROR", "message": "Erreur interne du serveur.", "details": {}}},
            status=status.HTTP_500_INTERNAL_SERVER_ERROR,
        )

    if isinstance(exc, ApiError):
        code, message, details = exc.error_code, str(exc.detail), exc.details
    else:
        code = next((c for cls, c in _CODE_BY_EXCEPTION.items() if isinstance(exc, cls)), "ERROR")
        if isinstance(exc, exceptions.ValidationError):
            message, details = "Certaines données sont invalides.", {"fields": response.data}
        else:
            detail = getattr(exc, "detail", "")
            message, details = (str(detail) if not isinstance(detail, (dict, list)) else "Erreur."), {}
            if isinstance(exc, exceptions.Throttled) and exc.wait:
                details = {"retry_after_s": int(exc.wait)}
    response.data = {"error": {"code": code, "message": message, "details": details}}
    return response
