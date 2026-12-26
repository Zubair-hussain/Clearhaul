"""Ranks routes in the order of preference given in the assessment brief."""

from collections.abc import Sequence
from dataclasses import dataclass

from .checkpoints import Checkpoint
from .risk import RiskLevel


@dataclass(frozen=True)
class RouteScore:
    """The numbers a route is ranked by."""

    miles_by_level: dict[RiskLevel, float]
    average_risk: float
    minutes: float

    @property
    def worst_level(self) -> RiskLevel:
        """The highest level met anywhere on the route."""
        return max(level for level, miles in self.miles_by_level.items() if miles > 0)

    @property
    def ranking_key(self) -> tuple[float, ...]:
        """Lower is better, compared left to right.

        The brief starts at Severe miles. No Travel is worse than Severe, so it
        goes in front. Rounding stops noise from outranking travel time.
        """
        return (
            round(self.miles_by_level[RiskLevel.NO_TRAVEL], 1),
            round(self.miles_by_level[RiskLevel.SEVERE], 1),
            round(self.miles_by_level[RiskLevel.HIGH], 1),
            round(self.average_risk, 2),
            round(self.minutes),
        )


def score_route(checkpoints: Sequence[Checkpoint], minutes: float) -> RouteScore:
    """Total the miles at each level and average the risk by distance."""
    miles = {level: 0.0 for level in RiskLevel}
    for checkpoint in checkpoints:
        miles[checkpoint.risk.level] += checkpoint.covered_miles
    total = sum(miles.values())
    average = sum(level * value for level, value in miles.items()) / total
    return RouteScore(miles_by_level=miles, average_risk=average, minutes=minutes)


def rank_routes(scores: Sequence[RouteScore]) -> list[int]:
    """Indices of the routes, best first."""
    return sorted(range(len(scores)), key=lambda index: scores[index].ranking_key)


def format_minutes(minutes: float) -> str:
    """Write a duration as hours and minutes."""
    hours, rest = divmod(round(minutes), 60)
    return f"{hours} h {rest} min" if hours else f"{rest} min"


def explain(best: RouteScore, runner_up: RouteScore | None) -> str:
    """One sentence naming the rule that decided the ranking."""
    if runner_up is None:
        return "This is the only route available."
    pairs = zip(best.ranking_key, runner_up.ranking_key)
    decided_by = next((index for index, (a, b) in enumerate(pairs) if a != b), None)
    if decided_by is None:
        return "It ties with the next best route on risk and travel time."
    mine, other = best.ranking_key[decided_by], runner_up.ranking_key[decided_by]
    if decided_by < 3:
        label = ("No Travel", "Severe", "High")[decided_by]
        return f"Fewest {label} miles: {mine:.0f} against {other:.0f} on the next best route."
    if decided_by == 3:
        return f"Lowest average risk: {mine:.2f} against {other:.2f} on the next best route."
    return f"Risk is equal, and it is {format_minutes(other - mine)} faster than the next best."
