import { timezoneLabel, formatTime } from '../lib/format'
import { reasonLines } from '../lib/reasons'
import { riskMeta } from '../lib/risk'
import type { RouteResult } from '../lib/types'
import { distanceUnit, formatMarker, toRate, toSpeed, type UnitSystem } from '../units/units'
import { RiskBadge } from './RiskBadge'

interface Props {
  route: RouteResult
  units: UnitSystem
  onFocus: (index: number) => void
}

export default function CheckpointTable({ route, units, onFocus }: Props) {
  const tz = timezoneLabel()
  return (
    <section aria-labelledby="cp-title">
      <div className="mb-2 flex items-baseline justify-between gap-3">
        <h4 id="cp-title" className="font-display text-lg font-bold text-ink-50">
          Every weather stop
        </h4>
        <span className="text-xs text-ink-300">
          {route.checkpoints.length} stops, times in {tz}
        </span>
      </div>
      {/* Clipped, not scrolled: the sidebar is the only scroller, so the wheel never gets caught in a second one. */}
      <div className="overflow-clip rounded-xl border border-ink-700">
        <table className="w-full text-left text-sm">
          <caption className="sr-only">Weather and risk at each checkpoint of {route.label}</caption>
          <thead className="sticky top-0 z-10 bg-ink-850 text-xs text-ink-200">
            <tr>
              <th scope="col" className="py-2.5 pl-4 pr-1.5 font-medium">{distanceUnit(units) === 'km' ? 'Km' : 'Mile'}</th>
              <th scope="col" className="px-1.5 py-2.5 font-medium">Arrive</th>
              <th scope="col" className="px-1.5 py-2.5 text-right font-medium">Wind <span className="font-normal text-ink-400">{units === 'metric' ? 'km/h' : 'mph'}</span></th>
              <th scope="col" className="px-1.5 py-2.5 text-right font-medium">Rain</th>
              <th scope="col" className="px-1.5 py-2.5 text-right font-medium">Snow</th>
              <th scope="col" className="px-1.5 py-2.5 pl-3 font-medium">Risk</th>
            </tr>
          </thead>
          <tbody>
            {route.checkpoints.map((cp) => {
              const color = riskMeta(cp.risk.level).color
              return (
                <RowGroup key={cp.index}>
                  <tr onClick={() => onFocus(cp.index)} className={`cursor-pointer hover:bg-ink-850 ${cp.risk.level === 0 ? 'border-b border-ink-700/70' : ''}`}>
                    <td className="relative py-2.5 pl-4 pr-1.5">
                      <span aria-hidden="true" className="absolute inset-y-0 left-0 w-1" style={{ background: color }} />
                      <button
                        type="button"
                        onClick={() => onFocus(cp.index)}
                        className="rounded font-display font-bold text-brand-400 underline-offset-2 hover:underline"
                        aria-label={`Show ${distanceUnit(units) === 'km' ? 'kilometre' : 'mile'} ${formatMarker(cp.mile, units)} on the map`}
                      >
                        {formatMarker(cp.mile, units)}
                      </button>
                    </td>
                    <td className="whitespace-nowrap px-1.5 py-2.5 text-ink-100">{formatTime(cp.eta)}</td>
                    <td className="whitespace-nowrap px-1.5 py-2.5 text-right text-ink-100">{Math.round(toSpeed(cp.weather.wind_mph, units))}</td>
                    <td className="whitespace-nowrap px-1.5 py-2.5 text-right text-ink-100">{rate(cp.weather.rain_in_hr, units)}</td>
                    <td className="whitespace-nowrap px-1.5 py-2.5 text-right text-ink-100">{rate(cp.weather.snow_in_hr, units)}</td>
                    <td className="px-1.5 py-2.5 pl-3">
                      <RiskBadge level={cp.risk.level} />
                    </td>
                  </tr>
                  {cp.risk.level > 0 && (
                    <tr className="border-b border-ink-700/70">
                      <td />
                      <td colSpan={5} className="pb-2.5 pr-3 text-xs leading-snug text-ink-300">
                        {reasonLines(cp, units).join(' · ')}
                      </td>
                    </tr>
                  )}
                </RowGroup>
              )
            })}
          </tbody>
        </table>
      </div>
      <p className="mt-2 text-xs text-ink-400">
        Wind is in {units === 'metric' ? 'km/h' : 'mph'}. Rain and snow are in {units === 'metric' ? 'millimetres' : 'inches'} per hour. Select a row to see that stop on the map.
      </p>
    </section>
  )
}

/** Rain or snow rate without its unit (the unit is in the note under the table); 0 for none. */
function rate(inchesPerHour: number, units: UnitSystem): string {
  const v = toRate(inchesPerHour, units)
  return v < 0.005 ? '0' : v.toFixed(units === 'metric' ? 1 : 2)
}

/** Lets a stop render as two table rows under one key. */
function RowGroup({ children }: { children: React.ReactNode }) {
  return <>{children}</>
}
