import { formatMile, formatTime, timezoneLabel } from '../lib/format'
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
      <h3 id="cp-title" className="mb-2 text-sm font-semibold text-white">
        {route.label} checkpoints
        <span className="ml-2 font-normal text-ink-400">
          {route.checkpoints.length} stops · times in {tz}
        </span>
      </h3>
      <div className="overflow-x-auto rounded-xl border border-ink-700">
        <table className="w-full min-w-[420px] text-left text-xs">
          <caption className="sr-only">Weather and risk at each checkpoint of {route.label}</caption>
          <thead className="bg-ink-850 text-ink-300">
            <tr>
              <th scope="col" className="px-3 py-2 font-medium">Mile</th>
              <th scope="col" className="px-3 py-2 font-medium">ETA</th>
              <th scope="col" className="px-3 py-2 font-medium">Wind</th>
              <th scope="col" className="px-3 py-2 font-medium">Rain</th>
              <th scope="col" className="px-3 py-2 font-medium">Snow</th>
              <th scope="col" className="px-3 py-2 font-medium">Risk</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-ink-700/70">
            {route.checkpoints.map((cp) => (
              <tr key={cp.index} className="hover:bg-ink-850">
                <td className="px-3 py-2 tabular-nums">
                  <button
                    type="button"
                    onClick={() => onFocus(cp.index)}
                    className="rounded font-semibold text-brand-400 underline-offset-2 hover:underline"
                    aria-label={`Show mile ${formatMile(cp.mile)} on the map`}
                  >
                    {formatMile(cp.mile)}
                  </button>
                </td>
                <td className="px-3 py-2 tabular-nums text-ink-200">{formatTime(cp.eta)}</td>
                <td className="px-3 py-2 tabular-nums text-ink-200">{cp.weather.wind_mph.toFixed(0)} mph</td>
                <td className="px-3 py-2 tabular-nums text-ink-200">{cp.weather.rain_in_hr.toFixed(2)}</td>
                <td className="px-3 py-2 tabular-nums text-ink-200">{cp.weather.snow_in_hr.toFixed(2)}</td>
                <td className="px-3 py-2">
                  <RiskBadge level={cp.risk.level} />
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className="mt-2 text-[11px] text-ink-400">Rain and snow in inches per hour. Click a mile marker to see it on the map.</p>
    </section>
  )
}
