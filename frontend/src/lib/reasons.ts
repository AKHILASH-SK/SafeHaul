import { levelOfLabel } from './analysis'
import type { Checkpoint } from './types'
import { formatRate, formatSpeed, type UnitSystem } from '../units/units'

/** Plain-language reasons a stop has its risk level, in the reader's units. */
export function reasonLines(cp: Checkpoint, u: UnitSystem): string[] {
  const lines: string[] = []
  const { wind, rain, snow } = cp.risk
  if (levelOfLabel(wind) > 0) {
    const raised = cp.risk.reasons.some((r) => r.includes('raised from'))
    lines.push(`Wind ${formatSpeed(cp.weather.wind_mph, u)}: ${wind}${raised ? ' (raised by the load)' : ''}`)
  }
  if (levelOfLabel(rain) > 0) lines.push(`Rain ${formatRate(cp.weather.rain_in_hr, u)}: ${rain}`)
  if (levelOfLabel(snow) > 0) lines.push(`Snow ${formatRate(cp.weather.snow_in_hr, u)}: ${snow}`)
  return lines.length > 0 ? lines : ['Conditions are favourable']
}
