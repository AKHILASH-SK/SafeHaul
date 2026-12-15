"""Find up to three genuinely different driving routes with the Mapbox Directions API.

Mapbox returns at most two alternatives per request (often one). To reach three
we also ask for routes that pass through a point offset to the side of the
fastest road, then keep only candidates that are *really* different from the
ones already chosen and not absurdly longer than the fastest.
"""

from __future__ import annotations

import logging
import time
from concurrent.futures import ThreadPoolExecutor
from dataclasses import dataclass

import requests

from .geo import Coord, bearing_deg, cumulative_miles, offset_point, overlap_fraction, point_at, simplify

log = logging.getLogger(__name__)

DIRECTIONS_URL = "https://api.mapbox.com/directions/v5/mapbox/driving/{coords}"
METERS_PER_MILE = 1609.344
TIMEOUT_S = 20
RETRY_DELAY_S = 0.6

MAX_ROUTES = 3
MAX_SLOWDOWN = 1.6  # drop routes more than 60% slower than the fastest
MAX_DETOUR = 1.6  # ...or 60% longer in distance
DUPLICATE_OVERLAP = 0.85  # >= 85% shared road counts as the same route
DETOUR_FRACTIONS = (0.5,)  # where along the fastest route to push sideways
DETOUR_SIZES = (0.10, 0.18)  # sideways offset as a share of route length


class RoutingError(Exception):
    """Routing failed in a way the user should hear about."""


@dataclass(frozen=True)
class Route:
    coords: list[Coord]
    distance_mi: float
    duration_s: float
    source: str  # how we found it (for debugging / docs)


def _get_with_retry(url: str, params: dict) -> requests.Response:
    """GET with one quick retry for network blips and 5xx answers.

    Failure details are logged (never the URL: it carries the access token) and
    the caller gets a short, friendly error instead of library internals.
    """
    for attempt in range(2):
        try:
            resp = requests.get(url, params=params, timeout=TIMEOUT_S)
            if resp.status_code < 500:
                return resp
            log.warning("routing service answered HTTP %s (attempt %d)", resp.status_code, attempt + 1)
        except requests.RequestException as exc:
            log.warning("routing request failed (attempt %d): %s", attempt + 1, type(exc).__name__)
        if attempt == 0:
            time.sleep(RETRY_DELAY_S)
    raise RoutingError("could not reach the routing service; please try again in a moment")


def _directions(waypoints: list[Coord], token: str, alternatives: bool, source: str) -> list[Route]:
    coords = ";".join(f"{lon:.5f},{lat:.5f}" for lon, lat in waypoints)
    params = {
        "alternatives": "true" if alternatives else "false",
        "overview": "full",
        "geometries": "geojson",
        "steps": "false",
        "access_token": token,
    }
    resp = _get_with_retry(DIRECTIONS_URL.format(coords=coords), params)

    if resp.status_code == 401:
        raise RoutingError("routing service rejected our access token")
    if resp.status_code == 429:
        raise RoutingError("routing service is rate limiting us; try again in a minute")
    if resp.status_code >= 400:
        try:
            msg = resp.json().get("message") or resp.text[:150]
        except ValueError:
            msg = resp.text[:150]
        raise RoutingError(f"routing service error: {msg}")

    data = resp.json()
    if data.get("code") == "NoRoute" or not data.get("routes"):
        return []
    return [
        Route(
            coords=simplify([(float(x), float(y)) for x, y in r["geometry"]["coordinates"]]),
            distance_mi=r["distance"] / METERS_PER_MILE,
            duration_s=float(r["duration"]),
            source=source,
        )
        for r in data["routes"]
    ]


def _detour_waypoints(base: Route, origin: Coord, dest: Coord) -> list[tuple[str, list[Coord]]]:
    """Waypoint lists that push the trip sideways of `base` at its midpoint."""
    cum = cumulative_miles(base.coords)
    out = []
    for frac in DETOUR_FRACTIONS:
        at = frac * cum[-1]
        here = point_at(base.coords, cum, at)
        heading = bearing_deg(point_at(base.coords, cum, max(at - 10, 0)), point_at(base.coords, cum, min(at + 10, cum[-1])))
        for size in DETOUR_SIZES:
            for side, turn in (("left", -90), ("right", 90)):
                via = offset_point(here, (heading + turn) % 360, base.distance_mi * size)
                out.append((f"detour-{side}-{size:.2f}", [origin, via, dest]))
    return out


def candidate_routes(origin: Coord, dest: Coord, token: str) -> list[Route]:
    """Everything worth considering, before choosing the final three."""
    base = _directions([origin, dest], token, alternatives=True, source="mapbox")
    if not base:
        return []
    fastest = min(base, key=lambda r: r.duration_s)
    if len(select_routes(base)) >= MAX_ROUTES:
        return base

    detours = _detour_waypoints(fastest, origin, dest)

    def run(item):
        name, wps = item
        try:
            return _directions(wps, token, alternatives=False, source=name)
        except RoutingError as exc:
            log.warning("detour %s failed: %s", name, exc)
            return []

    with ThreadPoolExecutor(max_workers=len(detours)) as pool:
        extra = [r for routes in pool.map(run, detours) for r in routes]
    return base + extra


def select_routes(candidates: list[Route], limit: int = MAX_ROUTES) -> list[Route]:
    """Fastest first, then greedily the most different reasonable alternatives."""
    if not candidates:
        return []
    ordered = sorted(candidates, key=lambda r: r.duration_s)
    fastest = ordered[0]
    chosen = [fastest]
    pool = [
        r
        for r in ordered[1:]
        if r.duration_s <= fastest.duration_s * MAX_SLOWDOWN and r.distance_mi <= fastest.distance_mi * MAX_DETOUR
    ]
    while pool and len(chosen) < limit:
        # Similarity of a candidate = its worst overlap with anything already chosen.
        scored = []
        for r in pool:
            sim = max(max(overlap_fraction(r.coords, c.coords), overlap_fraction(c.coords, r.coords)) for c in chosen)
            scored.append((sim, r))
        sim, best = min(scored, key=lambda s: (s[0], s[1].duration_s))
        if sim >= DUPLICATE_OVERLAP:
            break  # everything left is a near-copy of a chosen route
        chosen.append(best)
        pool = [r for r in pool if r is not best]
    return chosen


def find_routes(origin: Coord, dest: Coord, token: str) -> list[Route]:
    if not token:
        raise RoutingError("routing is not configured (missing MAPBOX_TOKEN)")
    routes = select_routes(candidate_routes(origin, dest, token))
    if not routes:
        raise RoutingError("no drivable route found between those two places")
    return routes
