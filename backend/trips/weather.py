"""Hourly weather from Open-Meteo (free, no API key).

One HTTP request carries up to BATCH_SIZE locations, and batches run in
parallel, so a whole trip needs only a handful of calls.

Units are requested directly in the units the risk rules use:
mph for wind and inches for precipitation, so no conversion happens here.

* wind  = sustained 10 m wind speed (`wind_speed_10m`)
* rain  = liquid rain + showers, in/hr (hourly totals are per hour)
* snow  = snowfall depth, in/hr
"""

from __future__ import annotations

import logging
from concurrent.futures import ThreadPoolExecutor
from dataclasses import dataclass
from datetime import datetime, timedelta, timezone

import requests

from .risk import Weather

log = logging.getLogger(__name__)

API_URL = "https://api.open-meteo.com/v1/forecast"
BATCH_SIZE = 50
TIMEOUT_S = 20
MAX_HORIZON = timedelta(days=15)  # Open-Meteo serves up to 16 days ahead
HOURLY_VARS = "wind_speed_10m,rain,showers,snowfall"


class WeatherError(Exception):
    """The weather service failed or returned something unusable."""


@dataclass(frozen=True)
class HourlySeries:
    """Hour-by-hour forecast for one location. `start` is the first hour (UTC)."""

    start: datetime
    wind_mph: tuple[float, ...]
    rain_in_hr: tuple[float, ...]
    snow_in_hr: tuple[float, ...]

    def __len__(self) -> int:
        return len(self.wind_mph)

    def at(self, when: datetime) -> Weather:
        """Forecast for the hour nearest `when`, clamped to the data we have."""
        hours = (when - self.start).total_seconds() / 3600
        i = min(max(round(hours), 0), len(self) - 1)
        return self.weather_at_index(i)

    def weather_at_index(self, i: int) -> Weather:
        return Weather(wind_mph=self.wind_mph[i], rain_in_hr=self.rain_in_hr[i], snow_in_hr=self.snow_in_hr[i])


def _num(v) -> float:
    return float(v) if v is not None else 0.0


def _parse_location(payload: dict) -> HourlySeries:
    hourly = payload.get("hourly") or {}
    times = hourly.get("time") or []
    if not times:
        raise WeatherError("weather service returned no hourly data")
    start = datetime.fromisoformat(times[0]).replace(tzinfo=timezone.utc)
    n = len(times)
    rain = [_num(a) + _num(b) for a, b in zip(hourly.get("rain", [None] * n), hourly.get("showers", [None] * n))]
    return HourlySeries(
        start=start,
        wind_mph=tuple(_num(v) for v in hourly.get("wind_speed_10m", [None] * n)),
        rain_in_hr=tuple(rain),
        snow_in_hr=tuple(_num(v) for v in hourly.get("snowfall", [None] * n)),
    )


def _fmt_hour(dt: datetime) -> str:
    return dt.astimezone(timezone.utc).strftime("%Y-%m-%dT%H:00")


def _fetch_batch(points: list[tuple[float, float]], start: datetime, end: datetime) -> list[HourlySeries]:
    params = {
        "latitude": ",".join(f"{lat:.4f}" for lat, _ in points),
        "longitude": ",".join(f"{lon:.4f}" for _, lon in points),
        "hourly": HOURLY_VARS,
        "wind_speed_unit": "mph",
        "precipitation_unit": "inch",
        "timezone": "GMT",
        "start_hour": _fmt_hour(start),
        "end_hour": _fmt_hour(end),
    }
    last_error: Exception | None = None
    for attempt in range(2):
        try:
            resp = requests.get(API_URL, params=params, timeout=TIMEOUT_S)
            if resp.status_code == 429 or resp.status_code >= 500:
                raise WeatherError(f"weather service busy (HTTP {resp.status_code})")
            if resp.status_code >= 400:
                try:
                    reason = resp.json().get("reason")
                except ValueError:
                    reason = None
                raise WeatherError(f"weather request rejected: {reason or f'HTTP {resp.status_code}'}")
            data = resp.json()
            items = data if isinstance(data, list) else [data]
            if len(items) != len(points):
                raise WeatherError("weather service returned the wrong number of locations")
            return [_parse_location(item) for item in items]
        except (requests.RequestException, ValueError) as exc:
            last_error = WeatherError(f"could not reach weather service: {exc}")
        except WeatherError as exc:
            last_error = exc
            if "rejected" in str(exc):
                raise
    raise last_error  # type: ignore[misc]


def _round_key(lat: float, lon: float) -> tuple[float, float]:
    # Open-Meteo's grid is ~10 km, so nearby checkpoints can share one lookup.
    return (round(lat, 2), round(lon, 2))


def fetch_hourly(points: list[tuple[float, float]], start: datetime, end: datetime) -> list[HourlySeries]:
    """Forecast series for each (lat, lon), in the same order as `points`.

    The window is clamped to what the service offers; duplicate/near-identical
    points are looked up once.
    """
    if not points:
        return []
    now = datetime.now(timezone.utc)
    start = max(start, now - timedelta(hours=24))
    end = min(max(end, start + timedelta(hours=1)), now + MAX_HORIZON)
    if start >= end:
        raise WeatherError("requested time is outside the forecast range")

    unique: dict[tuple[float, float], int] = {}
    for lat, lon in points:
        unique.setdefault(_round_key(lat, lon), len(unique))
    keys = list(unique)
    batches = [keys[i : i + BATCH_SIZE] for i in range(0, len(keys), BATCH_SIZE)]

    with ThreadPoolExecutor(max_workers=min(len(batches), 6)) as pool:
        results = list(pool.map(lambda b: _fetch_batch(b, start, end), batches))
    flat = [series for batch in results for series in batch]
    return [flat[unique[_round_key(lat, lon)]] for lat, lon in points]
