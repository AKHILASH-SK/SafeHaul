import { peaks } from '../../lib/analysis'
import { formatDateTime, formatDuration } from '../../lib/format'
import type { RouteResult } from '../../lib/types'
import { formatDistance, formatSpeed, type UnitSystem } from '../../units/units'
import { RiskBadge } from '../RiskBadge'

interface Props {
  routes: RouteResult[]
  selectedId: string
  units: UnitSystem
  onSelect: (id: string) => void
}

interface Row {
  label: string
  /** Number used to find the best route in this row (lower wins); null means no ranking. */
  rank?: (r: RouteResult) => number
  cell: (r: RouteResult) => React.ReactNode
}

/** The three routes side by side: the best value in each row is marked. */
export default function CompareTab({ routes, selectedId, units, onSelect }: Props) {
  const ordered = [...routes].sort((a, b) => a.rank - b.rank)
  const windOf = (r: RouteResult) => peaks(r.checkpoints)?.wind.value ?? 0

  const rows: Row[] = [
    { label: 'Overall', rank: (r) => r.rank, cell: (r) => (r.recommended ? <span className="font-semibold text-risk-low">Recommended</span> : `Rank ${r.rank}`) },
    { label: 'Worst conditions', rank: (r) => r.summary.worst.level, cell: (r) => <RiskBadge level={r.summary.worst.level} /> },
    { label: 'No Travel', rank: (r) => r.summary.no_travel_miles, cell: (r) => formatDistance(r.summary.no_travel_miles, units) },
    { label: 'Severe', rank: (r) => r.summary.severe_miles, cell: (r) => formatDistance(r.summary.severe_miles, units) },
    { label: 'High', rank: (r) => r.summary.high_miles, cell: (r) => formatDistance(r.summary.high_miles, units) },
    { label: 'Average risk', rank: (r) => r.summary.avg_risk, cell: (r) => `${r.summary.avg_risk.toFixed(1)} / 4` },
    { label: 'Strongest wind', rank: windOf, cell: (r) => formatSpeed(windOf(r), units) },
    { label: 'Drive time', rank: (r) => r.duration_s, cell: (r) => formatDuration(r.duration_s) },
    { label: 'Distance', rank: (r) => r.distance_mi, cell: (r) => formatDistance(r.distance_mi, units) },
    { label: 'Arrive', rank: (r) => new Date(r.arrival).getTime(), cell: (r) => formatDateTime(r.arrival) },
  ]

  return (
    <div>
      <h4 className="font-display text-lg font-bold text-ink-50">Compare the routes</h4>
      <p className="mt-0.5 text-sm leading-relaxed text-ink-300">
        The best value in each row is marked. Routes are ranked by the least Severe road, then the least High road, then the lowest
        average risk, then the shortest time.
      </p>
      <div className="mt-3 overflow-x-auto rounded-xl border border-ink-700">
        <table className="w-full text-left text-[13px]">
          <caption className="sr-only">The routes compared</caption>
          <thead className="bg-ink-850">
            <tr>
              <th scope="col" className="py-2.5 pl-3.5 pr-2 text-xs font-medium text-ink-400">
                <span className="sr-only">Measure</span>
              </th>
              {ordered.map((r) => (
                <th key={r.id} scope="col" className="px-1.5 py-2">
                  <button
                    type="button"
                    onClick={() => onSelect(r.id)}
                    aria-pressed={r.id === selectedId}
                    className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1 font-display font-bold ${
                      r.id === selectedId ? 'border-sign text-ink-50' : 'border-ink-600 text-ink-300 hover:text-ink-50'
                    }`}
                  >
                    <span className="route-badge !h-5 !w-5 !text-xs">{r.id}</span>
                  </button>
                </th>
              ))}
            </tr>
          </thead>
          <tbody className="divide-y divide-ink-700/70">
            {rows.map((row) => {
              const values = row.rank ? ordered.map(row.rank) : []
              const best = values.length ? Math.min(...values) : null
              const allSame = values.length > 0 && values.every((v) => v === values[0])
              return (
                <tr key={row.label}>
                  <th scope="row" className="py-2.5 pl-3.5 pr-1 text-xs font-medium text-ink-300">
                    {row.label}
                  </th>
                  {ordered.map((r, i) => {
                    const isBest = best !== null && !allSame && values[i] === best
                    return (
                      <td key={r.id} className={`whitespace-nowrap px-1.5 py-2.5 ${isBest ? 'font-semibold text-ink-50' : 'text-ink-200'}`}>
                        <span className="inline-flex items-center gap-1.5">
                          {row.cell(r)}
                          {isBest && (
                            <span aria-label="best" title="Best in this row" className="text-risk-low">
                              ✓
                            </span>
                          )}
                        </span>
                      </td>
                    )
                  })}
                </tr>
              )
            })}
          </tbody>
        </table>
      </div>
    </div>
  )
}
