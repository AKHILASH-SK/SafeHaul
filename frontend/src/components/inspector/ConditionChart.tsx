import { levelOfLabel } from '../../lib/analysis'
import { formatMarker, toDistance } from '../../units/units'
import { riskMeta } from '../../lib/risk'
import type { Checkpoint } from '../../lib/types'
import type { UnitSystem } from '../../units/units'

interface Props {
  title: string
  checkpoints: Checkpoint[]
  value: (cp: Checkpoint) => number
  /** The risk label of this one condition at a stop, e.g. cp.risk.wind. */
  levelLabel: (cp: Checkpoint) => string
  /** Where each next risk level starts, in the API's units (the lowest first). */
  limits: readonly number[]
  /** Formats a value in the reader's units. */
  show: (v: number) => string
  units: UnitSystem
  distanceMiles: number
  onFocus: (index: number) => void
  /** Shown instead of the chart when the value never rises above zero. */
  none: string
}

/**
 * One condition along the road. Each bar is a weather stop, as wide as the road it stands
 * for; its colour is that condition's risk level, and the dotted lines mark where each
 * higher level begins.
 */
export default function ConditionChart({ title, checkpoints, value, levelLabel, limits, show, units, distanceMiles, onFocus, none }: Props) {
  const max = Math.max(...checkpoints.map(value), 0)
  if (max <= 0) {
    return (
      <div className="rounded-xl border border-ink-700 bg-ink-900 p-3.5">
        <p className="font-display text-base font-bold text-ink-50">{title}</p>
        <p className="mt-1 text-sm text-ink-300">{none}</p>
      </div>
    )
  }

  // Leave room above the tallest bar, and always show at least the first limit.
  const top = Math.max(max * 1.15, limits[0] * 1.25)
  const visible = limits.filter((l) => l <= top)
  const pct = (v: number) => `${Math.min(v / top, 1) * 100}%`

  return (
    <figure className="rounded-xl border border-ink-700 bg-ink-900 p-3.5">
      <figcaption className="flex items-baseline justify-between gap-3">
        <span className="font-display text-base font-bold text-ink-50">{title}</span>
        <span className="text-xs text-ink-400">Peak {show(max)}</span>
      </figcaption>

      <div className="relative mt-3 h-24 pr-12">
        <div className="relative h-full border-b border-ink-500">
          {visible.map((l) => (
            <div key={l} aria-hidden="true" className="absolute inset-x-0 border-t border-dashed border-ink-600" style={{ bottom: pct(l) }}>
              <span className="absolute -top-2 left-full ml-1.5 whitespace-nowrap text-[11px] leading-none text-ink-400">{show(l)}</span>
            </div>
          ))}
          <div className="absolute inset-0 flex items-end gap-px">
            {checkpoints.map((cp) => {
              const v = value(cp)
              const meta = riskMeta(levelOfLabel(levelLabel(cp)))
              return (
                <button
                  key={cp.index}
                  type="button"
                  onClick={() => onFocus(cp.index)}
                  aria-label={`${title} ${show(v)} at ${formatMarker(cp.mile, units)}, ${meta.label}. Show on map`}
                  title={`${show(v)}: ${meta.label}`}
                  className="group relative flex h-full min-w-[2px] items-end"
                  style={{ flexGrow: Math.max(cp.segment_miles, 0.1), flexBasis: 0 }}
                >
                  <span
                    className="block w-full rounded-t-[2px] opacity-90 transition-opacity group-hover:opacity-100 group-focus-visible:outline-2 group-focus-visible:outline-brand-400"
                    style={{ height: pct(v), minHeight: v > 0 ? 2 : 0, background: meta.color }}
                  />
                </button>
              )
            })}
          </div>
        </div>
      </div>
      <div className="mt-1.5 flex justify-between pr-12 text-[11px] text-ink-400" aria-hidden="true">
        <span>Start</span>
        <span>{Math.round(toDistance(distanceMiles / 2, units))}</span>
        <span>{Math.round(toDistance(distanceMiles, units))} {units === 'metric' ? 'km' : 'mi'}</span>
      </div>
    </figure>
  )
}
