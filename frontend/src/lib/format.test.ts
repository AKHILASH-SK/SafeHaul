import { describe, expect, it } from 'vitest'
import { defaultDeparture, formatDuration, formatMile, formatMiles, formatPounds, toLocalInputValue } from './format'
import { describeValidation } from './api'

describe('format', () => {
  it('formats durations', () => {
    expect(formatDuration(0)).toBe('0 min')
    expect(formatDuration(45 * 60)).toBe('45 min')
    expect(formatDuration(3600)).toBe('1 h')
    expect(formatDuration(13.5 * 3600)).toBe('13 h 30 min')
  })
  it('formats distance and weight with separators', () => {
    expect(formatMiles(1234.4)).toBe('1,234 mi')
    expect(formatPounds(42000)).toBe('42,000 lb')
  })
  it('formats mile markers', () => {
    expect(formatMile(25)).toBe('25')
    expect(formatMile(12.5)).toBe('12.5')
  })
  it('builds datetime-local values', () => {
    expect(toLocalInputValue(new Date(2026, 0, 5, 7, 3))).toBe('2026-01-05T07:03')
  })
  it('defaults departure to the next whole hour, at least 30 minutes out', () => {
    const d = defaultDeparture(new Date(2026, 0, 5, 7, 10))
    expect([d.getHours(), d.getMinutes()]).toEqual([8, 0])
    const late = defaultDeparture(new Date(2026, 0, 5, 7, 40))
    expect([late.getHours(), late.getMinutes()]).toEqual([9, 0])
  })
})

describe('describeValidation', () => {
  it('turns DRF errors into a sentence', () => {
    expect(describeValidation({ load_lb: ['Too high.'], depart_at: ['Departure time is in the past.'] })).toBe(
      'load lb: Too high. · depart at: Departure time is in the past.',
    )
  })
  it('handles nested and non-field errors', () => {
    expect(describeValidation({ origin: { lat: ['Bad.'] } })).toBe('origin: lat: Bad.')
    expect(describeValidation({ non_field_errors: ['Same place.'] })).toBe('Same place.')
  })
  it('has a safe fallback', () => {
    expect(describeValidation(null)).toMatch(/not valid/)
  })
})
