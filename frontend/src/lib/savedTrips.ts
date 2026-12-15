import { shortPlace } from './format'
import { loadFirestore } from './firebase'
import type { Interval, Place, TripRequest } from './types'

/** Keeps one person's list, and the Firestore query, small. Mirrored in firestore.rules. */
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

export class SavedTripError extends Error {}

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
  const toDate = (v as { toDate?: unknown } | null)?.toDate
  return typeof toDate === 'function' ? (toDate.call(v) as Date) : null
}

/** Checks data from the database (or router state) before the app trusts it. */
export function parseSavedTrip(id: string, data: unknown): SavedTrip | null {
  if (!data || typeof data !== 'object') return null
  const d = data as Record<string, unknown>
  const origin = parsePlace(d.origin)
  const destination = parsePlace(d.destination)
  const load = d.load_lb
  const interval = d.interval_mi
  if (!origin || !destination) return null
  if (typeof load !== 'number' || !Number.isInteger(load) || load < 0 || load > 120_000) return null
  if (interval !== 10 && interval !== 25 && interval !== 50) return null
  return {
    id,
    title: typeof d.title === 'string' && d.title ? d.title : tripTitle(origin, destination),
    origin,
    destination,
    load_lb: load,
    interval_mi: interval,
    createdAt: parseDate(d.createdAt),
  }
}

export function sameTrip(a: Pick<SavedTrip, 'origin' | 'destination' | 'load_lb' | 'interval_mi'>, b: typeof a): boolean {
  const near = (p: Place, q: Place) => Math.abs(p.lat - q.lat) < 0.005 && Math.abs(p.lon - q.lon) < 0.005
  return near(a.origin, b.origin) && near(a.destination, b.destination) && a.load_lb === b.load_lb && a.interval_mi === b.interval_mi
}

export async function listTrips(uid: string): Promise<SavedTrip[]> {
  const { db, mod } = await loadFirestore()
  const q = mod.query(mod.collection(db, 'users', uid, 'trips'), mod.orderBy('createdAt', 'desc'), mod.limit(MAX_SAVED_TRIPS))
  const snap = await mod.getDocs(q)
  return snap.docs.flatMap((d) => {
    const trip = parseSavedTrip(d.id, d.data())
    return trip ? [trip] : []
  })
}

/** Saves a trip you checked. Refuses duplicates and a full list, with a message to show. */
export async function saveTrip(uid: string, req: TripRequest): Promise<void> {
  const existing = await listTrips(uid)
  const candidate = { origin: req.origin, destination: req.destination, load_lb: req.load_lb, interval_mi: req.interval_mi }
  if (existing.some((t) => sameTrip(t, candidate))) throw new SavedTripError('This trip is already in your saved trips.')
  if (existing.length >= MAX_SAVED_TRIPS) {
    throw new SavedTripError(`You can keep up to ${MAX_SAVED_TRIPS} trips. Delete one to save another.`)
  }
  const { db, mod } = await loadFirestore()
  await mod.addDoc(mod.collection(db, 'users', uid, 'trips'), {
    title: tripTitle(req.origin, req.destination),
    ...candidate,
    createdAt: mod.serverTimestamp(),
  })
}

export async function deleteTrip(uid: string, id: string): Promise<void> {
  const { db, mod } = await loadFirestore()
  await mod.deleteDoc(mod.doc(db, 'users', uid, 'trips', id))
}

/** Firestore refuses writes for rule or network reasons; say what the person can do about it. */
export function describeSaveError(err: unknown): string {
  if (err instanceof SavedTripError) return err.message
  const code = (err as { code?: string } | null)?.code
  if (code === 'permission-denied') return 'Saving was refused. Verify your email address first, then try again.'
  if (code === 'unavailable' || code === 'failed-precondition') return 'Could not reach the database. Check your connection and try again.'
  return 'Could not save the trip. Please try again.'
}
