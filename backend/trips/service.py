"""The trip analysis pipeline: routes -> checkpoints -> weather -> risk -> recommendation."""

from __future__ import annotations

import string
from dataclasses import dataclass
from datetime import datetime, timedelta
from typing import Callable

from . import routing, weather
from .checkpoints import MAX_CHECKPOINTS_PER_ROUTE, Checkpoint, sample_checkpoints
from .recommend import RouteSummary, Segment, rank_routes, recommend, summarize
from .risk import RiskResult, assess

Place = dict  # {"lat": float, "lon": float, "label": str}


@dataclass
class AnalyzedRoute:
    route: routing.Route
    checkpoints: list[Checkpoint]
    weather: list  # list[Weather] aligned with checkpoints
    assessments: list[RiskResult]
    summary: RouteSummary
    beyond_forecast: bool


def _forecast_covers(series: weather.HourlySeries, when: datetime) -> bool:
    end = series.start + timedelta(hours=len(series))
    return when <= end + timedelta(hours=1)


class SpacingError(ValueError):
    """The weather spacing asked for would mean too many stops on this trip."""


def analyze_trip(
    origin: Place,
    destination: Place,
    depart_at: datetime,
    load_lb: float,
    interval_mi: float,
    *,
    token: str,
    route_finder: Callable = routing.find_routes,
    weather_fetcher: Callable = weather.fetch_hourly,
) -> dict:
    found = route_finder((origin["lon"], origin["lat"]), (destination["lon"], destination["lat"]), token)

    for r in found:
        if r.distance_mi / interval_mi > MAX_CHECKPOINTS_PER_ROUTE:
            raise SpacingError(
                f"Checking every {interval_mi:g} miles would mean more than {MAX_CHECKPOINTS_PER_ROUTE} stops "
                f"on a {r.distance_mi:,.0f} mile route. Choose a larger spacing."
            )

    sampled = [
        sample_checkpoints(r.coords, r.distance_mi, r.duration_s, depart_at, interval_mi) for r in found
    ]

    # One batched weather lookup for every checkpoint of every route.
    points = [(cp.lat, cp.lon) for cps in sampled for cp in cps]
    latest_eta = max(cps[-1].eta for cps in sampled)
    series = weather_fetcher(points, depart_at - timedelta(hours=1), latest_eta + timedelta(hours=2))

    analyzed: list[AnalyzedRoute] = []
    offset = 0
    for route, cps in zip(found, sampled):
        mine = series[offset : offset + len(cps)]
        offset += len(cps)
        wx = [s.at(cp.eta) for s, cp in zip(mine, cps)]
        results = [assess(w, load_lb) for w in wx]
        summary = summarize([Segment(cp.segment_miles, r.level) for cp, r in zip(cps, results)], route.duration_s)
        beyond = any(not _forecast_covers(s, cp.eta) for s, cp in zip(mine, cps))
        analyzed.append(AnalyzedRoute(route, cps, wx, results, summary, beyond))

    summaries = [a.summary for a in analyzed]
    order = rank_routes(summaries)
    best = recommend(summaries)
    rank_of = {idx: pos + 1 for pos, idx in enumerate(order)}

    warnings: list[str] = []
    if len(analyzed) < 3:
        warnings.append(
            f"Only {len(analyzed)} sufficiently different route{'s' if len(analyzed) != 1 else ''} "
            "exist between these places."
        )
    if any(a.beyond_forecast for a in analyzed):
        warnings.append("Part of this trip is beyond the available forecast; the last forecast hour was used there.")

    return {
        "weather_source": weather.used_source(),
        "departure": depart_at.isoformat(),
        "load_lb": load_lb,
        "interval_mi": interval_mi,
        "origin": origin,
        "destination": destination,
        "recommended_route_id": string.ascii_uppercase[best] if best is not None else None,
        "warnings": warnings,
        "routes": [
            _route_json(string.ascii_uppercase[i], a, rank_of[i], recommended=(i == best))
            for i, a in enumerate(analyzed)
        ],
    }


def _route_json(route_id: str, a: AnalyzedRoute, rank: int, recommended: bool) -> dict:
    s = a.summary
    return {
        "id": route_id,
        "label": f"Route {route_id}",
        "rank": rank,
        "recommended": recommended,
        "blocked": s.blocked,
        "distance_mi": round(a.route.distance_mi, 1),
        "duration_s": round(a.route.duration_s),
        "arrival": a.checkpoints[-1].eta.isoformat(),
        "geometry": [[round(lon, 5), round(lat, 5)] for lon, lat in a.route.coords],
        "summary": {
            "worst": {"level": int(s.worst), "label": s.worst.label},
            "severe_miles": round(s.severe_miles, 1),
            "high_miles": round(s.high_miles, 1),
            "no_travel_miles": round(s.no_travel_miles, 1),
            "avg_risk": round(s.avg_risk, 2),
        },
        "checkpoints": [
            {
                "index": cp.index,
                "mile": round(cp.mile, 1),
                "lat": round(cp.lat, 5),
                "lon": round(cp.lon, 5),
                "eta": cp.eta.isoformat(),
                "segment_miles": round(cp.segment_miles, 1),
                "weather": {
                    "wind_mph": round(w.wind_mph, 1),
                    "rain_in_hr": round(w.rain_in_hr, 2),
                    "snow_in_hr": round(w.snow_in_hr, 2),
                },
                "risk": {
                    "level": int(r.level),
                    "label": r.level.label,
                    "wind": r.wind.label,
                    "rain": r.rain.label,
                    "snow": r.snow.label,
                    "reasons": list(r.reasons),
                },
            }
            for cp, w, r in zip(a.checkpoints, a.weather, a.assessments)
        ],
    }
