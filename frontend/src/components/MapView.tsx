import mapboxgl from 'mapbox-gl'
import 'mapbox-gl/dist/mapbox-gl.css'
import { useEffect, useRef, useState } from 'react'
import { pointAlong } from '../lib/drive'
import { formatDateTime } from '../lib/format'
import { boundsOf, buildRouteGradient, heatFeatures } from '../lib/mapGeo'
import { styleById, type StyleId } from '../lib/mapStyles'
import { fetchRadar } from '../lib/radar'
import { reasonLines } from '../lib/reasons'
import { useUnits } from '../units/useUnits'
import { formatMarker, formatRate, formatSpeed, markerWord, type UnitSystem } from '../units/units'
import { RISK, riskMeta } from '../lib/risk'
import type { Checkpoint, HeatmapResponse, Place, RouteResult } from '../lib/types'

const TOKEN: string = import.meta.env.VITE_MAPBOX_TOKEN ?? ''

export interface FocusRequest {
  routeId: string
  index: number
  /** Changes on every request so the same checkpoint can be re-focused. */
  nonce: number
}

interface Props {
  routes: RouteResult[]
  selectedId: string | null
  onSelect: (id: string) => void
  origin?: Place
  destination?: Place
  heatPoints: HeatmapResponse['points'] | null
  heatFrame: number
  heatVisible: boolean
  focus: FocusRequest | null
  styleId: StyleId
  /** Show the land in 3D (hills and mountains), tilted. */
  terrain: boolean
  /** Show where it is raining right now (RainViewer radar, worldwide). */
  radar: boolean
  /** Show the earth as a globe when zoomed out. */
  globe: boolean
  /** Truck position along the selected route (0 to 1) while "drive the route" is on. */
  drive: { fraction: number; follow: boolean } | null
  /** The person dragged the map, so the camera should stop following the truck. */
  onFollowBreak: () => void
}

// Elevation for 3D terrain: the free public "terrarium" tiles, which need no key.
const TERRAIN_TILES = 'https://s3.amazonaws.com/elevation-tiles-prod/terrarium/{z}/{x}/{y}.png'

const RADAR_REFRESH_MS = 5 * 60_000

const EMPTY = { type: 'FeatureCollection', features: [] } as const
const riskColorExpr = ['match', ['get', 'level'], ...RISK.flatMap((r) => [r.level, r.hex]), '#888'] as never

function lineFeature(route: RouteResult) {
  return { type: 'Feature' as const, properties: { id: route.id }, geometry: { type: 'LineString' as const, coordinates: route.geometry } }
}

function popupContent(cp: Checkpoint, routeLabel: string, units: UnitSystem): HTMLElement {
  const root = document.createElement('div')
  root.className = 'sh-popup'
  const add = (cls: string, text: string) => {
    const el = document.createElement('div')
    el.className = cls
    el.textContent = text
    root.appendChild(el)
    return el
  }
  add('sh-popup-title', `${routeLabel} · ${markerWord(units).toLowerCase()} ${formatMarker(cp.mile, units)}`)
  add('sh-popup-risk', cp.risk.label).style.color = riskMeta(cp.risk.level).color
  add('sh-popup-row', `ETA ${formatDateTime(cp.eta)}`)
  add(
    'sh-popup-row',
    `Wind ${formatSpeed(cp.weather.wind_mph, units)} · Rain ${formatRate(cp.weather.rain_in_hr, units)} · Snow ${formatRate(cp.weather.snow_in_hr, units)}`,
  )
  reasonLines(cp, units).forEach((r) => {
    add('sh-popup-reason', r).dataset.warn = String(cp.risk.level >= 2)
  })
  return root
}

/** Properties of a queried map feature (mapbox-gl's event typing hides them). */
function featureProps(feature: unknown): Record<string, unknown> | undefined {
  return (feature as { properties?: Record<string, unknown> } | undefined)?.properties
}

function dot(className: string, label: string): HTMLElement {
  const el = document.createElement('div')
  el.className = className
  el.setAttribute('title', label)
  return el
}

export default function MapView({ routes, selectedId, onSelect, origin, destination, heatPoints, heatFrame, heatVisible, focus, styleId, terrain, radar, globe, drive, onFollowBreak }: Props) {
  const { units } = useUnits()
  const containerRef = useRef<HTMLDivElement>(null)
  const mapRef = useRef<mapboxgl.Map | null>(null)
  const markersRef = useRef<mapboxgl.Marker[]>([])
  const popupRef = useRef<mapboxgl.Popup | null>(null)
  const truckRef = useRef<mapboxgl.Marker | null>(null)
  const bearingRef = useRef(0)
  const scaleRef = useRef<mapboxgl.ScaleControl | null>(null)
  const appliedStyle = useRef(styleId)
  // Counts how many times the map's style has finished loading. Changing the style removes every
  // source and layer, so each load re-adds them and the effects below then fill them in again.
  const [epoch, setEpoch] = useState(0)
  const ready = epoch > 0

  // Always-current values for map event handlers (which are registered once).
  const latest = useRef({ routes, selectedId, onSelect, onFollowBreak, units })
  useEffect(() => {
    latest.current = { routes, selectedId, onSelect, onFollowBreak, units }
  })

  function showPopup(cp: Checkpoint, routeLabel: string) {
    const map = mapRef.current
    if (!map) return
    popupRef.current?.remove()
    popupRef.current = new mapboxgl.Popup({ offset: 14, maxWidth: '300px', className: 'sh-popup-box' })
      .setLngLat([cp.lon, cp.lat])
      .setDOMContent(popupContent(cp, routeLabel, latest.current.units))
      .addTo(map)
  }

  // --- create the map once ------------------------------------------------
  useEffect(() => {
    if (!containerRef.current || !TOKEN) return
    mapboxgl.accessToken = TOKEN
    const map = new mapboxgl.Map({
      container: containerRef.current,
      style: styleById(styleId).style,
      projection: 'mercator', // a flat map reads better for routes than the default globe
      center: [-96, 38.5],
      zoom: 3.3,
      minZoom: 2,
      maxZoom: 20, // satellite imagery is sharp enough at the top levels to see individual buildings
      attributionControl: true,
      // When the map sits in the page flow (small screens), a swipe should scroll the page, not get trapped by the map.
      cooperativeGestures: window.matchMedia('(max-width: 1023px)').matches,
    })
    mapRef.current = map
    map.addControl(new mapboxgl.NavigationControl({ showCompass: true }), 'top-right')
    scaleRef.current = new mapboxgl.ScaleControl({ unit: latest.current.units === 'metric' ? 'metric' : 'imperial' })
    map.addControl(scaleRef.current, 'bottom-right')

    map.on('style.load', () => {
      map.addSource('terrain-dem', { type: 'raster-dem', tiles: [TERRAIN_TILES], encoding: 'terrarium', tileSize: 256, maxzoom: 14, attribution: 'Elevation: Mapzen, USGS, NASA' })
      map.addSource('heat', { type: 'geojson', data: EMPTY })
      map.addSource('routes-other', { type: 'geojson', data: EMPTY })
      map.addSource('route-selected', { type: 'geojson', data: EMPTY, lineMetrics: true })
      map.addSource('checkpoints', { type: 'geojson', data: EMPTY })

      map.addLayer({
        id: 'heat-layer',
        type: 'heatmap',
        source: 'heat',
        maxzoom: 12,
        paint: {
          'heatmap-weight': ['interpolate', ['linear'], ['get', 'w'], 0, 0, 1, 0.3, 2, 0.55, 3, 0.85, 4, 1],
          'heatmap-intensity': ['interpolate', ['linear'], ['zoom'], 3, 0.7, 9, 1.6],
          'heatmap-radius': ['interpolate', ['linear'], ['zoom'], 3, 22, 6, 46, 9, 90, 12, 160],
          'heatmap-color': [
            'interpolate', ['linear'], ['heatmap-density'],
            0, 'rgba(0,0,0,0)',
            0.12, 'rgba(244,208,63,0.28)',
            0.3, 'rgba(244,208,63,0.55)',
            0.5, 'rgba(245,158,66,0.7)',
            0.72, 'rgba(239,79,94,0.8)',
            1, 'rgba(176,97,255,0.9)',
          ],
          'heatmap-opacity': 0.9,
        },
      })
      map.addLayer({
        id: 'routes-other-casing', type: 'line', source: 'routes-other',
        layout: { 'line-cap': 'round', 'line-join': 'round' },
        paint: { 'line-color': '#0c0d0f', 'line-width': 7, 'line-opacity': 0.8 },
      })
      map.addLayer({
        id: 'routes-other-line', type: 'line', source: 'routes-other',
        layout: { 'line-cap': 'round', 'line-join': 'round' },
        paint: { 'line-color': '#8a919c', 'line-width': 3.5, 'line-opacity': 0.9 },
      })
      map.addLayer({
        id: 'route-selected-casing', type: 'line', source: 'route-selected',
        layout: { 'line-cap': 'round', 'line-join': 'round' },
        paint: { 'line-color': '#0c0d0f', 'line-width': 10 },
      })
      map.addLayer({
        id: 'route-selected-line', type: 'line', source: 'route-selected',
        layout: { 'line-cap': 'round', 'line-join': 'round' },
        paint: { 'line-width': 6, 'line-gradient': ['interpolate', ['linear'], ['line-progress'], 0, '#2ecc9a', 1, '#2ecc9a'] },
      })
      map.addLayer({
        id: 'checkpoints-circle', type: 'circle', source: 'checkpoints',
        paint: {
          'circle-radius': ['interpolate', ['linear'], ['zoom'], 3, 3.5, 8, 7],
          'circle-color': riskColorExpr,
          'circle-stroke-color': '#f4f2ec',
          'circle-stroke-width': 1.5,
        },
      })

      setEpoch((e) => e + 1)
    })

    map.on('click', 'routes-other-line', (e) => {
      const id = featureProps(e.features?.[0])?.id as string | undefined
      if (id) latest.current.onSelect(id)
    })
    map.on('click', 'checkpoints-circle', (e) => {
      const idx = featureProps(e.features?.[0])?.index as number | undefined
      const { routes: rs, selectedId: sel } = latest.current
      const route = rs.find((r) => r.id === sel)
      const cp = route?.checkpoints.find((c) => c.index === idx)
      if (route && cp) showPopup(cp, route.label)
    })
    for (const layer of ['routes-other-line', 'checkpoints-circle']) {
      map.on('mouseenter', layer, () => (map.getCanvas().style.cursor = 'pointer'))
      map.on('mouseleave', layer, () => (map.getCanvas().style.cursor = ''))
    }

    map.on('dragstart', () => latest.current.onFollowBreak())

    return () => {
      popupRef.current?.remove()
      markersRef.current.forEach((m) => m.remove())
      markersRef.current = []
      truckRef.current?.remove()
      truckRef.current = null
      map.remove()
      mapRef.current = null
      setEpoch(0)
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps -- created once; handlers read `latest`
  }, [])

  // --- routes, selection, checkpoints -------------------------------------
  useEffect(() => {
    const map = mapRef.current
    if (!map || !ready) return
    const selected = routes.find((r) => r.id === selectedId) ?? null
    const others = routes.filter((r) => r.id !== selected?.id)

    ;(map.getSource('routes-other') as mapboxgl.GeoJSONSource).setData({ type: 'FeatureCollection', features: others.map(lineFeature) })
    ;(map.getSource('route-selected') as mapboxgl.GeoJSONSource).setData(
      selected ? { type: 'FeatureCollection', features: [lineFeature(selected)] } : EMPTY,
    )
    ;(map.getSource('checkpoints') as mapboxgl.GeoJSONSource).setData(
      selected
        ? {
            type: 'FeatureCollection',
            features: selected.checkpoints.map((cp) => ({
              type: 'Feature' as const,
              properties: { level: cp.risk.level, index: cp.index },
              geometry: { type: 'Point' as const, coordinates: [cp.lon, cp.lat] },
            })),
          }
        : EMPTY,
    )
    if (selected) {
      map.setPaintProperty('route-selected-line', 'line-gradient', buildRouteGradient(selected.checkpoints, selected.distance_mi) as never)
    }
    popupRef.current?.remove()
  }, [routes, selectedId, epoch, ready])

  // --- fit the view when a new set of routes arrives ----------------------
  useEffect(() => {
    const map = mapRef.current
    if (!map || !ready || routes.length === 0) return
    const b = boundsOf(routes.map((r) => r.geometry))
    if (b) map.fitBounds(b, { padding: { top: 70, bottom: 130, left: 50, right: 50 }, duration: 900, maxZoom: 9 })
  }, [routes, ready])

  // --- origin / destination / route label markers --------------------------
  useEffect(() => {
    const map = mapRef.current
    if (!map || !ready) return
    markersRef.current.forEach((m) => m.remove())
    markersRef.current = []
    if (routes.length === 0) return

    const add = (el: HTMLElement, lngLat: [number, number]) => {
      markersRef.current.push(new mapboxgl.Marker({ element: el }).setLngLat(lngLat).addTo(map))
    }
    const first = routes[0].geometry
    if (origin) add(dot('sh-pin sh-pin-origin', `Start: ${origin.label}`), first[0])
    if (destination) add(dot('sh-pin sh-pin-dest', `Destination: ${destination.label}`), first[first.length - 1])

    for (const r of routes) {
      const mid = r.geometry[Math.floor(r.geometry.length / 2)]
      const badge = document.createElement('button')
      badge.type = 'button'
      badge.textContent = r.id
      badge.setAttribute('aria-label', `Select ${r.label}`)
      badge.className = `sh-badge${r.id === selectedId ? ' sh-badge-active' : ''}`
      badge.addEventListener('click', () => latest.current.onSelect(r.id))
      add(badge, mid)
    }
  }, [routes, selectedId, origin, destination, ready])

  // --- heatmap -------------------------------------------------------------
  useEffect(() => {
    const map = mapRef.current
    if (!map || !ready) return
    map.setLayoutProperty('heat-layer', 'visibility', heatVisible && heatPoints ? 'visible' : 'none')
    const src = map.getSource('heat') as mapboxgl.GeoJSONSource
    src.setData(heatPoints && heatVisible ? { type: 'FeatureCollection', features: heatFeatures(heatPoints, heatFrame) } : EMPTY)
  }, [heatPoints, heatFrame, heatVisible, epoch, ready])

  // The scale bar follows the units choice.
  useEffect(() => {
    scaleRef.current?.setUnit(units === 'metric' ? 'metric' : 'imperial')
  }, [units])

  // --- base map style (satellite, streets, ...) -----------------------------
  useEffect(() => {
    const map = mapRef.current
    if (!map || appliedStyle.current === styleId) return
    appliedStyle.current = styleId
    map.setStyle(styleById(styleId).style) // 'style.load' then re-adds our sources and layers
  }, [styleId])

  // --- live radar ---------------------------------------------------------
  useEffect(() => {
    const map = mapRef.current
    if (!map || !ready) return
    if (!radar) {
      if (map.getLayer('radar-layer')) map.removeLayer('radar-layer')
      if (map.getSource('radar')) map.removeSource('radar')
      return
    }
    const controller = new AbortController()
    const show = async () => {
      try {
        const frame = await fetchRadar(controller.signal)
        if (controller.signal.aborted) return
        const existing = map.getSource('radar') as mapboxgl.RasterTileSource | undefined
        if (existing) {
          existing.setTiles([frame.tiles])
          return
        }
        map.addSource('radar', { type: 'raster', tiles: [frame.tiles], tileSize: 256, maxzoom: 7, attribution: 'Radar © RainViewer' })
        map.addLayer(
          { id: 'radar-layer', type: 'raster', source: 'radar', paint: { 'raster-opacity': 0.75, 'raster-fade-duration': 0 } },
          map.getLayer('heat-layer') ? 'heat-layer' : undefined,
        )
      } catch {
        // The radar is an extra; the map works without it.
      }
    }
    void show()
    const id = setInterval(() => void show(), RADAR_REFRESH_MS)
    return () => {
      controller.abort()
      clearInterval(id)
    }
  }, [radar, epoch, ready])

  // --- globe ------------------------------------------------------------------
  useEffect(() => {
    const map = mapRef.current
    if (!map || !ready) return
    map.setProjection(globe ? 'globe' : 'mercator')
    map.setMinZoom(globe ? 0.8 : 2)
    if (globe) {
      map.setFog({
        color: 'rgb(18, 22, 30)',
        'high-color': 'rgb(40, 96, 196)',
        'horizon-blend': 0.05,
        'space-color': 'rgb(4, 5, 9)',
        'star-intensity': 0.7,
      })
    } else {
      map.setFog(null)
    }
  }, [globe, epoch, ready])

  // Pull back to see the whole earth when the globe is switched on, and return to the routes when it is off.
  const globeSeen = useRef(globe)
  useEffect(() => {
    const map = mapRef.current
    if (!map || !ready || globeSeen.current === globe) return
    globeSeen.current = globe
    if (globe) {
      map.flyTo({ zoom: 1.6, pitch: 0, bearing: 0, duration: 1800 })
    } else {
      map.resize() // the panel may have changed size while the globe was showing
      const b = boundsOf(latest.current.routes.map((r) => r.geometry))
      if (b) map.fitBounds(b, { padding: { top: 70, bottom: 130, left: 50, right: 50 }, duration: 1200, maxZoom: 9 })
      else map.flyTo({ center: [-96, 38.5], zoom: 3.3, duration: 1200 })
    }
  }, [globe, ready])

  // --- 3D terrain -----------------------------------------------------------
  useEffect(() => {
    const map = mapRef.current
    if (!map || !ready || !map.getSource('terrain-dem')) return
    if (terrain) {
      map.setTerrain({ source: 'terrain-dem', exaggeration: 1.5 })
      // Buildings stand up from the ground when zoomed in (the vector map styles have them; satellite does not).
      if (map.getSource('composite') && !map.getLayer('buildings-3d')) {
        map.addLayer(
          {
            id: 'buildings-3d', type: 'fill-extrusion', source: 'composite', 'source-layer': 'building', minzoom: 14,
            filter: ['==', ['get', 'extrude'], 'true'],
            paint: { 'fill-extrusion-color': '#8c929c', 'fill-extrusion-height': ['get', 'height'], 'fill-extrusion-base': ['get', 'min_height'], 'fill-extrusion-opacity': 0.7 },
          },
          'routes-other-casing',
        )
      }
      if (!map.getLayer('sky')) {
        map.addLayer({ id: 'sky', type: 'sky', paint: { 'sky-type': 'atmosphere', 'sky-atmosphere-sun': [0, 0], 'sky-atmosphere-sun-intensity': 8 } })
      }
    } else {
      map.setTerrain(null)
      if (map.getLayer('sky')) map.removeLayer('sky')
      if (map.getLayer('buildings-3d')) map.removeLayer('buildings-3d')
    }
  }, [terrain, epoch, ready])

  // Tilt the camera when 3D is switched on or off (not on every style reload).
  useEffect(() => {
    const map = mapRef.current
    if (!map || !ready) return
    map.easeTo({ pitch: terrain ? 58 : 0, duration: 800 })
    // eslint-disable-next-line react-hooks/exhaustive-deps -- only when the switch changes
  }, [terrain])

  // --- the truck for "drive the route" -----------------------------------
  const driving = drive !== null
  const fraction = drive?.fraction ?? 0
  const follow = drive?.follow ?? false
  const selected = routes.find((r) => r.id === selectedId) ?? null

  useEffect(() => {
    const map = mapRef.current
    if (!map || !ready) return
    const here = driving && selected ? pointAlong(selected.geometry, fraction) : null
    if (!here) {
      truckRef.current?.remove()
      truckRef.current = null
      return
    }
    if (!truckRef.current) {
      const el = document.createElement('div')
      el.className = 'sh-truck'
      el.innerHTML =
        '<svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true"><path d="M12 2.5 19.5 20 12 16.2 4.5 20Z" fill="#f4f2ec" stroke="#0c0d0f" stroke-width="1.6" stroke-linejoin="round"/></svg>'
      el.setAttribute('title', 'Your truck')
      truckRef.current = new mapboxgl.Marker({ element: el, rotationAlignment: 'map', pitchAlignment: 'map' }).setLngLat([here.lon, here.lat]).addTo(map)
    }
    truckRef.current.setLngLat([here.lon, here.lat]).setRotation(here.bearing)
    if (follow) {
      // Turn toward the direction of travel a little at a time so corners do not snap the view.
      let delta = ((here.bearing - bearingRef.current + 540) % 360) - 180
      delta = Math.max(-12, Math.min(12, delta * 0.12))
      bearingRef.current = (bearingRef.current + delta + 360) % 360
      map.jumpTo({ center: [here.lon, here.lat], bearing: bearingRef.current })
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps -- `selected` follows selectedId and routes
  }, [driving, fraction, follow, selectedId, routes, ready])

  // Closer, tilted view when following starts; back to the whole route when it stops.
  useEffect(() => {
    const map = mapRef.current
    if (!map || !ready || !driving) return
    if (follow) {
      const here = selected ? pointAlong(selected.geometry, fraction) : null
      bearingRef.current = here?.bearing ?? 0
      map.flyTo({ center: here ? [here.lon, here.lat] : map.getCenter(), zoom: 9.5, pitch: 55, bearing: bearingRef.current, duration: 1200 })
    } else {
      map.easeTo({ pitch: terrain ? 58 : 0, bearing: 0, duration: 800 })
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps -- only when following starts or stops
  }, [follow])

  // --- jump to a checkpoint from the table ---------------------------------
  useEffect(() => {
    const map = mapRef.current
    if (!map || !ready || !focus) return
    const route = routes.find((r) => r.id === focus.routeId)
    const cp = route?.checkpoints.find((c) => c.index === focus.index)
    if (!route || !cp) return
    map.flyTo({ center: [cp.lon, cp.lat], zoom: Math.max(map.getZoom(), 8), duration: 900 })
    showPopup(cp, route.label)
    // eslint-disable-next-line react-hooks/exhaustive-deps -- only react to a new focus request
  }, [focus])

  if (!TOKEN) {
    return (
      <div className="flex h-full items-center justify-center bg-ink-900 p-6 text-center text-sm text-ink-300">
        The map needs a Mapbox token. Set <code className="mx-1 rounded bg-ink-800 px-1.5 py-0.5">VITE_MAPBOX_TOKEN</code> and reload.
      </div>
    )
  }

  return <div ref={containerRef} className="h-full w-full" role="region" aria-label="Route map" />
}
