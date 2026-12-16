"""Hourly weather from MET Norway's Locationforecast (free, no key, worldwide).

A backup source for when Open-Meteo's free daily limit is used up, and the one to use
outside the United States (the National Weather Service source covers only the US).
Select it with WEATHER_SOURCE=metno and go back by removing that setting.

How the data maps onto what the risk rules use:

  wind = wind speed at 10 m (`wind_speed`, metres per second -> mph), held until the
         next forecast step
  rain = `precipitation_amount` over the next hour (or the next 6 hours, spread evenly
         over them later in the forecast), millimetres -> inches per hour
  snow = the same precipitation when the air temperature is at or below freezing,
         converted at the usual 10 inches of snow per inch of water

MET Norway asks every client to identify itself and to stay under 20 requests a
second. One place is one request, grouped into 0.2 degree (~14 mile) cells and fetched
by a small pool of workers.
"""

from __future__ import annotations

import logging
import math
import os
import time
from concurrent.futures import ThreadPoolExecutor
from datetime import datetime, timedelta, timezone

import requests

from .weather import HourlySeries, WeatherError

log = logging.getLogger(__name__)

API_URL = "https://api.met.no/weatherapi/locationforecast/2.0/compact"
TIMEOUT_S = 15
RETRY_DELAY_S = 1.0
MAX_WORKERS = 6
CELL_DEG = 0.2
MS_TO_MPH = 2.236936
MM_PER_INCH = 25.4
SNOW_TO_WATER = 10.0
FREEZING_C = 0.5  # at or below this, precipitation is counted as snow

USER_AGENT = os.environ.get("METNO_USER_AGENT") or "SafeHaul/1.0 github.com/AKHILASH-SK/SafeHaul"

_session = requests.Session()
_session.mount("https://", requests.adapters.HTTPAdapter(pool_connections=2, pool_maxsize=MAX_WORKERS))


def cell_key(lat: float, lon: float) -> tuple[float, float]:
    return (round(round(lat / CELL_DEG) * CELL_DEG, 2), round(round(lon / CELL_DEG) * CELL_DEG, 2))


def _step_hours(entries: list[dict], i: int) -> int:
    """How many hours forecast step `i` stands for (the gap to the next step)."""
    if i + 1 < len(entries):
        t0 = datetime.fromisoformat(entries[i]["time"].replace("Z", "+00:00"))
        t1 = datetime.fromisoformat(entries[i + 1]["time"].replace("Z", "+00:00"))
        return max(1, round((t1 - t0).total_seconds() / 3600))
    return 1


def _series_from_forecast(payload: dict, start: datetime) -> HourlySeries:
    entries = (payload.get("properties") or {}).get("timeseries") or []
    if not entries:
        raise WeatherError("weather service returned no hourly data")

    wind: list[float | None] = []
    rain: list[float | None] = []
    snow: list[float | None] = []
    first: datetime | None = None
    for i, entry in enumerate(entries):
        try:
            t = datetime.fromisoformat(entry["time"].replace("Z", "+00:00")).astimezone(timezone.utc)
            data = entry["data"]
            details = data["instant"]["details"]
            speed = float(details["wind_speed"]) * MS_TO_MPH
            temp = details.get("air_temperature")
        except (KeyError, TypeError, ValueError):
            continue
        if first is None:
            first = t
        span = _step_hours(entries, i)
        # Hourly steps carry the next hour's total; coarser steps carry a 6 or 12 hour total.
        mm_per_hr = 0.0
        for key, hours in (("next_1_hours", 1), ("next_6_hours", 6), ("next_12_hours", 12)):
            amount = (data.get(key) or {}).get("details", {}).get("precipitation_amount")
            if amount is not None:
                mm_per_hr = float(amount) / hours
                break
        is_snow = temp is not None and float(temp) <= FREEZING_C
        offset = int((t - first).total_seconds() // 3600)
        while len(wind) < offset + span:
            wind.append(None)
            rain.append(None)
            snow.append(None)
        for h in range(offset, offset + span):
            wind[h] = speed
            inches = mm_per_hr / MM_PER_INCH
            rain[h] = 0.0 if is_snow else inches
            snow[h] = inches * SNOW_TO_WATER if is_snow else 0.0

    if first is None or not wind:
        raise WeatherError("weather service returned no hourly data")

    # Line the hours up with `start`: carry the first value back and the last value forward.
    shift = int((first - start).total_seconds() // 3600)
    end_hours = shift + len(wind)
    n = max(end_hours, 1)

    def align(values: list[float | None]) -> tuple[float, ...]:
        known = [v for v in values if v is not None]
        if not known:
            return (0.0,) * n
        out: list[float] = []
        for h in range(n):
            j = h - shift
            j = min(max(j, 0), len(values) - 1)
            v = values[j]
            while v is None and j > 0:
                j -= 1
                v = values[j]
            out.append(v if v is not None else known[0])
        return tuple(out)

    return HourlySeries(start=start, wind_mph=align(wind), rain_in_hr=align(rain), snow_in_hr=align(snow))


def _get_json(lat: float, lon: float) -> dict:
    headers = {"User-Agent": USER_AGENT, "Accept": "application/json"}
    params = {"lat": f"{lat:.4f}", "lon": f"{lon:.4f}"}
    last: WeatherError | None = None
    for attempt in range(2):
        try:
            resp = _session.get(API_URL, params=params, headers=headers, timeout=TIMEOUT_S)
            if resp.status_code == 429 or resp.status_code >= 500:
                raise WeatherError(f"weather service busy (HTTP {resp.status_code}); please try again in a minute")
            if resp.status_code >= 400:
                raise WeatherError(f"weather request rejected: HTTP {resp.status_code}")
            return resp.json()
        except (requests.RequestException, ValueError) as exc:
            log.warning("MET Norway request failed (attempt %d): %s", attempt + 1, type(exc).__name__)
            last = WeatherError("could not reach the weather service; please try again in a moment")
        except WeatherError as exc:
            if "rejected" in str(exc):
                raise
            last = exc
        if attempt == 0:
            time.sleep(RETRY_DELAY_S)
    raise last  # type: ignore[misc]


def _fetch_cell(key: tuple[float, float], start: datetime) -> HourlySeries:
    return _series_from_forecast(_get_json(key[0], key[1]), start)


def _nearest(key: tuple[float, float], done: dict[tuple[float, float], HourlySeries]) -> HourlySeries:
    best = min(done, key=lambda k: (k[0] - key[0]) ** 2 + (k[1] - key[1]) ** 2)
    return done[best]


def fetch_series(keys: list[tuple[float, float]], start: datetime) -> list[HourlySeries]:
    """A series for each cell key, all starting at `start` (a whole UTC hour).

    A cell that fails borrows the nearest cell that worked, so one hiccup does not sink
    a whole trip. If none work, the first error is raised.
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
        log.warning("MET Norway: %d of %d cells failed; using nearest neighbours", failed, len(keys))
    return [done[k] if k in done else _nearest(k, done) for k in keys]
