"""Small geometry helpers. Coordinates are (lon, lat) pairs, distances in miles."""

from __future__ import annotations

import math
from bisect import bisect_right

Coord = tuple[float, float]  # (lon, lat)

EARTH_RADIUS_MI = 3958.7613
MI_PER_DEG_LAT = math.pi / 180 * EARTH_RADIUS_MI


def haversine_mi(a: Coord, b: Coord) -> float:
    lon1, lat1, lon2, lat2 = map(math.radians, (a[0], a[1], b[0], b[1]))
    h = math.sin((lat2 - lat1) / 2) ** 2 + math.cos(lat1) * math.cos(lat2) * math.sin((lon2 - lon1) / 2) ** 2
    return 2 * EARTH_RADIUS_MI * math.asin(math.sqrt(h))


def cumulative_miles(coords: list[Coord]) -> list[float]:
    """Distance from the start to each vertex."""
    out = [0.0]
    for prev, cur in zip(coords, coords[1:]):
        out.append(out[-1] + haversine_mi(prev, cur))
    return out


def point_at(coords: list[Coord], cum: list[float], target_mi: float) -> Coord:
    """Point `target_mi` along the line (clamped to its ends)."""
    if target_mi <= 0:
        return coords[0]
    if target_mi >= cum[-1]:
        return coords[-1]
    i = bisect_right(cum, target_mi) - 1
    seg = cum[i + 1] - cum[i]
    t = 0.0 if seg == 0 else (target_mi - cum[i]) / seg
    (x1, y1), (x2, y2) = coords[i], coords[i + 1]
    return (x1 + (x2 - x1) * t, y1 + (y2 - y1) * t)


def bearing_deg(a: Coord, b: Coord) -> float:
    lon1, lat1, lon2, lat2 = map(math.radians, (a[0], a[1], b[0], b[1]))
    y = math.sin(lon2 - lon1) * math.cos(lat2)
    x = math.cos(lat1) * math.sin(lat2) - math.sin(lat1) * math.cos(lat2) * math.cos(lon2 - lon1)
    return (math.degrees(math.atan2(y, x)) + 360) % 360


def offset_point(origin: Coord, bearing: float, distance_mi: float) -> Coord:
    """Point `distance_mi` from `origin` along `bearing` (great circle)."""
    lon1, lat1 = math.radians(origin[0]), math.radians(origin[1])
    brg = math.radians(bearing)
    d = distance_mi / EARTH_RADIUS_MI
    lat2 = math.asin(math.sin(lat1) * math.cos(d) + math.cos(lat1) * math.sin(d) * math.cos(brg))
    lon2 = lon1 + math.atan2(math.sin(brg) * math.sin(d) * math.cos(lat1), math.cos(d) - math.sin(lat1) * math.sin(lat2))
    return (((math.degrees(lon2) + 540) % 360) - 180, math.degrees(lat2))


def densify(coords: list[Coord], step_mi: float) -> list[Coord]:
    """Resample a line so consecutive points are at most `step_mi` apart."""
    cum = cumulative_miles(coords)
    total = cum[-1]
    if total == 0:
        return [coords[0]]
    n = max(1, math.ceil(total / step_mi))
    return [point_at(coords, cum, total * i / n) for i in range(n + 1)]


def simplify(coords: list[Coord], tolerance_mi: float = 0.05) -> list[Coord]:
    """Ramer-Douglas-Peucker: drop points that barely change the line's shape.

    Keeps the drawn route within `tolerance_mi` of the original (default ~80 m)
    while cutting an 800-mile road from tens of thousands of points to a few thousand.
    """
    n = len(coords)
    if n < 3:
        return list(coords)
    lat0 = sum(c[1] for c in coords) / n
    cos_lat = math.cos(math.radians(lat0))
    xy = [(c[0] * cos_lat * MI_PER_DEG_LAT, c[1] * MI_PER_DEG_LAT) for c in coords]

    keep = [False] * n
    keep[0] = keep[-1] = True
    stack = [(0, n - 1)]
    while stack:
        lo, hi = stack.pop()
        (x1, y1), (x2, y2) = xy[lo], xy[hi]
        dx, dy = x2 - x1, y2 - y1
        length = math.hypot(dx, dy)
        far_i, far_d = -1, 0.0
        for i in range(lo + 1, hi):
            px, py = xy[i]
            if length == 0:
                d = math.hypot(px - x1, py - y1)
            else:
                d = abs(dy * (px - x1) - dx * (py - y1)) / length
            if d > far_d:
                far_i, far_d = i, d
        if far_d > tolerance_mi:
            keep[far_i] = True
            stack.extend(((lo, far_i), (far_i, hi)))
    return [c for c, k in zip(coords, keep) if k]


def overlap_fraction(a: list[Coord], b: list[Coord], tolerance_mi: float = 3.0, sample_mi: float = 5.0) -> float:
    """Share of line `a` that lies within `tolerance_mi` of line `b` (0..1).

    Uses a flat-earth projection and a grid index, so it is linear in the
    number of points. Fine for routes a few hundred miles long.
    """
    sample_a = densify(a, sample_mi)
    dense_b = densify(b, max(tolerance_mi / 2, 0.5))
    lat0 = sum(p[1] for p in sample_a + dense_b) / (len(sample_a) + len(dense_b))
    lon0 = sample_a[0][0]
    cos_lat = math.cos(math.radians(lat0))

    def proj(p: Coord) -> tuple[float, float]:
        return ((p[0] - lon0) * cos_lat * MI_PER_DEG_LAT, (p[1] - lat0) * MI_PER_DEG_LAT)

    grid: dict[tuple[int, int], list[tuple[float, float]]] = {}
    for p in dense_b:
        x, y = proj(p)
        grid.setdefault((int(x // tolerance_mi), int(y // tolerance_mi)), []).append((x, y))

    near = 0
    for p in sample_a:
        x, y = proj(p)
        cx, cy = int(x // tolerance_mi), int(y // tolerance_mi)
        found = False
        for dx in (-1, 0, 1):
            for dy in (-1, 0, 1):
                for qx, qy in grid.get((cx + dx, cy + dy), ()):
                    if (qx - x) ** 2 + (qy - y) ** 2 <= tolerance_mi**2:
                        found = True
                        break
                if found:
                    break
            if found:
                break
        near += found
    return near / len(sample_a)
