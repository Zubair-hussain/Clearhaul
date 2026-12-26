"""Routing engine clients."""

import json

import httpx
import pytest

from routing.services.engines import OsrmEngine, RoadRoute, ValhallaEngine, join_routes
from routing.services.errors import NoRouteError, RoutingError

from .factories import line, osrm_route, road_route, valhalla_trip

A, B, VIA = (41.0, -90.0), (41.0, -88.0), (41.5, -89.0)
VALHALLA = "https://valhalla1.openstreetmap.de/route"


def test_valhalla_returns_the_best_route_and_alternates(web):
    route = web.post(VALHALLA).mock(
        return_value=httpx.Response(
            200,
            json={
                "trip": valhalla_trip(line(A, B), 5400),
                "alternates": [{"trip": valhalla_trip(line(A, B), 6000)}],
            },
        )
    )
    found = ValhallaEngine(45_000).routes(A, B)
    assert [round(r.total_seconds) for r in found] == [5400, 6000]
    assert found[0].miles[-1] == pytest.approx(104.2, abs=0.5)
    sent = json.loads(route.calls.last.request.content)
    assert sent["costing"] == "truck"
    assert sent["costing_options"]["truck"]["weight"] == pytest.approx(35.38, abs=0.01)


def test_valhalla_time_follows_each_maneuver():
    trip = valhalla_trip(line(A, B, 5))
    steps = trip["legs"][0]["maneuvers"]
    slow = {**steps[0], "end_shape_index": 1, "time": 1000}
    fast = {**steps[0], "begin_shape_index": 1, "time": 300, "street_names": []}
    trip["legs"][0]["maneuvers"] = [slow, fast, {**fast, "begin_shape_index": 4, "time": 0}]
    # pylint: disable-next=protected-access
    route = ValhallaEngine._parse(trip)
    assert route.seconds == pytest.approx((0, 1000, 1100, 1200, 1300))


def test_valhalla_via_joins_two_halves(web):
    def reply(request):
        ends = [(p["lat"], p["lon"]) for p in json.loads(request.content)["locations"]]
        return httpx.Response(200, json={"trip": valhalla_trip(line(*ends), 1800)})

    web.post(VALHALLA).mock(side_effect=reply)
    route = ValhallaEngine(1000).route_via(A, VIA, B)
    assert route.total_seconds == pytest.approx(3600)
    assert route.points[0] == A
    assert VIA in route.points
    assert route.points[-1] == B


def test_osrm_routes_and_via(web):
    points = line(A, B)
    reply = {"routes": [osrm_route(points, 7200)]}
    call = web.get(host="router.project-osrm.org")
    call.mock(return_value=httpx.Response(200, json=reply))
    route = OsrmEngine().routes(A, B)[0]
    assert route.total_seconds == pytest.approx(7200)
    assert route.seconds[25] == pytest.approx(7200 * 25 / 49)
    assert route.name() == "I-40"
    assert "alternatives=2" in str(call.calls.last.request.url)
    OsrmEngine().route_via(A, VIA, B)
    assert "-90.0,41.0;-89.0,41.5;-88.0,41.0" in str(call.calls.last.request.url)


@pytest.mark.parametrize("code", [442, 171])
def test_no_road_is_told_apart_from_an_outage(web, code):
    web.post(VALHALLA).mock(return_value=httpx.Response(400, json={"error_code": code}))
    with pytest.raises(NoRouteError):
        ValhallaEngine(1).routes(A, B)


@pytest.mark.parametrize(
    "response",
    [
        httpx.Response(400, json={"error_code": 154}),
        httpx.Response(502, text="bad gateway"),
        httpx.Response(429, json=[]),
    ],
)
def test_outages_raise_routing_error(web, response):
    web.post(VALHALLA).mock(return_value=response)
    with pytest.raises(RoutingError) as caught:
        ValhallaEngine(1).routes(A, B)
    assert not isinstance(caught.value, NoRouteError)


def test_name_prefers_highways_in_driving_order():
    roads = (("Main St", 90.0), ("I-80", 50.0), ("US-6", 5.0), ("I-76", 60.0), ("I-80", 40.0))
    assert RoadRoute((), (), (), roads).name() == "I-80, I-76"
    assert RoadRoute((), (), (), (("Main St", 2.0),)).name() == "Main St"
    assert RoadRoute((), (), (), ()).name() == "Local roads"


def test_direction_suffixes_are_merged():
    # pylint: disable-next=protected-access
    route = ValhallaEngine._parse(valhalla_trip(line(A, B), road="I 76 West"))
    assert route.name() == "I-76"


def test_join_keeps_distance_and_time_running():
    first, second = road_route(line(A, VIA)), road_route(line(VIA, B))
    joined = join_routes(first, second)
    assert joined.total_miles == pytest.approx(first.total_miles + second.total_miles)
    assert list(joined.seconds) == sorted(joined.seconds)
