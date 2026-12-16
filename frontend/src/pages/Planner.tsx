import { memo, useCallback, useEffect, useRef, useState } from 'react'
import { useLocation, useSearchParams } from 'react-router-dom'
import { BackupWeatherBanner, ErrorBanner, ServerStatusBanner, SyntheticWeatherBanner, WarningList } from '../components/Banners'
import RouteInspector from '../components/RouteInspector'
import type { HeatState } from '../components/HeatmapPanel'
import MapArea from '../components/MapArea'
import type { FocusRequest } from '../components/MapView'
import Recommendation from '../components/Recommendation'
import SaveTrip from '../components/SaveTrip'
import RouteCard from '../components/RouteCard'
import TripForm from '../components/TripForm'
import { useAuth } from '../auth/useAuth'
import { useServerStatus } from '../hooks/useServerStatus'
import { analyzeTrip, ApiError, fetchHeatmap } from '../lib/api'
import { defaultDeparture, formatDateTime, formatPounds, shortPlace } from '../lib/format'
import { parseSavedTrip } from '../lib/savedTrips'
import { PRESETS, type TripPreset } from '../lib/presets'
import type { AnalyzeResponse, TripRequest } from '../lib/types'

type Analysis =
  | { kind: 'idle' }
  | { kind: 'loading'; slow: boolean }
  | { kind: 'error'; message: string }
  | { kind: 'done'; result: AnalyzeResponse }

function SkeletonCards({ slow }: { slow: boolean }) {
  return (
    <div role="status" aria-live="polite" className="space-y-3">
      <div className="lane-loader" aria-hidden="true" />
      <p className="text-sm text-ink-300">
        {slow
          ? 'Still working. The first request after a quiet period can take a little longer.'
          : 'Finding three routes and reading the forecast along each one. This takes a few seconds.'}
      </p>
      {[0, 1, 2].map((i) => (
        <div key={i} className="rounded-xl border border-ink-700 bg-ink-900 p-4" aria-hidden="true">
          <div className="flex items-center gap-2.5">
            <div className="skeleton h-7 w-7 rounded-md" />
            <div className="skeleton h-5 w-40 rounded" />
          </div>
          <div className="skeleton mt-4 h-8 w-full rounded" style={{ animationDelay: `${i * 120}ms` }} />
          <div className="skeleton mt-4 h-4 w-3/4 rounded" />
        </div>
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
  initialPreset: TripPreset | null
  request: TripRequest | null
}

/** Memoised: the heatmap slider re-renders the map only, never this column. */
const Sidebar = memo(function Sidebar({ analysis, selectedId, onSelect, onSubmit, onFocusCheckpoint, onRetry, initialPreset, request }: SidebarProps) {
  const server = useServerStatus()
  const [editing, setEditing] = useState(false)
  const result = analysis.kind === 'done' ? analysis.result : null
  const selected = result?.routes.find((r) => r.id === selectedId) ?? null
  // Once results are in, the form folds into a one-line summary so the answer is on screen.
  const loading = analysis.kind === 'loading'
  const showForm = editing || !(result || (loading && request))
  const summary = result
    ? { from: result.origin.label, to: result.destination.label, load: result.load_lb, when: result.departure }
    : request
      ? { from: request.origin.label, to: request.destination.label, load: request.load_lb, when: request.depart_at }
      : null

  function submit(req: TripRequest) {
    setEditing(false)
    onSubmit(req)
  }

  return (
    <div className="space-y-5 p-4 sm:p-6">
      <div>
        <h1 className="text-2xl font-extrabold text-ink-50">Plan a trip</h1>
        {!result && (
          <p className="mt-1.5 leading-relaxed text-ink-300">
            Compare three routes against the forecast for the hour you will be on each stretch.
          </p>
        )}
      </div>

      <ServerStatusBanner status={server.status} onRetry={server.retry} />

      {summary && !showForm && (
        <div className="flex items-start justify-between gap-3 rounded-xl border border-ink-700 bg-ink-900 p-4">
          <div className="min-w-0">
            <p className="font-display text-lg font-bold leading-snug text-ink-50 wrap-anywhere">
              {shortPlace(summary.from)} to {shortPlace(summary.to)}
            </p>
            <p className="mt-1 text-sm text-ink-300">
              {formatPounds(summary.load)}, leaving {formatDateTime(summary.when)}
            </p>
          </div>
          {!loading && (
            <button type="button" onClick={() => setEditing(true)} className="btn-ghost shrink-0 px-3.5 py-2 text-sm">
              Edit trip
            </button>
          )}
        </div>
      )}

      {result && request && !showForm && <SaveTrip request={request} />}

      <div hidden={!showForm}>
        <TripForm busy={loading} onSubmit={submit} initialPreset={initialPreset} />
      </div>

      {analysis.kind === 'loading' && <SkeletonCards slow={analysis.slow} />}
      {analysis.kind === 'error' && <ErrorBanner message={analysis.message} onRetry={onRetry} />}

      {result && (
        <div className="space-y-5">
          <SyntheticWeatherBanner source={result.weather_source} />
          <BackupWeatherBanner source={result.weather_source} />
          <WarningList warnings={result.warnings} />
          <Recommendation result={result} />
          <div className="space-y-3" role="group" aria-label="Route options">
            {[...result.routes]
              .sort((a, b) => a.rank - b.rank)
              .map((r, i) => (
                <RouteCard key={r.id} route={r} index={i + 1} selected={r.id === selectedId} onSelect={() => onSelect(r.id)} />
              ))}
          </div>
          {selected && (
            <RouteInspector
              routes={result.routes}
              route={selected}
              departure={result.departure}
              onSelect={onSelect}
              onFocus={(i) => onFocusCheckpoint(selected.id, i)}
            />
          )}
        </div>
      )}
    </div>
  )
})

/** A trip opened from "My trips" arrives as router state; anything unexpected is ignored. */
function presetFromState(state: unknown): TripPreset | null {
  const saved = parseSavedTrip('saved', (state as { trip?: unknown } | null)?.trip)
  return saved ? { id: saved.id, title: saved.title, note: '', origin: saved.origin, destination: saved.destination, load_lb: saved.load_lb, interval_mi: saved.interval_mi } : null
}

export default function Planner() {
  const { status: authStatus, getIdToken } = useAuth()
  const [analysis, setAnalysis] = useState<Analysis>({ kind: 'idle' })
  const [selectedId, setSelectedId] = useState<string | null>(null)
  const [heat, setHeat] = useState<HeatState | null>(null)
  const [focus, setFocus] = useState<FocusRequest | null>(null)
  const [request, setRequest] = useState<TripRequest | null>(null)
  const [params] = useSearchParams()
  const location = useLocation()
  const [initialPreset] = useState(
    () => PRESETS.find((p) => p.id === params.get('trip')) ?? presetFromState(location.state),
  )

  const lastRequest = useRef<TripRequest | null>(null)
  const analysisAbort = useRef<AbortController | null>(null)
  const heatAbort = useRef<AbortController | null>(null)
  const nonce = useRef(0)

  // The API asks for the person's sign-in token; without Firebase settings (local development) it asks for none.
  const tokenFor = useCallback(
    async () => (authStatus === 'signed-in' ? await getIdToken() : undefined),
    [authStatus, getIdToken],
  )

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
        await tokenFor(),
      )
      if (!controller.signal.aborted) setHeat({ kind: 'ready', data })
    } catch (err) {
      if (err instanceof ApiError && err.kind === 'aborted') return
      setHeat({ kind: 'error', message: err instanceof ApiError ? err.message : 'The heatmap could not be loaded.' })
    }
  }, [tokenFor])

  const run = useCallback(
    async (req: TripRequest) => {
      lastRequest.current = req
      setRequest(req)
      analysisAbort.current?.abort()
      heatAbort.current?.abort()
      const controller = new AbortController()
      analysisAbort.current = controller

      setHeat(null)
      setFocus(null)
      setAnalysis({ kind: 'loading', slow: false })
      const slowTimer = setTimeout(() => setAnalysis((a) => (a.kind === 'loading' ? { kind: 'loading', slow: true } : a)), 8000)

      try {
        const result = await analyzeTrip(req, controller.signal, await tokenFor())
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
    [loadHeatmap, tokenFor],
  )

  useEffect(
    () => () => {
      analysisAbort.current?.abort()
      heatAbort.current?.abort()
    },
    [],
  )

  // A link such as /plan?trip=denver-omaha checks that trip straight away.
  useEffect(() => {
    if (!initialPreset) return
    // Deferred a tick so a development-mode remount cancels the first start instead of aborting it.
    const id = setTimeout(() => {
      void run({
        origin: initialPreset.origin,
        destination: initialPreset.destination,
        depart_at: defaultDeparture().toISOString(),
        load_lb: initialPreset.load_lb,
        interval_mi: initialPreset.interval_mi ?? 25,
      })
    }, 0)
    return () => clearTimeout(id)
  }, [initialPreset, run])

  const retry = useCallback(() => {
    if (lastRequest.current) void run(lastRequest.current)
  }, [run])

  const focusCheckpoint = useCallback((routeId: string, index: number) => {
    nonce.current += 1
    setFocus({ routeId, index, nonce: nonce.current })
  }, [])

  const result = analysis.kind === 'done' ? analysis.result : null

  return (
    <div className="flex h-full flex-col overflow-y-auto lg:grid lg:grid-cols-[500px_1fr] lg:overflow-hidden">
      <aside className={`border-ink-700 lg:overflow-y-auto lg:border-r bg-ink-950 ${result ? 'order-last lg:order-none' : ''}`} aria-label="Trip planner">
        <Sidebar
          analysis={analysis}
          selectedId={selectedId}
          onSelect={setSelectedId}
          onSubmit={run}
          onFocusCheckpoint={focusCheckpoint}
          onRetry={retry}
          initialPreset={initialPreset}
          request={request}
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
          idle={analysis.kind === 'idle'}
          busy={analysis.kind === 'loading'}
          onRetryHeat={() => result && void loadHeatmap(result)}
          focus={focus}
          departure={result?.departure}
        />
      </div>
    </div>
  )
}
