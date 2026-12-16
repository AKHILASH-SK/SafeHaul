import type { Place } from './types'

const TOKEN: string = import.meta.env.VITE_MAPBOX_TOKEN ?? ''
const URL_BASE = 'https://api.mapbox.com/search/geocode/v6/forward'

export interface Suggestion extends Place {
  /** Short name, e.g. "Denver". */
  name: string
  /** Rest of the address, e.g. "Colorado, United States" or "England, United Kingdom". */
  detail: string
  id: string
}

interface Feature {
  properties: {
    mapbox_id: string
    name: string
    full_address?: string
    place_formatted?: string
    coordinates: { latitude: number; longitude: number }
  }
}

export function hasGeocodingToken(): boolean {
  return TOKEN.length > 0
}

/** Worldwide place search with autocomplete. Throws on network/service failure. */
export async function searchPlaces(query: string, signal?: AbortSignal): Promise<Suggestion[]> {
  const q = query.trim()
  if (q.length < 2 || !TOKEN) return []
  const params = new URLSearchParams({
    q,
    autocomplete: 'true',
    limit: '5',
    // Only types the v6 forward endpoint accepts ("poi" is rejected with HTTP 422).
    types: 'place,locality,address,postcode,neighborhood',
    access_token: TOKEN,
  })
  const res = await fetch(`${URL_BASE}?${params}`, { signal })
  if (!res.ok) throw new Error(`place search failed (${res.status})`)
  const data = (await res.json()) as { features?: Feature[] }
  return (data.features ?? []).map((f) => ({
    id: f.properties.mapbox_id,
    name: f.properties.name,
    detail: f.properties.place_formatted ?? '',
    label: f.properties.full_address ?? f.properties.name,
    lat: f.properties.coordinates.latitude,
    lon: f.properties.coordinates.longitude,
  }))
}
