"""Hourly weather from Open-Meteo (free, no API key).

* One HTTP request carries up to BATCH_SIZE locations and batches run in
  parallel, so a whole trip needs only a handful of calls.
* Each place is fetched once for a fixed 9-day window and cached for a while.
  That one forecast serves any departure time, and repeat trips along the same
  roads cost nothing, which keeps us well inside the free-tier rate limit.
* Units are requested in what the risk rules use (mph, inches), so no
  conversion happens here.

  wind = sustained 10 m wind speed (`wind_speed_10m`)
  rain = liquid rain + showers, in/hr (hourly totals are per hour)
  snow = snowfall depth, in/hr
"""

from __future__ import annotations

import contextvars
import logging
import os
import threading
import time
from concurrent.futures import ThreadPoolExecutor
from dataclasses import dataclass
from datetime import datetime, timedelta, timezone

import requests

from .risk import Weather

log = logging.getLogger(__name__)

API_URL = "https://api.open-meteo.com/v1/forecast"
BATCH_SIZE = 50
TIMEOUT_S = 20
HOURLY_VARS = "wind_speed_10m,rain,showers,snowfall"

WINDOW_BACK = timedelta(hours=3)  # allows departures a little in the past
WINDOW_FORWARD = timedelta(days=9)
CACHE_TTL_S = 30 * 60  # models refresh about hourly
CACHE_MAX = 4000
RETRY_DELAY_S = 1.5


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

    def trimmed(self, start: datetime, end: datetime) -> "HourlySeries":
        """The part of this series between `start` and `end` (hour resolution).

        If the window lies beyond the data, only the last hour is kept; callers
        notice via `len()` and flag it as outside the forecast.
        """
        i0 = max(0, int((start - self.start).total_seconds() // 3600))
        i1 = min(len(self), int((end - self.start).total_seconds() // 3600) + 1)
        if i0 >= i1:
            i0, i1 = max(len(self) - 1, 0), len(self)
        return HourlySeries(
            self.start + timedelta(hours=i0), self.wind_mph[i0:i1], self.rain_in_hr[i0:i1], self.snow_in_hr[i0:i1]
        )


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


def _retry_after_s(resp) -> float:
    """Seconds the server asked us to wait (0 if absent or unparsable)."""
    try:
        return float(resp.headers.get("Retry-After", 0))
    except (TypeError, ValueError, AttributeError):
        return 0.0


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
    last_error: WeatherError | None = None
    for attempt in range(2):
        try:
            resp = requests.get(API_URL, params=params, timeout=TIMEOUT_S)
            if resp.status_code == 429 and _retry_after_s(resp) > 600:
                raise WeatherError(
                    "the free weather forecast service has reached its daily limit; "
                    "please try again later"
                )
            if resp.status_code == 429 or resp.status_code >= 500:
                raise WeatherError(f"weather service busy (HTTP {resp.status_code}); please try again in a minute")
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
            log.warning("weather request failed (attempt %d): %s", attempt + 1, type(exc).__name__)
            last_error = WeatherError("could not reach the weather service; please try again in a moment")
        except WeatherError as exc:
            if "rejected" in str(exc):
                raise  # our request was wrong; retrying will not help
            last_error = exc
        if attempt == 0:
            time.sleep(RETRY_DELAY_S)
    raise last_error  # type: ignore[misc]


# --- cache -------------------------------------------------------------------

_cache: dict[tuple[str, float, float], tuple[float, HourlySeries]] = {}
_lock = threading.Lock()


def _key(lat: float, lon: float, src: str | None = None) -> tuple[float, float]:
    src = src or source()
    if src == "nws":
        from .weather_nws import cell_key  # lazy: weather_nws imports this module

        return cell_key(lat, lon)
    if src == "metno":
        from .weather_metno import cell_key

        return cell_key(lat, lon)
    # Open-Meteo's grid is ~10 km, so 0.05 degrees (~3.5 mi) loses nothing real.
    return (round(round(lat / 0.05) * 0.05, 2), round(round(lon / 0.05) * 0.05, 2))


def source() -> str:
    """The active weather source, from WEATHER_SOURCE:

    'open-meteo' (default, worldwide), 'metno' (MET Norway, worldwide), 'nws' (US National
    Weather Service, US only; the last two are backups for when Open-Meteo's free daily
    limit is used up) or 'synthetic' (dev/tests only).
    """
    chosen = os.environ.get("WEATHER_SOURCE", "").strip().lower()
    return chosen if chosen in ("nws", "metno", "synthetic") else "open-meteo"


def clear_cache() -> None:
    with _lock:
        _cache.clear()


# The source that actually produced the last forecast in this request (it differs from
# source() when the default service was down and the worldwide backup stepped in).
_used: contextvars.ContextVar[str | None] = contextvars.ContextVar("weather_used_source", default=None)


def used_source() -> str:
    """The source behind the forecast just fetched, for telling the user where the numbers came from."""
    return _used.get() or source()


def _fallback_enabled() -> bool:
    return os.environ.get("WEATHER_FALLBACK", "").strip().lower() not in ("off", "0", "false", "no")


def fetch_hourly(points: list[tuple[float, float]], start: datetime, end: datetime) -> list[HourlySeries]:
    """Forecast series for each (lat, lon), in the same order as `points`,
    trimmed to the hours between `start` and `end`.

    If the default service (Open-Meteo) is rate limited or down, MET Norway, which also
    covers the whole world, answers instead, so a trip still gets a real forecast.
    Turn that off with WEATHER_FALLBACK=off.
    """
    src = source()
    try:
        out = _fetch_hourly(points, start, end, src)
    except WeatherError as exc:
        if src != "open-meteo" or not _fallback_enabled() or "outside the forecast range" in str(exc):
            raise
        log.warning("Open-Meteo failed (%s); trying MET Norway", exc)
        try:
            out = _fetch_hourly(points, start, end, "metno")
        except WeatherError:
            raise exc from None  # the first error is the more useful one to show
        _used.set("metno")
        return out
    _used.set(src)
    return out


def _fetch_hourly(points: list[tuple[float, float]], start: datetime, end: datetime, src: str) -> list[HourlySeries]:
    if not points:
        return []

    now = datetime.now(timezone.utc)
    hour = now.replace(minute=0, second=0, microsecond=0)
    win_start, win_end = hour - WINDOW_BACK, hour + WINDOW_FORWARD
    start = max(start, win_start)
    end = min(max(end, start + timedelta(hours=1)), win_end)
    if start >= end:
        raise WeatherError("requested time is outside the forecast range")

    if src == "synthetic":
        from .weather_synthetic import series_for  # imported lazily: dev/test only

        start_h = start.replace(minute=0, second=0, microsecond=0)
        return [series_for(lat, lon, start_h, end) for lat, lon in points]

    keys = list(dict.fromkeys(_key(lat, lon, src) for lat, lon in points))
    t = time.monotonic()
    found: dict[tuple[float, float], HourlySeries] = {}
    with _lock:
        for k in keys:
            entry = _cache.get((src, *k))
            if entry and entry[0] >= t:
                found[k] = entry[1]
    missing = [k for k in keys if k not in found]

    if missing:
        if src == "nws":
            from .weather_nws import fetch_series  # lazy: weather_nws imports this module

            fetched = list(zip(missing, fetch_series(missing, win_start)))
        elif src == "metno":
            from .weather_metno import fetch_series as fetch_metno

            fetched = list(zip(missing, fetch_metno(missing, win_start)))
        else:
            batches = [missing[i : i + BATCH_SIZE] for i in range(0, len(missing), BATCH_SIZE)]
            with ThreadPoolExecutor(max_workers=min(len(batches), 6)) as pool:
                results = list(pool.map(lambda b: _fetch_batch(b, win_start, win_end), batches))
            fetched = [(k, s) for batch, series in zip(batches, results) for k, s in zip(batch, series)]
        with _lock:
            if len(_cache) + len(missing) > CACHE_MAX:
                _cache.clear()
            for k, s in fetched:
                found[k] = s
                _cache[(src, *k)] = (t + CACHE_TTL_S, s)

    return [found[_key(lat, lon, src)].trimmed(start, end) for lat, lon in points]
