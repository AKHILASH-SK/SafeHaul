import type { RiskLevel } from './risk'
import type { Checkpoint } from './types'

export interface ProfileSegment {
  miles: number
  level: RiskLevel
}

/**
 * Turns checkpoints into the stretches shown in a risk profile. Each checkpoint
 * stands for the road halfway to its neighbours (segment_miles), and neighbours
 * with the same level are merged so the strip reads as a few clear blocks.
 */
export function profileSegments(checkpoints: Pick<Checkpoint, 'segment_miles' | 'risk'>[]): ProfileSegment[] {
  const out: ProfileSegment[] = []
  for (const cp of checkpoints) {
    const miles = Math.max(cp.segment_miles, 0)
    if (miles === 0) continue
    const last = out[out.length - 1]
    if (last && last.level === cp.risk.level) last.miles += miles
    else out.push({ miles, level: cp.risk.level })
  }
  return out
}

/** Bar height as a share of the strip: higher risk stands taller. */
export function levelHeight(level: number): number {
  return [0.2, 0.4, 0.6, 0.8, 1][Math.min(Math.max(Math.round(level), 0), 4)]
}
