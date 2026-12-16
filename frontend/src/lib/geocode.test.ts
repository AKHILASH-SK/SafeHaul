import { afterEach, describe, expect, it, vi } from 'vitest'

afterEach(() => {
  vi.unstubAllGlobals()
  vi.unstubAllEnvs()
  vi.resetModules()
})

async function loadWithToken(token = 'pk.test') {
  vi.stubEnv('VITE_MAPBOX_TOKEN', token)
  vi.resetModules()
  return import('./geocode')
}

const FEATURE = {
  properties: {
    mapbox_id: 'abc',
    name: 'Denver',
    place_formatted: 'Colorado, United States',
    full_address: 'Denver, Colorado, United States',
    coordinates: { latitude: 39.74, longitude: -104.98 },
  },
}

describe('searchPlaces', () => {
  it('asks Mapbox only for valid types, worldwide, and maps the answer', async () => {
    const fetchMock = vi.fn().mockResolvedValue({ ok: true, json: async () => ({ features: [FEATURE] }) })
    vi.stubGlobal('fetch', fetchMock)
    const { searchPlaces } = await loadWithToken()

    const out = await searchPlaces('denv')

    const url = new URL(fetchMock.mock.calls[0][0] as string)
    expect(url.pathname).toBe('/search/geocode/v6/forward')
    expect(url.searchParams.get('q')).toBe('denv')
    expect(url.searchParams.has('country')).toBe(false) // no country filter: any country works
    expect(url.searchParams.get('autocomplete')).toBe('true')
    const allowed = new Set(['country', 'region', 'postcode', 'district', 'place', 'locality', 'neighborhood', 'street', 'address'])
    for (const t of url.searchParams.get('types')!.split(',')) expect(allowed.has(t)).toBe(true)

    expect(out).toEqual([
      { id: 'abc', name: 'Denver', detail: 'Colorado, United States', label: 'Denver, Colorado, United States', lat: 39.74, lon: -104.98 },
    ])
  })

  it('does not call the service for very short queries', async () => {
    const fetchMock = vi.fn()
    vi.stubGlobal('fetch', fetchMock)
    const { searchPlaces } = await loadWithToken()
    expect(await searchPlaces(' d ')).toEqual([])
    expect(fetchMock).not.toHaveBeenCalled()
  })

  it('does nothing without a token', async () => {
    const fetchMock = vi.fn()
    vi.stubGlobal('fetch', fetchMock)
    const { searchPlaces, hasGeocodingToken } = await loadWithToken('')
    expect(hasGeocodingToken()).toBe(false)
    expect(await searchPlaces('denver')).toEqual([])
    expect(fetchMock).not.toHaveBeenCalled()
  })

  it('throws when the service fails so the UI can say so', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue({ ok: false, status: 422 }))
    const { searchPlaces } = await loadWithToken()
    await expect(searchPlaces('denver')).rejects.toThrow(/422/)
  })
})
