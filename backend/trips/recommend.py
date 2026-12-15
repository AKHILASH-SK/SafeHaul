"""Route summaries and the recommendation ranking. Pure functions, unit-tested."""

from __future__ import annotations

from dataclasses import dataclass

from .risk import Risk


@dataclass(frozen=True)
class Segment:
    """One checkpoint and the stretch of road it stands for."""

    miles: float
    level: Risk


@dataclass(frozen=True)
class RouteSummary:
    severe_miles: float
    high_miles: float
    no_travel_miles: float
    avg_risk: float  # mile-weighted, 0 (Low) .. 4 (No Travel)
    worst: Risk
    duration_s: float

    @property
    def blocked(self) -> bool:
        return self.no_travel_miles > 0


def summarize(segments: list[Segment], duration_s: float) -> RouteSummary:
    total = sum(s.miles for s in segments)

    def miles_at(level: Risk) -> float:
        return sum(s.miles for s in segments if s.level == level)

    avg = sum(s.miles * int(s.level) for s in segments) / total if total else 0.0
    worst = max((s.level for s in segments), default=Risk.LOW)
    return RouteSummary(
        severe_miles=miles_at(Risk.SEVERE),
        high_miles=miles_at(Risk.HIGH),
        no_travel_miles=miles_at(Risk.NO_TRAVEL),
        avg_risk=avg,
        worst=worst,
        duration_s=duration_s,
    )


def ranking_key(s: RouteSummary) -> tuple[float, float, float, float, float]:
    """Smaller is better. Compared left to right, so later items only break ties.

    The spec's order is: fewest Severe miles, fewest High miles, lowest average
    risk, shortest time. No Travel miles come first: a route you cannot legally
    or safely drive must never beat one you can, whatever its other numbers.
    """
    return (
        round(s.no_travel_miles, 2),
        round(s.severe_miles, 2),
        round(s.high_miles, 2),
        round(s.avg_risk, 4),
        round(s.duration_s),
    )


def rank_routes(summaries: list[RouteSummary]) -> list[int]:
    """Indexes of `summaries`, best first. Stable on exact ties."""
    return sorted(range(len(summaries)), key=lambda i: ranking_key(summaries[i]))


def recommend(summaries: list[RouteSummary]) -> int | None:
    """Index of the recommended route, or None if every route is blocked."""
    if not summaries:
        return None
    best = rank_routes(summaries)[0]
    return None if summaries[best].blocked else best
