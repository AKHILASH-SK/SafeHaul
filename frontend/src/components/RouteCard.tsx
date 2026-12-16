import { formatDateTime, formatDuration } from '../lib/format'
import { profileSegments } from '../lib/profile'
import { riskMeta } from '../lib/risk'
import type { RouteResult } from '../lib/types'
import { useUnits } from '../units/useUnits'
import { formatDistance, type UnitSystem } from '../units/units'
import { RiskBadge, RiskIcon } from './RiskBadge'
import RiskProfile from './RiskProfile'

interface Props {
  route: RouteResult
  selected: boolean
  onSelect: () => void
  /** Position in the list, for the staggered entrance. */
  index?: number
}

/** The few miles that matter, in words: "42 mi Severe, 18 mi High". */
function troubleSummary(route: RouteResult, units: UnitSystem): { text: string; level: number } {
  const s = route.summary
  const parts: string[] = []
  if (s.no_travel_miles > 0) parts.push(`${formatDistance(s.no_travel_miles, units)} No Travel`)
  if (s.severe_miles > 0) parts.push(`${formatDistance(s.severe_miles, units)} Severe`)
  if (s.high_miles > 0) parts.push(`${formatDistance(s.high_miles, units)} High`)
  if (parts.length === 0) return { text: 'No High or Severe stretches', level: Math.min(s.worst.level, 1) }
  return { text: parts.join(', '), level: s.worst.level }
}

export default function RouteCard({ route, selected, onSelect, index = 0 }: Props) {
  const { units } = useUnits()
  const trouble = troubleSummary(route, units)
  const meta = riskMeta(trouble.level)
  return (
    <button
      type="button"
      onClick={onSelect}
      aria-pressed={selected}
      style={{ '--i': index } as React.CSSProperties}
      className={`rise lift w-full rounded-xl border p-3.5 text-left ${route.recommended ? 'halo' : ''} ${
        selected ? 'border-sign bg-ink-850' : 'border-ink-700 bg-ink-900 hover:border-ink-500'
      }`}
    >
      <div className="flex items-center gap-2.5">
        <span className={`route-badge ${selected ? '' : 'route-badge-muted'}`}>{route.id}</span>
        <span className="min-w-0 flex-1 truncate font-display text-lg font-bold text-ink-50">{route.label}</span>
        {route.recommended && (
          <span className="flex shrink-0 items-center gap-1.5 text-sm font-semibold text-risk-low">
            <RiskIcon level={0} size={13} />
            Recommended
          </span>
        )}
        {route.blocked && <RiskBadge level={4} className="shrink-0" />}
      </div>

      <RiskProfile
        className="mt-3"
        height={26}
        segments={profileSegments(route.checkpoints)}
        label={`Risk along ${route.label}: ${trouble.text}`}
      />

      <p className="mt-2 flex items-center gap-1.5 text-sm" style={{ color: trouble.level >= 2 ? meta.color : undefined }}>
        {trouble.level >= 2 ? <RiskIcon level={trouble.level} size={13} /> : <RiskIcon level={0} size={13} />}
        <span className={trouble.level >= 2 ? 'font-semibold' : 'text-ink-300'}>{trouble.text}</span>
      </p>

      <dl className="mt-2.5 grid grid-cols-[1fr_1fr_1.35fr] gap-3 border-t border-ink-700 pt-2.5">
        <div>
          <dt className="text-xs text-ink-400">Drive time</dt>
          <dd className="mt-0.5 font-display text-base font-bold text-ink-50">{formatDuration(route.duration_s)}</dd>
        </div>
        <div>
          <dt className="text-xs text-ink-400">Distance</dt>
          <dd className="mt-0.5 font-display text-base font-bold text-ink-50">{formatDistance(route.distance_mi, units)}</dd>
        </div>
        <div>
          <dt className="text-xs text-ink-400">Arrive</dt>
          <dd className="mt-0.5 whitespace-nowrap font-display text-base font-bold text-ink-50">{formatDateTime(route.arrival)}</dd>
        </div>
      </dl>
    </button>
  )
}
