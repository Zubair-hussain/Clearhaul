"""Selecting three distinct routes."""

import httpx
import pytest

from routing.services import route_options
from routing.services.errors import NoRouteError, RoutingError
from routing.services.route_options import find_route_options, shared_share, trim_spur

from .factories import line, road_route

A, B = (41.0, -90.0), (41.0, -86.0)
DIRECT = road_route(line(A, B, 200))


def bowed(offset, mph=60.0):
    """A route that swings north or south of the direct one."""
    middle = (41.0 + offset, -88.0)
    return road_route([*line(A, middle, 100), *line(middle, B, 100)[1:]], mph)


class FakeEngine:
    """Returns prepared routes and records the via points it was asked for."""

    name = "valhalla"

    def __init__(self, native, detour=None):
        self.native, self.detour, self.vias = native, detour, []

    def routes(self, _origin, _destination):
        """Prepared routes, or a prepared error."""
        if isinstance(self.native, Exception):
            raise self.native
        return self.native

    def route_via(self, _origin, via, _destination):
        """A route through the via point, unless a fixed answer was given."""
        self.vias.append(via)
        if isinstance(self.detour, Exception):
            raise self.detour
        return self.detour or road_route([*line(A, via, 100), *line(via, B, 100)[1:]])


@pytest.fixture(name="engines")
def fixture_engines(monkeypatch):
    """Install fake engines and skip road snapping."""

    def install(truck, general=None):
        monkeypatch.setattr(route_options, "ValhallaEngine", lambda load: truck)
        monkeypatch.setattr(route_options, "OsrmEngine", lambda: general)
        monkeypatch.setattr(route_options, "_snap_to_highway", lambda point: point)

    return install


def test_three_native_routes_need_no_detours(engines):
    engine = FakeEngine([DIRECT, bowed(0.5), bowed(-0.5)])
    engines(engine)
    assert len(find_route_options(A, B, 1).routes) == 3
    assert not engine.vias


def test_missing_routes_are_filled_with_distinct_detours(engines):
    engines(FakeEngine([DIRECT]))
    routes = find_route_options(A, B, 1).routes
    assert len(routes) == 3
    assert shared_share(routes[1], routes[2]) < 0.8
    assert max(r.total_seconds for r in routes) <= DIRECT.total_seconds * 1.35


def test_detours_that_copy_an_existing_route_are_rejected(engines):
    engines(FakeEngine([DIRECT], detour=DIRECT))
    assert len(find_route_options(A, B, 1).routes) == 1


def test_slow_detours_are_used_only_as_a_last_resort(engines):
    engines(FakeEngine([DIRECT], detour=bowed(0.8, mph=40)))
    assert len(find_route_options(A, B, 1).routes) == 2


def test_failed_detours_are_skipped(engines):
    engines(FakeEngine([DIRECT], detour=RoutingError("down")))
    assert find_route_options(A, B, 1).routes == (DIRECT,)


def test_general_engine_takes_over_when_the_truck_engine_fails(engines):
    general = FakeEngine([DIRECT, bowed(0.5), bowed(-0.5)])
    general.name = "osrm"
    engines(FakeEngine(RoutingError("too long")), general)
    assert find_route_options(A, B, 1).engine == "osrm"


def test_no_road_is_final(engines):
    engines(FakeEngine(NoRouteError("island")))
    with pytest.raises(NoRouteError):
        find_route_options(A, B, 1)


def test_results_are_cached(engines):
    engines(FakeEngine([DIRECT, bowed(0.5), bowed(-0.5)]))
    first = find_route_options(A, B, 1)
    engines(FakeEngine(RoutingError("down")))
    assert find_route_options(A, B, 1) == first


def test_shared_share_extremes():
    assert shared_share(DIRECT, DIRECT) == 1
    assert shared_share(DIRECT, bowed(1.0)) < 0.2


def test_trim_spur_removes_an_out_and_back():
    corner, via = (41.0, -88.0), (41.1, -88.0)
    points = [
        *line(A, corner, 100), *line(corner, via, 20)[1:],
        *line(via, corner, 20)[1:], *line(corner, B, 100)[1:],
    ]  # fmt: skip
    trimmed = trim_spur(road_route(points), via)
    assert via not in trimmed.points
    assert trimmed.total_miles == pytest.approx(DIRECT.total_miles, abs=0.5)
    assert trimmed.total_seconds == pytest.approx(DIRECT.total_seconds, rel=0.01)


def test_trim_spur_keeps_a_clean_route():
    route = bowed(0.5)
    assert trim_spur(route, (41.5, -88.0)) is route


def test_snap_uses_the_major_road_or_falls_back(web):
    call = web.post("https://valhalla1.openstreetmap.de/locate")
    edge = {"correlated_lat": 41.5, "correlated_lon": -88.5}
    call.mock(return_value=httpx.Response(200, json=[{"edges": [edge]}]))
    # pylint: disable=protected-access
    assert route_options._snap_to_highway((41.4, -88.4)) == (41.5, -88.5)
    call.mock(return_value=httpx.Response(200, json=[{"edges": None}]))
    assert route_options._snap_to_highway((41.4, -88.4)) == (41.4, -88.4)
