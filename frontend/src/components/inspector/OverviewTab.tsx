import { levelBreakdown, stretches, type Stretch } from '../../lib/analysis'
import { formatDateTime, formatDuration } from '../../lib/format'
import { reasonLines } from '../../lib/reasons'
import { riskMeta, RISK } from '../../lib/risk'
import type { RouteResult } from '../../lib/types'
import { formatDistance, formatSpeed, formatRate, markerWord, roundMarker, type UnitSystem } from '../../units/units'
import { RiskBadge, RiskIcon } from '../RiskBadge'

interface Props {
  route: RouteResult
  departure: string
  units: UnitSystem
  onFocus: (index: number) => void
}

/** "Low risk the whole way", "High on 42 mi", and the one-line reason. */
function headline(route: RouteResult, units: UnitSystem): { text: string; level: number } {
  const s = route.summary
  const miles = (n: number) => formatDistance(n, units)
  if (s.no_travel_miles > 0) return { text: `No Travel on ${miles(s.no_travel_miles)}`, level: 4 }
  if (s.severe_miles > 0) return { text: `Severe on ${miles(s.severe_miles)}`, level: 3 }
  if (s.high_miles > 0) return { text: `High risk on ${miles(s.high_miles)}`, level: 2 }
  if (s.worst.level === 1) return { text: 'Moderate at worst', level: 1 }
  return { text: 'Low risk the whole way', level: 0 }
}

function Stat({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="rounded-xl border border-ink-700 bg-ink-900 p-3">
      <dt className="text-xs text-ink-400">{label}</dt>
      <dd className="mt-1 font-display text-lg font-bold leading-tight text-ink-50">{children}</dd>
    </div>
  )
}

function StretchCard({ s, units, onFocus }: { s: Stretch; units: UnitSystem; onFocus: (index: number) => void }) {
  const meta = riskMeta(s.level)
  const from = formatDateTime(s.from)
  const to = formatDateTime(s.to)
  return (
    <li className="rounded-xl border border-ink-700 bg-ink-900 p-3.5" style={{ borderLeft: `4px solid ${meta.color}` }}>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <RiskBadge level={s.level} />
        <button type="button" onClick={() => onFocus(s.focusIndex)} className="rounded-md px-2 py-1 text-sm font-semibold text-brand-400 hover:text-ink-50">
          Show on map
        </button>
      </div>
      <p className="mt-2 font-display text-base font-bold text-ink-50">
        {markerWord(units)} {roundMarker(s.startMile, units)} to {roundMarker(s.endMile, units)}
        <span className="font-normal text-ink-300"> ({formatDistance(s.miles, units)})</span>
      </p>
      <p className="mt-0.5 text-sm text-ink-300">{from === to ? `You reach it around ${from}.` : `You are in it from ${from} to ${to}.`}</p>
      <ul className="mt-2 space-y-0.5 text-sm text-ink-200">
        {reasonLines(s.worst, units).map((r) => (
          <li key={r}>{r}</li>
        ))}
      </ul>
      <p className="mt-2 text-xs text-ink-400">
        Peaks in this stretch: wind {formatSpeed(s.peakWindMph, units)}, rain {formatRate(s.peakRainInHr, units)}, snow {formatRate(s.peakSnowInHr, units)}.
      </p>
    </li>
  )
}

export default function OverviewTab({ route, departure, units, onFocus }: Props) {
  const head = headline(route, units)
  const meta = riskMeta(head.level)
  const breakdown = levelBreakdown(route)
  const trouble = stretches(route.checkpoints, 2)
  const moderateMiles = breakdown[1].miles

  return (
    <div className="space-y-5">
      <div>
        <p className="flex items-center gap-2 font-display text-2xl font-extrabold leading-tight" style={{ color: head.level >= 2 ? meta.color : 'var(--color-ink-50)' }}>
          <RiskIcon level={head.level} size={20} />
          {head.text}
        </p>
        <p className="mt-1.5 text-sm leading-relaxed text-ink-300">
          {route.blocked
            ? 'A stretch of this route is rated No Travel for your load at this time. Do not dispatch on it.'
            : trouble.length === 0
              ? 'No stretch is rated High or worse for your load at the times you will be there.'
              : `${trouble.length} ${trouble.length === 1 ? 'stretch needs' : 'stretches need'} attention. They are listed below with where, when and why.`}
        </p>
      </div>

      <dl className="grid grid-cols-2 gap-2.5">
        <Stat label="Distance">{formatDistance(route.distance_mi, units)}</Stat>
        <Stat label="Drive time">{formatDuration(route.duration_s)}</Stat>
        <Stat label="Leave">{formatDateTime(departure)}</Stat>
        <Stat label="Arrive">{formatDateTime(route.arrival)}</Stat>
        <Stat label="Worst conditions">
          <RiskBadge level={route.summary.worst.level} />
        </Stat>
        <Stat label="Average risk">
          {route.summary.avg_risk.toFixed(1)}
          <span className="text-sm font-normal text-ink-400"> out of 4</span>
        </Stat>
      </dl>

      <section aria-labelledby="breakdown-title">
        <h4 id="breakdown-title" className="font-display text-lg font-bold text-ink-50">
          Risk along the route
        </h4>
        <p className="mt-0.5 text-sm text-ink-300">How much of the road is at each level, at the time you will be there.</p>
        <div role="img" aria-label="Share of the route at each risk level" className="mt-3 flex h-3 overflow-hidden rounded-full bg-ink-800">
          {breakdown.map((b) => (
            <span key={b.level} style={{ width: `${b.share * 100}%`, background: riskMeta(b.level).color }} />
          ))}
        </div>
        <ul className="mt-3 divide-y divide-ink-700/70 rounded-xl border border-ink-700 bg-ink-900">
          {breakdown.map((b) => {
            const m = RISK[b.level]
            const none = b.miles === 0
            return (
              <li key={b.level} className={`flex items-start gap-3 px-3.5 py-2.5 ${none ? 'opacity-50' : ''}`}>
                <span className="mt-0.5">
                  <RiskIcon level={b.level} size={16} />
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block text-sm font-semibold text-ink-50">{m.label}</span>
                  <span className="block text-xs leading-snug text-ink-400">{m.blurb}</span>
                </span>
                <span className="shrink-0 text-right">
                  <span className="block text-sm font-semibold text-ink-50">{formatDistance(b.miles, units)}</span>
                  <span className="block text-xs text-ink-400">
                    {Math.round(b.share * 100)}%{b.miles > 0 ? `, ${formatDuration(b.seconds)}` : ''}
                  </span>
                </span>
              </li>
            )
          })}
        </ul>
      </section>

      <section aria-labelledby="trouble-title">
        <h4 id="trouble-title" className="font-display text-lg font-bold text-ink-50">
          Trouble spots
        </h4>
        {trouble.length === 0 ? (
          <p className="mt-2 rounded-xl border border-risk-low/30 bg-risk-low/10 p-3.5 text-sm leading-relaxed text-ink-200">
            Nothing above Moderate on this route.
            {moderateMiles > 0 && ` ${formatDistance(moderateMiles, units)} of it has Moderate conditions, which are worth a glance at the weather tab.`}
          </p>
        ) : (
          <ul className="mt-2 space-y-2.5">
            {trouble.map((s) => (
              <StretchCard key={s.focusIndex} s={s} units={units} onFocus={onFocus} />
            ))}
          </ul>
        )}
        {trouble.length > 0 && moderateMiles > 0 && (
          <p className="mt-2 text-xs text-ink-400">Plus {formatDistance(moderateMiles, units)} of Moderate conditions elsewhere on the route.</p>
        )}
      </section>
    </div>
  )
}
