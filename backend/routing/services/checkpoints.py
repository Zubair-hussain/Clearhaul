"""Places checkpoints along a route and scores the weather at each arrival time."""

from collections.abc import Mapping, Sequence
from dataclasses import dataclass
from datetime import datetime, timedelta

from .engines import RoadRoute
from .errors import WeatherError
from .geo import Point, interpolate, point_at_mile
from .risk import Conditions, RiskAssessment, assess
from .weather import Forecast


@dataclass(frozen=True)
class Stop:
    """A checkpoint before weather is known."""

    mile: float
    point: Point
    eta: datetime
    # The stretch of road this checkpoint speaks for.
    from_mile: float
    to_mile: float


@dataclass(frozen=True)
class Checkpoint:
    """A checkpoint with its forecast and risk."""

    stop: Stop
    conditions: Conditions
    risk: RiskAssessment

    @property
    def covered_miles(self) -> float:
        """Miles of road this checkpoint speaks for."""
        return self.stop.to_mile - self.stop.from_mile


def place_stops(route: RoadRoute, departure: datetime, interval_miles: int) -> list[Stop]:
    """Stops at the start, every interval, and the destination.

    Each stop covers the road halfway to its neighbours, so the covered miles
    always add up to the route length.
    """
    marks = [0.0]
    while marks[-1] + interval_miles < route.total_miles:
        marks.append(marks[-1] + interval_miles)
    marks.append(route.total_miles)
    edges = [0.0, *((a + b) / 2 for a, b in zip(marks, marks[1:])), route.total_miles]
    return [
        Stop(
            mile=mark,
            point=point_at_mile(route.points, route.miles, mark),
            eta=departure + timedelta(seconds=interpolate(route.miles, route.seconds, mark)),
            from_mile=start,
            to_mile=end,
        )
        for mark, start, end in zip(marks, edges, edges[1:])
    ]


def score_stops(
    stops: Sequence[Stop], forecasts: Mapping[Point, Forecast], load_lb: float
) -> list[Checkpoint]:
    """Attach the forecast at each arrival time and classify it."""
    checkpoints = []
    for stop in stops:
        conditions = forecasts[stop.point].at(stop.eta)
        if conditions is None:
            # Guessing "Low" for missing data would be unsafe.
            raise WeatherError("The forecast has gaps along this trip. Try an earlier departure.")
        checkpoints.append(Checkpoint(stop, conditions, assess(conditions, load_lb)))
    return checkpoints
