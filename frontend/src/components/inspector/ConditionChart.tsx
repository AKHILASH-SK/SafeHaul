import { useState } from 'react'
import { levelOfLabel } from '../../lib/analysis'
import { formatDateTime } from '../../lib/format'
import { RISK, riskMeta } from '../../lib/risk'
import type { Checkpoint } from '../../lib/types'
import { formatMarker, markerWord, toDistance, type UnitSystem } from '../../units/units'
import { RiskIcon } from '../RiskBadge'

interface Props {
  title: string
  checkpoints: Checkpoint[]
  value: (cp: Checkpoint) => number
  /** The risk label of this one condition at a stop, e.g. cp.risk.wind. */
  levelLabel: (cp: Checkpoint) => string
  /** Where each next risk level starts (Moderate first), in the API's units. */
  limits: readonly number[]
  /** A number in the reader's units, without the unit ("56", "0.25"). */
  format: (v: number) => string
  /** The unit that goes with `format` ("km/h", "mm/hr"). */
  unit: string
  units: UnitSystem
  distanceMiles: number
  onFocus: (index: number) => void
  /** Shown instead of the chart when the value never rises above zero. */
  none: string
}

const PLOT_H = 128

/**
 * One condition along the road. Each bar is a weather stop, as wide as the road it stands for.
 * Its colour and shape-key are that condition's risk level. Solid reference lines mark where each
 * higher level begins, named at the left edge; the tallest bar is labelled; hovering or focusing
 * a bar names the stop, its time and its value.
 */
export default function ConditionChart({ title, checkpoints, value, levelLabel, limits, format, unit, units, distanceMiles, onFocus, none }: Props) {
  const [hover, setHover] = useState<number | null>(null)
  const max = Math.max(...checkpoints.map(value), 0)
  if (max <= 0) {
    return (
      <div className="rounded-xl border border-ink-700 bg-ink-900 p-4">
        <p className="font-display text-base font-bold text-ink-50">{title}</p>
        <p className="mt-1 text-sm text-ink-300">{none}</p>
      </div>
    )
  }

  // Leave room above the tallest bar, and always show at least the first limit.
  const top = Math.max(max * 1.18, limits[0] * 1.25)
  const lines = limits.map((l, i) => ({ at: l, level: i + 1 })).filter((l) => l.at <= top)
  const pct = (v: number) => Math.min(v / top, 1) * 100

  const total = checkpoints.reduce((sum, c) => sum + Math.max(c.segment_miles, 0.1), 0)
  const centres: number[] = []
  let run = 0
  for (const c of checkpoints) {
    const w = Math.max(c.segment_miles, 0.1)
    centres.push(((run + w / 2) / total) * 100)
    run += w
  }

  const levels = checkpoints.map((c) => levelOfLabel(levelLabel(c)))
  const present = [...new Set(levels)].sort((a, b) => a - b)
  const peakIndex = checkpoints.reduce((best, c, i) => (value(c) > value(checkpoints[best]) ? i : best), 0)
  const peakCp = checkpoints[peakIndex]
  const shown = hover === null ? null : checkpoints[hover]
  const align = (x: number) => (x < 22 ? '0%' : x > 78 ? '-100%' : '-50%')

  return (
    <figure className="rounded-xl border border-ink-700 bg-ink-900 p-4">
      <figcaption className="flex items-baseline justify-between gap-3">
        <span className="font-display text-base font-bold text-ink-50">
          {title} <span className="font-sans text-sm font-normal text-ink-400">({unit})</span>
        </span>
        <span className="text-sm text-ink-300">
          Peak <span className="font-semibold text-ink-50">{format(max)}</span> at {markerWord(units).toLowerCase()} {formatMarker(peakCp.mile, units)}
        </span>
      </figcaption>

      <div className="mt-4 flex gap-2">
        {/* Value axis: zero, and the number where each level begins. */}
        <div className="relative w-9 shrink-0 text-right text-xs text-ink-300" style={{ height: PLOT_H }} aria-hidden="true">
          <span className="absolute right-0 translate-y-1/2" style={{ bottom: 0 }}>
            0
          </span>
          {lines.map((l) => (
            <span key={l.level} className="absolute right-0 translate-y-1/2" style={{ bottom: `${pct(l.at)}%` }}>
              {format(l.at)}
            </span>
          ))}
        </div>

        <div className="min-w-0 flex-1">
          <div className="relative border-b border-ink-500" style={{ height: PLOT_H }}>
            {lines.map((l) => (
              <div key={l.level} aria-hidden="true" className="absolute inset-x-0 border-t border-dashed border-ink-400/70" style={{ bottom: `${pct(l.at)}%` }}>
                <span className="absolute bottom-0.5 left-0 inline-flex items-center gap-1 rounded bg-ink-900/90 pr-1 text-xs text-ink-200">
                  <RiskIcon level={l.level} size={11} />
                  {RISK[l.level].label}
                </span>
              </div>
            ))}

            <div className="absolute inset-0 flex items-end gap-[2px]" onMouseLeave={() => setHover(null)}>
              {checkpoints.map((cp, i) => {
                const v = value(cp)
                const meta = riskMeta(levels[i])
                return (
                  <button
                    key={cp.index}
                    type="button"
                    onClick={() => onFocus(cp.index)}
                    onMouseEnter={() => setHover(i)}
                    onFocus={() => setHover(i)}
                    onBlur={() => setHover(null)}
                    aria-label={`${title} ${format(v)} ${unit} at ${markerWord(units).toLowerCase()} ${formatMarker(cp.mile, units)}, ${meta.label}. Show on map`}
                    className="group relative flex h-full min-w-[2px] items-end outline-none"
                    style={{ flexGrow: Math.max(cp.segment_miles, 0.1), flexBasis: 0 }}
                  >
                    <span
                      className={`block w-full rounded-t-[4px] transition-opacity group-focus-visible:outline-2 group-focus-visible:outline-offset-1 group-focus-visible:outline-brand-400 ${
                        hover === null || hover === i ? 'opacity-100' : 'opacity-55'
                      }`}
                      style={{ height: `${pct(v)}%`, minHeight: v > 0 ? 3 : 0, background: meta.color }}
                    />
                  </button>
                )
              })}
            </div>

            {/* The tallest bar, labelled once. */}
            <span
              aria-hidden="true"
              className="pointer-events-none absolute text-xs font-bold text-ink-50"
              style={{ left: `${centres[peakIndex]}%`, bottom: `calc(${pct(value(peakCp))}% + 4px)`, transform: `translateX(${align(centres[peakIndex])})` }}
            >
              {format(max)}
            </span>

            {shown && hover !== null && (
              <div
                role="tooltip"
                className="pointer-events-none absolute z-10 w-max max-w-[15rem] rounded-lg border border-ink-600 bg-ink-850 px-3 py-2 text-xs shadow-lg"
                style={{ left: `${centres[hover]}%`, top: -8, transform: `translate(${align(centres[hover])}, -100%)` }}
              >
                <p className="font-semibold text-ink-50">
                  {markerWord(units)} {formatMarker(shown.mile, units)}, {formatDateTime(shown.eta)}
                </p>
                <p className="mt-0.5 flex items-center gap-1.5 text-ink-200">
                  <RiskIcon level={levels[hover]} size={12} />
                  {title} {format(value(shown))} {unit}, {riskMeta(levels[hover]).label}
                </p>
              </div>
            )}
          </div>

          <div className="mt-1.5 flex justify-between text-xs text-ink-300" aria-hidden="true">
            <span>0</span>
            <span>{Math.round(toDistance(distanceMiles / 2, units))}</span>
            <span>{Math.round(toDistance(distanceMiles, units))} {units === 'metric' ? 'km' : 'mi'}</span>
          </div>
        </div>
      </div>

      <ul className="mt-3 flex flex-wrap gap-x-4 gap-y-1 border-t border-ink-700 pt-2.5 text-xs text-ink-300" aria-label="Bar colours">
        {present.map((level) => (
          <li key={level} className="inline-flex items-center gap-1.5">
            <RiskIcon level={level} size={12} />
            {RISK[level].label}
          </li>
        ))}
      </ul>
    </figure>
  )
}
