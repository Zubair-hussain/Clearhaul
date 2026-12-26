"""Every band edge and load rule in the brief."""

import pytest

from routing.services.risk import (
    Conditions,
    RiskLevel,
    assess,
    classify_rain,
    classify_snow,
    classify_wind,
    classify_wind_for_load,
)

LOW, MODERATE, HIGH, SEVERE, NO_TRAVEL = RiskLevel  # pylint: disable=invalid-name


@pytest.mark.parametrize(
    ("mph", "level"),
    [
        (0, LOW), (24.9, LOW), (25, MODERATE), (34.9, MODERATE), (35, HIGH),
        (44.9, HIGH), (45, SEVERE), (54.9, SEVERE), (55, NO_TRAVEL), (90, NO_TRAVEL),
    ],
)  # fmt: skip
def test_wind_bands(mph, level):
    assert classify_wind(mph) == level


@pytest.mark.parametrize(
    ("rate", "level"),
    [
        (0, LOW), (0.09, LOW), (0.10, MODERATE), (0.24, MODERATE), (0.25, HIGH),
        (0.49, HIGH), (0.50, SEVERE), (1.00, SEVERE), (1.01, NO_TRAVEL),
    ],
)  # fmt: skip
def test_rain_bands(rate, level):
    assert classify_rain(rate) == level


@pytest.mark.parametrize(
    ("rate", "level"),
    [
        (0, LOW), (0.49, LOW), (0.5, MODERATE), (0.99, MODERATE), (1.0, HIGH),
        (1.99, HIGH), (2.0, SEVERE), (3.0, SEVERE), (3.01, NO_TRAVEL),
    ],
)  # fmt: skip
def test_snow_bands(rate, level):
    assert classify_snow(rate) == level


@pytest.mark.parametrize(
    ("mph", "load", "level"),
    [
        (55, 1, NO_TRAVEL),
        (45, 30_000, SEVERE),
        (45, 30_001, NO_TRAVEL),
        (54.9, 45_000, NO_TRAVEL),
        (35, 40_000, HIGH),
        (35, 40_001, SEVERE),
        (44.9, 45_000, SEVERE),
        (34.9, 80_000, MODERATE),
        (10, 80_000, LOW),
    ],
)
def test_load_rules(mph, load, level):
    assert classify_wind_for_load(mph, load) == level


def test_worst_condition_sets_the_level():
    result = assess(Conditions(26, 40, 0.3, 0), 20_000)
    assert result.level == HIGH
    assert result.causes == ("rain",)
    assert not result.raised_by_load


def test_all_equal_causes_are_reported():
    assert assess(Conditions(26, 40, 0.15, 0.6), 1).causes == ("wind", "rain", "snow")


def test_calm_weather_has_no_cause():
    assert not assess(Conditions(5, 8, 0, 0), 80_000).causes


def test_load_effect_is_flagged_only_when_it_changed_the_result():
    assert assess(Conditions(40, 50, 0, 0), 45_000).raised_by_load
    assert not assess(Conditions(40, 50, 0, 0), 20_000).raised_by_load
    assert not assess(Conditions(40, 50, 0, 3.5), 45_000).raised_by_load
