"""Checkpoint placement and scoring."""

from datetime import timedelta

import pytest

from routing.services.checkpoints import place_stops, score_stops
from routing.services.errors import WeatherError
from routing.services.risk import RiskLevel
from routing.services.weather import Forecast

from .factories import START, forecast, line, road_route

ROUTE = road_route(line((41.0, -90.0), (41.0, -88.0), 200), mph=50)


@pytest.mark.parametrize("interval", [10, 25, 50])
def test_stops_sit_at_every_interval_and_the_destination(interval):
    stops = place_stops(ROUTE, START, interval)
    assert [stop.mile for stop in stops[:-1]] == [i * interval for i in range(len(stops) - 1)]
    assert stops[-1].mile == ROUTE.total_miles
    assert stops[-1].point == ROUTE.points[-1]


def test_eta_is_the_arrival_time_at_each_stop():
    stops = place_stops(ROUTE, START, 25)
    assert stops[0].eta == START
    assert abs(stops[2].eta - (START + timedelta(hours=1))) < timedelta(seconds=2)


@pytest.mark.parametrize("interval", [10, 25, 50])
def test_covered_miles_add_up_to_the_route(interval):
    stops = place_stops(ROUTE, START, interval)
    assert sum(stop.to_mile - stop.from_mile for stop in stops) == pytest.approx(ROUTE.total_miles)


def test_a_trip_shorter_than_the_interval_has_both_ends():
    assert len(place_stops(road_route(line((41, -90), (41, -89.9))), START, 50)) == 2


def test_weather_is_read_at_arrival_not_departure():
    stops = place_stops(ROUTE, START, 50)
    hours = 48
    storm_from = int(START.timestamp()) + 3600
    begin = int(START.timestamp()) - 3600
    wind = tuple(60.0 if begin + h * 3600 >= storm_from else 5.0 for h in range(hours))
    series = Forecast(begin, wind, wind, (0.0,) * hours, (0.0,) * hours)
    scored = score_stops(stops, {stop.point: series for stop in stops}, 1000)
    assert scored[0].risk.level == RiskLevel.LOW
    assert scored[1].risk.level == RiskLevel.NO_TRAVEL


def test_missing_weather_is_an_error_not_low_risk():
    stops = place_stops(ROUTE, START, 50)
    gap = forecast(wind=None)
    with pytest.raises(WeatherError):
        score_stops(stops, {stop.point: gap for stop in stops}, 1000)


def test_covered_miles_on_a_scored_checkpoint():
    stops = place_stops(ROUTE, START, 50)
    scored = score_stops(stops, {stop.point: forecast() for stop in stops}, 1000)
    assert scored[0].covered_miles == 25
