"""Builders for routes, forecasts and provider responses."""

from datetime import datetime, timedelta, timezone

import httpx

from routing.services.checkpoints import Checkpoint, Stop
from routing.services.engines import METERS_PER_MILE, RoadRoute
from routing.services.forecast import Forecast
from routing.services.geo import cumulative_miles
from routing.services.risk import Conditions, RiskAssessment, RiskLevel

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


def _layout(key, starts, ends=()):
    tags = [f"<start-valid-time>{moment.isoformat()}</start-valid-time>" for moment in starts]
    tags += [f"<end-valid-time>{moment.isoformat()}</end-valid-time>" for moment in ends]
    return f"<time-layout><layout-key>{key}</layout-key>{''.join(tags)}</time-layout>"


def _element(tag, kind, layout, values):
    tags = ["<value/>" if value is None else f"<value>{value}</value>" for value in values]
    return f'<{tag} type="{kind}" time-layout="{layout}">{"".join(tags)}</{tag}>'


def national_body(request: httpx.Request, wind=(10, 10), gust=(20, 20), rain=(0.0,), snow=(0.0,)):
    """A National Weather Service answer. Wind is every three hours, rain and snow every six.

    The last value repeats until the end of the window that was asked for.
    """
    params = request.url.params
    first = datetime.fromisoformat(params["begin"]).replace(tzinfo=timezone.utc)
    last = datetime.fromisoformat(params["end"]).replace(tzinfo=timezone.utc)
    hours = int((last - first).total_seconds() // 3600)

    def moments(step, offset=0):
        return [first + timedelta(hours=h + offset) for h in range(0, hours + 1, step)]

    def fill(values, step):
        count = len(moments(step))
        return [*values, *[values[-1]] * count][:count]

    readings = (
        _element("wind-speed", "sustained", "wind", fill(wind, 3))
        + _element("wind-speed", "gust", "wind", fill(gust, 3))
        + _element("precipitation", "liquid", "total", fill(rain, 6))
        + _element("precipitation", "snow", "total", fill(snow, 6))
    )
    places = "".join(
        f'<parameters applicable-location="point{number}">{readings}</parameters>'
        for number, _ in enumerate(params["listLatLon"].split(" "), start=1)
    )
    layouts = _layout("wind", moments(3)) + _layout("total", moments(6), moments(6, 6))
    return f"<dwml><data>{layouts}{places}</data></dwml>"
