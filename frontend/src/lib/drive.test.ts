import { describe, expect, it } from 'vitest'
import { checkpointAt, etaAt, forecastFrame, pointAlong } from './drive'

const LINE: [number, number][] = [
  [-100, 40],
  [-100, 41],
  [-99, 41],
]

describe('pointAlong', () => {
  it('starts and ends at the ends of the route', () => {
    expect(pointAlong(LINE, 0)).toMatchObject({ lon: -100, lat: 40 })
    expect(pointAlong(LINE, 1)).toMatchObject({ lon: -99, lat: 41 })
  })

  it('heads north on a northbound stretch and east on an eastbound one', () => {
    expect(pointAlong(LINE, 0.1)?.bearing).toBeCloseTo(0, 0)
    expect(pointAlong(LINE, 0.9)?.bearing).toBeGreaterThan(80)
    expect(pointAlong(LINE, 0.9)?.bearing).toBeLessThan(100)
  })

  it('stays within the route for out-of-range fractions', () => {
    expect(pointAlong(LINE, -3)).toMatchObject({ lon: -100, lat: 40 })
    expect(pointAlong(LINE, 9)).toMatchObject({ lon: -99, lat: 41 })
  })

  it('handles empty and single-point routes', () => {
    expect(pointAlong([], 0.5)).toBeNull()
    expect(pointAlong([[-100, 40]], 0.5)).toMatchObject({ lon: -100, lat: 40 })
  })
})

describe('checkpointAt', () => {
  const cp = (index: number, segment_miles: number) => ({ index, segment_miles }) as never
  const route = { distance_mi: 100, checkpoints: [cp(0, 12.5), cp(1, 25), cp(2, 25), cp(3, 37.5)] }

  it('picks the checkpoint whose stretch contains the position', () => {
    expect(checkpointAt(route, 0)?.index).toBe(0)
    expect(checkpointAt(route, 0.2)?.index).toBe(1)
    expect(checkpointAt(route, 0.5)?.index).toBe(2)
    expect(checkpointAt(route, 1)?.index).toBe(3)
  })

  it('returns null when there are no checkpoints', () => {
    expect(checkpointAt({ distance_mi: 5, checkpoints: [] }, 0.5)).toBeNull()
  })
})

describe('etaAt and forecastFrame', () => {
  it('moves the clock in proportion to the distance covered', () => {
    expect(etaAt('2026-01-01T10:00:00Z', 7200, 0.5).toISOString()).toBe('2026-01-01T11:00:00.000Z')
  })

  it('maps a time to a forecast hour inside the 0-47 range', () => {
    const start = '2026-01-01T10:00:00Z'
    expect(forecastFrame(start, new Date('2026-01-01T12:30:00Z'), 48)).toBe(2)
    expect(forecastFrame(start, new Date('2025-12-31T00:00:00Z'), 48)).toBe(0)
    expect(forecastFrame(start, new Date('2027-01-01T00:00:00Z'), 48)).toBe(47)
  })
})
