import { RISK, type RiskLevel } from './risk'
import type { Checkpoint, RouteResult } from './types'

/** Level (0-4) for a risk label such as "High"; anything unrecognised counts as Low. */
export function levelOfLabel(label: string): RiskLevel {
  return (RISK.find((r) => r.label === label)?.level ?? 0) as RiskLevel
}

export interface LevelShare {
  level: RiskLevel
  miles: number
  /** 0 to 1 of the route. */
  share: number
  seconds: number
}

/** How much of the route is at each risk level, always all five levels in order. */
export function levelBreakdown(route: Pick<RouteResult, 'checkpoints' | 'duration_s'>): LevelShare[] {
  const miles = [0, 0, 0, 0, 0]
  for (const cp of route.checkpoints) miles[cp.risk.level] += Math.max(cp.segment_miles, 0)
  const total = miles.reduce((a, b) => a + b, 0)
  return RISK.map((r) => {
    const share = total > 0 ? miles[r.level] / total : 0
    return { level: r.level, miles: miles[r.level], share, seconds: share * route.duration_s }
  })
}

/** Orders stops by overall level, then by how many conditions are bad, then by wind. */
function severity(cp: Checkpoint): number {
  const conditions = levelOfLabel(cp.risk.wind) + levelOfLabel(cp.risk.rain) + levelOfLabel(cp.risk.snow)
  return cp.risk.level * 1000 + conditions * 10 + cp.weather.wind_mph / 100
}

export interface Stretch {
  startMile: number
  endMile: number
  miles: number
  /** Worst level in the stretch. */
  level: RiskLevel
  /** Time of day at the first and last stop in it. */
  from: string
  to: string
  peakWindMph: number
  peakRainInHr: number
  peakSnowInHr: number
  /** The worst stop in it: shown on the map, and the source of the reasons. */
  worst: Checkpoint
  focusIndex: number
  stops: number
}

/** Runs of consecutive stops at `minLevel` or worse, with where, when and why. */
export function stretches(checkpoints: Checkpoint[], minLevel: RiskLevel = 2): Stretch[] {
  const out: Stretch[] = []
  let current: { cps: Checkpoint[]; start: number } | null = null
  let mile = 0

  const close = (endMile: number) => {
    if (!current) return
    const { cps, start } = current
    const worst = cps.reduce((a, b) => (severity(b) > severity(a) ? b : a))
    out.push({
      startMile: start,
      endMile,
      miles: endMile - start,
      level: worst.risk.level,
      from: cps[0].eta,
      to: cps[cps.length - 1].eta,
      peakWindMph: Math.max(...cps.map((c) => c.weather.wind_mph)),
      peakRainInHr: Math.max(...cps.map((c) => c.weather.rain_in_hr)),
      peakSnowInHr: Math.max(...cps.map((c) => c.weather.snow_in_hr)),
      worst,
      focusIndex: worst.index,
      stops: cps.length,
    })
    current = null
  }

  for (const cp of checkpoints) {
    const end = mile + Math.max(cp.segment_miles, 0)
    if (cp.risk.level >= minLevel) {
      if (!current) current = { cps: [], start: mile }
      current.cps.push(cp)
    } else {
      close(mile)
    }
    mile = end
  }
  close(mile)
  return out
}

export interface Peak {
  value: number
  mile: number
  eta: string
  index: number
  /** The risk level of this one condition at that stop. */
  level: RiskLevel
}

export interface Peaks {
  wind: Peak
  rain: Peak
  snow: Peak
  avgWindMph: number
  /** Stops with any measurable rain or snow, out of all stops. */
  wetStops: number
  stops: number
}

const WET_IN_HR = 0.005

/** The strongest wind, rain and snow along the route, and where and when. */
export function peaks(checkpoints: Checkpoint[]): Peaks | null {
  if (checkpoints.length === 0) return null
  const pick = (value: (c: Checkpoint) => number, level: (c: Checkpoint) => string): Peak => {
    const best = checkpoints.reduce((a, b) => (value(b) > value(a) ? b : a))
    return { value: value(best), mile: best.mile, eta: best.eta, index: best.index, level: levelOfLabel(level(best)) }
  }
  return {
    wind: pick((c) => c.weather.wind_mph, (c) => c.risk.wind),
    rain: pick((c) => c.weather.rain_in_hr, (c) => c.risk.rain),
    snow: pick((c) => c.weather.snow_in_hr, (c) => c.risk.snow),
    avgWindMph: checkpoints.reduce((a, c) => a + c.weather.wind_mph, 0) / checkpoints.length,
    wetStops: checkpoints.filter((c) => c.weather.rain_in_hr > WET_IN_HR || c.weather.snow_in_hr > WET_IN_HR).length,
    stops: checkpoints.length,
  }
}
