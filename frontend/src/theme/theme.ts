/** Light or dark. The first visit follows the device; after that the person's choice is kept. */
export type Theme = 'light' | 'dark'

const KEY = 'safehaul.theme'

export function systemTheme(): Theme {
  try {
    return window.matchMedia('(prefers-color-scheme: light)').matches ? 'light' : 'dark'
  } catch {
    return 'dark'
  }
}

export function loadTheme(): Theme {
  try {
    const v = localStorage.getItem(KEY)
    return v === 'light' || v === 'dark' ? v : systemTheme()
  } catch {
    return systemTheme()
  }
}

export function saveTheme(t: Theme): void {
  try {
    localStorage.setItem(KEY, t)
  } catch {
    // Storage can be blocked (private mode); the choice then lasts for this visit only.
  }
}

/** Puts the theme on the page; index.html does the same before the first paint so nothing flashes. */
export function applyTheme(t: Theme): void {
  const root = document.documentElement
  root.dataset.theme = t
  document.querySelector('meta[name="theme-color"]')?.setAttribute('content', t === 'light' ? '#f1f2ee' : '#090c11')
}
