import { useEffect } from 'react'
import { formatDateTime } from '../lib/format'
import { worstAtFrame } from '../lib/mapGeo'
import { RISK } from '../lib/risk'
import type { HeatmapResponse } from '../lib/types'
import { RiskIcon } from './RiskBadge'

export type HeatState = { kind: 'loading' } | { kind: 'error'; message: string } | { kind: 'ready'; data: HeatmapResponse }

interface Props {
  state: HeatState
  frame: number
  onFrame: (n: number) => void
  playing: boolean
  onPlaying: (p: boolean) => void
  visible: boolean
  onVisible: (v: boolean) => void
  onRetry: () => void
}

const FRAME_MS = 350

/** Weather heatmap controls: show/hide, 0-48 h slider, play/pause and a legend. */
export default function HeatmapPanel({ state, frame, onFrame, playing, onPlaying, visible, onVisible, onRetry }: Props) {
  const frames = state.kind === 'ready' ? state.data.frames : 0
  const last = Math.max(frames - 1, 0)

  // Advance one frame per tick while playing; stop at the end.
  useEffect(() => {
    if (!playing || frames === 0) return
    const id = setTimeout(() => {
      if (frame >= last) onPlaying(false)
      else onFrame(frame + 1)
    }, FRAME_MS)
    return () => clearTimeout(id)
  }, [playing, frame, frames, last, onFrame, onPlaying])

  const when = state.kind === 'ready' ? new Date(new Date(state.data.start).getTime() + frame * 3_600_000).toISOString() : null
  const worst = state.kind === 'ready' ? worstAtFrame(state.data.points, frame) : 0

  return (
    <div className="rounded-xl border border-ink-600 bg-ink-900/95 p-3 shadow-xl shadow-black/40 backdrop-blur">
      <div className="flex items-center justify-between gap-3">
        <h2 className="text-sm font-semibold text-white">Weather heatmap</h2>
        <label className="flex cursor-pointer items-center gap-2 text-xs text-ink-300">
          <input type="checkbox" checked={visible} onChange={(e) => onVisible(e.target.checked)} className="h-3.5 w-3.5 accent-brand-500" />
          Show on map
        </label>
      </div>

      {state.kind === 'loading' && <p className="mt-2 text-xs text-ink-300" role="status">Loading the 48-hour forecast…</p>}
      {state.kind === 'error' && (
        <p className="mt-2 text-xs text-risk-severe" role="alert">
          {state.message}{' '}
          <button type="button" onClick={onRetry} className="font-semibold underline underline-offset-2">
            Retry
          </button>
        </p>
      )}

      {state.kind === 'ready' && (
        <>
          <div className="mt-2 flex items-center gap-3">
            <button
              type="button"
              onClick={() => {
                if (!playing && frame >= last) onFrame(0)
                onPlaying(!playing)
              }}
              aria-label={playing ? 'Pause forecast animation' : 'Play forecast animation'}
              className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-brand-500 text-ink-950 transition-colors hover:bg-brand-400"
            >
              {playing ? (
                <svg width="12" height="12" viewBox="0 0 12 12" aria-hidden="true"><path d="M2 1h3v10H2zM7 1h3v10H7z" fill="currentColor" /></svg>
              ) : (
                <svg width="12" height="12" viewBox="0 0 12 12" aria-hidden="true"><path d="M2.5 1 11 6l-8.5 5z" fill="currentColor" /></svg>
              )}
            </button>
            <div className="min-w-0 flex-1">
              <input
                type="range"
                min={0}
                max={last}
                step={1}
                value={frame}
                onChange={(e) => {
                  onPlaying(false)
                  onFrame(Number(e.target.value))
                }}
                aria-label="Forecast hour after departure"
                aria-valuetext={`${frame} hours after departure${when ? `, ${formatDateTime(when)}` : ''}`}
                className="h-2 w-full cursor-pointer accent-brand-500"
              />
              <div className="mt-1 flex justify-between text-[10px] text-ink-400">
                <span>Now</span>
                <span>+{Math.round(last / 2)} h</span>
                <span>+{last} h</span>
              </div>
            </div>
          </div>
          <div className="mt-1 flex items-baseline justify-between gap-2">
            <p className="text-sm font-semibold text-white">
              +{frame} h <span className="font-normal text-ink-300">· {when ? formatDateTime(when) : ''}</span>
            </p>
            <p className="text-xs text-ink-300">
              Worst in corridor:{' '}
              <span className="inline-flex items-center gap-1 font-semibold" style={{ color: RISK[worst].color }}>
                <RiskIcon level={worst} size={11} />
                {RISK[worst].label}
              </span>
            </p>
          </div>
        </>
      )}

      <div className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1 border-t border-ink-700 pt-2 text-[11px] text-ink-300" aria-label="Risk legend">
        {RISK.map((r) => (
          <span key={r.level} className="inline-flex items-center gap-1">
            <RiskIcon level={r.level} size={11} />
            {r.label}
          </span>
        ))}
      </div>
    </div>
  )
}
