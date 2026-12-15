import { describe, expect, it } from 'vitest'
import { levelHeight, profileSegments } from './profile'

const cp = (segment_miles: number, level: number) => ({
  segment_miles,
  risk: { level: level as 0, label: '', wind: '', rain: '', snow: '', reasons: [] },
})

describe('profileSegments', () => {
  it('merges neighbours with the same level and adds their miles', () => {
    const segs = profileSegments([cp(10, 0), cp(25, 0), cp(25, 2), cp(25, 2), cp(12, 0)])
    expect(segs).toEqual([
      { miles: 35, level: 0 },
      { miles: 50, level: 2 },
      { miles: 12, level: 0 },
    ])
  })

  it('skips empty stretches and handles no checkpoints', () => {
    expect(profileSegments([])).toEqual([])
    expect(profileSegments([cp(0, 3), cp(20, 1)])).toEqual([{ miles: 20, level: 1 }])
  })
})

describe('levelHeight', () => {
  it('rises with risk and stays inside 0..1', () => {
    const heights = [0, 1, 2, 3, 4].map(levelHeight)
    expect([...heights].sort((a, b) => a - b)).toEqual(heights)
    expect(levelHeight(-3)).toBe(levelHeight(0))
    expect(levelHeight(9)).toBe(1)
  })
})
