import { createContext, useContext } from 'react'
import type { UnitSystem } from './units'

export interface UnitsApi {
  units: UnitSystem
  setUnits: (u: UnitSystem) => void
}

export const UnitsContext = createContext<UnitsApi>({ units: 'imperial', setUnits: () => undefined })

export function useUnits(): UnitsApi {
  return useContext(UnitsContext)
}
