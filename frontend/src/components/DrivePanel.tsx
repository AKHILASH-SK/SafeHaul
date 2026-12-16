import { RiskBadge, RiskIcon } from './RiskBadge'
import { checkpointAt, etaAt, SPEEDS, type Speed } from '../lib/drive'
import { formatDateTime } from '../lib/format'
import { useUnits } from '../units/useUnits'
import { distanceUnit, formatMarker, formatRate, formatSpeed } from '../units/units'
import type { RouteResult } from '../lib/types'

interface Props {
  route: RouteResult
  departure: string
  fraction: number
  onFraction: (f: number) => void
  playing: boolean
  onPlaying: (p: boolean) => void
  speed: Speed
  onSpeed: (s: Speed) => void
  follow: boolean
  onFollow: (f: boolean) => void
  onClose: () => void
}

/** Plays the trip: the truck moves along the route and the clock, mile and weather risk move with it. */
export default function DrivePanel({ route, departure, fraction, onFraction, playing, onPlaying, speed, onSpeed, follow, onFollow, onClose }: Props) {
  const { units } = useUnits()
  const cp = checkpointAt(route, fraction)
  const when = formatDateTime(etaAt(departure, route.duration_s, fraction).toISOString())
  const mile = fraction * route.distance_mi
  const wx = cp?.weather

  return (
    <section aria-label="Drive the route" className="rounded-2xl border border-ink-600 bg-ink-900/95 p-3.5 shadow-2xl shadow-black/50 backdrop-blur sm:p-4">
      <div className="flex items-center justify-between gap-3">
        <h2 className="font-display text-base font-bold text-ink-50">Drive {route.label}</h2>
        <button type="button" onClick={onClose} className="rounded-md px-2 py-1 text-sm text-ink-300 hover:text-ink-50">
          Close
        </button>
      </div>

      <div className="mt-3 flex items-end justify-between gap-3">
        <div>
          <p className="font-display text-2xl font-extrabold leading-none text-ink-50">{when}</p>
          <p className="mt-1 text-sm text-ink-300">
            {distanceUnit(units) === 'km' ? 'Km' : 'Mile'} {formatMarker(mile, units)} of {formatMarker(route.distance_mi, units)}
          </p>
        </div>
        {cp && <RiskBadge level={cp.risk.level} />}
      </div>

      {cp && wx && (
        <p className="mt-2 flex flex-wrap items-center gap-x-3 text-sm text-ink-300" aria-live="off">
          <span className="inline-flex items-center gap-1.5">
            <RiskIcon level={cp.risk.level} size={12} />
            Wind {formatSpeed(wx.wind_mph, units)}
          </span>
          <span>Rain {formatRate(wx.rain_in_hr, units)}</span>
          <span>Snow {formatRate(wx.snow_in_hr, units)}</span>
        </p>
      )}

      <div className="mt-3 flex items-center gap-3">
        <button
          type="button"
          onClick={() => {
            if (!playing && fraction >= 1) onFraction(0)
            onPlaying(!playing)
          }}
          aria-label={playing ? 'Pause the drive' : 'Start the drive'}
          className="btn-sign h-10 w-10 shrink-0 rounded-full"
        >
          {playing ? (
            <svg width="14" height="14" viewBox="0 0 12 12" aria-hidden="true"><path d="M2 1h3v10H2zM7 1h3v10H7z" fill="currentColor" /></svg>
          ) : (
            <svg width="14" height="14" viewBox="0 0 12 12" aria-hidden="true"><path d="M3 1 11 6l-8 5z" fill="currentColor" /></svg>
          )}
        </button>
        <input
          type="range"
          min={0}
          max={1000}
          value={Math.round(fraction * 1000)}
          onChange={(e) => {
            onPlaying(false)
            onFraction(Number(e.target.value) / 1000)
          }}
          aria-label="Position along the route"
          aria-valuetext={`${distanceUnit(units) === 'km' ? 'Kilometre' : 'Mile'} ${formatMarker(mile, units)}, ${when}`}
          className="h-2 min-w-0 flex-1 cursor-pointer"
        />
      </div>

      <div className="mt-3 flex flex-wrap items-center justify-between gap-3 border-t border-ink-700 pt-3 text-sm">
        <div className="flex items-center gap-1" role="group" aria-label="Speed">
          {SPEEDS.map((s) => (
            <button
              key={s}
              type="button"
              aria-pressed={speed === s}
              onClick={() => onSpeed(s)}
              className={`rounded-md border px-2.5 py-1 font-semibold ${speed === s ? 'border-sign text-ink-50' : 'border-ink-600 text-ink-300 hover:text-ink-50'}`}
            >
              {s}×
            </button>
          ))}
        </div>
        <label className="flex cursor-pointer items-center gap-2 text-ink-200">
          <input type="checkbox" checked={follow} onChange={(e) => onFollow(e.target.checked)} className="h-4 w-4" />
          Follow the truck
        </label>
      </div>
    </section>
  )
}
