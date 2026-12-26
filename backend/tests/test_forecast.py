"""Reading a forecast at the moment a truck passes."""

from datetime import datetime, timedelta, timezone

import pytest

from routing.services.forecast import Forecast

NOON = datetime(2030, 1, 10, 12, tzinfo=timezone.utc)
SERIES = Forecast(
    start=int(NOON.timestamp()),
    wind=(10.0, 20.0, None),
    gust=(20.0, 30.0, 40.0),
    rain=(0.9, 0.2, 0.3),
    snow=(0.9, 0.0, 0.1),
)


def test_wind_is_interpolated_between_hours():
    assert SERIES.at(NOON + timedelta(minutes=30)).wind_mph == 15
    assert SERIES.at(NOON + timedelta(minutes=30)).gust_mph == 25


def test_precipitation_uses_the_hour_being_driven():
    conditions = SERIES.at(NOON + timedelta(minutes=20))
    assert conditions.rain_in_per_hour == 0.2
    assert conditions.snow_in_per_hour == 0.0


@pytest.mark.parametrize("minutes", [-1, 60, 120, 600])
def test_gaps_and_out_of_range_times_have_no_conditions(minutes):
    assert SERIES.at(NOON + timedelta(minutes=minutes)) is None
