"""Risk rules from the assessment brief. This module is their only home.

Reading the published bands on a continuous scale:
* A band starts at its lower edge, so 25 mph is Moderate and 0.25 in/hr is High.
* "No Travel" for rain and snow is written as strictly greater than, so exactly
  1.00 in/hr of rain is Severe while anything above it is No Travel.
"""

from dataclasses import dataclass
from enum import IntEnum


class RiskLevel(IntEnum):
    """Risk levels in increasing order, so max() picks the worst."""

    LOW = 0
    MODERATE = 1
    HIGH = 2
    SEVERE = 3
    NO_TRAVEL = 4


# Lower edges of Moderate, High, Severe and No Travel.
WIND_MPH = (25.0, 35.0, 45.0, 55.0)
RAIN_IN_PER_HOUR = (0.10, 0.25, 0.50, 1.00)
SNOW_IN_PER_HOUR = (0.5, 1.0, 2.0, 3.0)

NO_TRAVEL_LOAD_LB = 30_000
SEVERE_LOAD_LB = 40_000


@dataclass(frozen=True)
class Conditions:
    """Weather at one place and time."""

    wind_mph: float
    gust_mph: float
    rain_in_per_hour: float
    snow_in_per_hour: float


@dataclass(frozen=True)
class RiskAssessment:
    """The overall level and what caused it."""

    level: RiskLevel
    causes: tuple[str, ...]
    raised_by_load: bool


def classify_wind(wind_mph: float) -> RiskLevel:
    """Wind band before the load rules are applied."""
    return RiskLevel(sum(wind_mph >= edge for edge in WIND_MPH))


def classify_wind_for_load(wind_mph: float, load_lb: float) -> RiskLevel:
    """Wind band after the load rules are applied."""
    level = classify_wind(wind_mph)
    if level == RiskLevel.SEVERE and load_lb > NO_TRAVEL_LOAD_LB:
        return RiskLevel.NO_TRAVEL
    if level == RiskLevel.HIGH and load_lb > SEVERE_LOAD_LB:
        return RiskLevel.SEVERE
    return level


def _classify_precipitation(rate: float, edges: tuple[float, ...]) -> RiskLevel:
    if rate > edges[-1]:
        return RiskLevel.NO_TRAVEL
    return RiskLevel(sum(rate >= edge for edge in edges[:-1]))


def classify_rain(rate: float) -> RiskLevel:
    """Rain band for a rate in inches per hour."""
    return _classify_precipitation(rate, RAIN_IN_PER_HOUR)


def classify_snow(rate: float) -> RiskLevel:
    """Snow band for a rate in inches per hour."""
    return _classify_precipitation(rate, SNOW_IN_PER_HOUR)


def assess(conditions: Conditions, load_lb: float) -> RiskAssessment:
    """Combine wind, rain and snow. The worst condition sets the level."""
    levels = {
        "wind": classify_wind_for_load(conditions.wind_mph, load_lb),
        "rain": classify_rain(conditions.rain_in_per_hour),
        "snow": classify_snow(conditions.snow_in_per_hour),
    }
    level = max(levels.values())
    causes = tuple(name for name, value in levels.items() if value == level != RiskLevel.LOW)
    raised = "wind" in causes and level > classify_wind(conditions.wind_mph)
    return RiskAssessment(level=level, causes=causes, raised_by_load=raised)
