import { memo, useCallback, useEffect, useRef, useState } from 'react'
import { ErrorBanner, ServerStatusBanner, SyntheticWeatherBanner, WarningList } from '../components/Banners'
import CheckpointTable from '../components/CheckpointTable'
import type { HeatState } from '../components/HeatmapPanel'
import MapArea from '../components/MapArea'
import type { FocusRequest } from '../components/MapView'
import Recommendation from '../components/Recommendation'
import RouteCard from '../components/RouteCard'
import TripForm from '../components/TripForm'
import { useServerStatus } from '../hooks/useServerStatus'
import { analyzeTrip, ApiError, fetchHeatmap } from '../lib/api'
import type { AnalyzeResponse, TripRequest } from '../lib/types'

type Analysis =
  | { kind: 'idle' }
  | { kind: 'loading'; slow: boolean }
  | { kind: 'error'; message: string }
  | { kind: 'done'; result: AnalyzeResponse }

function SkeletonCards({ slow }: { slow: boolean }) {
  return (
    <div role="status" aria-live="polite" className="space-y-3">
      <p className="text-sm text-ink-300">
        {slow
          ? 'Still working. The first request after a quiet period can take a little longer…'
          : 'Finding routes and reading the forecast along each one…'}
      </p>
      {[0, 1, 2].map((i) => (
        <div key={i} className="h-32 animate-pulse rounded-xl border border-ink-700 bg-ink-900" />
      ))}
    </div>
  )
}

interface SidebarProps {
  analysis: Analysis
  selectedId: string | null
  onSelect: (id: string) => void
  onSubmit: (req: TripRequest) => void
  onFocusCheckpoint: (routeId: string, index: number) => void
  onRetry: () => void
}

/** Memoised: the heatmap slider re-renders the map only, never this column. */
const Sidebar = memo(function Sidebar({ analysis, selectedId, onSelect, onSubmit, onFocusCheckpoint, onRetry }: SidebarProps) {
  const server = useServerStatus()
  const result = analysis.kind === 'done' ? analysis.result : null
  const selected = result?.routes.find((r) => r.id === selectedId) ?? null

  return (
    <div className="space-y-5 p-4 sm:p-5">
      <div>
        <h1 className="text-xl font-bold tracking-tight text-white">Plan a trip</h1>
        <p className="mt-1 text-sm text-ink-300">Compare three routes against the forecast for the hour you will be there.</p>
      </div>

      <ServerStatusBanner status={server.status} onRetry={server.retry} />
      <TripForm busy={analysis.kind === 'loading'} onSubmit={onSubmit} />

      {analysis.kind === 'loading' && <SkeletonCards slow={analysis.slow} />}
      {analysis.kind === 'error' && <ErrorBanner message={analysis.message} onRetry={onRetry} />}

      {result && (
        <div className="space-y-4">
          <SyntheticWeatherBanner source={result.weather_source} />
          <WarningList warnings={result.warnings} />
          <Recommendation result={result} />
          <div className="space-y-3" role="group" aria-label="Route options">
            {[...result.routes]
              .sort((a, b) => a.rank - b.rank)
              .map((r) => (
                <RouteCard key={r.id} route={r} selected={r.id === selectedId} onSelect={() => onSelect(r.id)} />
              ))}
          </div>
          {selected && <CheckpointTable route={selected} onFocus={(i) => onFocusCheckpoint(selected.id, i)} />}
        </div>
      )}
    </div>
  )
})

export default function Planner() {
  const [analysis, setAnalysis] = useState<Analysis>({ kind: 'idle' })
  const [selectedId, setSelectedId] = useState<string | null>(null)
  const [heat, setHeat] = useState<HeatState | null>(null)
  const [focus, setFocus] = useState<FocusRequest | null>(null)

  const lastRequest = useRef<TripRequest | null>(null)
  const analysisAbort = useRef<AbortController | null>(null)
  const heatAbort = useRef<AbortController | null>(null)
  const nonce = useRef(0)

  const loadHeatmap = useCallback(async (result: AnalyzeResponse) => {
    heatAbort.current?.abort()
    const controller = new AbortController()
    heatAbort.current = controller
    setHeat({ kind: 'loading' })
    try {
      const data = await fetchHeatmap(
        result.routes.map((r) => r.geometry),
        result.departure,
        result.load_lb,
        controller.signal,
      )
      if (!controller.signal.aborted) setHeat({ kind: 'ready', data })
    } catch (err) {
      if (err instanceof ApiError && err.kind === 'aborted') return
      setHeat({ kind: 'error', message: err instanceof ApiError ? err.message : 'The heatmap could not be loaded.' })
    }
  }, [])

  const run = useCallback(
    async (req: TripRequest) => {
      lastRequest.current = req
      analysisAbort.current?.abort()
      heatAbort.current?.abort()
      const controller = new AbortController()
      analysisAbort.current = controller

      setHeat(null)
      setFocus(null)
      setAnalysis({ kind: 'loading', slow: false })
      const slowTimer = setTimeout(() => setAnalysis((a) => (a.kind === 'loading' ? { kind: 'loading', slow: true } : a)), 8000)

      try {
        const result = await analyzeTrip(req, controller.signal)
        if (controller.signal.aborted) return
        const pick = result.routes.find((r) => r.recommended) ?? [...result.routes].sort((a, b) => a.rank - b.rank)[0]
        setSelectedId(pick?.id ?? null)
        setAnalysis({ kind: 'done', result })
        void loadHeatmap(result)
      } catch (err) {
        if (err instanceof ApiError && err.kind === 'aborted') return
        setAnalysis({ kind: 'error', message: err instanceof ApiError ? err.message : 'Something went wrong. Please try again.' })
      } finally {
        clearTimeout(slowTimer)
      }
    },
    [loadHeatmap],
  )

  useEffect(
    () => () => {
      analysisAbort.current?.abort()
      heatAbort.current?.abort()
    },
    [],
  )

  const retry = useCallback(() => {
    if (lastRequest.current) void run(lastRequest.current)
  }, [run])

  const focusCheckpoint = useCallback((routeId: string, index: number) => {
    nonce.current += 1
    setFocus({ routeId, index, nonce: nonce.current })
  }, [])

  const result = analysis.kind === 'done' ? analysis.result : null

  return (
    <div className="flex h-full flex-col overflow-y-auto lg:grid lg:grid-cols-[430px_1fr] lg:overflow-hidden">
      <aside className={`border-ink-700 lg:overflow-y-auto lg:border-r ${result ? 'order-last lg:order-none' : ''}`} aria-label="Trip planner">
        <Sidebar
          analysis={analysis}
          selectedId={selectedId}
          onSelect={setSelectedId}
          onSubmit={run}
          onFocusCheckpoint={focusCheckpoint}
          onRetry={retry}
        />
      </aside>
      <div className={`relative h-[62dvh] shrink-0 lg:h-full ${result ? 'order-first lg:order-none' : 'order-last lg:order-none'}`}>
        <MapArea
          routes={result?.routes ?? []}
          selectedId={selectedId}
          onSelect={setSelectedId}
          origin={result?.origin}
          destination={result?.destination}
          heat={heat}
          onRetryHeat={() => result && void loadHeatmap(result)}
          focus={focus}
        />
      </div>
    </div>
  )
}
