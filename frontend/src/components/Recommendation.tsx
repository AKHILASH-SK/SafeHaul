import { formatDuration } from '../lib/format'
import type { AnalyzeResponse } from '../lib/types'
import { useUnits } from '../units/useUnits'
import { formatDistance } from '../units/units'
import { RiskIcon } from './RiskBadge'

/** The answer to "which route?", up front and in plain language. */
export default function Recommendation({ result }: { result: AnalyzeResponse }) {
  const { units } = useUnits()
  const best = result.routes.find((r) => r.recommended)

  if (!best) {
    return (
      <div role="status" className="rounded-xl border border-risk-notravel/50 bg-risk-notravel/10 p-4">
        <p className="flex items-center gap-2 font-display text-lg font-bold text-risk-notravel">
          <RiskIcon level={4} size={18} />
          Do not dispatch yet
        </p>
        <p className="mt-1.5 text-sm leading-relaxed text-ink-200">
          Every route has a stretch rated No Travel for this load at this time. Move the departure later and check
          again, or use the forecast slider on the map to find a calmer window.
        </p>
      </div>
    )
  }

  const s = best.summary
  const clean = s.severe_miles === 0 && s.high_miles === 0
  const fastest = [...result.routes].sort((a, b) => a.duration_s - b.duration_s)[0]
  const slower = fastest.id === best.id ? 0 : best.duration_s - fastest.duration_s

  let why: string
  if (clean && result.routes.length === 1) why = 'It is the only route available, and it has no Severe or High stretches.'
  else if (clean) why = 'It has no Severe or High stretches, and no other route does better.'
  else why = `It has the least dangerous road: ${formatDistance(s.severe_miles, units)} Severe and ${formatDistance(s.high_miles, units)} High.`

  return (
    <div role="status" className="rise rounded-xl border border-risk-low/40 bg-gradient-to-br from-risk-low/15 to-risk-low/5 p-4">
      <p className="flex items-center gap-2 font-display text-xl font-bold text-ink-50">
        <RiskIcon level={0} size={18} />
        Take {best.label}
      </p>
      <p className="mt-1.5 text-sm leading-relaxed text-ink-200">
        {why}{' '}
        {slower > 60 ? `It adds ${formatDuration(slower)} compared with the fastest route, ${fastest.label}.` : fastest.id === best.id ? 'It is also the fastest.' : ''}
      </p>
    </div>
  )
}
