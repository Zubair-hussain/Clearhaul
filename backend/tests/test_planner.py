"""The assembled plan."""

from dataclasses import replace
from datetime import datetime, timezone

import pytest

from routing.services import planner
from routing.services.planner import TripRequest, localize, plan_trip
from routing.services.route_options import RouteOptions

from .factories import forecast, line, road_route

A, B = (41.0, -90.0), (41.0, -88.0)
NORTH = road_route([*line(A, (41.5, -89.0)), *line((41.5, -89.0), B)[1:]], road="I-88")
DIRECT = road_route(line(A, B, 100))
SOUTH = road_route([*line(A, (40.4, -89.0)), *line((40.4, -89.0), B)[1:]], road="I-74")


@pytest.fixture(name="plan")
def fixture_plan(monkeypatch):
    """Plan a trip with fixed routes and weather that depends on the place."""

    def run(weather_at, routes=(DIRECT, NORTH, SOUTH), engine="valhalla", load=20_000):
        options = RouteOptions(engine, tuple(routes))
        monkeypatch.setattr(planner, "find_route_options", lambda *args: options)
        monkeypatch.setattr(
            planner, "load_forecasts", lambda points, *args: {p: weather_at(p) for p in points}
        )
        return plan_trip(TripRequest(A, B, datetime(2030, 1, 10, 6), load, 25))

    return run


def test_departure_is_read_in_the_origin_time_zone(plan):
    assert localize(datetime(2030, 1, 10, 6), *A) == datetime(2030, 1, 10, 12, tzinfo=timezone.utc)
    result = plan(lambda point: forecast())
    assert result["departure"] == "2030-01-10T12:00:00Z"
    assert result["departure_timezone"] == "America/Chicago"


def test_equal_weather_recommends_the_fastest(plan):
    result = plan(lambda point: forecast())
    assert result["routes"][0]["name"] == "I-80"
    assert result["recommendation"]["route_id"] == "A"
    assert result["recommendation"]["can_travel"]
    assert not result["notices"]


def test_a_storm_on_the_fast_route_changes_the_recommendation(plan):
    result = plan(lambda point: forecast(wind=47 if abs(point[0] - 41) < 0.05 else 5))
    names = [route["name"] for route in result["routes"]]
    assert names[-1] == "I-80"
    assert result["routes"][-1]["worst_level"] == "severe"


def test_heavier_load_turns_the_same_wind_into_no_travel(plan):
    assert plan(lambda point: forecast(wind=47))["recommendation"]["can_travel"]
    heavy = plan(lambda point: forecast(wind=47), load=35_000)
    assert not heavy["recommendation"]["can_travel"]
    assert heavy["routes"][0]["checkpoints"][0]["raised_by_load"]


def test_line_segments_follow_the_checkpoints(plan):
    result = plan(lambda point: forecast(wind=30 if point[1] > -89 else 5))
    direct = next(route for route in result["routes"] if route["name"] == "I-80")
    drawn = direct["line"]
    assert [segment["level"] for segment in drawn["segments"]] == ["low", "moderate"]
    assert drawn["segments"][0]["end"] == drawn["segments"][1]["start"]
    assert drawn["segments"][-1]["end"] == len(drawn["coordinates"]) - 1
    assert len(drawn["minutes"]) == len(drawn["coordinates"])
    assert drawn["minutes"] == sorted(drawn["minutes"])
    assert drawn["minutes"][-1] == pytest.approx(direct["duration_minutes"], abs=1)
    assert sum(direct["miles_by_level"].values()) == pytest.approx(
        direct["distance_miles"], abs=0.3
    )


def test_a_notice_names_the_backup_forecast(plan):
    result = plan(lambda point: replace(forecast(), source="national-weather-service"))
    assert "National Weather" in " ".join(result["notices"])


def test_notices_explain_the_fallback_and_missing_routes(plan):
    result = plan(lambda point: forecast(), routes=[DIRECT], engine="osrm")
    assert len(result["notices"]) == 2
    assert "only route" in result["recommendation"]["reason"]


def test_routes_on_the_same_highways_get_distinct_names(plan):
    def with_roads(route, *names):
        return replace(route, roads=tuple((name, 9.0 - i) for i, name in enumerate(names)))

    routes = [
        with_roads(DIRECT, "I-80", "I-76", "US-6"),
        with_roads(NORTH, "I-80", "I-76", "I-88"),
        with_roads(SOUTH, "I-74"),
    ]
    names = {route["name"] for route in plan(lambda point: forecast(), routes)["routes"]}
    assert names == {"I-80, I-76, US-6", "I-80, I-76, I-88", "I-74"}
