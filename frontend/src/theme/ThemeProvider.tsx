import { useEffect, useMemo, useState, type ReactNode } from 'react'
import { applyTheme, loadTheme, saveTheme, type Theme } from './theme'
import { ThemeContext, type ThemeApi } from './useTheme'

export function ThemeProvider({ children }: { children: ReactNode }) {
  const [theme, set] = useState<Theme>(loadTheme)

  useEffect(() => applyTheme(theme), [theme])

  const api = useMemo<ThemeApi>(
    () => ({
      theme,
      setTheme: (t) => {
        set(t)
        saveTheme(t)
      },
    }),
    [theme],
  )
  return <ThemeContext.Provider value={api}>{children}</ThemeContext.Provider>
}
