"""Deterministic fake weather for local development and automated tests.

Enabled only with the environment variable WEATHER_SOURCE=synthetic. The real
forecast (Open-Meteo) is always the default, and the API/UI report which source
was used, so synthetic data can never be mistaken for the real thing.

The model is two smooth "storm cells" anchored to the current hour, so a trip
started any time soon will cross one:

* a fast winter storm drifting east over the Rockies / High Plains, with wind
  and snow (rain south of 39 degrees N);
* a slower, pulsing system over Minnesota / the Dakotas.
"""

from __future__ import annotations

import math
from datetime import datetime, timedelta, timezone

from .weather import HourlySeries


def _cell(lat: float, lon: float, c_lat: float, c_lon: float, s_lat: float, s_lon: float) -> float:
    return math.exp(-(((lat - c_lat) ** 2) / (2 * s_lat**2) + ((lon - c_lon) ** 2) / (2 * s_lon**2)))


def sample(lat: float, lon: float, hours_from_now: float) -> tuple[float, float, float]:
    """(wind mph, rain in/hr, snow in/hr) at a place and time."""
    h = hours_from_now
    g1 = _cell(lat, lon, 41.0, -113.0 + 0.45 * h, 2.2, 2.4)
    g2 = _cell(lat, lon, 46.5, -95.5, 2.0, 3.0) * (0.55 + 0.45 * math.sin(h / 7.0))

    wind = 7 + 52 * g1 + 36 * g2
    precip = 3.6 * g1**1.4 + 1.3 * g2**1.4
    if lat >= 39:
        rain, snow = 0.0, precip
    else:
        rain, snow = precip * 0.3, 0.0
    return round(wind, 1), round(rain, 3), round(snow, 3)


def series_for(lat: float, lon: float, start: datetime, end: datetime) -> HourlySeries:
    now = datetime.now(timezone.utc).replace(minute=0, second=0, microsecond=0)
    count = int((end - start).total_seconds() // 3600) + 1
    vals = [sample(lat, lon, (start + timedelta(hours=i) - now).total_seconds() / 3600) for i in range(count)]
    return HourlySeries(
        start=start,
        wind_mph=tuple(v[0] for v in vals),
        rain_in_hr=tuple(v[1] for v in vals),
        snow_in_hr=tuple(v[2] for v in vals),
    )
