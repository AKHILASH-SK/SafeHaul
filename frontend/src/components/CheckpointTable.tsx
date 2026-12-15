import { formatMile, formatTime, timezoneLabel } from '../lib/format'
import { riskMeta } from '../lib/risk'
import type { RouteResult } from '../lib/types'
import { RiskBadge } from './RiskBadge'

interface Props {
  route: RouteResult
  onFocus: (index: number) => void
}

export default function CheckpointTable({ route, onFocus }: Props) {
  const tz = timezoneLabel()
  return (
    <section aria-labelledby="cp-title">
      <div className="mb-2 flex items-baseline justify-between gap-3">
        <h3 id="cp-title" className="font-display text-lg font-bold text-white">
          {route.label}: checkpoints
        </h3>
        <span className="text-xs text-ink-400">
          {route.checkpoints.length} stops, times in {tz}
        </span>
      </div>
      <div className="max-h-[26rem] overflow-auto rounded-xl border border-ink-700">
        <table className="w-full min-w-[430px] text-left text-sm">
          <caption className="sr-only">Weather and risk at each checkpoint of {route.label}</caption>
          <thead className="sticky top-0 z-10 bg-ink-850 text-xs text-ink-300">
            <tr>
              <th scope="col" className="py-2 pl-4 pr-2 font-medium">Mile</th>
              <th scope="col" className="px-2 py-2 font-medium">Arrive</th>
              <th scope="col" className="px-2 py-2 font-medium">Wind</th>
              <th scope="col" className="px-2 py-2 font-medium">Rain</th>
              <th scope="col" className="px-2 py-2 font-medium">Snow</th>
              <th scope="col" className="px-2 py-2 font-medium">Risk</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-ink-700/70">
            {route.checkpoints.map((cp) => (
              <tr key={cp.index} className="hover:bg-ink-850">
                <td className="relative py-2 pl-4 pr-2">
                  <span
                    aria-hidden="true"
                    className="absolute inset-y-0 left-0 w-1"
                    style={{ background: riskMeta(cp.risk.level).color }}
                  />
                  <button
                    type="button"
                    onClick={() => onFocus(cp.index)}
                    className="rounded font-display font-bold text-brand-400 underline-offset-2 hover:underline"
                    aria-label={`Show mile ${formatMile(cp.mile)} on the map`}
                  >
                    {formatMile(cp.mile)}
                  </button>
                </td>
                <td className="px-2 py-2 text-ink-200">{formatTime(cp.eta)}</td>
                <td className="px-2 py-2 text-ink-200">{cp.weather.wind_mph.toFixed(0)} mph</td>
                <td className="px-2 py-2 text-ink-200">{cp.weather.rain_in_hr.toFixed(2)}</td>
                <td className="px-2 py-2 text-ink-200">{cp.weather.snow_in_hr.toFixed(2)}</td>
                <td className="px-2 py-2">
                  <RiskBadge level={cp.risk.level} />
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className="mt-2 text-xs text-ink-400">Rain and snow are in inches per hour. Select a mile to see it on the map.</p>
    </section>
  )
}
