"""Weather risk classification for a single checkpoint.

Pure functions only: no Django, no network. Everything here is unit-tested.

Boundary convention
-------------------
The spec's table has ranges that touch (e.g. rain "0.10-0.25" then "0.25-0.50")
so we pick one rule and apply it everywhere:

* Wind (mph) is a lower-bound table:   >=25 Moderate, >=35 High, >=45 Severe, >=55 No Travel.
* Rain / snow (in/hr): "<" for Low and ">" for No Travel are given explicitly, so
  Low is strictly below the first limit and No Travel strictly above the last.
  Shared edges (0.25, 0.50, 1.00 ...) belong to the *lower* level (upper-inclusive).
"""

from __future__ import annotations

from dataclasses import dataclass
from enum import IntEnum


class Risk(IntEnum):
    """Ordered so that max() gives the worst level."""

    LOW = 0
    MODERATE = 1
    HIGH = 2
    SEVERE = 3
    NO_TRAVEL = 4

    @property
    def label(self) -> str:
        return self.name.replace("_", " ").title()


# --- Thresholds --------------------------------------------------------------

# Wind: lower bounds of Moderate, High, Severe, No Travel.
WIND_MPH_LIMITS = (25.0, 35.0, 45.0, 55.0)

# Rain / snow: upper limits of Low (exclusive), Moderate, High, Severe (inclusive).
# Anything above the last one is No Travel.
RAIN_IN_HR_LIMITS = (0.10, 0.25, 0.50, 1.00)
SNOW_IN_HR_LIMITS = (0.5, 1.0, 2.0, 3.0)

# --- Load rules --------------------------------------------------------------

HEAVY_LOAD_LB = 30_000  # 45-54 mph wind + load above this  -> No Travel
VERY_HEAVY_LOAD_LB = 40_000  # 35-44 mph wind + load above this -> Severe


@dataclass(frozen=True)
class Weather:
    wind_mph: float
    rain_in_hr: float
    snow_in_hr: float


@dataclass(frozen=True)
class RiskResult:
    level: Risk
    wind: Risk  # after load rules
    rain: Risk
    snow: Risk
    reasons: tuple[str, ...]  # human-readable, shown in the UI


def classify_wind(wind_mph: float) -> Risk:
    low_to_mod, mod_to_high, high_to_severe, severe_to_nt = WIND_MPH_LIMITS
    if wind_mph >= severe_to_nt:
        return Risk.NO_TRAVEL
    if wind_mph >= high_to_severe:
        return Risk.SEVERE
    if wind_mph >= mod_to_high:
        return Risk.HIGH
    if wind_mph >= low_to_mod:
        return Risk.MODERATE
    return Risk.LOW


def _classify_precip(value: float, limits: tuple[float, float, float, float]) -> Risk:
    low, moderate, high, severe = limits
    if value < low:
        return Risk.LOW
    if value <= moderate:
        return Risk.MODERATE
    if value <= high:
        return Risk.HIGH
    if value <= severe:
        return Risk.SEVERE
    return Risk.NO_TRAVEL


def classify_rain(rain_in_hr: float) -> Risk:
    return _classify_precip(rain_in_hr, RAIN_IN_HR_LIMITS)


def classify_snow(snow_in_hr: float) -> Risk:
    return _classify_precip(snow_in_hr, SNOW_IN_HR_LIMITS)


def apply_load_rules(wind_mph: float, base: Risk, load_lb: float) -> Risk:
    """Raise the wind risk for heavy loads. Never lowers it."""
    if wind_mph >= WIND_MPH_LIMITS[3]:
        return Risk.NO_TRAVEL  # >=55 mph: No Travel for any load
    if wind_mph >= WIND_MPH_LIMITS[2] and load_lb > HEAVY_LOAD_LB:
        return max(base, Risk.NO_TRAVEL)  # 45-54 mph + >30,000 lb
    if wind_mph >= WIND_MPH_LIMITS[1] and load_lb > VERY_HEAVY_LOAD_LB:
        return max(base, Risk.SEVERE)  # 35-44 mph + >40,000 lb
    return base


def assess(weather: Weather, load_lb: float) -> RiskResult:
    """Overall risk at a checkpoint = worst of wind (with load rules), rain, snow."""
    wind_base = classify_wind(weather.wind_mph)
    wind = apply_load_rules(weather.wind_mph, wind_base, load_lb)
    rain = classify_rain(weather.rain_in_hr)
    snow = classify_snow(weather.snow_in_hr)
    level = max(wind, rain, snow)

    reasons: list[str] = []
    if wind > Risk.LOW:
        text = f"Wind {weather.wind_mph:.0f} mph: {wind.label}"
        if wind > wind_base:
            text += f" (raised from {wind_base.label} by {load_lb:,.0f} lb load)"
        reasons.append(text)
    if rain > Risk.LOW:
        reasons.append(f"Rain {weather.rain_in_hr:.2f} in/hr: {rain.label}")
    if snow > Risk.LOW:
        reasons.append(f"Snow {weather.snow_in_hr:.2f} in/hr: {snow.label}")
    if not reasons:
        reasons.append("Conditions are favourable")

    return RiskResult(level=level, wind=wind, rain=rain, snow=snow, reasons=tuple(reasons))
