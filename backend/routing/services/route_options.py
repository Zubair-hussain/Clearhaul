"""Turns two places into three distinct, reasonable route options."""

import math
from dataclasses import dataclass

import httpx
from django.conf import settings
from django.core.cache import cache

from . import http
from .engines import OsrmEngine, RoadRoute, ValhallaEngine
from .errors import NoRouteError, RoutingError
from .geo import MILES_PER_DEGREE, Point, distance_miles, point_at_mile

ROUTE_COUNT = 3
CACHE_SECONDS = 24 * 3600

# Where to try detours: share of the trip, then sideways offset as a share of its length.
DETOURS = ((0.5, 0.15), (0.5, -0.15), (0.5, 0.3), (0.5, -0.3), (0.3, 0.2), (0.7, -0.2))
# (most road shared with another option, longest time against the fastest option)
STRICT = (0.80, 1.35)
RELAXED = (0.95, 1.80)

SPUR_REACH_MILES = 25.0
SPUR_GAP_MILES = 0.06


@dataclass(frozen=True)
class RouteOptions:
    """Up to three routes, all from the same engine so their times are comparable."""

    engine: str
    routes: tuple[RoadRoute, ...]


def _cells_along(line: RoadRoute, spacing: float, size: float) -> list[tuple[int, int]]:
    """Grid cells met when walking a route in even steps."""
    count = max(1, math.ceil(line.total_miles / spacing))
    marks = (line.total_miles * index / count for index in range(count + 1))
    spots = [point_at_mile(line.points, line.miles, mark) for mark in marks]
    return [(round(lat / size), round(lon / size)) for lat, lon in spots]


def shared_share(route: RoadRoute, other: RoadRoute) -> float:
    """Share of a route that runs on the same roads as another, from 0 to 1."""
    step = max(route.total_miles / 200, 0.05)
    size = max(step / MILES_PER_DEGREE, 0.004)

    covered = {
        (lat + d_lat, lon + d_lon)
        for lat, lon in _cells_along(other, step / 2, size)
        for d_lat in (-1, 0, 1)
        for d_lon in (-1, 0, 1)
    }
    samples = _cells_along(route, step, size)
    return sum(cell in covered for cell in samples) / len(samples)


def _find_loop(route: RoadRoute, via: Point) -> tuple[int, int] | None:
    """First and last index of the widest loop around a point, if there is one."""
    points, miles = route.points, route.miles
    middle = min(range(len(points)), key=lambda index: distance_miles(points[index], via))
    reach = min(SPUR_REACH_MILES, route.total_miles * 0.15)

    def cell(index: int) -> tuple[int, int]:
        size = SPUR_GAP_MILES / MILES_PER_DEGREE
        return round(points[index][0] / size), round(points[index][1] / size)

    last_seen = {
        cell(index): index
        for index in range(middle + 1, len(points))
        if miles[index] - miles[middle] <= reach
    }
    for start in range(middle):
        if miles[middle] - miles[start] > reach:
            continue
        row, column = cell(start)
        nearby = ((row + r, column + c) for r in (-1, 0, 1) for c in (-1, 0, 1))
        matches = [last_seen[key] for key in nearby if key in last_seen]
        if matches:
            return start, max(matches)
    return None


def trim_spur(route: RoadRoute, via: Point) -> RoadRoute:
    """Remove the out-and-back that appears when a via point sits off the main road.

    Looks for the widest loop around the via point that leaves a spot and comes
    back to it, then drops the loop with its distance and time.
    """
    loop = _find_loop(route, via)
    if loop is None:
        return route
    start, end = loop
    cut_miles = route.miles[end] - route.miles[start]
    cut_seconds = route.seconds[end] - route.seconds[start]
    return RoadRoute(
        points=route.points[: start + 1] + route.points[end + 1 :],
        miles=route.miles[: start + 1] + tuple(m - cut_miles for m in route.miles[end + 1 :]),
        seconds=route.seconds[: start + 1]
        + tuple(s - cut_seconds for s in route.seconds[end + 1 :]),
        roads=route.roads,
    )


def _detour_point(route: RoadRoute, along: float, sideways: float) -> Point:
    """A point beside the route, offset at a right angle to the overall direction."""
    lat, lon = point_at_mile(route.points, route.miles, route.total_miles * along)
    start, end = route.points[0], route.points[-1]
    lon_scale = math.cos(math.radians(lat))
    north, east = end[0] - start[0], (end[1] - start[1]) * lon_scale
    return lat + east * sideways, lon - north * sideways / lon_scale


def _snap_to_highway(point: Point) -> Point:
    """Nearest primary road or bigger. Falls back to the raw point."""
    location = {
        "lat": point[0],
        "lon": point[1],
        "radius": 100,
        "search_filter": {"min_road_class": "primary"},
    }
    try:
        response = http.client.post(
            f"{settings.VALHALLA_URL}/locate",
            json={"locations": [location], "costing": "truck", "verbose": False},
            timeout=10,
        )
        edge = response.json()[0]["edges"][0]
        return edge["correlated_lat"], edge["correlated_lon"]
    except (httpx.HTTPError, ValueError, KeyError, IndexError, TypeError):
        return point


def _qualifies(candidate: RoadRoute, chosen: list[RoadRoute], limits: tuple[float, float]) -> bool:
    max_shared, max_slowdown = limits
    fastest = min(route.total_seconds for route in chosen)
    if candidate.total_seconds > fastest * max_slowdown:
        return False
    return all(shared_share(candidate, route) <= max_shared for route in chosen)


def _add_detours(
    engine: ValhallaEngine | OsrmEngine, chosen: list[RoadRoute], ends: tuple[Point, Point]
) -> list[RoadRoute]:
    """Fill up to three options, relaxing the limits only when nothing better exists."""
    spare = []
    for along, sideways in DETOURS:
        if len(chosen) >= ROUTE_COUNT:
            return chosen
        via = _snap_to_highway(_detour_point(chosen[0], along, sideways))
        try:
            candidate = trim_spur(engine.route_via(ends[0], via, ends[1]), via)
        except RoutingError:
            continue
        if _qualifies(candidate, chosen, STRICT):
            chosen = [*chosen, candidate]
        else:
            spare.append(candidate)
    for candidate in sorted(spare, key=lambda route: route.total_seconds):
        if len(chosen) < ROUTE_COUNT and _qualifies(candidate, chosen, RELAXED):
            chosen = [*chosen, candidate]
    return chosen


def find_route_options(origin: Point, destination: Point, load_lb: float) -> RouteOptions:
    """Three options from one engine, trying the truck engine first."""
    cache_key = f"routes:{origin}:{destination}:{load_lb}".replace(" ", "")
    cached = cache.get(cache_key)
    if cached is not None:
        return cached

    engine: ValhallaEngine | OsrmEngine = ValhallaEngine(load_lb)
    try:
        found = engine.routes(origin, destination)
    except NoRouteError:
        raise
    except RoutingError:
        engine = OsrmEngine()
        found = engine.routes(origin, destination)

    routes = _add_detours(engine, found[:ROUTE_COUNT], (origin, destination))
    options = RouteOptions(engine=engine.name, routes=tuple(routes))
    cache.set(cache_key, options, CACHE_SECONDS)
    return options
