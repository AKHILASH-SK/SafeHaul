import { describe, expect, it } from 'vitest'
import { boundsOf, buildRouteGradient, heatFeatures, worstAtFrame } from './mapGeo'

const cp = (segment_miles: number, level: number) => ({
  segment_miles,
  risk: { level, label: '', wind: '', rain: '', snow: '', reasons: [] },
}) as never

describe('buildRouteGradient', () => {
  it('gives one crisp colour per segment with strictly ascending inputs', () => {
    const g = buildRouteGradient([cp(25, 0), cp(50, 3), cp(25, 1)], 100) as unknown[]
    expect(g.slice(0, 3)).toEqual(['interpolate', ['linear'], ['line-progress']])
    const stops = g.slice(3) as (number | string)[]
    const inputs = stops.filter((_, i) => i % 2 === 0) as number[]
    const colors = stops.filter((_, i) => i % 2 === 1) as string[]
    for (let i = 1; i < inputs.length; i++) expect(inputs[i]).toBeGreaterThan(inputs[i - 1])
    expect(inputs[0]).toBe(0)
    expect(inputs[inputs.length - 1]).toBe(1)
    // Low (green) -> Severe (red) -> Moderate (yellow), no other colours.
    expect(new Set(colors)).toEqual(new Set(['#2ecc9a', '#ef4f5e', '#f4d03f']))
    // The first quarter of the road is Low, the middle half is Severe.
    expect(colors[0]).toBe('#2ecc9a')
    expect(inputs[colors.indexOf('#ef4f5e')]).toBeCloseTo(0.25, 3)
  })

  it('handles a single segment', () => {
    const g = buildRouteGradient([cp(10, 2)], 10)
    expect(g).toEqual(['interpolate', ['linear'], ['line-progress'], 0, '#f59e42', 1, '#f59e42'])
  })

  it('stays valid when two boundaries coincide', () => {
    const g = buildRouteGradient([cp(0, 0), cp(0, 1), cp(10, 2)], 10) as unknown[]
    const inputs = (g.slice(3) as number[]).filter((_, i) => i % 2 === 0)
    for (let i = 1; i < inputs.length; i++) expect(inputs[i]).toBeGreaterThan(inputs[i - 1])
  })
})

describe('heatFeatures', () => {
  const points: [number, number, string][] = [
    [40, -100, '0123'],
    [41, -101, '4000'],
    [42, -102, '0000'],
  ]
  it('omits Low points and weights the rest by level', () => {
    const f = heatFeatures(points, 0)
    expect(f).toHaveLength(1)
    expect(f[0].properties.w).toBe(4)
    expect(f[0].geometry.coordinates).toEqual([-101, 41]) // [lon, lat]
  })
  it('follows the forecast hour', () => {
    expect(heatFeatures(points, 3).map((x) => x.properties.w)).toEqual([3])
    expect(heatFeatures(points, 2).map((x) => x.properties.w)).toEqual([2])
  })
  it('clamps out-of-range frames', () => {
    expect(heatFeatures(points, 99)).toHaveLength(1)
    expect(heatFeatures(points, -5)).toHaveLength(1)
  })
  it('reports the worst level at a frame', () => {
    expect(worstAtFrame(points, 0)).toBe(4)
    expect(worstAtFrame(points, 3)).toBe(3)
    expect(worstAtFrame([], 0)).toBe(0)
  })
})

describe('boundsOf', () => {
  it('wraps all lines', () => {
    expect(boundsOf([[[-100, 30], [-90, 35]], [[-95, 40]]])).toEqual([[-100, 30], [-90, 40]])
  })
  it('returns null without coordinates', () => {
    expect(boundsOf([])).toBeNull()
  })
})
