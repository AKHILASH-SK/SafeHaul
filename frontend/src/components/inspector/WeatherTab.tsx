import { peaks, type Peak } from '../../lib/analysis'
import { formatDateTime } from '../../lib/format'
import { LIMITS } from '../../lib/risk'
import type { RouteResult } from '../../lib/types'
import { formatMarker, formatRate, formatSpeed, markerWord, toRate, toSpeed, type UnitSystem } from '../../units/units'
import { RiskBadge } from '../RiskBadge'
import ConditionChart from './ConditionChart'

interface Props {
  route: RouteResult
  units: UnitSystem
  onFocus: (index: number) => void
}

function PeakCard({ title, value, peak, units, none, onFocus }: { title: string; value: string; peak: Peak; units: UnitSystem; none: string; onFocus: (i: number) => void }) {
  const calm = peak.value <= 0
  return (
    <div className="rounded-xl border border-ink-700 bg-ink-900 p-3.5">
      <p className="text-sm text-ink-300">{title}</p>
      {calm ? (
        <p className="mt-1.5 text-sm text-ink-300">{none}</p>
      ) : (
        <>
          <p className="mt-1 whitespace-nowrap font-display text-2xl font-extrabold leading-none text-ink-50" >
            {value.split(' ')[0]} <span className="font-sans text-sm font-semibold text-ink-300">{value.split(' ').slice(1).join(' ')}</span>
          </p>
          <div className="mt-2">
            <RiskBadge level={peak.level} />
          </div>
          <p className="mt-2 text-xs leading-snug text-ink-300">
            {markerWord(units)} {formatMarker(peak.mile, units)}, around {formatDateTime(peak.eta)}
          </p>
          <button type="button" onClick={() => onFocus(peak.index)} className="mt-1.5 text-sm font-semibold text-brand-400 hover:text-ink-50">
            Show on map
          </button>
        </>
      )}
    </div>
  )
}

export default function WeatherTab({ route, units, onFocus }: Props) {
  const p = peaks(route.checkpoints)
  if (!p) return <p className="text-sm text-ink-300">There are no weather stops for this route.</p>
  const cps = route.checkpoints

  return (
    <div className="space-y-5">
      <div>
        <h4 className="font-display text-lg font-bold text-ink-50">Weather you will meet</h4>
        <p className="mt-0.5 text-sm leading-relaxed text-ink-300">
          Forecast for the hour you reach each stop, not for right now. Wind averages {formatSpeed(p.avgWindMph, units)} along the whole route, and{' '}
          {p.wetStops === 0 ? 'no stop expects rain or snow.' : `${p.wetStops} of ${p.stops} stops expect rain or snow.`}
        </p>
      </div>

      <div className="grid grid-cols-1 gap-2.5 min-[420px]:grid-cols-3">
        <PeakCard title="Strongest wind" value={formatSpeed(p.wind.value, units)} peak={p.wind} units={units} none="Calm" onFocus={onFocus} />
        <PeakCard title="Heaviest rain" value={formatRate(p.rain.value, units)} peak={p.rain} units={units} none="No rain expected" onFocus={onFocus} />
        <PeakCard title="Heaviest snow" value={formatRate(p.snow.value, units)} peak={p.snow} units={units} none="No snow expected" onFocus={onFocus} />
      </div>

      <div className="space-y-3">
        <ConditionChart
          title="Wind"
          checkpoints={cps}
          value={(c) => c.weather.wind_mph}
          levelLabel={(c) => c.risk.wind}
          limits={LIMITS.wind}
          format={(v) => String(Math.round(toSpeed(v, units)))}
          unit={units === 'metric' ? 'km/h' : 'mph'}
          units={units}
          distanceMiles={route.distance_mi}
          onFocus={onFocus}
          none="No wind."
        />
        <ConditionChart
          title="Rain"
          checkpoints={cps}
          value={(c) => c.weather.rain_in_hr}
          levelLabel={(c) => c.risk.rain}
          limits={LIMITS.rain}
          format={(v) => toRate(v, units).toFixed(units === 'metric' ? 1 : 2)}
          unit={units === 'metric' ? 'mm/hr' : 'in/hr'}
          units={units}
          distanceMiles={route.distance_mi}
          onFocus={onFocus}
          none="No rain expected along this route."
        />
        <ConditionChart
          title="Snow"
          checkpoints={cps}
          value={(c) => c.weather.snow_in_hr}
          levelLabel={(c) => c.risk.snow}
          limits={LIMITS.snow}
          format={(v) => toRate(v, units).toFixed(units === 'metric' ? 1 : 2)}
          unit={units === 'metric' ? 'mm/hr' : 'in/hr'}
          units={units}
          distanceMiles={route.distance_mi}
          onFocus={onFocus}
          none="No snow expected along this route."
        />
      </div>

      <p className="text-xs leading-relaxed text-ink-400">
        Each bar is one weather stop, as wide as the road it stands for, coloured by the risk level of that one condition. The dashed lines
        show where each higher level begins. Point at a bar for its time and value, or select it to see the stop on the map. Every figure is
        also in the Stops tab.
      </p>
    </div>
  )
}
