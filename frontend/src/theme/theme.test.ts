import { afterEach, describe, expect, it, vi } from 'vitest'
import { applyTheme, loadTheme, saveTheme } from './theme'

afterEach(() => {
  localStorage.clear()
  vi.unstubAllGlobals()
  delete document.documentElement.dataset.theme
})

describe('theme', () => {
  it('uses the saved choice first', () => {
    saveTheme('light')
    expect(loadTheme()).toBe('light')
    saveTheme('dark')
    expect(loadTheme()).toBe('dark')
  })

  it('follows the device when nothing is saved', () => {
    vi.stubGlobal('matchMedia', (q: string) => ({ matches: q.includes('light') }))
    expect(loadTheme()).toBe('light')
    vi.stubGlobal('matchMedia', () => ({ matches: false }))
    expect(loadTheme()).toBe('dark')
  })

  it('ignores a damaged saved value', () => {
    localStorage.setItem('safehaul.theme', 'purple')
    vi.stubGlobal('matchMedia', () => ({ matches: false }))
    expect(loadTheme()).toBe('dark')
  })

  it('puts the theme on the page', () => {
    applyTheme('light')
    expect(document.documentElement.dataset.theme).toBe('light')
  })
})
