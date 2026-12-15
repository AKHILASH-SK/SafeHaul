import { describe, expect, it } from 'vitest'
import { safeNext } from './safeNext'

describe('safeNext', () => {
  it('keeps same-site paths', () => {
    expect(safeNext('/trips')).toBe('/trips')
    expect(safeNext('/plan?trip=denver-omaha')).toBe('/plan?trip=denver-omaha')
  })

  it.each(['https://evil.example', '//evil.example', '/\\evil.example', 'trips', '', null, 'javascript:alert(1)', '/x://y'])(
    'falls back for %s',
    (raw) => {
      expect(safeNext(raw)).toBe('/plan')
    },
  )
})
