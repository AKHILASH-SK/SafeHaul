import type { StyleSpecification } from 'mapbox-gl'

export type StyleId = 'dark' | 'light' | 'streets' | 'satellite' | 'terrain'

export interface MapStyle {
  id: StyleId
  label: string
  /** A Mapbox style URL, or a complete style for maps built from other free tile services. */
  style: string | StyleSpecification
  /** Colours for the small preview swatch in the layers menu. */
  swatch: string
  /** Light backdrops need different contrast for map furniture. */
  light: boolean
}

const ESRI = 'https://server.arcgisonline.com/ArcGIS/rest/services'
const esriTiles = (path: string) => [`${ESRI}/${path}/MapServer/tile/{z}/{y}/{x}`]

/**
 * Satellite imagery with roads and place names on top. It comes from Esri's free public tiles, so
 * it works without any Mapbox imagery allowance, and it needs no key.
 */
const SATELLITE: StyleSpecification = {
  version: 8,
  sources: {
    imagery: { type: 'raster', tiles: esriTiles('World_Imagery'), tileSize: 256, maxzoom: 19, attribution: 'Imagery © Esri, Maxar, Earthstar Geographics' },
    roads: { type: 'raster', tiles: esriTiles('Reference/World_Transportation'), tileSize: 256, maxzoom: 19 },
    places: { type: 'raster', tiles: esriTiles('Reference/World_Boundaries_and_Places'), tileSize: 256, maxzoom: 19 },
  },
  layers: [
    { id: 'imagery', type: 'raster', source: 'imagery' },
    { id: 'roads', type: 'raster', source: 'roads', paint: { 'raster-opacity': 0.85 } },
    { id: 'places', type: 'raster', source: 'places' },
  ],
}

export const MAP_STYLES: readonly MapStyle[] = [
  { id: 'dark', label: 'Dark', style: 'mapbox://styles/mapbox/dark-v11', swatch: 'linear-gradient(135deg,#23262b,#0f1114)', light: false },
  { id: 'light', label: 'Light', style: 'mapbox://styles/mapbox/light-v11', swatch: 'linear-gradient(135deg,#f4f5f6,#d9dde2)', light: true },
  { id: 'streets', label: 'Streets', style: 'mapbox://styles/mapbox/streets-v12', swatch: 'linear-gradient(135deg,#f1ede2,#cfd9c4)', light: true },
  { id: 'satellite', label: 'Satellite', style: SATELLITE, swatch: 'linear-gradient(135deg,#46603f,#1d2a22 60%,#6b6a55)', light: false },
  { id: 'terrain', label: 'Terrain', style: 'mapbox://styles/mapbox/outdoors-v12', swatch: 'linear-gradient(135deg,#d6dfc2,#a9bf93 55%,#c9b98d)', light: true },
]

export const DEFAULT_STYLE: StyleId = 'dark'

/** Dark and Light are one choice, "the plain map", which follows the app theme. */
export const isBaseStyle = (id: StyleId) => id === 'dark' || id === 'light'

export function resolveStyle(id: StyleId, theme: 'light' | 'dark'): StyleId {
  return isBaseStyle(id) ? theme : id
}

const KEY = 'safehaul.map-style'

export function styleById(id: string | null | undefined): MapStyle {
  return MAP_STYLES.find((s) => s.id === id) ?? MAP_STYLES[0]
}

/** The style the person picked last time; a missing or unknown value falls back to the default. */
export function loadStyle(): StyleId {
  try {
    return styleById(localStorage.getItem(KEY)).id
  } catch {
    return DEFAULT_STYLE
  }
}

export function saveStyle(id: StyleId): void {
  try {
    localStorage.setItem(KEY, id)
  } catch {
    // Storage can be blocked (private mode); the choice then lasts for this visit only.
  }
}
