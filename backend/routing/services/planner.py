"""Builds a complete trip plan. The one place where the services meet."""

from bisect import bisect_left
from dataclasses import dataclass
from datetime import datetime, timedelta, timezone
from itertools import groupby
from zoneinfo import ZoneInfo

from .checkpoints import Checkpoint, place_stops, score_stops
from .engines import RoadRoute
from .geo import interpolate, point_at_mile, simplify_indices
from .national_weather import SOURCE as BACKUP_WEATHER
from .places import timezone_at
from .recommendation import RouteScore, explain, rank_routes, score_route
from .risk import RiskLevel
from .route_options import ROUTE_COUNT, find_route_options
from .weather import load_forecasts

LINE_TOLERANCE_MILES = 0.03


@dataclass(frozen=True)
class TripRequest:
    """A validated request. The departure is wall-clock time at the origin."""

    origin: tuple[float, float]
    destination: tuple[float, float]
    departure: datetime
    load_lb: float
    interval_miles: int


def localize(departure: datetime, lat: float, lon: float) -> datetime:
    """Read a wall-clock time in the time zone of a place and convert it to UTC."""
    return departure.replace(tzinfo=ZoneInfo(timezone_at(lat, lon))).astimezone(timezone.utc)


def _iso(moment: datetime) -> str:
    return moment.replace(microsecond=0).isoformat().replace("+00:00", "Z")


def _level_name(level: RiskLevel) -> str:
    return level.name.lower()


def _risk_stretches(checkpoints: list[Checkpoint]) -> list[tuple[RiskLevel, float, float]]:
    """Neighbouring checkpoints with the same level, merged into (level, from, to)."""
    return [
        (level, group[0].stop.from_mile, group[-1].stop.to_mile)
        for level, members in groupby(checkpoints, key=lambda item: item.risk.level)
        for group in [list(members)]
    ]


def _line_payload(route: RoadRoute, checkpoints: list[Checkpoint]) -> dict:
    """The line for the map, cut exactly where the risk level changes."""
    coordinates: list[list[float]] = []
    minutes: list[float] = []
    segments = []
    for level, start, end in _risk_stretches(checkpoints):
        inside = range(bisect_left(route.miles, start), bisect_left(route.miles, end))
        points = [
            point_at_mile(route.points, route.miles, start),
            *(route.points[i] for i in inside),
            point_at_mile(route.points, route.miles, end),
        ]
        marks = [start, *(route.miles[i] for i in inside), end]
        first = max(len(coordinates) - 1, 0)
        kept = simplify_indices(points, LINE_TOLERANCE_MILES)
        for index in kept if not coordinates else kept[1:]:
            coordinates.append([round(points[index][1], 5), round(points[index][0], 5)])
            minutes.append(round(interpolate(route.miles, route.seconds, marks[index]) / 60, 1))
        segments.append(
            {"level": _level_name(level), "start": first, "end": len(coordinates) - 1}
        )
    return {"coordinates": coordinates, "minutes": minutes, "segments": segments}


def _checkpoint_payload(checkpoint: Checkpoint) -> dict:
    stop, conditions, risk = checkpoint.stop, checkpoint.conditions, checkpoint.risk
    return {
        "mile": round(stop.mile, 1),
        "lat": round(stop.point[0], 5),
        "lon": round(stop.point[1], 5),
        "eta": _iso(stop.eta),
        "timezone": timezone_at(*stop.point),
        "level": _level_name(risk.level),
        "causes": list(risk.causes),
        "raised_by_load": risk.raised_by_load,
        "wind_mph": conditions.wind_mph,
        "gust_mph": conditions.gust_mph,
        "rain_in_per_hour": conditions.rain_in_per_hour,
        "snow_in_per_hour": conditions.snow_in_per_hour,
    }


def _distinct_names(routes: tuple[RoadRoute, ...]) -> list[str]:
    """Name routes by their main highways, adding a third where two would match."""
    names = [route.name() for route in routes]
    return [
        route.name(limit=3) if names.count(name) > 1 else name
        for route, name in zip(routes, names)
    ]


def _route_payload(
    label: tuple[str, str], route: RoadRoute, checkpoints: list[Checkpoint], score: RouteScore
) -> dict:
    return {
        "id": label[0],
        "name": label[1],
        "distance_miles": round(route.total_miles, 1),
        "duration_minutes": round(score.minutes),
        "arrival": _iso(checkpoints[-1].stop.eta),
        "arrival_timezone": timezone_at(*route.points[-1]),
        "worst_level": _level_name(score.worst_level),
        "average_risk": round(score.average_risk, 2),
        "miles_by_level": {
            _level_name(level): round(miles, 1) for level, miles in score.miles_by_level.items()
        },
        "line": _line_payload(route, checkpoints),
        "checkpoints": [_checkpoint_payload(checkpoint) for checkpoint in checkpoints],
    }


def _notices(engine: str, route_count: int, backup_weather: bool) -> list[str]:
    notices = []
    if engine != "valhalla":
        notices.append(
            "The truck routing service could not take this trip, so these routes use general "
            "road data. Check bridge heights and weight limits before driving."
        )
    if backup_weather:
        notices.append(
            "The main forecast service is unavailable, so this plan uses the US National Weather "
            "Service. Its rain and snow are six-hour averages, which can hide short bursts."
        )
    if route_count < ROUTE_COUNT:
        notices.append(f"Only {route_count} sensible route(s) exist between these places.")
    return notices


def plan_trip(trip: TripRequest) -> dict:
    """Find routes, score them against the forecast and recommend one."""
    departure = localize(trip.departure, *trip.origin)
    options = find_route_options(trip.origin, trip.destination, trip.load_lb)
    stops = [place_stops(route, departure, trip.interval_miles) for route in options.routes]
    latest = max(route_stops[-1].eta for route_stops in stops)
    points = {stop.point for route_stops in stops for stop in route_stops}
    forecasts = load_forecasts(points, departure, latest + timedelta(hours=1))

    checkpoints = [score_stops(route_stops, forecasts, trip.load_lb) for route_stops in stops]
    scores = [
        score_route(route_checkpoints, route.total_seconds / 60)
        for route, route_checkpoints in zip(options.routes, checkpoints)
    ]
    order = rank_routes(scores)
    names = _distinct_names(options.routes)
    ranked = [scores[index] for index in order]
    return {
        "departure": _iso(departure),
        "departure_timezone": timezone_at(*trip.origin),
        "load_lb": trip.load_lb,
        "interval_miles": trip.interval_miles,
        "engine": options.engine,
        "notices": _notices(
            options.engine,
            len(options.routes),
            any(item.source == BACKUP_WEATHER for item in forecasts.values()),
        ),
        "recommendation": {
            "route_id": "A",
            "can_travel": ranked[0].worst_level != RiskLevel.NO_TRAVEL,
            "reason": explain(ranked[0], ranked[1] if len(ranked) > 1 else None),
        },
        # Letters follow the ranking, so route A is always the recommendation.
        "routes": [
            _route_payload(
                ("ABC"[rank], names[index]),
                options.routes[index],
                checkpoints[index],
                scores[index],
            )
            for rank, index in enumerate(order)
        ],
    }
