"""Corridor weather-risk grid for the 0-48 hour heatmap.

We sample points along (and a little to either side of) every route, fetch the
hourly forecast once, and rate each point for each of the next 48 hours using
the same rules as the checkpoints, so the heatmap and the route risk always agree.
"""

from __future__ import annotations

import math
from datetime import datetime, timedelta
from typing import Callable

from . import weather
from .geo import Coord, bearing_deg, cumulative_miles, offset_point, point_at
from .risk import assess

HOURS = 48  # slider runs 0..48, i.e. 49 frames
LATERAL_MI = 15.0  # corridor half-width
START_STEP_MI = 10.0
MAX_POINTS = 450  # keeps the weather lookup to a handful of requests
CELL_DEG = 0.1  # ~7 miles: finer than the forecast grid is pointless


def corridor_points(routes: list[list[Coord]], lateral_mi: float = LATERAL_MI, max_points: int = MAX_POINTS) -> list[Coord]:
    """Points along each route plus one parallel line either side, thinned to a grid."""
    step = START_STEP_MI
    while True:
        cells: dict[tuple[int, int], Coord] = {}
        for coords in routes:
            if len(coords) < 2:
                continue
            cum = cumulative_miles(coords)
            total = cum[-1]
            if total <= 0:
                continue
            n = max(1, math.ceil(total / step))
            for i in range(n + 1):
                at = total * i / n
                here = point_at(coords, cum, at)
                heading = bearing_deg(point_at(coords, cum, max(at - 3, 0)), point_at(coords, cum, min(at + 3, total)))
                for side in (-1, 0, 1):
                    p = here if side == 0 else offset_point(here, (heading + 90 * side) % 360, lateral_mi)
                    cells.setdefault((round(p[1] / CELL_DEG), round(p[0] / CELL_DEG)), p)
        if len(cells) <= max_points:
            return list(cells.values())
        step *= 1.4


def build_heatmap(
    routes: list[list[Coord]],
    depart_at: datetime,
    load_lb: float,
    *,
    weather_fetcher: Callable = weather.fetch_hourly,
) -> dict:
    points = corridor_points(routes)
    if not points:
        raise ValueError("no route geometry to sample")

    start = depart_at.replace(minute=0, second=0, microsecond=0)
    series = weather_fetcher([(lat, lon) for lon, lat in points], start, start + timedelta(hours=HOURS))
    frames = min(len(s) for s in series)
    frames = min(frames, HOURS + 1)

    out = []
    for (lon, lat), s in zip(points, series):
        levels = "".join(str(int(assess(s.weather_at_index(i), load_lb).level)) for i in range(frames))
        out.append([round(lat, 3), round(lon, 3), levels])

    return {
        "weather_source": weather.used_source(),
        "start": series[0].start.isoformat(),
        "frames": frames,
        "points": out,  # [lat, lon, "0120..."] one digit (risk level) per hour
    }
