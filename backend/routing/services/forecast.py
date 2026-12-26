"""The hourly forecast for one place, whichever provider it came from."""

from dataclasses import dataclass
from datetime import datetime

from .risk import Conditions

HOUR = 3600


@dataclass(frozen=True)
class Forecast:
    """Hourly values for one place, starting at a whole hour (unix seconds)."""

    start: int
    wind: tuple[float | None, ...]
    gust: tuple[float | None, ...]
    rain: tuple[float | None, ...]
    snow: tuple[float | None, ...]
    source: str = "open-meteo"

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
