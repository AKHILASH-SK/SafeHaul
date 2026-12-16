import { useState, type FormEvent } from 'react'
import { defaultDeparture, formatPounds, toLocalInputValue } from '../lib/format'
import { PRESETS, type TripPreset } from '../lib/presets'
import { isPresetSpacing, MAX_SPACING_MI, MIN_SPACING_MI, parseSpacing, PRESET_SPACINGS, spacingInputValue } from '../lib/spacing'
import type { Place, TripRequest } from '../lib/types'
import { distanceUnit, formatWeight, toDistance } from '../units/units'
import { useUnits } from '../units/useUnits'
import PlaceInput from './PlaceInput'

const MAX_LOAD = 120_000
const MAX_DAYS_AHEAD = 7

interface Errors {
  origin?: string
  destination?: string
  depart?: string
  load?: string
  spacing?: string
}

interface Props {
  busy: boolean
  onSubmit: (req: TripRequest) => void
  /** Pre-fills the form (links from the home page; the page runs the check). */
  initialPreset?: TripPreset | null
}

/** What the load weight does to wind risk, shown as the user types. */
function loadHint(lb: number): string {
  if (lb > 40_000) return 'wind of 35–44 mph counts as Severe, and 45 mph or more as No Travel.'
  if (lb > 30_000) return 'wind of 45 mph or more counts as No Travel.'
  return 'only wind of 55 mph or more counts as No Travel.'
}

const labelClass = 'mb-1.5 block text-sm font-medium text-ink-200'

export default function TripForm({ busy, onSubmit, initialPreset = null }: Props) {
  const [origin, setOrigin] = useState<Place | null>(initialPreset?.origin ?? null)
  const [destination, setDestination] = useState<Place | null>(initialPreset?.destination ?? null)
  const [depart, setDepart] = useState(() => toLocalInputValue(defaultDeparture()))
  const [load, setLoad] = useState(initialPreset ? String(initialPreset.load_lb) : '42000')
  const { units } = useUnits()
  const startSpacing = initialPreset?.interval_mi ?? 25
  /** 'custom' shows the box; otherwise the number is one of the quick choices. */
  const [spacing, setSpacing] = useState<number | 'custom'>(isPresetSpacing(startSpacing) ? startSpacing : 'custom')
  const [customText, setCustomText] = useState(() => (isPresetSpacing(startSpacing) ? '' : spacingInputValue(startSpacing, units)))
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
    if (spacing === 'custom') {
      const parsed = parseSpacing(customText, units)
      if (!parsed.ok) e.spacing = parsed.error
    }
    return e
  }

  function submit(ev: FormEvent) {
    ev.preventDefault()
    const found = validate()
    setErrors(found)
    if (Object.keys(found).length || !origin || !destination) return
    const interval = spacing === 'custom' ? parseSpacing(customText, units) : { ok: true as const, miles: spacing }
    if (!interval.ok) return
    onSubmit({
      origin,
      destination,
      depart_at: new Date(depart).toISOString(),
      load_lb: loadNumber,
      interval_mi: interval.miles,
    })
  }

  function applyPreset(p: TripPreset) {
    setOrigin(p.origin)
    setDestination(p.destination)
    setLoad(String(p.load_lb))
    const next = p.interval_mi ?? 25
    setSpacing(isPresetSpacing(next) ? next : 'custom')
    setCustomText(isPresetSpacing(next) ? '' : spacingInputValue(next, units))
    setDepart(toLocalInputValue(defaultDeparture()))
    setErrors({})
  }

  function swap() {
    setOrigin(destination)
    setDestination(origin)
  }

  return (
    <form onSubmit={submit} noValidate className="space-y-5" aria-label="Trip details">
      <div>
        <p className="mb-2 text-sm font-medium text-ink-200">Start from an example</p>
        <div className="flex flex-wrap gap-2">
          {PRESETS.map((p) => (
            <button
              key={p.id}
              type="button"
              onClick={() => applyPreset(p)}
              title={p.note}
              className="rounded-lg border border-ink-600 bg-ink-850 px-3 py-1.5 text-sm font-medium text-ink-100 transition-colors hover:border-ink-300 hover:bg-ink-800"
            >
              {p.title}
            </button>
          ))}
        </div>
      </div>

      <div className="relative space-y-3.5">
        <PlaceInput label="From" value={origin} onChange={setOrigin} placeholder="City, address or place" error={errors.origin} />
        <button
          type="button"
          onClick={swap}
          aria-label="Swap origin and destination"
          className="absolute right-2.5 top-[3.45rem] z-10 flex h-8 w-8 items-center justify-center rounded-full border border-ink-600 bg-ink-800 text-ink-200 transition-colors hover:border-ink-300 hover:text-ink-50"
        >
          <svg width="14" height="14" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
            <path d="M5 2v12M5 14l-2.5-2.5M5 14l2.5-2.5M11 14V2M11 2 8.5 4.5M11 2l2.5 2.5" />
          </svg>
        </button>
        <PlaceInput label="To" value={destination} onChange={setDestination} placeholder="City, address or place" error={errors.destination} />
      </div>

      <div className="grid grid-cols-[1.5fr_1fr] gap-3">
        <div>
          <label htmlFor="depart" className={labelClass}>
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
            className="field min-w-0 px-2.5 text-sm"
          />
        </div>
        <div>
          <label htmlFor="load" className={labelClass}>
            Load weight (pounds)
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
            className="field"
          />
        </div>
      </div>
      {errors.depart && (
        <p id="depart-err" className="-mt-3 text-sm text-risk-severe">
          {errors.depart}
        </p>
      )}
      <p id="load-hint" className={`-mt-3 text-sm leading-relaxed ${errors.load ? 'text-risk-severe' : 'text-ink-400'}`}>
        {errors.load ?? (hint && `At ${formatPounds(loadNumber)} (${formatWeight(loadNumber, 'metric')}), ${hint}`)}
      </p>

      <fieldset>
        <legend className={labelClass}>Check the weather every</legend>
        <div className="grid grid-cols-4 gap-0 overflow-hidden rounded-[0.625rem] border border-ink-600" role="radiogroup">
          {[...PRESET_SPACINGS, 'custom' as const].map((n) => (
            <label
              key={n}
              className={`cursor-pointer border-ink-600 px-2 py-2.5 text-center text-sm font-semibold transition-colors not-first:border-l has-focus-visible:outline-2 has-focus-visible:-outline-offset-2 has-focus-visible:outline-brand-400 ${
                spacing === n ? 'bg-sign text-ink-950' : 'bg-ink-900 text-ink-200 hover:bg-ink-800'
              }`}
            >
              <input type="radio" name="interval" value={n} checked={spacing === n} onChange={() => setSpacing(n)} className="sr-only" />
              {n === 'custom' ? 'Custom' : `${Math.round(toDistance(n, units))} ${distanceUnit(units)}`}
            </label>
          ))}
        </div>
        {spacing === 'custom' && (
          <div className="mt-2.5">
            <label htmlFor="spacing-custom" className="mb-1.5 block text-sm text-ink-300">
              Distance between checks ({distanceUnit(units) === 'km' ? 'kilometres' : 'miles'})
            </label>
            <div className="flex items-center gap-2">
              <input
                id="spacing-custom"
                type="number"
                inputMode="decimal"
                min={Math.round(toDistance(MIN_SPACING_MI, units))}
                max={Math.round(toDistance(MAX_SPACING_MI, units))}
                step="any"
                value={customText}
                onChange={(e) => setCustomText(e.target.value)}
                placeholder={units === 'metric' ? 'e.g. 15' : 'e.g. 10'}
                aria-invalid={errors.spacing ? true : undefined}
                aria-describedby="spacing-hint"
                className="field w-32"
              />
              <span className="text-sm text-ink-300">{distanceUnit(units)}</span>
            </div>
          </div>
        )}
        <p id="spacing-hint" className={`mt-1.5 text-sm ${errors.spacing ? 'text-risk-severe' : 'text-ink-400'}`}>
          {errors.spacing ??
            (spacing === 'custom'
              ? `Anywhere from ${Math.round(toDistance(MIN_SPACING_MI, units))} to ${Math.round(toDistance(MAX_SPACING_MI, units))} ${distanceUnit(units)}. Shorter steps read the forecast more often.`
              : 'Shorter steps read the forecast more often along the road. Choose Custom for any distance.')}
        </p>
      </fieldset>

      <button type="submit" disabled={busy} className="btn-sign w-full px-4 py-3.5 text-lg">
        {busy && <span className="inline-block h-4 w-4 animate-spin rounded-full border-2 border-ink-950 border-t-transparent" aria-hidden="true" />}
        {busy ? 'Checking routes…' : 'Check routes'}
      </button>
    </form>
  )
}
