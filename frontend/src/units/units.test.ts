import { beforeEach, describe, expect, it } from 'vitest'
import { formatDistance, formatMarker, formatRate, formatSpeed, formatWeight, guessUnits, loadUnits, saveUnits } from './units'

beforeEach(() => localStorage.clear())

describe('formatting', () => {
  it('keeps miles, mph, inches and pounds for imperial', () => {
    expect(formatDistance(212.4, 'imperial')).toBe('212 mi')
    expect(formatSpeed(33.2, 'imperial')).toBe('33 mph')
    expect(formatRate(0.254, 'imperial')).toBe('0.25 in/hr')
    expect(formatWeight(44000, 'imperial')).toBe('44,000 lb')
  })

  it('converts for metric', () => {
    expect(formatDistance(100, 'metric')).toBe('161 km')
    expect(formatSpeed(55, 'metric')).toBe('89 km/h')
    expect(formatRate(0.1, 'metric')).toBe('2.5 mm/hr')
    expect(formatWeight(44000, 'metric')).toBe('19,958 kg')
  })

  it('groups thousands', () => {
    expect(formatDistance(1234.5, 'imperial')).toBe('1,235 mi')
  })

  it('shows a decimal on a marker only when needed', () => {
    expect(formatMarker(25, 'imperial')).toBe('25')
    expect(formatMarker(25.5, 'imperial')).toBe('25.5')
    expect(formatMarker(10, 'metric')).toBe('16.1')
  })
})

describe('choosing a system', () => {
  it('guesses from the language region', () => {
    expect(guessUnits('en-US')).toBe('imperial')
    expect(guessUnits('en-GB')).toBe('imperial')
    expect(guessUnits('de-DE')).toBe('metric')
    expect(guessUnits('hi-IN')).toBe('metric')
    expect(guessUnits('en')).toBe('imperial')
  })

  it('remembers the choice and ignores junk', () => {
    saveUnits('metric')
    expect(loadUnits()).toBe('metric')
    localStorage.setItem('safehaul.units', 'furlongs')
    expect(['imperial', 'metric']).toContain(loadUnits())
  })
})
