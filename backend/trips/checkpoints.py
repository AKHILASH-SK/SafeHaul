"""Place weather checkpoints along a route and estimate when the truck gets there."""

from __future__ import annotations

from dataclasses import dataclass
from datetime import datetime, timedelta

from .geo import Coord, cumulative_miles, point_at

# People can pick any spacing from 5 miles up to 100; 10, 25 and 50 are the usual choices.
MIN_INTERVAL_MI = 5.0
MAX_INTERVAL_MI = 100.0
# A very long trip at a very small spacing would mean thousands of weather lookups.
MAX_CHECKPOINTS_PER_ROUTE = 400


@dataclass(frozen=True)
class Checkpoint:
    index: int
    mile: float  # distance from the origin
    lon: float
    lat: float
    eta: datetime
    segment_miles: float  # stretch of road this checkpoint stands for


def checkpoint_miles(distance_mi: float, interval_mi: float) -> list[float]:
    """0, interval, 2*interval ... and always the destination itself."""
    miles = []
    m = 0.0
    while m < distance_mi - 1e-6:
        miles.append(round(m, 4))
        m += interval_mi
    # Avoid a pointless checkpoint a few feet before the destination.
    if miles and distance_mi - miles[-1] < min(1.0, interval_mi / 10):
        miles.pop()
    miles.append(round(distance_mi, 4))
    return miles


def sample_checkpoints(
    coords: list[Coord],
    distance_mi: float,
    duration_s: float,
    depart_at: datetime,
    interval_mi: float,
) -> list[Checkpoint]:
    """Checkpoints every `interval_mi`, with ETAs and the road each one covers.

    * Position: the routing API's drawn line can be slightly shorter than its
      reported distance, so we place points by *fraction* of the line.
    * ETA: the truck is assumed to travel at the route's average speed.
    * Coverage: each checkpoint speaks for the road halfway to its neighbours,
      so Severe/High miles add up to the true route length.
    """
    if distance_mi <= 0 or len(coords) < 2:
        raise ValueError("route has no length")

    cum = cumulative_miles(coords)
    line_len = cum[-1]
    miles = checkpoint_miles(distance_mi, interval_mi)

    bounds = [0.0] + [(a + b) / 2 for a, b in zip(miles, miles[1:])] + [distance_mi]
    out = []
    for i, mile in enumerate(miles):
        frac = mile / distance_mi
        lon, lat = point_at(coords, cum, frac * line_len)
        out.append(
            Checkpoint(
                index=i,
                mile=mile,
                lon=lon,
                lat=lat,
                eta=depart_at + timedelta(seconds=duration_s * frac),
                segment_miles=bounds[i + 1] - bounds[i],
            )
        )
    return out
