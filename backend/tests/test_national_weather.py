"""The backup forecast: units, spreading totals over hours, gaps and failures."""

from datetime import datetime, timedelta, timezone

import httpx
import pytest

from routing.services import national_weather
from routing.services.errors import WeatherError

from .factories import national_body

START = datetime(2030, 1, 10, tzinfo=timezone.utc)
END = START + timedelta(days=1)
HOST = "digital.weather.gov"


def fetch(web, cells=((40.0, -90.0),), **values):
    """Ask for one day with the given readings."""
    web.get(host=HOST).mock(
        side_effect=lambda request: httpx.Response(200, text=national_body(request, **values))
    )
    return national_weather.fetch(cells, START, END)


def hour(number, minutes=0):
    """A moment on the first day."""
    return START + timedelta(hours=number, minutes=minutes)


def test_knots_become_mph_and_gaps_between_readings_are_filled(web):
    forecast = fetch(web, wind=(10, 40), gust=(20, 50))[0]
    assert forecast.at(hour(0)).wind_mph == 11.5
    assert forecast.at(hour(1)).wind_mph == 23.0
    assert forecast.at(hour(3)).gust_mph == 57.5


def test_totals_are_spread_over_the_hours_they_cover(web):
    forecast = fetch(web, rain=(0.6, 1.2))[0]
    assert forecast.at(hour(5, 30)).rain_in_per_hour == 0.1
    assert forecast.at(hour(6, 30)).rain_in_per_hour == 0.2


def test_water_in_snow_is_not_counted_as_rain(web):
    forecast = fetch(web, rain=(0.6,), snow=(6.0,))[0]
    assert forecast.at(hour(1)).snow_in_per_hour == 1.0
    assert forecast.at(hour(1)).rain_in_per_hour == 0.0


def test_every_place_gets_its_own_forecast(web):
    assert len(fetch(web, cells=((40.0, -90.0), (41.0, -91.0)))) == 2
    assert web.calls.last.request.url.params["listLatLon"] == "40.0,-90.0 41.0,-91.0"


@pytest.mark.parametrize("name", ["wind", "gust", "rain", "snow"])
def test_places_without_data_have_no_conditions(web, name):
    assert fetch(web, **{name: (None,)})[0].at(hour(1)) is None


def test_the_first_reading_covers_a_truck_that_has_just_left(web):
    forecast = fetch(web, wind=(None, 10))[0]
    assert forecast.wind[0] is None
    assert forecast.at(hour(1)).wind_mph == 11.5


def test_nothing_is_guessed_after_the_last_reading(web):
    forecast = fetch(web, wind=(10, 10, None))[0]
    assert forecast.wind[3] is not None
    assert forecast.wind[4] is None


@pytest.mark.parametrize(
    "response",
    [
        httpx.Response(500),
        httpx.Response(200, text="not xml"),
        httpx.Response(200, text="<dwml/>"),
        httpx.Response(200, text='<dwml><parameters applicable-location="point1"/></dwml>'),
    ],
)
def test_failures_become_readable_errors(web, response):
    web.get(host=HOST).mock(return_value=response)
    with pytest.raises(WeatherError):
        national_weather.fetch([(40.0, -90.0)], START, END)
