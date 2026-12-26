"""Ranking order from the brief."""

import pytest

from routing.services.recommendation import explain, format_minutes, rank_routes, score_route
from routing.services.risk import RiskLevel

from .factories import checkpoint


def score(minutes=600, **miles):
    """A score from miles per level, for example score(low=90, high=10)."""
    return score_route(
        [checkpoint(RiskLevel[name.upper()], value) for name, value in miles.items()], minutes
    )


def test_fewest_severe_miles_wins_over_everything_below_it():
    slow_but_safer = score(900, low=50, high=40, severe=10)
    fast = score(500, low=80, severe=20)
    assert rank_routes([fast, slow_but_safer]) == [1, 0]


def test_fewest_high_miles_decides_when_severe_is_equal():
    assert rank_routes([score(500, low=80, high=20), score(900, low=30, moderate=70)]) == [1, 0]


def test_average_risk_decides_next():
    assert rank_routes([score(500, low=50, moderate=50), score(900, low=90, moderate=10)]) == [1, 0]


def test_travel_time_breaks_the_tie():
    assert rank_routes([score(700, low=100), score(600, low=100), score(650, low=100)]) == [1, 2, 0]


def test_no_travel_is_worse_than_any_amount_of_severe():
    assert rank_routes([score(low=99, no_travel=1), score(severe=100)]) == [1, 0]


def test_average_is_weighted_by_distance():
    result = score(low=75, high=25)
    assert result.average_risk == 0.5
    assert result.worst_level == RiskLevel.HIGH


@pytest.mark.parametrize(
    ("best", "other", "text"),
    [
        (score(low=100), score(low=90, no_travel=10), "Fewest No Travel miles: 0 against 10"),
        (score(low=100), score(low=90, severe=10), "Fewest Severe miles: 0 against 10"),
        (score(low=95, high=5), score(low=90, high=10), "Fewest High miles: 5 against 10"),
        (score(low=100), score(low=90, moderate=10), "Lowest average risk: 0.00 against 0.10"),
        (score(600, low=100), score(675, low=100), "1 h 15 min faster"),
        (score(low=100), score(low=100), "ties"),
        (score(low=100), None, "only route"),
    ],
)
def test_explanation_names_the_deciding_rule(best, other, text):
    assert text in explain(best, other)


def test_format_minutes():
    assert (format_minutes(45), format_minutes(60)) == ("45 min", "1 h 0 min")
