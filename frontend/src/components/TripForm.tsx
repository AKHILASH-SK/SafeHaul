import { useState, type FormEvent } from 'react'
import { defaultDeparture, formatPounds, toLocalInputValue } from '../lib/format'
import { PRESETS, type TripPreset } from '../lib/presets'
import type { Interval, Place, TripRequest } from '../lib/types'
import PlaceInput from './PlaceInput'

const MAX_LOAD = 120_000
const MAX_DAYS_AHEAD = 7
const INTERVALS: Interval[] = [10, 25, 50]

interface Errors {
  origin?: string
  destination?: string
  depart?: string
  load?: string
}

interface Props {
  busy: boolean
  onSubmit: (req: TripRequest) => void
}

/** What the load weight does to wind risk, shown as the user types. */
function loadHint(lb: number): string {
  if (lb > 40_000) return 'Heavy: wind of 35–44 mph counts as Severe and 45+ mph as No Travel.'
  if (lb > 30_000) return 'Medium-heavy: wind of 45–54 mph counts as No Travel.'
  return 'Standard rules apply: only wind of 55 mph or more is No Travel.'
}

export default function TripForm({ busy, onSubmit }: Props) {
  const [origin, setOrigin] = useState<Place | null>(null)
  const [destination, setDestination] = useState<Place | null>(null)
  const [depart, setDepart] = useState(() => toLocalInputValue(defaultDeparture()))
  const [load, setLoad] = useState('42000')
  const [interval, setInterval] = useState<Interval>(25)
  const [errors, setErrors] = useState<Errors>({})

  const [bounds] = useState(() => {
    const now = new Date()
    return {
      min: toLocalInputValue(now),
      max: toLocalInputValue(new Date(now.getTime() + MAX_DAYS_AHEAD * 86_400_000)),
    }
  })

  const loadNumber = Number(load)
  const hint = Number.isFinite(loadNumber) && load !== '' ? loadHint(loadNumber) : ''

  function validate(): Errors {
    const e: Errors = {}
    if (!origin) e.origin = 'Pick a starting place from the suggestions.'
    if (!destination) e.destination = 'Pick a destination from the suggestions.'
    if (origin && destination && Math.abs(origin.lat - destination.lat) < 0.01 && Math.abs(origin.lon - destination.lon) < 0.01) {
      e.destination = 'Destination must be different from the start.'
    }
    const when = new Date(depart)
    if (!depart || Number.isNaN(when.getTime())) e.depart = 'Choose a departure date and time.'
    else if (when.getTime() < Date.now() - 2 * 3_600_000) e.depart = 'Departure time is in the past.'
    else if (when.getTime() > Date.now() + MAX_DAYS_AHEAD * 86_400_000) e.depart = `Forecasts only reach ${MAX_DAYS_AHEAD} days ahead.`
    if (load === '' || !Number.isFinite(loadNumber) || loadNumber < 0 || loadNumber > MAX_LOAD || !Number.isInteger(loadNumber)) {
      e.load = `Enter a whole number of pounds between 0 and ${MAX_LOAD.toLocaleString('en-US')}.`
    }
    return e
  }

  function submit(ev: FormEvent) {
    ev.preventDefault()
    const found = validate()
    setErrors(found)
    if (Object.keys(found).length || !origin || !destination) return
    onSubmit({
      origin,
      destination,
      depart_at: new Date(depart).toISOString(),
      load_lb: loadNumber,
      interval_mi: interval,
    })
  }

  function applyPreset(p: TripPreset) {
    setOrigin(p.origin)
    setDestination(p.destination)
    setLoad(String(p.load_lb))
    setDepart(toLocalInputValue(defaultDeparture()))
    setErrors({})
  }

  function swap() {
    setOrigin(destination)
    setDestination(origin)
  }

  return (
    <form onSubmit={submit} noValidate className="space-y-4" aria-label="Trip details">
      <div>
        <p className="mb-2 text-xs font-medium uppercase tracking-wide text-ink-300">Try an example</p>
        <div className="flex flex-wrap gap-2">
          {PRESETS.map((p) => (
            <button
              key={p.id}
              type="button"
              onClick={() => applyPreset(p)}
              title={p.note}
              className="rounded-full border border-ink-600 bg-ink-850 px-3 py-1 text-xs font-medium text-ink-200 transition-colors hover:border-brand-500 hover:text-white"
            >
              {p.title}
            </button>
          ))}
        </div>
      </div>

      <div className="relative space-y-3">
        <PlaceInput label="From" value={origin} onChange={setOrigin} placeholder="City, address or place" error={errors.origin} />
        <button
          type="button"
          onClick={swap}
          aria-label="Swap origin and destination"
          className="absolute right-2 top-[3.35rem] z-10 flex h-7 w-7 items-center justify-center rounded-full border border-ink-600 bg-ink-850 text-ink-300 transition-colors hover:border-brand-500 hover:text-white"
        >
          <svg width="14" height="14" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
            <path d="M5 2v12M5 14l-2.5-2.5M5 14l2.5-2.5M11 14V2M11 2 8.5 4.5M11 2l2.5 2.5" />
          </svg>
        </button>
        <PlaceInput label="To" value={destination} onChange={setDestination} placeholder="City, address or place" error={errors.destination} />
      </div>

      <div className="grid grid-cols-2 gap-3">
        <div>
          <label htmlFor="depart" className="mb-1.5 block text-xs font-medium uppercase tracking-wide text-ink-300">
            Departure
          </label>
          <input
            id="depart"
            type="datetime-local"
            value={depart}
            min={bounds.min}
            max={bounds.max}
            onChange={(e) => setDepart(e.target.value)}
            aria-invalid={errors.depart ? true : undefined}
            aria-describedby={errors.depart ? 'depart-err' : undefined}
            className={`w-full rounded-lg border bg-ink-900 px-3 py-2.5 text-sm text-white ${errors.depart ? 'border-risk-severe' : 'border-ink-600 hover:border-ink-400'}`}
          />
        </div>
        <div>
          <label htmlFor="load" className="mb-1.5 block text-xs font-medium uppercase tracking-wide text-ink-300">
            Load (lb)
          </label>
          <input
            id="load"
            type="number"
            inputMode="numeric"
            min={0}
            max={MAX_LOAD}
            step={500}
            value={load}
            onChange={(e) => setLoad(e.target.value)}
            aria-invalid={errors.load ? true : undefined}
            aria-describedby="load-hint"
            className={`w-full rounded-lg border bg-ink-900 px-3 py-2.5 text-sm text-white ${errors.load ? 'border-risk-severe' : 'border-ink-600 hover:border-ink-400'}`}
          />
        </div>
      </div>
      {errors.depart && (
        <p id="depart-err" className="-mt-2 text-xs text-risk-severe">
          {errors.depart}
        </p>
      )}
      <p id="load-hint" className={`-mt-2 text-xs ${errors.load ? 'text-risk-severe' : 'text-ink-400'}`}>
        {errors.load ?? (hint && `${formatPounds(loadNumber)}. ${hint}`)}
      </p>

      <fieldset>
        <legend className="mb-1.5 text-xs font-medium uppercase tracking-wide text-ink-300">Weather checkpoint every</legend>
        <div className="grid grid-cols-3 gap-2" role="radiogroup">
          {INTERVALS.map((n) => (
            <label
              key={n}
              className={`cursor-pointer rounded-lg border px-3 py-2 text-center text-sm font-medium transition-colors has-focus-visible:outline-2 has-focus-visible:outline-brand-400 ${
                interval === n ? 'border-brand-500 bg-brand-500/15 text-white' : 'border-ink-600 text-ink-300 hover:border-ink-400'
              }`}
            >
              <input type="radio" name="interval" value={n} checked={interval === n} onChange={() => setInterval(n)} className="sr-only" />
              {n} miles
            </label>
          ))}
        </div>
      </fieldset>

      <button
        type="submit"
        disabled={busy}
        className="flex w-full items-center justify-center gap-2 rounded-lg bg-brand-500 px-4 py-3 font-semibold text-ink-950 transition-colors hover:bg-brand-400 disabled:cursor-wait disabled:opacity-70"
      >
        {busy && <span className="inline-block h-4 w-4 animate-spin rounded-full border-2 border-ink-950 border-t-transparent" aria-hidden="true" />}
        {busy ? 'Checking routes…' : 'Check routes'}
      </button>
    </form>
  )
}
