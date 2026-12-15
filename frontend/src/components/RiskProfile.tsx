import { levelHeight, type ProfileSegment } from '../lib/profile'
import { riskMeta } from '../lib/risk'

interface Props {
  segments: ProfileSegment[]
  /** Pixel height of the tallest (No Travel) bar. */
  height?: number
  animate?: boolean
  /** Delay for the draw-in animation, in ms. */
  delay?: number
  label: string
  className?: string
}

/**
 * Risk along the road, start to finish. Width is miles; height and colour are the
 * risk level, so the strip still reads for people who cannot tell the colours apart.
 */
export default function RiskProfile({ segments, height = 36, animate = false, delay = 0, label, className = '' }: Props) {
  return (
    <div
      role="img"
      aria-label={label}
      className={`flex items-end gap-[2px] ${animate ? 'profile-draw' : ''} ${className}`}
      style={{ height, animationDelay: animate ? `${delay}ms` : undefined }}
    >
      {segments.map((s, i) => (
        <div
          key={i}
          style={{
            flexGrow: s.miles,
            flexBasis: 0,
            height: `${levelHeight(s.level) * 100}%`,
            background: riskMeta(s.level).color,
            minWidth: 3,
          }}
          className="rounded-[2px]"
        />
      ))}
    </div>
  )
}
