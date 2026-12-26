"""Hourly forecasts from Open-Meteo, batched, shared between nearby points and cached."""

from collections.abc import Iterable, Sequence
from concurrent.futures import ThreadPoolExecutor
from dataclasses import dataclass
from datetime import datetime, timedelta, timezone

import httpx
from django.conf import settings
from django.core.cache import cache

from . import http
from .errors import WeatherError, WeatherLimitError
from .geo import Point
from .risk import Conditions

HOUR = 3600
BATCH_SIZE = 100
CACHE_SECONDS = 30 * 60
HOURLY_FIELDS = ("wind_speed_10m", "wind_gusts_10m", "rain", "showers", "snowfall")

# Checkpoints closer together than this share one forecast. The size grows on very
# long trips so a single plan cannot use up the provider's per-minute allowance.
CELL_SIZES_DEGREES = (0.05, 0.1, 0.2, 0.3)
MAX_CELLS = 350


@dataclass(frozen=True)
class Forecast:
    """Hourly values for one place, starting at a whole hour (unix seconds)."""

    start: int
    wind: tuple[float | None, ...]
    gust: tuple[float | None, ...]
    rain: tuple[float | None, ...]
    snow: tuple[float | None, ...]

    def at(self, moment: datetime) -> Conditions | None:
        """Conditions at a moment, or None where the forecast has a gap.

        Wind is an instantaneous reading, so it is interpolated between hours.
        Rain and snow are totals for the hour ending at their timestamp, so a
        truck passing at 14:20 gets the value stamped 15:00.
        """
        position = (moment.timestamp() - self.start) / HOUR
        hour = int(position // 1)
        if hour < 0 or hour + 1 >= len(self.wind):
            return None
        share = position - hour
        values = (
            self.wind[hour],
            self.wind[hour + 1],
            self.gust[hour],
            self.gust[hour + 1],
            self.rain[hour + 1],
            self.snow[hour + 1],
        )
        if any(value is None for value in values):
            return None
        wind, next_wind, gust, next_gust, rain, snow = values
        return Conditions(
            wind_mph=round(wind + (next_wind - wind) * share, 1),
            gust_mph=round(gust + (next_gust - gust) * share, 1),
            rain_in_per_hour=rain,
            snow_in_per_hour=snow,
        )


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
            raise WeatherLimitError("The forecast service is busy. Wait a minute and try again.")
        response.raise_for_status()
        body = response.json()
        locations = body if isinstance(body, list) else [body]
        forecasts = [_parse(location) for location in locations]
    except (httpx.HTTPError, ValueError, KeyError, IndexError, TypeError) as error:
        raise WeatherError("The forecast service did not respond. Try again shortly.") from error
    if len(forecasts) != len(cells):
        raise WeatherError("The forecast service returned an incomplete answer. Try again shortly.")
    return forecasts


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
        with ThreadPoolExecutor(max_workers=4) as pool:
            results = list(pool.map(lambda batch: _fetch_batch(batch, first, last), batches))
        fresh = {
            cell: forecast
            for batch, forecasts in zip(batches, results)
            for cell, forecast in zip(batch, forecasts)
        }
        cache.set_many({key(cell): value for cell, value in fresh.items()}, CACHE_SECONDS)
        found.update(fresh)
    return {point: found[_snap(point, size)] for point in points}
