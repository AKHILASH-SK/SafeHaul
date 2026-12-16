import { useMemo, useState, type ReactNode } from 'react'
import { loadUnits, saveUnits, type UnitSystem } from './units'
import { UnitsContext, type UnitsApi } from './useUnits'

export function UnitsProvider({ children }: { children: ReactNode }) {
  const [units, set] = useState<UnitSystem>(loadUnits)
  const api = useMemo<UnitsApi>(
    () => ({
      units,
      setUnits: (u) => {
        set(u)
        saveUnits(u)
      },
    }),
    [units],
  )
  return <UnitsContext.Provider value={api}>{children}</UnitsContext.Provider>
}
