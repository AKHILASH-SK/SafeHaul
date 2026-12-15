import { useState } from 'react'
import HeatmapPanel, { type HeatState } from './HeatmapPanel'
import MapView, { type FocusRequest } from './MapView'
import type { Place, RouteResult } from '../lib/types'

interface Props {
  routes: RouteResult[]
  selectedId: string | null
  onSelect: (id: string) => void
  origin?: Place
  destination?: Place
  heat: HeatState | null
  onRetryHeat: () => void
  focus: FocusRequest | null
}

/**
 * The map plus the heatmap controls. The forecast hour lives here (not in the
 * page) so dragging the slider re-renders only the map, never the sidebar.
 */
export default function MapArea({ routes, selectedId, onSelect, origin, destination, heat, onRetryHeat, focus }: Props) {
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
            />
          </div>
        </div>
      )}
    </div>
  )
}
