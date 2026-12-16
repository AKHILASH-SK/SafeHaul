import { beforeEach, describe, expect, it } from 'vitest'
import { loadStyle, MAP_STYLES, resolveStyle, saveStyle, styleById } from './mapStyles'

beforeEach(() => localStorage.clear())

describe('map styles', () => {
  it('offers dark, streets, satellite and terrain', () => {
    expect(MAP_STYLES.map((s) => s.id)).toEqual(['dark', 'light', 'streets', 'satellite', 'terrain'])
  })

  it('keeps the plain map in step with the theme, and leaves other styles alone', () => {
    expect(resolveStyle('dark', 'light')).toBe('light')
    expect(resolveStyle('light', 'dark')).toBe('dark')
    expect(resolveStyle('satellite', 'light')).toBe('satellite')
  })

  it('falls back to the default for an unknown id', () => {
    expect(styleById('nonsense').id).toBe('dark')
    expect(styleById(null).id).toBe('dark')
  })

  it('remembers the last choice', () => {
    expect(loadStyle()).toBe('dark')
    saveStyle('satellite')
    expect(loadStyle()).toBe('satellite')
  })

  it('ignores a stored value that is not a style', () => {
    localStorage.setItem('safehaul.map-style', 'hacked')
    expect(loadStyle()).toBe('dark')
  })

  it('builds satellite from free public tiles rather than Mapbox imagery', () => {
    const sat = styleById('satellite').style
    expect(typeof sat).toBe('object')
    expect(JSON.stringify(sat)).toContain('arcgisonline.com')
  })
})
