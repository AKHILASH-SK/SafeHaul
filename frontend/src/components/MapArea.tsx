import { useCallback, useEffect, useRef, useState } from 'react'
import DrivePanel from './DrivePanel'
import MapControls from './MapControls'
import HeatmapPanel, { type HeatState } from './HeatmapPanel'
import MapView, { type FocusRequest } from './MapView'
import { etaAt, forecastFrame, type Speed } from '../lib/drive'
import { loadStyle, resolveStyle, saveStyle, type StyleId } from '../lib/mapStyles'
import { useTheme } from '../theme/useTheme'
import type { Place, RouteResult } from '../lib/types'
import { levelHeight } from '../lib/profile'
import { RISK } from '../lib/risk'

interface Props {
  routes: RouteResult[]
  selectedId: string | null
  onSelect: (id: string) => void
  origin?: Place
  destination?: Place
  heat: HeatState | null
  /** No trip yet: show a guide over the map instead of leaving it blank. */
  idle: boolean
  /** A trip is being checked: show progress over the map. */
  busy: boolean
  onRetryHeat: () => void
  focus: FocusRequest | null
  departure?: string
}

/**
 * The map plus the heatmap controls. The forecast hour lives here (not in the
 * page) so dragging the slider re-renders only the map, never the sidebar.
 */
export default function MapArea({ routes, selectedId, onSelect, origin, destination, heat, idle, busy, onRetryHeat, focus, departure }: Props) {
  const [frame, setFrame] = useState(0)
  const [playing, setPlaying] = useState(false)
  const [visible, setVisible] = useState(true)
  // The empty-map guide can be dismissed so it never covers the map.
  const [guideClosed, setGuideClosed] = useState(false)

  const root = useRef<HTMLDivElement>(null)
  const { theme } = useTheme()
  const [picked, setPicked] = useState<StyleId>(loadStyle)
  const styleId = resolveStyle(picked, theme)
  const [terrain, setTerrain] = useState(false)
  const [radar, setRadar] = useState(false)
  const [globe, setGlobe] = useState(false)
  const [fullscreen, setFullscreen] = useState(false)

  const [driveOn, setDriveOn] = useState(false)
  const [fraction, setFraction] = useState(0)
  const [drivePlaying, setDrivePlaying] = useState(false)
  const [speed, setSpeed] = useState<Speed>(2)
  const [follow, setFollow] = useState(true)
  // While driving, the heatmap shows the hour the truck reaches each place, until the person drags its slider.
  const [syncHeat, setSyncHeat] = useState(true)

  const selected = routes.find((r) => r.id === selectedId) ?? null
  const canDrive = selected !== null && departure !== undefined

  // Choosing another route, or a new trip, ends the drive.
  const [driveFor, setDriveFor] = useState(selected)
  if (driveFor !== selected) {
    setDriveFor(selected)
    setDriveOn(false)
    setDrivePlaying(false)
    setFraction(0)
  }

  // About 40 seconds for the whole trip at 1x, whatever its length.
  const raf = useRef(0)
  useEffect(() => {
    if (!drivePlaying) return
    let last = performance.now()
    const tick = (now: number) => {
      const dt = Math.min(now - last, 100)
      last = now
      setFraction((f) => {
        const next = f + (dt / 40_000) * speed
        if (next >= 1) {
          setDrivePlaying(false)
          return 1
        }
        return next
      })
      raf.current = requestAnimationFrame(tick)
    }
    raf.current = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(raf.current)
  }, [drivePlaying, speed])

  // The forecast on the map follows the truck: show the hour it will reach each place.
  const heatFrames = heat?.kind === 'ready' ? heat.data.frames : 0
  const shownFrame =
    driveOn && syncHeat && selected && departure && heatFrames > 0
      ? forecastFrame(departure, etaAt(departure, selected.duration_s, fraction), heatFrames)
      : frame

  useEffect(() => {
    const onChange = () => setFullscreen(document.fullscreenElement === root.current)
    document.addEventListener('fullscreenchange', onChange)
    return () => document.removeEventListener('fullscreenchange', onChange)
  }, [])

  const toggleFullscreen = useCallback(() => {
    if (document.fullscreenElement) void document.exitFullscreen()
    else void root.current?.requestFullscreen?.()
  }, [])

  const toggleDrive = () => {
    if (driveOn) {
      setDriveOn(false)
      setDrivePlaying(false)
    } else {
      setFraction(0)
      setFollow(true)
      setSyncHeat(true)
      setDriveOn(true)
      setDrivePlaying(true)
      setPlaying(false)
    }
  }

  // A new trip brings a new forecast: start again from "now".
  const heatData = heat?.kind === 'ready' ? heat.data : null
  const [shownData, setShownData] = useState(heatData)
  if (shownData !== heatData) {
    setShownData(heatData)
    setFrame(0)
    setPlaying(false)
  }

  return (
    <div ref={root} className="relative h-full w-full">
      <MapView
        routes={routes}
        selectedId={selectedId}
        onSelect={onSelect}
        origin={origin}
        destination={destination}
        heatPoints={heat?.kind === 'ready' ? heat.data.points : null}
        heatFrame={shownFrame}
        heatVisible={visible}
        focus={focus}
        styleId={styleId}
        terrain={terrain}
        radar={radar}
        globe={globe}
        drive={driveOn ? { fraction, follow } : null}
        onFollowBreak={() => setFollow(false)}
      />
      <MapControls
        styleId={styleId}
        onStyle={(id) => {
          setPicked(id)
          saveStyle(id)
        }}
        terrain={terrain}
        onTerrain={setTerrain}
        radar={radar}
        onRadar={setRadar}
        globe={globe}
        onGlobe={setGlobe}
        fullscreen={fullscreen}
        onFullscreen={toggleFullscreen}
        canDrive={canDrive}
        driving={driveOn}
        onDrive={toggleDrive}
      />
      {idle && !guideClosed && (
        <div className="pointer-events-none absolute inset-x-3 bottom-8 z-10 flex justify-center lg:justify-start">
          <div className="pointer-events-auto relative w-full max-w-sm rounded-2xl border border-ink-600 bg-ink-900/95 p-5 shadow-2xl shadow-black/50 backdrop-blur">
            <button
              type="button"
              onClick={() => setGuideClosed(true)}
              aria-label="Close this tip"
              className="absolute right-2.5 top-2.5 flex h-8 w-8 items-center justify-center rounded-full text-ink-300 transition-colors hover:bg-ink-700 hover:text-ink-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-400"
            >
              <svg width="14" height="14" viewBox="0 0 14 14" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true">
                <path d="M2 2l10 10M12 2L2 12" />
              </svg>
            </button>
            <h2 className="pr-8 font-display text-xl font-bold text-ink-50">Your routes will appear here</h2>
            <p className="mt-1.5 text-sm leading-relaxed text-ink-300">
              Enter a trip or start from an example. You will see three routes coloured by weather risk, and a 48-hour
              forecast you can scrub through on the map.
            </p>
            <div className="mt-4 flex items-end gap-1.5" aria-hidden="true">
              {RISK.map((r) => (
                <div key={r.level} className="flex-1">
                  <div className="rounded-[2px]" style={{ height: 6 + levelHeight(r.level) * 22, background: r.color }} />
                </div>
              ))}
            </div>
            <div className="mt-1.5 flex justify-between text-xs text-ink-400">
              <span>Low</span>
              <span>No Travel</span>
            </div>
          </div>
        </div>
      )}
      {busy && (
        <div className="pointer-events-none absolute inset-x-0 bottom-8 z-10 flex justify-center" role="status">
          <div className="flex items-center gap-3 rounded-full border border-ink-600 bg-ink-900/95 px-5 py-3 text-sm font-medium text-ink-50 shadow-2xl shadow-black/50 backdrop-blur">
            <span className="inline-block h-4 w-4 animate-spin rounded-full border-2 border-brand-400 border-t-transparent" aria-hidden="true" />
            Finding routes and reading the forecast
          </div>
        </div>
      )}
      {(heat || (driveOn && selected && departure)) && (
        <div className="pointer-events-none absolute inset-x-3 bottom-6 z-10 flex flex-col items-center gap-2 lg:items-start">
          {driveOn && selected && departure && (
            <div className="pointer-events-auto w-full max-w-md">
              <DrivePanel
                route={selected}
                departure={departure}
                fraction={fraction}
                onFraction={setFraction}
                playing={drivePlaying}
                onPlaying={setDrivePlaying}
                speed={speed}
                onSpeed={setSpeed}
                follow={follow}
                onFollow={setFollow}
                onClose={toggleDrive}
              />
            </div>
          )}
          {heat && (
            // On a phone the map is short, so the drive panel gets the space while the truck is moving.
            <div className={`pointer-events-auto w-full max-w-md ${driveOn ? 'max-lg:hidden' : ''}`}>
              <HeatmapPanel
                state={heat}
                frame={shownFrame}
                onFrame={(f) => {
                  setSyncHeat(false)
                  setFrame(f)
                }}
                playing={playing}
                onPlaying={setPlaying}
                visible={visible}
                onVisible={setVisible}
                onRetry={onRetryHeat}
                departure={departure}
                compact={driveOn}
              />
            </div>
          )}
        </div>
      )}
    </div>
  )
}
