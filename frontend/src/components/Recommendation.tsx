import { formatDuration } from '../lib/format'
import type { AnalyzeResponse } from '../lib/types'

/** One-paragraph answer to "which route?", in plain language. */
export default function Recommendation({ result }: { result: AnalyzeResponse }) {
  const best = result.routes.find((r) => r.recommended)

  if (!best) {
    return (
      <div role="status" className="rounded-xl border border-risk-notravel/50 bg-risk-notravel/10 p-4">
        <p className="font-semibold text-risk-notravel">No safe route right now</p>
        <p className="mt-1 text-sm leading-relaxed text-ink-200">
          Every option has at least one stretch rated No Travel for this load at this time. Consider delaying departure
          and checking the forecast slider.
        </p>
      </div>
    )
  }

  const s = best.summary
  const others = result.routes.filter((r) => r.id !== best.id)
  const clean = s.severe_miles === 0 && s.high_miles === 0
  const fastest = [...result.routes].sort((a, b) => a.duration_s - b.duration_s)[0]
  const slower = fastest.id === best.id ? 0 : best.duration_s - fastest.duration_s

  return (
    <div role="status" className="rounded-xl border border-risk-low/40 bg-risk-low/10 p-4">
      <p className="font-semibold text-risk-low">Recommended: {best.label}</p>
      <p className="mt-1 text-sm leading-relaxed text-ink-200">
        {clean
          ? 'No Severe or High stretches on this route.'
          : `${Math.round(s.severe_miles)} Severe and ${Math.round(s.high_miles)} High miles, the least of any route.`}{' '}
        {others.length > 0 && clean && 'The other options carry more weather risk, or the same risk with a longer drive. '}
        {slower > 60 && `It is ${formatDuration(slower)} slower than the fastest option, ${fastest.label}.`}
      </p>
    </div>
  )
}
