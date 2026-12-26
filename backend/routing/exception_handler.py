"""Gives every API error the same shape: {"message": str, "fields": {...}}."""

import logging

from rest_framework.exceptions import APIException, ValidationError
from rest_framework.response import Response
from rest_framework.views import exception_handler

from .services.errors import ServiceError

logger = logging.getLogger(__name__)


def _flatten(detail) -> str:
    """The first human-readable message inside nested validation errors."""
    if isinstance(detail, dict):
        return _flatten(next(iter(detail.values())))
    if isinstance(detail, list):
        return _flatten(next(item for item in detail if item))
    return str(detail)


def handle_exception(error: Exception, context: dict) -> Response | None:
    """Translate service and framework errors. Anything else stays a real 500."""
    if isinstance(error, ServiceError):
        logger.warning("%s: %s", type(error).__name__, error, exc_info=error.__cause__)
        return Response({"message": str(error), "fields": {}}, status=error.status_code)
    response = exception_handler(error, context)
    if response is None:
        return None
    if isinstance(error, ValidationError) and isinstance(error.detail, dict):
        fields = {name: _flatten(detail) for name, detail in error.detail.items()}
        response.data = {"message": "Check the highlighted fields.", "fields": fields}
    elif isinstance(error, APIException):
        response.data = {"message": _flatten(error.detail), "fields": {}}
    return response
