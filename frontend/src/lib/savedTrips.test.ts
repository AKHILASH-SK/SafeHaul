import { describe, expect, it } from 'vitest'
import { describeSaveError, parseSavedTrip, sameTrip, SavedTripError, tripTitle } from './savedTrips'

const origin = { lat: 39.74, lon: -104.99, label: 'Denver, Colorado, United States' }
const destination = { lat: 41.26, lon: -95.93, label: 'Omaha, Nebraska, United States' }
const good = { title: 'Denver to Omaha', origin, destination, load_lb: 44000, interval_mi: 25 }

describe('parseSavedTrip', () => {
  it('accepts a well-formed document and reads Firestore timestamps', () => {
    const when = new Date('2026-12-15T10:00:00Z')
    const trip = parseSavedTrip('abc', { ...good, createdAt: { toDate: () => when } })
    expect(trip).toMatchObject({ id: 'abc', title: 'Denver to Omaha', load_lb: 44000, interval_mi: 25 })
    expect(trip?.createdAt).toBe(when)
  })

  it('builds a title when none is stored', () => {
    expect(parseSavedTrip('a', { ...good, title: undefined })?.title).toBe('Denver, Colorado to Omaha, Nebraska')
  })

  it.each([
    ['not an object', 'nope'],
    ['missing destination', { ...good, destination: undefined }],
    ['latitude out of range', { ...good, origin: { ...origin, lat: 123 } }],
    ['non-numeric coordinates', { ...good, origin: { ...origin, lon: '1' } }],
    ['load over the limit', { ...good, load_lb: 999_999 }],
    ['fractional load', { ...good, load_lb: 100.5 }],
    ['unsupported interval', { ...good, interval_mi: 33 }],
  ])('rejects %s', (_name, data) => {
    expect(parseSavedTrip('x', data)).toBeNull()
  })
})

describe('sameTrip', () => {
  it('matches the same trip even if coordinates differ by a few hundred metres', () => {
    const a = { origin, destination, load_lb: 44000, interval_mi: 25 as const }
    expect(sameTrip(a, { ...a, origin: { ...origin, lat: origin.lat + 0.001 } })).toBe(true)
  })

  it('treats a different load or interval as a different trip', () => {
    const a = { origin, destination, load_lb: 44000, interval_mi: 25 as const }
    expect(sameTrip(a, { ...a, load_lb: 30000 })).toBe(false)
    expect(sameTrip(a, { ...a, interval_mi: 50 })).toBe(false)
  })
})

describe('messages', () => {
  it('titles a trip from short place names', () => {
    expect(tripTitle(origin, destination)).toBe('Denver, Colorado to Omaha, Nebraska')
  })

  it('explains the common failures and hides raw errors', () => {
    expect(describeSaveError(new SavedTripError('Already saved.'))).toBe('Already saved.')
    expect(describeSaveError({ code: 'permission-denied' })).toMatch(/verify your email/i)
    expect(describeSaveError(new Error('internal path /users/uid42'))).toBe('Could not save the trip. Please try again.')
  })
})
