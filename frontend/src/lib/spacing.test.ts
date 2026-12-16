import { describe, expect, it } from 'vitest'
import { isPresetSpacing, parseSpacing, spacingInputValue, spacingLabel } from './spacing'

describe('parseSpacing', () => {
  it('accepts miles as typed', () => {
    expect(parseSpacing('15', 'imperial')).toEqual({ ok: true, miles: 15 })
    expect(parseSpacing(' 7.5 ', 'imperial')).toEqual({ ok: true, miles: 7.5 })
  })

  it('converts kilometres to miles with one decimal', () => {
    expect(parseSpacing('40', 'metric')).toEqual({ ok: true, miles: 24.9 })
    expect(parseSpacing('100', 'metric')).toEqual({ ok: true, miles: 62.1 })
  })

  it('keeps the limits at 5 and 100 miles', () => {
    expect(parseSpacing('5', 'imperial').ok).toBe(true)
    expect(parseSpacing('100', 'imperial').ok).toBe(true)
    expect(parseSpacing('4.9', 'imperial').ok).toBe(false)
    expect(parseSpacing('100.1', 'imperial').ok).toBe(false)
    expect(parseSpacing('8', 'metric')).toEqual({ ok: true, miles: 5 })
    expect(parseSpacing('7', 'metric').ok).toBe(false)
  })

  it('explains the range in the unit being used', () => {
    expect(parseSpacing('2', 'imperial')).toEqual({ ok: false, error: 'Use a distance from 5 to 100 mi.' })
    expect(parseSpacing('', 'metric')).toEqual({ ok: false, error: 'Enter a distance from 8 to 161 km.' })
    expect(parseSpacing('abc', 'imperial').ok).toBe(false)
  })
})

describe('spacing helpers', () => {
  it('knows the quick choices', () => {
    expect([10, 25, 50].every(isPresetSpacing)).toBe(true)
    expect(isPresetSpacing(15)).toBe(false)
  })

  it('shows a saved spacing in the chosen unit', () => {
    expect(spacingInputValue(15, 'imperial')).toBe('15')
    expect(spacingInputValue(24.9, 'metric')).toBe('40.1')
    expect(spacingLabel(25, 'imperial')).toBe('every 25 mi')
    expect(spacingLabel(25, 'metric')).toBe('every 40 km')
    expect(spacingLabel(7.5, 'imperial')).toBe('every 7.5 mi')
  })
})
