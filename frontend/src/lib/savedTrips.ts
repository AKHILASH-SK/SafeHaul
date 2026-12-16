import { ApiError, createSavedTrip, listSavedTrips, removeSavedTrip } from './api'
import { shortPlace } from './format'
import { MAX_SPACING_MI, MIN_SPACING_MI } from './spacing'
import type { Interval, Place, TripRequest } from './types'

/** Keeps one person's list small. The server enforces the same limit. */
export const MAX_SAVED_TRIPS = 50

export interface SavedTrip {
  id: string
  title: string
  origin: Place
  destination: Place
  load_lb: number
  interval_mi: Interval
  createdAt: Date | null
}

export function tripTitle(origin: Place, destination: Place): string {
  return `${shortPlace(origin.label)} to ${shortPlace(destination.label)}`.slice(0, 120)
}

function parsePlace(v: unknown): Place | null {
  if (!v || typeof v !== 'object') return null
  const { lat, lon, label } = v as Record<string, unknown>
  if (typeof lat !== 'number' || typeof lon !== 'number' || typeof label !== 'string') return null
  if (!Number.isFinite(lat) || !Number.isFinite(lon) || Math.abs(lat) > 90 || Math.abs(lon) > 180) return null
  return { lat, lon, label }
}

function parseDate(v: unknown): Date | null {
  if (v instanceof Date) return v
  if (typeof v === 'string') {
    const d = new Date(v)
    return Number.isNaN(d.getTime()) ? null : d
  }
  return null
}

/** Checks data from the API (or router state) before the app trusts it. */
export function parseSavedTrip(id: string, data: unknown): SavedTrip | null {
  if (!data || typeof data !== 'object') return null
  const d = data as Record<string, unknown>
  const origin = parsePlace(d.origin)
  const destination = parsePlace(d.destination)
  const load = d.load_lb
  const interval = d.interval_mi
  if (!origin || !destination) return null
  if (typeof load !== 'number' || !Number.isInteger(load) || load < 0 || load > 120_000) return null
  if (typeof interval !== 'number' || !Number.isFinite(interval) || interval < MIN_SPACING_MI || interval > MAX_SPACING_MI) return null
  return {
    id,
    title: typeof d.title === 'string' && d.title ? d.title : tripTitle(origin, destination),
    origin,
    destination,
    load_lb: load,
    interval_mi: interval,
    createdAt: parseDate(d.created_at ?? d.createdAt),
  }
}

export function sameTrip(a: Pick<SavedTrip, 'origin' | 'destination' | 'load_lb' | 'interval_mi'>, b: typeof a): boolean {
  const near = (p: Place, q: Place) => Math.abs(p.lat - q.lat) < 0.005 && Math.abs(p.lon - q.lon) < 0.005
  return near(a.origin, b.origin) && near(a.destination, b.destination) && a.load_lb === b.load_lb && a.interval_mi === b.interval_mi
}

export async function listTrips(token: string): Promise<SavedTrip[]> {
  const raw = await listSavedTrips(token)
  return raw.flatMap((item) => {
    const id = (item as { id?: unknown } | null)?.id
    const trip = typeof id === 'string' ? parseSavedTrip(id, item) : null
    return trip ? [trip] : []
  })
}

/** Saves a trip you checked. The server refuses duplicates and a full list, with a message to show. */
export async function saveTrip(token: string, req: TripRequest): Promise<void> {
  await createSavedTrip(token, {
    origin: req.origin,
    destination: req.destination,
    load_lb: req.load_lb,
    interval_mi: req.interval_mi,
  })
}

export async function deleteTrip(token: string, id: string): Promise<void> {
  await removeSavedTrip(token, id)
}

/** The server's own messages are written for people ("Verify your email…"), so show those. */
export function describeSaveError(err: unknown): string {
  if (err instanceof ApiError && err.kind !== 'validation' && err.message) return err.message
  if (err instanceof Error && err.name === 'AuthFailure') return err.message
  return 'Could not save the trip. Please try again.'
}
