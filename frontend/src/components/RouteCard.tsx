import { formatDateTime, formatDuration, formatMiles } from '../lib/format'
import { riskMeta } from '../lib/risk'
import type { RouteResult } from '../lib/types'
import { RiskBadge } from './RiskBadge'

interface Props {
  route: RouteResult
  selected: boolean
  onSelect: () => void
}

function Stat({ label, value, tone }: { label: string; value: string; tone?: string }) {
  return (
    <div>
      <dt className="text-[11px] uppercase tracking-wide text-ink-400">{label}</dt>
      <dd className="mt-0.5 text-sm font-semibold tabular-nums" style={tone ? { color: tone } : undefined}>
        {value}
      </dd>
    </div>
  )
}

export default function RouteCard({ route, selected, onSelect }: Props) {
  const s = route.summary
  return (
    <button
      type="button"
      onClick={onSelect}
      aria-pressed={selected}
      className={`w-full rounded-xl border p-4 text-left transition-colors ${
        selected ? 'border-brand-500 bg-ink-800' : 'border-ink-700 bg-ink-900 hover:border-ink-500'
      }`}
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2.5">
          <span
            className={`flex h-7 w-7 items-center justify-center rounded-md text-sm font-bold ${
              selected ? 'bg-brand-500 text-ink-950' : 'bg-ink-700 text-ink-200'
            }`}
          >
            {route.id}
          </span>
          <span className="font-semibold text-white">{route.label}</span>
          {route.recommended && (
            <span className="rounded-full bg-risk-low/15 px-2 py-0.5 text-[11px] font-semibold uppercase tracking-wide text-risk-low">
              Recommended
            </span>
          )}
          {route.blocked && (
            <span className="rounded-full bg-risk-notravel/15 px-2 py-0.5 text-[11px] font-semibold uppercase tracking-wide text-risk-notravel">
              Not drivable
            </span>
          )}
        </div>
        <RiskBadge level={s.worst.level} />
      </div>

      <dl className="mt-3 grid grid-cols-3 gap-3">
        <Stat label="Distance" value={formatMiles(route.distance_mi)} />
        <Stat label="Drive time" value={formatDuration(route.duration_s)} />
        <Stat label="Arrive" value={formatDateTime(route.arrival)} />
      </dl>

      <dl className="mt-3 grid grid-cols-3 gap-3 border-t border-ink-700 pt-3">
        <Stat label="Severe miles" value={String(Math.round(s.severe_miles))} tone={s.severe_miles > 0 ? riskMeta(3).color : undefined} />
        <Stat label="High miles" value={String(Math.round(s.high_miles))} tone={s.high_miles > 0 ? riskMeta(2).color : undefined} />
        <Stat label="Avg risk" value={`${s.avg_risk.toFixed(2)} / 4`} />
      </dl>
      {s.no_travel_miles > 0 && (
        <p className="mt-2 text-xs font-medium" style={{ color: riskMeta(4).color }}>
          {Math.round(s.no_travel_miles)} mi of No Travel conditions
        </p>
      )}
    </button>
  )
}
