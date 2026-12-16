const INDEX_URL = 'https://api.rainviewer.com/public/weather-maps.json'

export interface RadarFrame {
  /** Tile URL template for a map raster source. */
  tiles: string
  /** When this radar picture was taken. */
  time: Date
}

/**
 * The latest rain radar picture for the whole world, from RainViewer's free public service
 * (it needs no key). The picture is a few minutes old, so ask again every few minutes.
 */
export async function fetchRadar(signal?: AbortSignal): Promise<RadarFrame> {
  const res = await fetch(INDEX_URL, { signal })
  if (!res.ok) throw new Error(`radar index failed (${res.status})`)
  const data = (await res.json()) as { host?: unknown; radar?: { past?: { time?: unknown; path?: unknown }[] } }
  const past = data.radar?.past ?? []
  const latest = past[past.length - 1]
  if (typeof data.host !== 'string' || !latest || typeof latest.path !== 'string' || typeof latest.time !== 'number') {
    throw new Error('radar index had an unexpected shape')
  }
  // 256 px tiles, colour scheme 2 (universal blue), smoothed, with snow shown.
  return { tiles: `${data.host}${latest.path}/256/{z}/{x}/{y}/2/1_1.png`, time: new Date(latest.time * 1000) }
}
