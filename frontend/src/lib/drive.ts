import type { Checkpoint, RouteResult } from './types'

export const SPEEDS = [1, 2, 4] as const
export type Speed = (typeof SPEEDS)[number]

export interface RoutePoint {
  lon: number
  lat: number
  /** Compass direction of travel in degrees (0 = north). */
  bearing: number
}

const EARTH_MI = 3958.8
const rad = (d: number) => (d * Math.PI) / 180

function miles([lon1, lat1]: [number, number], [lon2, lat2]: [number, number]): number {
  const dLat = rad(lat2 - lat1)
  const dLon = rad(lon2 - lon1)
  const a = Math.sin(dLat / 2) ** 2 + Math.cos(rad(lat1)) * Math.cos(rad(lat2)) * Math.sin(dLon / 2) ** 2
  return 2 * EARTH_MI * Math.asin(Math.min(1, Math.sqrt(a)))
}

function bearing([lon1, lat1]: [number, number], [lon2, lat2]: [number, number]): number {
  const y = Math.sin(rad(lon2 - lon1)) * Math.cos(rad(lat2))
  const x = Math.cos(rad(lat1)) * Math.sin(rad(lat2)) - Math.sin(rad(lat1)) * Math.cos(rad(lat2)) * Math.cos(rad(lon2 - lon1))
  return ((Math.atan2(y, x) * 180) / Math.PI + 360) % 360
}

/** Where the truck is when it has covered `fraction` (0 to 1) of the route's length. */
export function pointAlong(geometry: [number, number][], fraction: number): RoutePoint | null {
  if (geometry.length === 0) return null
  if (geometry.length === 1) return { lon: geometry[0][0], lat: geometry[0][1], bearing: 0 }

  const lengths: number[] = []
  let total = 0
  for (let i = 1; i < geometry.length; i++) {
    const d = miles(geometry[i - 1], geometry[i])
    lengths.push(d)
    total += d
  }
  const f = Math.min(Math.max(fraction, 0), 1)
  let target = f * total
  for (let i = 0; i < lengths.length; i++) {
    const last = i === lengths.length - 1
    if (target <= lengths[i] || last) {
      const t = lengths[i] === 0 ? 0 : Math.min(target / lengths[i], 1)
      const [a, b] = [geometry[i], geometry[i + 1]]
      return { lon: a[0] + (b[0] - a[0]) * t, lat: a[1] + (b[1] - a[1]) * t, bearing: bearing(a, b) }
    }
    target -= lengths[i]
  }
  return null
}

/** The checkpoint whose stretch of road the truck is on (each stands for the miles around it). */
export function checkpointAt(route: Pick<RouteResult, 'checkpoints' | 'distance_mi'>, fraction: number): Checkpoint | null {
  const { checkpoints, distance_mi } = route
  if (checkpoints.length === 0) return null
  const miles = Math.min(Math.max(fraction, 0), 1) * distance_mi
  let end = 0
  for (const cp of checkpoints) {
    end += cp.segment_miles
    if (miles <= end) return cp
  }
  return checkpoints[checkpoints.length - 1]
}

/** Time of day at `fraction` of the way, assuming the same speed throughout (as the trip's ETAs do). */
export function etaAt(departureIso: string, durationS: number, fraction: number): Date {
  const f = Math.min(Math.max(fraction, 0), 1)
  return new Date(new Date(departureIso).getTime() + f * durationS * 1000)
}

/** Which forecast hour (0-based) the given time falls in, kept within the forecast. */
export function forecastFrame(startIso: string, at: Date, frames: number): number {
  const hours = Math.floor((at.getTime() - new Date(startIso).getTime()) / 3_600_000)
  return Math.min(Math.max(hours, 0), Math.max(frames - 1, 0))
}
