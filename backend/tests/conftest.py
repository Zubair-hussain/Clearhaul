"""Shared fixtures. No test touches the network."""

from datetime import datetime, timedelta, timezone

import httpx
import pytest
import respx
from django.core.cache import cache
from rest_framework.test import APIClient

from .factories import forecast_body


@pytest.fixture(autouse=True)
def _clean_cache():
    cache.clear()
    yield
    cache.clear()


@pytest.fixture(name="api")
def fixture_api():
    """A client for calling the endpoints."""
    return APIClient()


@pytest.fixture(name="web")
def fixture_web():
    """Intercepts all outgoing HTTP. An unmocked call fails the test."""
    with respx.mock(assert_all_called=False) as router:
        yield router


@pytest.fixture(name="calm_weather")
def fixture_calm_weather(web):
    """Every forecast request answers with calm, dry weather."""
    return web.get(host="api.open-meteo.com").mock(
        side_effect=lambda request: httpx.Response(200, json=forecast_body(request))
    )


@pytest.fixture(name="tomorrow")
def fixture_tomorrow():
    """Noon UTC tomorrow."""
    noon = datetime.now(timezone.utc).replace(hour=12, minute=0, second=0, microsecond=0)
    return noon + timedelta(days=1)
