"""Weather grid around the trip corridor for every hour from 0 to 48."""

import math
from collections.abc import Sequence
from datetime import datetime, timedelta

from .geo import MILES_PER_DEGREE, Point, distance_miles
from .risk import RAIN_IN_PER_HOUR, SNOW_IN_PER_HOUR, WIND_MPH, assess
from .weather import Forecast, load_forecasts

HOURS = 48
MAX_CELLS = 180
CORRIDOR_MILES = 30.0
STEPS_DEGREES = (0.1, 0.15, 0.2, 0.25, 0.3, 0.35, 0.4, 0.5, 0.6, 0.7, 0.8, 0.9, 1.0, 1.25, 1.5, 2.0)


def _corridor_cells(route_points: Sequence[Point], step: float) -> set[tuple[int, int]]:
    """Grid indices close enough to a route to matter.

    The reach always covers half a cell diagonally, so every point on a route
    has a filled neighbour and the picture has no holes along the road.
    """
    reach = max(CORRIDOR_MILES, step * MILES_PER_DEGREE * 0.75)
    cells = set()
    for lat, lon in route_points:
        lat_span = math.ceil(reach / MILES_PER_DEGREE / step)
        lon_miles = MILES_PER_DEGREE * math.cos(math.radians(lat))
        lon_span = math.ceil(reach / lon_miles / step)
        row, column = round(lat / step), round(lon / step)
        for r in range(row - lat_span, row + lat_span + 1):
            for c in range(column - lon_span, column + lon_span + 1):
                if distance_miles((lat, lon), (r * step, c * step)) <= reach:
                    cells.add((r, c))
    return cells


def choose_grid(route_points: Sequence[Point]) -> tuple[float, set[tuple[int, int]]]:
    """The finest grid that stays inside the forecast budget."""
    cells: set[tuple[int, int]] = set()
    step = STEPS_DEGREES[-1]
    for step in STEPS_DEGREES:
        cells = _corridor_cells(route_points, step)
        if len(cells) <= MAX_CELLS:
            break
    return step, cells


def _hourly_layers(
    series: Sequence[Forecast | None], departure: datetime, load_lb: float
) -> dict[str, list[list[float | None]]]:
    """One list of cell values per hour for each layer."""
    layers: dict[str, list[list[float | None]]] = {"risk": [], "wind": [], "rain": [], "snow": []}
    for hour in range(HOURS + 1):
        moment = departure + timedelta(hours=hour)
        frame = [forecast and forecast.at(moment) for forecast in series]
        layers["risk"].append([c and int(assess(c, load_lb).level) for c in frame])
        layers["wind"].append([c and c.wind_mph for c in frame])
        layers["rain"].append([c and c.rain_in_per_hour for c in frame])
        layers["snow"].append([c and c.snow_in_per_hour for c in frame])
    return layers


def build_heatmap(route_points: Sequence[Point], departure: datetime, load_lb: float) -> dict:
    """A regular grid with one frame per hour. Cells outside the corridor are null."""
    step, cells = choose_grid(route_points)
    top, bottom = max(r for r, _ in cells), min(r for r, _ in cells)
    left, right = min(c for _, c in cells), max(c for _, c in cells)
    # Row by row from the north-west corner, matching image order in the browser.
    grid = [(r, c) for r in range(top, bottom - 1, -1) for c in range(left, right + 1)]
    places = {cell: (round(cell[0] * step, 4), round(cell[1] * step, 4)) for cell in cells}
    forecasts = load_forecasts(
        places.values(), departure, departure + timedelta(hours=HOURS + 1)
    )

    series = [forecasts[places[cell]] if cell in cells else None for cell in grid]
    return {
        "departure": departure.isoformat().replace("+00:00", "Z"),
        "hours": HOURS,
        "rows": top - bottom + 1,
        "columns": right - left + 1,
        "north": round(top * step, 4),
        "west": round(left * step, 4),
        "step": step,
        "thresholds": {
            "risk": [1, 2, 3, 4],
            "wind": WIND_MPH,
            "rain": RAIN_IN_PER_HOUR,
            "snow": SNOW_IN_PER_HOUR,
        },
        "layers": _hourly_layers(series, departure, load_lb),
    }
