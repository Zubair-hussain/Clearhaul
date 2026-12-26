"""Builders for routes, forecasts and provider responses."""

from datetime import datetime, timedelta, timezone

import httpx

from routing.services.checkpoints import Checkpoint, Stop
from routing.services.engines import METERS_PER_MILE, RoadRoute
from routing.services.geo import cumulative_miles
from routing.services.risk import Conditions, RiskAssessment, RiskLevel
from routing.services.weather import Forecast

START = datetime(2030, 1, 10, 12, tzinfo=timezone.utc)


def encode_polyline(points, precision=6):
    """The inverse of decode_polyline, for building provider responses."""
    encoded, previous = "", (0, 0)
    for point in points:
        current = tuple(round(value * 10**precision) for value in point)
        for now, before in zip(current, previous):
            value = (now - before) << 1
            value = ~value if value < 0 else value
            while value >= 0x20:
                encoded += chr((0x20 | (value & 0x1F)) + 63)
                value >>= 5
            encoded += chr(value + 63)
        previous = current
    return encoded


def line(start, end, count=50):
    """Evenly spaced points on a straight line."""
    return [
        (
            start[0] + (end[0] - start[0]) * i / (count - 1),
            start[1] + (end[1] - start[1]) * i / (count - 1),
        )
        for i in range(count)
    ]


def road_route(points, mph=60.0, road="I-80"):
    """A route driven at a constant speed."""
    miles = tuple(cumulative_miles(points))
    seconds = tuple(mile / mph * 3600 for mile in miles)
    return RoadRoute(tuple(points), miles, seconds, ((road, miles[-1]),))


def forecast(wind=5.0, rain=0.0, snow=0.0, hours=120, start=START):
    """A forecast that never changes."""
    begin = int((start - timedelta(hours=12)).timestamp())
    return Forecast(begin, (wind,) * hours, (wind,) * hours, (rain,) * hours, (snow,) * hours)


def checkpoint(level, miles, start_mile=0.0):
    """A checkpoint with a fixed risk level."""
    stop = Stop(start_mile, (40.0, -90.0), START, start_mile, start_mile + miles)
    conditions = Conditions(0, 0, 0, 0)
    return Checkpoint(stop, conditions, RiskAssessment(RiskLevel(level), (), False))


def valhalla_trip(points, seconds=3600.0, road="I 80"):
    """One Valhalla trip made of a single maneuver."""
    length = cumulative_miles(points)[-1]
    step = {
        "begin_shape_index": 0,
        "end_shape_index": len(points) - 1,
        "time": seconds,
        "length": length,
        "street_names": [road],
    }
    return {
        "summary": {"length": length, "time": seconds},
        "legs": [{"shape": encode_polyline(points), "maneuvers": [step]}],
    }


def osrm_route(points, seconds=3600.0, road="I 40;US 66"):
    """One OSRM route with a single leg."""
    meters = cumulative_miles(points)[-1] * METERS_PER_MILE
    share = seconds / (len(points) - 1)
    return {
        "geometry": encode_polyline(points),
        "distance": meters,
        "duration": seconds,
        "legs": [
            {
                "annotation": {"duration": [share] * (len(points) - 1)},
                "steps": [
                    {"ref": road, "name": "", "distance": meters},
                    {"name": "", "distance": 0},
                ],
            }
        ],
    }


def forecast_body(request: httpx.Request, **overrides):
    """An Open-Meteo answer matching the locations and hours that were asked for."""
    params = request.url.params
    first = datetime.fromisoformat(params["start_hour"]).replace(tzinfo=timezone.utc)
    last = datetime.fromisoformat(params["end_hour"]).replace(tzinfo=timezone.utc)
    count = int((last - first).total_seconds() // 3600) + 1
    values = {
        "wind_speed_10m": 5.0,
        "wind_gusts_10m": 9.0,
        "rain": 0.0,
        "showers": 0.0,
        "snowfall": 0.0,
        **overrides,
    }
    hourly = {name: [value] * count for name, value in values.items()}
    hourly["time"] = [int(first.timestamp()) + hour * 3600 for hour in range(count)]
    locations = [{"hourly": hourly} for _ in params["latitude"].split(",")]
    return locations if len(locations) > 1 else locations[0]
