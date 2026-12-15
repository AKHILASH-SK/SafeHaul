"""Hourly weather from the US National Weather Service (free, no key, US only).

A backup source for when Open-Meteo's free daily limit is used up. Select it with
WEATHER_SOURCE=nws and go back by removing that setting.

Differences from Open-Meteo that matter here:

* One location needs two requests: /points (which forecast grid is this?) and then
  that grid's data. There is no batching, so places are fetched in parallel and
  grouped into coarse 0.25 degree (~17 mile) cells, which keeps a trip to ~100 cells.
* Values come as time intervals ("2026-12-15T06:00+00:00/PT6H"). Wind is repeated
  across its interval. Rain and snow are totals for the interval, so they are
  spread evenly over its hours to give an inches-per-hour rate.
* Units are converted to what the risk rules use: km/h to mph, mm to inches.

  wind = sustained wind speed (`windSpeed`)
  snow = snowfall depth (`snowfallAmount`)
  rain = liquid precipitation (`quantitativePrecipitation`) minus the liquid
         that fell as snow, assuming the usual 10 inches of snow per inch of water
"""

from __future__ import annotations

import logging
import math
import os
import re
import threading
import time
from concurrent.futures import ThreadPoolExecutor
from datetime import datetime, timedelta, timezone

import requests

from .weather import HourlySeries, WeatherError

log = logging.getLogger(__name__)

API_URL = "https://api.weather.gov"
TIMEOUT_S = 15
RETRY_DELAY_S = 1.0
MAX_WORKERS = 16
CELL_DEG = 0.25
KMH_TO_MPH = 0.621371
MM_PER_INCH = 25.4
SNOW_TO_WATER = 10.0

# NWS asks every client to identify itself. Set NWS_USER_AGENT to add your own contact.
USER_AGENT = os.environ.get("NWS_USER_AGENT") or "SafeHaul/1.0 (weather-aware truck routing demo)"

_DURATION = re.compile(r"^P(?:(\d+)D)?(?:T(?:(\d+)H)?(?:(\d+)M)?)?$")

# One pooled session: re-using TLS connections roughly halves the time per place.
_session = requests.Session()
_session.mount("https://", requests.adapters.HTTPAdapter(pool_connections=2, pool_maxsize=MAX_WORKERS))

_grid_urls: dict[tuple[float, float], str] = {}
_grid_lock = threading.Lock()


def cell_key(lat: float, lon: float) -> tuple[float, float]:
    return (round(round(lat / CELL_DEG) * CELL_DEG, 2), round(round(lon / CELL_DEG) * CELL_DEG, 2))


def _parse_valid_time(text: str) -> tuple[datetime, int]:
    """'2026-12-15T06:00:00+00:00/PT6H' -> (start in UTC, whole hours)."""
    start_s, _, dur_s = text.partition("/")
    m = _DURATION.match(dur_s)
    if not m:
        raise ValueError("unrecognised duration")
    days, hours, minutes = (int(g) if g else 0 for g in m.groups())
    total_h = max(1, days * 24 + hours + round(minutes / 60))
    return datetime.fromisoformat(start_s).astimezone(timezone.utc), total_h


def _hourly(layer: dict | None, start: datetime, n: int, *, spread: bool) -> list[float | None]:
    """One value per hour from `start`. `spread` divides a total over its interval's hours."""
    out: list[float | None] = [None] * n
    for item in (layer or {}).get("values", []):
        value = item.get("value")
        if value is None:
            continue
        try:
            t0, hours = _parse_valid_time(item["validTime"])
        except (KeyError, ValueError):
            continue
        per_hour = float(value) / hours if spread else float(value)
        first = int((t0 - start).total_seconds() // 3600)
        for i in range(first, first + hours):
            if 0 <= i < n:
                out[i] = per_hour
    return out


def _fill(values: list[float | None]) -> list[float]:
    """Carry the last known value forward, and the first known value backward."""
    known = next((v for v in values if v is not None), 0.0)
    filled: list[float] = []
    last = known
    for v in values:
        last = v if v is not None else last
        filled.append(last)
    return filled


def _series_from_grid(props: dict, start: datetime) -> HourlySeries:
    wind_layer = props.get("windSpeed") or {}
    ends = []
    for item in wind_layer.get("values", []):
        try:
            t0, hours = _parse_valid_time(item["validTime"])
        except (KeyError, ValueError):
            continue
        ends.append(t0 + timedelta(hours=hours))
    if not ends:
        raise WeatherError("weather service returned no hourly data")
    n = math.ceil((max(ends) - start).total_seconds() / 3600)
    if n < 1:
        raise WeatherError("weather service returned no hourly data")

    wind = _fill(_hourly(wind_layer, start, n, spread=False))
    qpf = _hourly(props.get("quantitativePrecipitation"), start, n, spread=True)
    snow = _hourly(props.get("snowfallAmount"), start, n, spread=True)

    wind_mph = tuple(v * KMH_TO_MPH for v in wind)
    snow_in = tuple((v or 0.0) / MM_PER_INCH for v in snow)
    rain_in = tuple(max((q or 0.0) / MM_PER_INCH - s / SNOW_TO_WATER, 0.0) for q, s in zip(qpf, snow_in))
    return HourlySeries(start=start, wind_mph=wind_mph, rain_in_hr=rain_in, snow_in_hr=snow_in)


def _get_json(url: str) -> dict:
    headers = {"User-Agent": USER_AGENT, "Accept": "application/geo+json"}
    last: WeatherError | None = None
    for attempt in range(2):
        try:
            resp = _session.get(url, headers=headers, timeout=TIMEOUT_S)
            if resp.status_code == 404:
                raise WeatherError("the US National Weather Service only covers the United States")
            if resp.status_code == 429 or resp.status_code >= 500:
                raise WeatherError(f"weather service busy (HTTP {resp.status_code}); please try again in a minute")
            if resp.status_code >= 400:
                raise WeatherError(f"weather request rejected: HTTP {resp.status_code}")
            return resp.json()
        except (requests.RequestException, ValueError) as exc:
            log.warning("NWS request failed (attempt %d): %s", attempt + 1, type(exc).__name__)
            last = WeatherError("could not reach the weather service; please try again in a moment")
        except WeatherError as exc:
            if "rejected" in str(exc) or "only covers" in str(exc):
                raise
            last = exc
        if attempt == 0:
            time.sleep(RETRY_DELAY_S)
    raise last  # type: ignore[misc]


def _grid_url(key: tuple[float, float]) -> str:
    with _grid_lock:
        cached = _grid_urls.get(key)
    if cached:
        return cached
    data = _get_json(f"{API_URL}/points/{key[0]:.4f},{key[1]:.4f}")
    url = (data.get("properties") or {}).get("forecastGridData")
    if not url:
        raise WeatherError("weather service returned no forecast grid")
    with _grid_lock:
        _grid_urls[key] = url
    return url


def _fetch_cell(key: tuple[float, float], start: datetime) -> HourlySeries:
    props = (_get_json(_grid_url(key)) or {}).get("properties") or {}
    return _series_from_grid(props, start)


def _nearest(key: tuple[float, float], done: dict[tuple[float, float], HourlySeries]) -> HourlySeries:
    best = min(done, key=lambda k: (k[0] - key[0]) ** 2 + (k[1] - key[1]) ** 2)
    return done[best]


def fetch_series(keys: list[tuple[float, float]], start: datetime) -> list[HourlySeries]:
    """A series for each cell key, all starting at `start` (a whole UTC hour).

    A cell that fails (NWS has occasional hiccups, and no coverage outside the US)
    borrows the nearest cell that worked, so one bad cell does not sink a whole trip.
    If none work, the first error is raised.
    """
    if not keys:
        return []

    def one(key: tuple[float, float]):
        try:
            return key, _fetch_cell(key, start), None
        except WeatherError as exc:
            return key, None, exc

    with ThreadPoolExecutor(max_workers=min(len(keys), MAX_WORKERS)) as pool:
        results = list(pool.map(one, keys))

    done = {k: s for k, s, _ in results if s is not None}
    if not done:
        raise next(e for _, _, e in results if e is not None)
    failed = len(keys) - len(done)
    if failed:
        log.warning("NWS: %d of %d cells failed; using nearest neighbours", failed, len(keys))
    return [done[k] if k in done else _nearest(k, done) for k in keys]
