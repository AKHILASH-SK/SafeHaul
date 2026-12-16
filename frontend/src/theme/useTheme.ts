import { createContext, useContext } from 'react'
import type { Theme } from './theme'

export interface ThemeApi {
  theme: Theme
  setTheme: (t: Theme) => void
}

export const ThemeContext = createContext<ThemeApi>({ theme: 'dark', setTheme: () => undefined })

export function useTheme(): ThemeApi {
  return useContext(ThemeContext)
}
