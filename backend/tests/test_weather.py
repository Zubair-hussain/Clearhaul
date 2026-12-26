"""Forecast batching, caching, the backup and failure handling."""

from datetime import datetime, timedelta, timezone

import httpx
import pytest

from routing.services import national_weather, weather
from routing.services.errors import WeatherError, WeatherLimitError
from routing.services.weather import load_forecasts

from .factories import forecast_body, national_body

NOON = datetime(2030, 1, 10, 12, tzinfo=timezone.utc)


def test_showers_are_added_to_rain(web):
    web.get(host="api.open-meteo.com").mock(
        side_effect=lambda request: httpx.Response(
            200, json=forecast_body(request, rain=0.2, showers=0.15)
        )
    )
    found = load_forecasts([(40.0, -90.0)], NOON, NOON + timedelta(hours=5))
    assert found[(40.0, -90.0)].at(NOON).rain_in_per_hour == 0.35


def test_missing_values_stay_missing(web):
    web.get(host="api.open-meteo.com").mock(
        side_effect=lambda request: httpx.Response(200, json=forecast_body(request, showers=None))
    )
    found = load_forecasts([(40.0, -90.0)], NOON, NOON + timedelta(hours=5))
    assert found[(40.0, -90.0)].at(NOON) is None


def test_the_window_covers_the_whole_trip(calm_weather):
    end = NOON + timedelta(hours=60)
    found = load_forecasts([(40.0, -90.0)], NOON, end)
    assert found[(40.0, -90.0)].at(NOON) is not None
    assert found[(40.0, -90.0)].at(end) is not None
    params = calm_weather.calls.last.request.url.params
    assert (params["wind_speed_unit"], params["precipitation_unit"]) == ("mph", "inch")


def test_nearby_points_share_a_request_and_the_cache_prevents_repeats(calm_weather):
    points = [(40.001, -90.001), (40.002, -90.002), (41.0, -91.0)]
    load_forecasts(points, NOON, NOON + timedelta(hours=5))
    assert calm_weather.call_count == 1
    assert len(calm_weather.calls.last.request.url.params["latitude"].split(",")) == 2
    load_forecasts(points, NOON + timedelta(hours=1), NOON + timedelta(hours=4))
    assert calm_weather.call_count == 1


def test_large_requests_are_split_into_batches(calm_weather):
    points = [(30 + index * 0.05, -90.0) for index in range(250)]
    assert len(load_forecasts(points, NOON, NOON + timedelta(hours=5))) == 250
    assert calm_weather.call_count == 3


def test_very_long_trips_use_larger_cells(calm_weather, monkeypatch):
    monkeypatch.setattr(weather, "MAX_CELLS", 10)
    points = [(30 + index * 0.05, -90.0) for index in range(200)]
    load_forecasts(points, NOON, NOON + timedelta(hours=5))
    asked = sum(len(c.request.url.params["latitude"].split(",")) for c in calm_weather.calls)
    assert asked < 40


def test_api_key_is_sent_when_configured(calm_weather, settings):
    settings.OPEN_METEO_API_KEY = "test-key"
    load_forecasts([(40.0, -90.0)], NOON, NOON + timedelta(hours=5))
    assert calm_weather.calls.last.request.url.params["apikey"] == "test-key"


@pytest.mark.parametrize(
    ("response", "error"),
    [
        (httpx.Response(429), WeatherLimitError),
        (httpx.Response(500), WeatherError),
        (httpx.Response(200, text="not json"), WeatherError),
        (httpx.Response(200, json={"hourly": {}}), WeatherError),
        (httpx.Response(200, json=[]), WeatherError),
    ],
)
def test_failures_of_both_providers_become_readable_errors(web, response, error):
    web.get(host="digital.weather.gov").respond(503)
    web.get(host="api.open-meteo.com").mock(return_value=response)
    with pytest.raises(error):
        load_forecasts([(40.0, -90.0)], NOON, NOON + timedelta(hours=5))


def test_timeouts_become_readable_errors(web):
    web.get(host="digital.weather.gov").mock(side_effect=httpx.ConnectTimeout("slow"))
    web.get(host="api.open-meteo.com").mock(side_effect=httpx.ConnectTimeout("slow"))
    with pytest.raises(WeatherError):
        load_forecasts([(40.0, -90.0)], NOON, NOON + timedelta(hours=5))


@pytest.mark.parametrize(("status", "asked_again"), [(429, 1), (500, 2)])
def test_the_backup_answers_and_a_limit_pauses_the_main_provider(web, status, asked_again):
    main = web.get(host="api.open-meteo.com").respond(status)
    web.get(host="digital.weather.gov").mock(
        side_effect=lambda request: httpx.Response(200, text=national_body(request))
    )
    for place in [(40.0, -90.0), (42.0, -92.0)]:
        found = load_forecasts([place], NOON, NOON + timedelta(hours=5))
        assert found[place].source == national_weather.SOURCE
        assert found[place].at(NOON) is not None
    assert main.call_count == asked_again
