import { distanceUnit, toDistance, type UnitSystem } from '../units/units'

/** The quick choices in the form, in miles. Anything between MIN and MAX is allowed as a custom spacing. */
export const PRESET_SPACINGS = [10, 25, 50]
export const MIN_SPACING_MI = 5
export const MAX_SPACING_MI = 100

const KM_PER_MILE = 1.609344

export type SpacingResult = { ok: true; miles: number } | { ok: false; error: string }

/** What the person typed, in miles or kilometres, to the miles the API wants (one decimal). */
export function parseSpacing(text: string, units: UnitSystem): SpacingResult {
  const range = `${formatBound(MIN_SPACING_MI, units)} to ${formatBound(MAX_SPACING_MI, units)} ${distanceUnit(units)}`
  const typed = Number(text.trim())
  if (text.trim() === '' || !Number.isFinite(typed)) return { ok: false, error: `Enter a distance from ${range}.` }
  const miles = Math.round((units === 'metric' ? typed / KM_PER_MILE : typed) * 10) / 10
  if (miles < MIN_SPACING_MI || miles > MAX_SPACING_MI) return { ok: false, error: `Use a distance from ${range}.` }
  return { ok: true, miles }
}

function formatBound(miles: number, units: UnitSystem): string {
  return String(Math.round(toDistance(miles, units)))
}

/** Text for the custom box when a saved spacing is reopened. */
export function spacingInputValue(miles: number, units: UnitSystem): string {
  const v = toDistance(miles, units)
  return String(Math.round(v * 10) / 10)
}

export const isPresetSpacing = (miles: number) => PRESET_SPACINGS.includes(miles)

/** "every 25 mi" / "every 40 km" for a saved or running trip (whole numbers from 10 up, one decimal below). */
export function spacingLabel(miles: number, units: UnitSystem): string {
  const v = toDistance(miles, units)
  const shown = v >= 10 ? Math.round(v) : Math.round(v * 10) / 10
  return `every ${shown} ${distanceUnit(units)}`
}
