"""Request logging."""

import logging
import time
from collections.abc import Callable

from django.http import HttpRequest, HttpResponse

logger = logging.getLogger(__name__)


class RequestLogMiddleware:  # pylint: disable=too-few-public-methods
    """Logs method, path, status and duration. Leaves out the query string and body."""

    def __init__(self, get_response: Callable[[HttpRequest], HttpResponse]):
        self.get_response = get_response

    def __call__(self, request: HttpRequest) -> HttpResponse:
        started = time.perf_counter()
        response = self.get_response(request)
        elapsed = (time.perf_counter() - started) * 1000
        logger.info("%s %s %s %.0fms", request.method, request.path, response.status_code, elapsed)
        return response
