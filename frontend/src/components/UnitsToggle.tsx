import { useUnits } from '../units/useUnits'
import type { UnitSystem } from '../units/units'

const OPTIONS: { value: UnitSystem; label: string; title: string }[] = [
  { value: 'imperial', label: 'mi', title: 'Miles, mph, inches' },
  { value: 'metric', label: 'km', title: 'Kilometres, km/h, millimetres' },
]

/** Switches every distance, speed and rainfall figure between miles and kilometres. */
export default function UnitsToggle() {
  const { units, setUnits } = useUnits()
  return (
    <div role="radiogroup" aria-label="Units" className="inline-flex rounded-lg border border-ink-600 p-0.5 text-sm">
      {OPTIONS.map((o) => (
        <button
          key={o.value}
          type="button"
          role="radio"
          aria-checked={units === o.value}
          title={o.title}
          onClick={() => setUnits(o.value)}
          className={`rounded-md px-3 py-1 font-semibold transition-colors ${units === o.value ? 'bg-sign text-ink-950' : 'text-ink-300 hover:text-ink-50'}`}
        >
          {o.label}
        </button>
      ))}
    </div>
  )
}
