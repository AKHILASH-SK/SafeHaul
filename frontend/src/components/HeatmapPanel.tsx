import { useEffect, useMemo, useState } from 'react'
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
  /** ISO departure time: frame 0 is the hour you leave, so labels count from here. */
  departure?: string
  /** Leaves out the legend, e.g. while another panel shares the space. */
  compact?: boolean
}

const FRAME_MS = 350

/** Weather heatmap controls: show/hide, 0-48 h slider, play/pause and a legend. */
export default function HeatmapPanel({ state, frame, onFrame, playing, onPlaying, visible, onVisible, onRetry, departure, compact = false }: Props) {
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

  // On a phone the map is short, so the panel starts folded to a single line.
  const [open, setOpen] = useState(() => typeof window.matchMedia !== 'function' || window.matchMedia('(min-width: 1024px)').matches)

  // The worst level near the route in every forecast hour, drawn as a strip over the slider.
  const byHour = useMemo(
    () => (state.kind === 'ready' ? Array.from({ length: state.data.frames }, (_, f) => worstAtFrame(state.data.points, f)) : []),
    [state],
  )

  const when = state.kind === 'ready' ? new Date(new Date(departure ?? state.data.start).getTime() + frame * 3_600_000).toISOString() : null
  const worst = state.kind === 'ready' ? worstAtFrame(state.data.points, frame) : 0

  return (
    <div className="rounded-2xl border border-ink-600 bg-ink-900/95 p-3.5 shadow-2xl sm:p-4 shadow-black/50 backdrop-blur">
      <div className="flex items-center justify-between gap-3">
        <h2 className="font-display text-base font-bold text-ink-50">Forecast heatmap</h2>
        <div className="flex items-center gap-1.5">
          <label className="flex cursor-pointer items-center gap-2 text-sm text-ink-200">
            <input type="checkbox" checked={visible} onChange={(e) => onVisible(e.target.checked)} className="h-4 w-4" />
            Show on map
          </label>
          <button
            type="button"
            onClick={() => setOpen((o) => !o)}
            aria-expanded={open}
            aria-label={open ? 'Collapse the heatmap controls' : 'Expand the heatmap controls'}
            className="flex h-7 w-7 items-center justify-center rounded-md text-ink-300 transition-colors hover:bg-ink-800 hover:text-ink-50"
          >
            <svg width="14" height="14" viewBox="0 0 14 14" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" className={`transition-transform ${open ? '' : 'rotate-180'}`} aria-hidden="true">
              <path d="m3 5 4 4 4-4" />
            </svg>
          </button>
        </div>
      </div>

      {!open && state.kind === 'ready' && (
        <p className="mt-1.5 text-sm text-ink-300">
          {when ? formatDateTime(when) : ''}, worst nearby <span className="font-bold" style={{ color: RISK[worst].color }}>{RISK[worst].label}</span>
        </p>
      )}
      <div hidden={!open}>

      {state.kind === 'loading' && (
        <div role="status" className="mt-3">
          <div className="skeleton h-9 w-full rounded-lg" />
          <p className="mt-2 text-sm text-ink-300">Loading the 48-hour forecast along your routes…</p>
        </div>
      )}
      {state.kind === 'error' && (
        <div role="alert" className="mt-3 text-sm text-risk-severe">
          <p>{state.message}</p>
          <button type="button" onClick={onRetry} className="mt-2 rounded-md border border-current px-3 py-1 font-semibold hover:bg-ink-50/10">
            Try again
          </button>
        </div>
      )}

      {state.kind === 'ready' && (
        <>
          <div className="mt-3 flex items-end justify-between gap-3">
            <div>
              <p className="font-display text-2xl font-extrabold leading-none text-ink-50">{when ? formatDateTime(when) : ''}</p>
              <p className="mt-1 text-sm text-ink-300">{frame === 0 ? 'At departure' : `${frame} h after departure`}</p>
            </div>
            <p className="flex items-center gap-1.5 text-sm text-ink-300">
              Worst nearby
              <span className="inline-flex items-center gap-1 font-bold" style={{ color: RISK[worst].color }}>
                <RiskIcon level={worst} size={13} />
                {RISK[worst].label}
              </span>
            </p>
          </div>

          <div className="mt-3 flex items-center gap-3">
            <button
              type="button"
              onClick={() => {
                if (!playing && frame >= last) onFrame(0)
                onPlaying(!playing)
              }}
              aria-label={playing ? 'Pause forecast animation' : 'Play forecast animation'}
              className="btn-sign h-10 w-10 shrink-0 rounded-full"
            >
              {playing ? (
                <svg width="14" height="14" viewBox="0 0 12 12" aria-hidden="true"><path d="M2 1h3v10H2zM7 1h3v10H7z" fill="currentColor" /></svg>
              ) : (
                <svg width="14" height="14" viewBox="0 0 12 12" aria-hidden="true"><path d="M3 1 11 6l-8 5z" fill="currentColor" /></svg>
              )}
            </button>
            <div className="min-w-0 flex-1">
              <div className="mb-1 flex h-5 items-end gap-px" aria-hidden="true">
                {byHour.map((level, h) => (
                  <span
                    key={h}
                    className="flex-1 rounded-[1px] transition-opacity"
                    style={{ height: `${25 + (level / 4) * 75}%`, background: RISK[level].color, opacity: h === frame ? 1 : 0.5 }}
                  />
                ))}
              </div>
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
                className="h-2 w-full cursor-pointer"
              />
              <div className="mt-1 flex justify-between text-xs text-ink-400">
                <span>Departure</span>
                <span>+{Math.round(last / 2)} h</span>
                <span>+{last} h</span>
              </div>
            </div>
          </div>
        </>
      )}

      {!compact && (
      <ul className="mt-3 hidden flex-wrap items-center gap-x-3.5 gap-y-1 border-t border-ink-700 pt-3 text-xs text-ink-300 sm:flex" aria-label="Risk legend">
        {RISK.map((r) => (
          <li key={r.level} className="inline-flex items-center gap-1.5">
            <RiskIcon level={r.level} size={12} />
            {r.label}
          </li>
        ))}
      </ul>
      )}
      </div>
    </div>
  )
}
