"""Hourly forecasts from Open-Meteo, batched, shared between nearby points and cached.

The US National Weather Service answers when Open-Meteo does not.
"""

from collections.abc import Iterable, Sequence
from concurrent.futures import ThreadPoolExecutor
from datetime import datetime, timedelta, timezone

import httpx
from django.conf import settings
from django.core.cache import cache

from . import http, national_weather
from .errors import WeatherError, WeatherLimitError
from .forecast import Forecast
from .geo import Point

BATCH_SIZE = 100
CACHE_SECONDS = 30 * 60
# How long to leave the main provider alone after it reports its limit.
PAUSE_SECONDS = 5 * 60
PAUSE_KEY = "weather:paused"
BUSY = "The forecast service is busy. Wait a minute and try again."
HOURLY_FIELDS = ("wind_speed_10m", "wind_gusts_10m", "rain", "showers", "snowfall")

# Checkpoints closer together than this share one forecast. The size grows on very
# long trips so a single plan cannot use up the provider's per-minute allowance.
CELL_SIZES_DEGREES = (0.05, 0.1, 0.2, 0.3)
MAX_CELLS = 350


def _snap(point: Point, size: float) -> Point:
    return round(round(point[0] / size) * size, 4), round(round(point[1] / size) * size, 4)


def _choose_cell_size(points: Sequence[Point]) -> float:
    for size in CELL_SIZES_DEGREES:
        if len({_snap(point, size) for point in points}) <= MAX_CELLS:
            return size
    return CELL_SIZES_DEGREES[-1]


def _add(first: float | None, second: float | None) -> float | None:
    return None if first is None or second is None else round(first + second, 3)


def _parse(location: dict) -> Forecast:
    hourly = location["hourly"]
    return Forecast(
        start=hourly["time"][0],
        wind=tuple(hourly["wind_speed_10m"]),
        gust=tuple(hourly["wind_gusts_10m"]),
        # Open-Meteo reports frontal rain and convective showers separately.
        rain=tuple(_add(a, b) for a, b in zip(hourly["rain"], hourly["showers"])),
        snow=tuple(hourly["snowfall"]),
    )


def _fetch_batch(cells: Sequence[Point], start: datetime, end: datetime) -> list[Forecast]:
    params = {
        "latitude": ",".join(str(cell[0]) for cell in cells),
        "longitude": ",".join(str(cell[1]) for cell in cells),
        "hourly": ",".join(HOURLY_FIELDS),
        "wind_speed_unit": "mph",
        "precipitation_unit": "inch",
        "timeformat": "unixtime",
        "timezone": "GMT",
        "start_hour": start.strftime("%Y-%m-%dT%H:%M"),
        "end_hour": end.strftime("%Y-%m-%dT%H:%M"),
    }
    if settings.OPEN_METEO_API_KEY:
        params["apikey"] = settings.OPEN_METEO_API_KEY
    try:
        response = http.client.get(f"{settings.OPEN_METEO_URL}/v1/forecast", params=params)
        if response.status_code == 429:
            raise WeatherLimitError(BUSY)
        response.raise_for_status()
        body = response.json()
        locations = body if isinstance(body, list) else [body]
        forecasts = [_parse(location) for location in locations]
    except (httpx.HTTPError, ValueError, KeyError, IndexError, TypeError) as error:
        raise WeatherError("The forecast service did not respond. Try again shortly.") from error
    if len(forecasts) != len(cells):
        raise WeatherError("The forecast service returned an incomplete answer. Try again shortly.")
    return forecasts


def _fetch_all(
    batches: Sequence[Sequence[Point]], start: datetime, end: datetime
) -> list[list[Forecast]]:
    """Ask the main provider, then the backup. A request is answered by one of them alone."""
    with ThreadPoolExecutor(max_workers=4) as pool:
        problem: WeatherError = WeatherLimitError(BUSY)
        if not cache.get(PAUSE_KEY):
            try:
                return list(pool.map(lambda batch: _fetch_batch(batch, start, end), batches))
            except WeatherError as error:
                problem = error
                if isinstance(error, WeatherLimitError):
                    cache.set(PAUSE_KEY, True, PAUSE_SECONDS)
        try:
            return list(pool.map(lambda batch: national_weather.fetch(batch, start, end), batches))
        except WeatherError as error:
            raise problem from error


def load_forecasts(
    points: Iterable[Point], start: datetime, end: datetime
) -> dict[Point, Forecast]:
    """Load forecasts covering start to end for every point.

    The window is widened to whole UTC days so that small changes to a trip
    reuse the cache instead of asking the provider again.
    """
    points = list(points)
    size = _choose_cell_size(points)
    first = start.astimezone(timezone.utc).replace(hour=0, minute=0, second=0, microsecond=0)
    last = (end + timedelta(hours=1)).astimezone(timezone.utc)
    last = last.replace(hour=0, minute=0, second=0, microsecond=0) + timedelta(days=1)

    def key(cell: Point) -> str:
        return f"weather:{cell[0]}:{cell[1]}:{first:%Y%m%d}:{last:%Y%m%d}"

    cells = sorted({_snap(point, size) for point in points})
    cached = cache.get_many([key(cell) for cell in cells])
    found = {cell: cached[key(cell)] for cell in cells if key(cell) in cached}
    missing = [cell for cell in cells if cell not in found]
    batches = [missing[i : i + BATCH_SIZE] for i in range(0, len(missing), BATCH_SIZE)]
    if batches:
        results = _fetch_all(batches, first, last)
        fresh = {
            cell: forecast
            for batch, forecasts in zip(batches, results)
            for cell, forecast in zip(batch, forecasts)
        }
        cache.set_many({key(cell): value for cell, value in fresh.items()}, CACHE_SECONDS)
        found.update(fresh)
    return {point: found[_snap(point, size)] for point in points}
