import mapboxgl from 'mapbox-gl'
import 'mapbox-gl/dist/mapbox-gl.css'
import { useEffect, useRef, useState } from 'react'
import { pointAlong } from '../lib/drive'
import { formatDateTime, formatMile } from '../lib/format'
import { boundsOf, buildRouteGradient, heatFeatures } from '../lib/mapGeo'
import { styleById, type StyleId } from '../lib/mapStyles'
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
  /** Show where it is raining right now (US National Weather Service radar). */
  radar: boolean
  /** Truck position along the selected route (0 to 1) while "drive the route" is on. */
  drive: { fraction: number; follow: boolean } | null
  /** The person dragged the map, so the camera should stop following the truck. */
  onFollowBreak: () => void
}

// Elevation for 3D terrain: the free public "terrarium" tiles, which need no key.
const TERRAIN_TILES = 'https://s3.amazonaws.com/elevation-tiles-prod/terrarium/{z}/{x}/{y}.png'

// Current radar picture from NOAA's open map service (US only, no key needed).
const RADAR_TILES =
  'https://opengeo.ncep.noaa.gov/geoserver/conus/conus_bref_qcd/ows?service=WMS&version=1.3.0&request=GetMap&layers=conus_bref_qcd&styles=&format=image/png&transparent=true&crs=EPSG:3857&bbox={bbox-epsg-3857}&width=256&height=256'

const EMPTY = { type: 'FeatureCollection', features: [] } as const
const riskColorExpr = ['match', ['get', 'level'], ...RISK.flatMap((r) => [r.level, r.color]), '#888'] as never

function lineFeature(route: RouteResult) {
  return { type: 'Feature' as const, properties: { id: route.id }, geometry: { type: 'LineString' as const, coordinates: route.geometry } }
}

function popupContent(cp: Checkpoint, routeLabel: string): HTMLElement {
  const root = document.createElement('div')
  root.className = 'sh-popup'
  const add = (cls: string, text: string) => {
    const el = document.createElement('div')
    el.className = cls
    el.textContent = text
    root.appendChild(el)
    return el
  }
  add('sh-popup-title', `${routeLabel} · mile ${formatMile(cp.mile)}`)
  add('sh-popup-risk', cp.risk.label).style.color = riskMeta(cp.risk.level).color
  add('sh-popup-row', `ETA ${formatDateTime(cp.eta)}`)
  add('sh-popup-row', `Wind ${cp.weather.wind_mph.toFixed(0)} mph · Rain ${cp.weather.rain_in_hr.toFixed(2)} in/hr · Snow ${cp.weather.snow_in_hr.toFixed(2)} in/hr`)
  cp.risk.reasons.forEach((r) => add('sh-popup-reason', r))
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

export default function MapView({ routes, selectedId, onSelect, origin, destination, heatPoints, heatFrame, heatVisible, focus, styleId, terrain, radar, drive, onFollowBreak }: Props) {
  const containerRef = useRef<HTMLDivElement>(null)
  const mapRef = useRef<mapboxgl.Map | null>(null)
  const markersRef = useRef<mapboxgl.Marker[]>([])
  const popupRef = useRef<mapboxgl.Popup | null>(null)
  const truckRef = useRef<mapboxgl.Marker | null>(null)
  const bearingRef = useRef(0)
  const appliedStyle = useRef(styleId)
  // Counts how many times the map's style has finished loading. Changing the style removes every
  // source and layer, so each load re-adds them and the effects below then fill them in again.
  const [epoch, setEpoch] = useState(0)
  const ready = epoch > 0

  // Always-current values for map event handlers (which are registered once).
  const latest = useRef({ routes, selectedId, onSelect, onFollowBreak })
  useEffect(() => {
    latest.current = { routes, selectedId, onSelect, onFollowBreak }
  })

  function showPopup(cp: Checkpoint, routeLabel: string) {
    const map = mapRef.current
    if (!map) return
    popupRef.current?.remove()
    popupRef.current = new mapboxgl.Popup({ offset: 14, maxWidth: '300px', className: 'sh-popup-box' })
      .setLngLat([cp.lon, cp.lat])
      .setDOMContent(popupContent(cp, routeLabel))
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
      attributionControl: true,
    })
    mapRef.current = map
    map.addControl(new mapboxgl.NavigationControl({ showCompass: true }), 'top-right')
    map.addControl(new mapboxgl.ScaleControl({ unit: 'imperial' }), 'bottom-right')

    map.on('style.load', () => {
      map.addSource('terrain-dem', { type: 'raster-dem', tiles: [TERRAIN_TILES], encoding: 'terrarium', tileSize: 256, maxzoom: 14, attribution: 'Elevation: Mapzen, USGS, NASA' })
      map.addSource('radar', { type: 'raster', tiles: [RADAR_TILES], tileSize: 256, attribution: 'Radar: NOAA / National Weather Service' })
      map.addSource('heat', { type: 'geojson', data: EMPTY })
      map.addSource('routes-other', { type: 'geojson', data: EMPTY })
      map.addSource('route-selected', { type: 'geojson', data: EMPTY, lineMetrics: true })
      map.addSource('checkpoints', { type: 'geojson', data: EMPTY })

      map.addLayer({
        id: 'radar-layer', type: 'raster', source: 'radar',
        layout: { visibility: 'none' },
        paint: { 'raster-opacity': 0.72, 'raster-fade-duration': 0 },
      })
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
    if (!map || !ready || !map.getLayer('radar-layer')) return
    map.setLayoutProperty('radar-layer', 'visibility', radar ? 'visible' : 'none')
  }, [radar, epoch, ready])

  // --- 3D terrain -----------------------------------------------------------
  useEffect(() => {
    const map = mapRef.current
    if (!map || !ready || !map.getSource('terrain-dem')) return
    if (terrain) {
      map.setTerrain({ source: 'terrain-dem', exaggeration: 1.5 })
      if (!map.getLayer('sky')) {
        map.addLayer({ id: 'sky', type: 'sky', paint: { 'sky-type': 'atmosphere', 'sky-atmosphere-sun': [0, 0], 'sky-atmosphere-sun-intensity': 8 } })
      }
    } else {
      map.setTerrain(null)
      if (map.getLayer('sky')) map.removeLayer('sky')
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
