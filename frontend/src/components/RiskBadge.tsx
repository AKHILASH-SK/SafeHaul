import { riskMeta, type RiskMeta } from '../lib/risk'

const PATHS: Record<RiskMeta['shape'], string> = {
  circle: 'M8 2.5a5.5 5.5 0 1 0 0 11 5.5 5.5 0 0 0 0-11Z',
  diamond: 'M8 1.5 14.5 8 8 14.5 1.5 8Z',
  triangle: 'M8 2 14.5 13.5h-13Z',
  square: 'M3 3h10v10H3Z',
  octagon: 'M5.3 2h5.4L14 5.3v5.4L10.7 14H5.3L2 10.7V5.3Z',
}

/** The risk shape on its own (used on the map legend and in tables). */
export function RiskIcon({ level, size = 16 }: { level: number; size?: number }) {
  const meta = riskMeta(level)
  return (
    <svg width={size} height={size} viewBox="0 0 16 16" aria-hidden="true" className="shrink-0">
      <path d={PATHS[meta.shape]} style={{ fill: meta.color }} />
    </svg>
  )
}

/** Colour + shape + text, so the level reads without relying on colour. */
export function RiskBadge({ level, className = '' }: { level: number; className?: string }) {
  const meta = riskMeta(level)
  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-xs font-medium ${className}`}
      style={{
        color: meta.color,
        borderColor: `color-mix(in srgb, ${meta.color} 40%, transparent)`,
        background: `color-mix(in srgb, ${meta.color} 12%, transparent)`,
      }}
    >
      <RiskIcon level={level} size={12} />
      {meta.label}
    </span>
  )
}
