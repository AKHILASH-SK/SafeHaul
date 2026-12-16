/** Imperial or metric display. The risk rules and the API stay in miles, mph and inches; only what people read changes. */
export type UnitSystem = 'imperial' | 'metric'

export const DEFAULT_UNITS: UnitSystem = 'imperial'

const KM_PER_MILE = 1.609344
const MM_PER_INCH = 25.4
const KG_PER_LB = 0.45359237
const KMH_PER_MPH = 1.609344

const KEY = 'safehaul.units'

const grouped = (n: number) => Math.round(n).toLocaleString('en-US')

/** Guesses from the browser's language: only the US, Liberia and Myanmar use miles day to day (the UK does on roads). */
export function guessUnits(locale: string | undefined = typeof navigator === 'undefined' ? undefined : navigator.language): UnitSystem {
  const region = locale?.split('-')[1]?.toUpperCase()
  return region === 'US' || region === 'GB' || region === 'LR' || region === 'MM' || !region ? 'imperial' : 'metric'
}

export function loadUnits(): UnitSystem {
  try {
    const v = localStorage.getItem(KEY)
    return v === 'metric' || v === 'imperial' ? v : guessUnits()
  } catch {
    return guessUnits()
  }
}

export function saveUnits(u: UnitSystem): void {
  try {
    localStorage.setItem(KEY, u)
  } catch {
    // Storage can be blocked (private mode); the choice then lasts for this visit only.
  }
}

/** "Mile" or "Km", for labelling a position along the road. */
export function markerWord(u: UnitSystem): string {
  return u === 'metric' ? 'Km' : 'Mile'
}

export function distanceUnit(u: UnitSystem): string {
  return u === 'metric' ? 'km' : 'mi'
}

export function toDistance(miles: number, u: UnitSystem): number {
  return u === 'metric' ? miles * KM_PER_MILE : miles
}

/** "212 mi" or "341 km". */
export function formatDistance(miles: number, u: UnitSystem): string {
  return `${grouped(toDistance(miles, u))} ${distanceUnit(u)}`
}

/** A mile marker, with one decimal only when it matters. */
export function formatMarker(miles: number, u: UnitSystem): string {
  const v = toDistance(miles, u)
  return Number.isInteger(v) ? String(v) : v.toFixed(1)
}

/** A position along the road as a whole number, for ranges such as "Mile 512 to 541". */
export function roundMarker(miles: number, u: UnitSystem): number {
  return Math.round(toDistance(miles, u))
}

export function toSpeed(mph: number, u: UnitSystem): number {
  return u === 'metric' ? mph * KMH_PER_MPH : mph
}

/** "33 mph" or "53 km/h". */
export function formatSpeed(mph: number, u: UnitSystem): string {
  return `${Math.round(toSpeed(mph, u))} ${u === 'metric' ? 'km/h' : 'mph'}`
}

export function rateUnit(u: UnitSystem): string {
  return u === 'metric' ? 'mm/hr' : 'in/hr'
}

export function toRate(inchesPerHour: number, u: UnitSystem): number {
  return u === 'metric' ? inchesPerHour * MM_PER_INCH : inchesPerHour
}

/** Rain or snow rate: "0.25 in/hr" or "6.4 mm/hr". */
export function formatRate(inchesPerHour: number, u: UnitSystem): string {
  const v = toRate(inchesPerHour, u)
  return `${u === 'metric' ? v.toFixed(1) : v.toFixed(2)} ${rateUnit(u)}`
}

/** "44,000 lb" or "19,958 kg". */
export function formatWeight(pounds: number, u: UnitSystem): string {
  return u === 'metric' ? `${grouped(pounds * KG_PER_LB)} kg` : `${grouped(pounds)} lb`
}
