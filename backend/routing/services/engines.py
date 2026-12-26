"""Clients for the two routing engines.

Valhalla is asked first because it has a truck profile that respects weight
limits. Its public server refuses trips beyond about 930 miles, so OSRM, which
has no such limit but only a general road profile, covers the rest.
"""

import re
from collections import Counter
from collections.abc import Sequence
from concurrent.futures import ThreadPoolExecutor
from dataclasses import dataclass
from itertools import accumulate

import httpx
from django.conf import settings

from . import http
from .errors import NoRouteError, RoutingError
from .geo import Point, cumulative_miles, decode_polyline

METERS_PER_MILE = 1609.344
TONNES_PER_LB = 0.000453592
# Typical empty weight of a tractor and 53 ft trailer.
EMPTY_TRUCK_LB = 33_000
MAX_ALTERNATES = 2

# Valhalla: 442 no path, 171 no road near a point. OSRM: NoRoute, NoSegment.
NO_ROUTE_CODES = {442, 171, "NoRoute", "NoSegment"}
HIGHWAY = re.compile(r"^(I|[A-Z]{2})[ -]?(\d+)\b")


@dataclass(frozen=True)
class RoadRoute:
    """A drivable line with the running distance and drive time at every point."""

    points: tuple[Point, ...]
    miles: tuple[float, ...]
    seconds: tuple[float, ...]
    roads: tuple[tuple[str, float], ...]

    @property
    def total_miles(self) -> float:
        """Route length."""
        return self.miles[-1]

    @property
    def total_seconds(self) -> float:
        """Drive time without stops."""
        return self.seconds[-1]

    def name(self, limit: int = 2) -> str:
        """The main highways, in the order they are first driven."""
        length_by_road: Counter = Counter()
        for road, miles in self.roads:
            length_by_road[road] += miles
        highways = {road: n for road, n in length_by_road.items() if HIGHWAY.match(road)}
        ranked = sorted(highways or length_by_road, key=length_by_road.get, reverse=True)[:limit]
        ordered = [road for road in length_by_road if road in ranked]
        return ", ".join(ordered) or "Local roads"


def _road_name(raw: str) -> str:
    """Normalize highway numbers, so "I 76 West" and "I 76" both become "I-76"."""
    match = HIGHWAY.match(raw)
    return f"{match[1]}-{match[2]}" if match else raw


def _scaled_miles(points: Sequence[Point], reported_total: float) -> tuple[float, ...]:
    """Running distance adjusted so the end matches the engine's own total."""
    miles = cumulative_miles(points)
    scale = reported_total / miles[-1] if miles[-1] else 1.0
    return tuple(mile * scale for mile in miles)


def join_routes(first: RoadRoute, second: RoadRoute) -> RoadRoute:
    """Append one route to another that starts where the first ends."""
    return RoadRoute(
        points=first.points + second.points[1:],
        miles=first.miles + tuple(first.total_miles + m for m in second.miles[1:]),
        seconds=first.seconds + tuple(first.total_seconds + s for s in second.seconds[1:]),
        roads=first.roads + second.roads,
    )


def _request(method: str, url: str, **kwargs) -> dict:
    """Call an engine and tell "no road" apart from "engine unavailable"."""
    try:
        response = http.client.request(method, url, **kwargs)
        body = response.json()
    except (httpx.HTTPError, ValueError) as error:
        raise RoutingError("The routing service did not respond. Try again shortly.") from error
    if response.status_code == 200:
        return body
    code = (body.get("error_code") or body.get("code")) if isinstance(body, dict) else None
    if code in NO_ROUTE_CODES:
        raise NoRouteError("No truck route connects these two places.")
    raise RoutingError("The routing service could not plan this trip. Try again shortly.")


class ValhallaEngine:
    """Truck routing."""

    name = "valhalla"

    def __init__(self, load_lb: float):
        self.weight_tonnes = round((load_lb + EMPTY_TRUCK_LB) * TONNES_PER_LB, 2)

    def routes(
        self, origin: Point, destination: Point, alternates: int = MAX_ALTERNATES
    ) -> list[RoadRoute]:
        """The best route followed by whatever alternates the engine finds."""
        body = _request(
            "POST",
            f"{settings.VALHALLA_URL}/route",
            json={
                "locations": [{"lat": p[0], "lon": p[1]} for p in (origin, destination)],
                "costing": "truck",
                "costing_options": {"truck": {"weight": self.weight_tonnes}},
                "alternates": alternates,
                "units": "miles",
            },
        )
        trips = [body["trip"], *(item["trip"] for item in body.get("alternates", []))]
        return [self._parse(trip) for trip in trips]

    def route_via(self, origin: Point, via: Point, destination: Point) -> RoadRoute:
        """A route through a point, asked for in halves to stay inside the distance limit."""
        with ThreadPoolExecutor(max_workers=2) as pool:
            halves = pool.map(self._best, (origin, via), (via, destination))
            return join_routes(*halves)

    def _best(self, origin: Point, destination: Point) -> RoadRoute:
        return self.routes(origin, destination, alternates=0)[0]

    @staticmethod
    def _parse(trip: dict) -> RoadRoute:
        leg = trip["legs"][0]
        points = tuple(decode_polyline(leg["shape"]))
        miles = _scaled_miles(points, trip["summary"]["length"])
        seconds = [0.0] * len(points)
        elapsed = 0.0
        roads = []
        for step in leg["maneuvers"]:
            begin, end = step["begin_shape_index"], step["end_shape_index"]
            span = miles[end] - miles[begin]
            for index in range(begin + 1, end + 1):
                share = (miles[index] - miles[begin]) / span if span else 1.0
                seconds[index] = elapsed + step["time"] * share
            elapsed += step["time"]
            if step.get("street_names"):
                roads.append((_road_name(step["street_names"][0]), step["length"]))
        return RoadRoute(points, miles, tuple(seconds), tuple(roads))


class OsrmEngine:
    """General road routing for trips the truck engine cannot take."""

    name = "osrm"

    def routes(self, origin: Point, destination: Point) -> list[RoadRoute]:
        """The best route followed by whatever alternates the engine finds."""
        return self._query([origin, destination], alternatives=MAX_ALTERNATES)

    def route_via(self, origin: Point, via: Point, destination: Point) -> RoadRoute:
        """A route through a point."""
        return self._query([origin, via, destination])[0]

    def _query(self, points: list[Point], **params) -> list[RoadRoute]:
        path = ";".join(f"{lon},{lat}" for lat, lon in points)
        body = _request(
            "GET",
            f"{settings.OSRM_URL}/route/v1/driving/{path}",
            params={
                "overview": "full",
                "geometries": "polyline6",
                "annotations": "duration",
                "steps": "true",
                **params,
            },
        )
        return [self._parse(route) for route in body["routes"]]

    @staticmethod
    def _parse(route: dict) -> RoadRoute:
        points = tuple(decode_polyline(route["geometry"]))
        durations = [value for leg in route["legs"] for value in leg["annotation"]["duration"]]
        seconds = [0.0, *accumulate(durations)]
        # The overview can drop repeated points, so match lengths before scaling.
        seconds = (seconds + [seconds[-1]] * len(points))[: len(points)]
        scale = route["duration"] / seconds[-1] if seconds[-1] else 1.0
        roads = tuple(
            (
                _road_name((step.get("ref") or step["name"]).split(";")[0]),
                step["distance"] / METERS_PER_MILE,
            )
            for leg in route["legs"]
            for step in leg["steps"]
            if step.get("ref") or step.get("name")
        )
        return RoadRoute(
            points=points,
            miles=_scaled_miles(points, route["distance"] / METERS_PER_MILE),
            seconds=tuple(value * scale for value in seconds),
            roads=roads,
        )
