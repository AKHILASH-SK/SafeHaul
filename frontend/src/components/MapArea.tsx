import { useState } from 'react'
import HeatmapPanel, { type HeatState } from './HeatmapPanel'
import MapView, { type FocusRequest } from './MapView'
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

  // A new trip brings a new forecast: start again from "now".
  const heatData = heat?.kind === 'ready' ? heat.data : null
  const [shownData, setShownData] = useState(heatData)
  if (shownData !== heatData) {
    setShownData(heatData)
    setFrame(0)
    setPlaying(false)
  }

  return (
    <div className="relative h-full w-full">
      <MapView
        routes={routes}
        selectedId={selectedId}
        onSelect={onSelect}
        origin={origin}
        destination={destination}
        heatPoints={heat?.kind === 'ready' ? heat.data.points : null}
        heatFrame={frame}
        heatVisible={visible}
        focus={focus}
      />
      {idle && (
        <div className="pointer-events-none absolute inset-x-3 bottom-8 z-10 flex justify-center">
          <div className="pointer-events-auto w-full max-w-md rounded-2xl border border-ink-600 bg-ink-900/95 p-5 shadow-2xl shadow-black/50 backdrop-blur">
            <h2 className="font-display text-xl font-bold text-white">Your routes will appear here</h2>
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
          <div className="flex items-center gap-3 rounded-full border border-ink-600 bg-ink-900/95 px-5 py-3 text-sm font-medium text-white shadow-2xl shadow-black/50 backdrop-blur">
            <span className="inline-block h-4 w-4 animate-spin rounded-full border-2 border-brand-400 border-t-transparent" aria-hidden="true" />
            Finding routes and reading the forecast
          </div>
        </div>
      )}
      {heat && (
        <div className="pointer-events-none absolute inset-x-3 bottom-6 z-10 flex justify-center lg:justify-start">
          <div className="pointer-events-auto w-full max-w-md">
            <HeatmapPanel
              state={heat}
              frame={frame}
              onFrame={setFrame}
              playing={playing}
              onPlaying={setPlaying}
              visible={visible}
              onVisible={setVisible}
              onRetry={onRetryHeat}
              departure={departure}
            />
          </div>
        </div>
      )}
    </div>
  )
}
