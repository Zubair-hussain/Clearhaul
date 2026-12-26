"""Backup forecasts from the US National Weather Service.

Free hosts share their addresses, so the limit of the main provider can be used up
by others. The bulk service here answers for many places at once without a key. It
covers the United States, with rain and snow up to three days ahead.
"""

from bisect import bisect_right
from collections.abc import Sequence
from datetime import datetime
from xml.etree import ElementTree

import httpx
from django.conf import settings

from . import http
from .errors import WeatherError
from .forecast import HOUR, Forecast
from .geo import Point

SOURCE = "national-weather-service"
MPH_PER_KNOT = 1.15078
# Snow holds about a tenth of its depth as water, which the liquid total includes.
SNOW_TO_WATER = 0.1
# The first reading is for the hour of the request. A truck that has just left needs it too.
EARLIEST_HOURS = 2
ELEMENTS = ("wspd", "wgust", "qpf", "snow")

Series = tuple[float | None, ...]


def _seconds(text: str) -> int:
    return int(datetime.fromisoformat(text).timestamp())


def _wind(times: Sequence[int], values: Sequence[float | None], hours: Sequence[int]) -> Series:
    """Hourly wind in mph. Later days are given every three or six hours, so fill between."""
    known = [(time, value) for time, value in zip(times, values) if value is not None]
    result: list[float | None] = []
    for hour in hours:
        after = bisect_right(known, hour, key=lambda item: item[0])
        if after == 0:
            early = known and known[0][0] - hour <= EARLIEST_HOURS * HOUR
            result.append(known[0][1] * MPH_PER_KNOT if early else None)
            continue
        time, value = known[after - 1]
        if hour > time:
            if after == len(known):
                result.append(None)
                continue
            next_time, next_value = known[after]
            value += (next_value - value) * (hour - time) / (next_time - time)
        result.append(value * MPH_PER_KNOT)
    return tuple(result)


def _hourly_totals(
    starts: Sequence[int], ends: Sequence[int], values: Sequence[float | None], hours: Sequence[int]
) -> Series:
    """Spread each multi-hour total evenly over the hours it covers."""
    rates: dict[int, float] = {}
    for start, end, value in zip(starts, ends, values):
        if value is None:
            continue
        for hour in range(start + HOUR, end + 1, HOUR):
            rates[hour] = value * HOUR / (end - start)
    return tuple(rates.get(hour) for hour in hours)


def _place_forecast(place: ElementTree.Element, layouts: dict, hours: Sequence[int]) -> Forecast:
    def read(path: str):
        element = place.find(path)
        values = [float(item.text) if item.text else None for item in element.findall("value")]
        return *layouts[element.get("time-layout")], values

    def wind(kind: str) -> Series:
        times, _, values = read(f"wind-speed[@type='{kind}']")
        return _wind(times, values, hours)

    snow = _hourly_totals(*read("precipitation[@type='snow']"), hours)
    liquid = _hourly_totals(*read("precipitation[@type='liquid']"), hours)
    return Forecast(
        start=hours[0],
        wind=wind("sustained"),
        gust=wind("gust"),
        rain=tuple(
            None if a is None or b is None else max(0.0, round(a - b * SNOW_TO_WATER, 3))
            for a, b in zip(liquid, snow)
        ),
        snow=tuple(None if value is None else round(value, 3) for value in snow),
        source=SOURCE,
    )


def _parse(root: ElementTree.Element, count: int, hours: Sequence[int]) -> list[Forecast]:
    layouts = {
        layout.findtext("layout-key"): (
            [_seconds(item.text) for item in layout.findall("start-valid-time")],
            [_seconds(item.text) for item in layout.findall("end-valid-time")],
        )
        for layout in root.iter("time-layout")
    }
    places = {place.get("applicable-location"): place for place in root.iter("parameters")}
    return [
        _place_forecast(places[f"point{number}"], layouts, hours) for number in range(1, count + 1)
    ]


def fetch(cells: Sequence[Point], start: datetime, end: datetime) -> list[Forecast]:
    """Forecasts in the order of the cells. Hours the service does not cover are None."""
    params = {
        "listLatLon": " ".join(f"{lat},{lon}" for lat, lon in cells),
        "product": "time-series",
        "begin": start.strftime("%Y-%m-%dT%H:%M:%S"),
        "end": end.strftime("%Y-%m-%dT%H:%M:%S"),
        "Unit": "e",
        **{name: name for name in ELEMENTS},
    }
    hours = range(int(start.timestamp()), int(end.timestamp()) + 1, HOUR)
    try:
        response = http.client.get(settings.NATIONAL_WEATHER_URL, params=params)
        response.raise_for_status()
        return _parse(ElementTree.fromstring(response.content), len(cells), hours)
    except (
        httpx.HTTPError, ElementTree.ParseError, ValueError, KeyError, AttributeError, TypeError
    ) as error:
        raise WeatherError("The forecast service did not respond. Try again shortly.") from error
