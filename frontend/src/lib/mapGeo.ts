import type { Checkpoint, HeatmapResponse } from './types'
import { riskMeta } from './risk'

type GradientStop = number | string

/**
 * Mapbox `line-gradient` expression that colours a route by risk, one crisp
 * colour per checkpoint segment (no blending between levels).
 *
 * Each checkpoint stands for the road halfway to its neighbours, so segment
 * boundaries come from `segment_miles`, matching how the backend counts miles.
 */
export function buildRouteGradient(checkpoints: Pick<Checkpoint, 'segment_miles' | 'risk'>[], distanceMi: number): unknown[] {
  const EPS = 1e-6
  const stops: GradientStop[] = []
  let lastInput = -1
  const push = (input: number, color: string) => {
    // Mapbox needs strictly ascending inputs.
    const x = Math.min(Math.max(input, 0), 1)
    const safe = x <= lastInput ? lastInput + EPS : x
    if (safe > 1) return
    stops.push(safe, color)
    lastInput = safe
  }

  let cumulative = 0
  checkpoints.forEach((cp, i) => {
    const color = riskMeta(cp.risk.level).color
    if (i === 0) push(0, color)
    else push(cumulative / distanceMi - EPS, color)
    cumulative += cp.segment_miles
    if (i < checkpoints.length - 1) push(cumulative / distanceMi, riskMeta(checkpoints[i + 1].risk.level).color)
  })

  const lastColor = checkpoints.length ? riskMeta(checkpoints[checkpoints.length - 1].risk.level).color : riskMeta(0).color
  if (stops.length < 4) {
    return ['interpolate', ['linear'], ['line-progress'], 0, lastColor, 1, lastColor]
  }
  if (lastInput < 1) push(1, lastColor)
  return ['interpolate', ['linear'], ['line-progress'], ...stops]
}

export interface HeatFeature {
  type: 'Feature'
  properties: { w: number }
  geometry: { type: 'Point'; coordinates: [number, number] }
}

/** Points that are at risk during forecast hour `frame` (Low points are omitted). */
export function heatFeatures(points: HeatmapResponse['points'], frame: number): HeatFeature[] {
  const out: HeatFeature[] = []
  for (const [lat, lon, levels] of points) {
    const i = Math.min(Math.max(frame, 0), levels.length - 1)
    const w = levels.charCodeAt(i) - 48 // '0'..'4'
    if (w > 0) out.push({ type: 'Feature', properties: { w }, geometry: { type: 'Point', coordinates: [lon, lat] } })
  }
  return out
}

export type Bounds = [[number, number], [number, number]]

/** [[west, south], [east, north]] around every coordinate, or null if there are none. */
export function boundsOf(lines: [number, number][][]): Bounds | null {
  let w = Infinity, s = Infinity, e = -Infinity, n = -Infinity
  for (const line of lines) {
    for (const [lon, lat] of line) {
      if (lon < w) w = lon
      if (lon > e) e = lon
      if (lat < s) s = lat
      if (lat > n) n = lat
    }
  }
  return Number.isFinite(w) ? [[w, s], [e, n]] : null
}

/** Highest risk level among points at forecast hour `frame` (0 if none). */
export function worstAtFrame(points: HeatmapResponse['points'], frame: number): number {
  let worst = 0
  for (const [, , levels] of points) {
    const w = levels.charCodeAt(Math.min(Math.max(frame, 0), levels.length - 1)) - 48
    if (w > worst) worst = w
  }
  return worst
}
