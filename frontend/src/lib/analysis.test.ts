import { describe, expect, it } from 'vitest'
import { levelBreakdown, levelOfLabel, peaks, stretches } from './analysis'
import type { Checkpoint } from './types'

function cp(index: number, segment_miles: number, level: number, wind = 10, rain = 0, snow = 0, label?: string): Checkpoint {
  const names = ['Low', 'Moderate', 'High', 'Severe', 'No Travel']
  return {
    index,
    mile: index * 25,
    lat: 0,
    lon: 0,
    eta: `2026-01-01T${String(10 + index).padStart(2, '0')}:00:00Z`,
    segment_miles,
    weather: { wind_mph: wind, rain_in_hr: rain, snow_in_hr: snow },
    risk: { level: level as never, label: names[level], wind: label ?? names[level], rain: 'Low', snow: 'Low', reasons: [`reason ${index}`] },
  }
}

const CPS = [cp(0, 12.5, 0), cp(1, 25, 2, 38), cp(2, 25, 3, 46), cp(3, 25, 1, 27), cp(4, 25, 2, 36, 0.3), cp(5, 12.5, 0)]

describe('levelOfLabel', () => {
  it('maps labels to levels and defaults to Low', () => {
    expect(levelOfLabel('Severe')).toBe(3)
    expect(levelOfLabel('No Travel')).toBe(4)
    expect(levelOfLabel('???')).toBe(0)
  })
})

describe('levelBreakdown', () => {
  it('adds miles per level and shares to 1', () => {
    const b = levelBreakdown({ checkpoints: CPS, duration_s: 10000 })
    expect(b.map((x) => x.miles)).toEqual([25, 25, 50, 25, 0])
    expect(b.reduce((a, x) => a + x.share, 0)).toBeCloseTo(1)
    expect(b[2].share).toBeCloseTo(0.4)
    expect(b[2].seconds).toBeCloseTo(4000)
  })

  it('copes with a route without checkpoints', () => {
    expect(levelBreakdown({ checkpoints: [], duration_s: 0 }).every((x) => x.miles === 0 && x.share === 0)).toBe(true)
  })
})

describe('stretches', () => {
  it('finds each run of High or worse with its miles and time', () => {
    const s = stretches(CPS)
    expect(s).toHaveLength(2)
    expect(s[0]).toMatchObject({ startMile: 12.5, endMile: 62.5, miles: 50, level: 3, focusIndex: 2, stops: 2, peakWindMph: 46 })
    expect(s[0].worst.index).toBe(2)
    expect(s[0].from).toBe(CPS[1].eta)
    expect(s[0].to).toBe(CPS[2].eta)
    expect(s[1]).toMatchObject({ startMile: 87.5, endMile: 112.5, level: 2, peakRainInHr: 0.3 })
  })

  it('can include Moderate stretches', () => {
    expect(stretches(CPS, 1)).toHaveLength(1) // one unbroken run from mile 12.5 to 112.5
    expect(stretches(CPS, 1)[0].miles).toBe(100)
  })

  it('returns nothing when the road is calm', () => {
    expect(stretches([cp(0, 10, 0), cp(1, 10, 1)])).toEqual([])
  })

  it('closes a stretch that runs to the end of the route', () => {
    const s = stretches([cp(0, 10, 0), cp(1, 20, 4)])
    expect(s).toEqual([expect.objectContaining({ startMile: 10, endMile: 30, level: 4 })])
  })
})

describe('peaks', () => {
  it('reports the strongest wind, rain and snow with where and when', () => {
    const p = peaks(CPS)!
    expect(p.wind).toMatchObject({ value: 46, mile: 50, index: 2 })
    expect(p.rain).toMatchObject({ value: 0.3, mile: 100, index: 4 })
    expect(p.snow.value).toBe(0)
    expect(p.wetStops).toBe(1)
    expect(p.stops).toBe(6)
    expect(p.avgWindMph).toBeCloseTo((10 + 38 + 46 + 27 + 36 + 10) / 6)
  })

  it('is null without checkpoints', () => {
    expect(peaks([])).toBeNull()
  })
})
