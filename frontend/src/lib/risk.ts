/**
 * Display metadata for the five risk levels.
 * The numbers match the API (0 = Low ... 4 = No Travel). The *rules* that decide a
 * level live only in the backend; the tables below are for documentation screens.
 */
export type RiskLevel = 0 | 1 | 2 | 3 | 4

export interface RiskMeta {
  level: RiskLevel
  label: string
  /** CSS colour for the page. A variable, so it is darker in the light theme. */
  color: string
  /** The bright colour as plain hex, for the map and any canvas that cannot read CSS variables. */
  hex: string
  /** Shape drawn next to the colour so the scale works without colour vision. */
  shape: 'circle' | 'diamond' | 'triangle' | 'square' | 'octagon'
  blurb: string
}

export const RISK: readonly RiskMeta[] = [
  { level: 0, label: 'Low', color: 'var(--color-risk-low)', hex: '#2ecc9a', shape: 'circle', blurb: 'Normal driving conditions.' },
  { level: 1, label: 'Moderate', color: 'var(--color-risk-moderate)', hex: '#f4d03f', shape: 'diamond', blurb: 'Stay alert; conditions are noticeable.' },
  { level: 2, label: 'High', color: 'var(--color-risk-high)', hex: '#f59e42', shape: 'triangle', blurb: 'Difficult for heavy or high-sided trucks.' },
  { level: 3, label: 'Severe', color: 'var(--color-risk-severe)', hex: '#ef4f5e', shape: 'square', blurb: 'Dangerous. Avoid if there is any alternative.' },
  { level: 4, label: 'No Travel', color: 'var(--color-risk-notravel)', hex: '#b061ff', shape: 'octagon', blurb: 'Do not drive this stretch.' },
] as const

export function riskMeta(level: number): RiskMeta {
  return RISK[Math.min(Math.max(Math.round(level), 0), 4)]
}

export interface ThresholdRow {
  condition: string
  unit: string
  cells: [string, string, string, string, string]
}

/** The thresholds table from the brief, for the Methodology page. */
export const THRESHOLDS: readonly ThresholdRow[] = [
  { condition: 'Wind', unit: 'mph', cells: ['< 25', '25 – 34', '35 – 44', '45 – 54', '≥ 55'] },
  { condition: 'Rain', unit: 'in/hr', cells: ['< 0.10', '0.10 – 0.25', '0.25 – 0.50', '0.50 – 1.00', '> 1.00'] },
  { condition: 'Snow', unit: 'in/hr', cells: ['< 0.5', '0.5 – 1.0', '1.0 – 2.0', '2.0 – 3.0', '> 3.0'] },
]

export const LOAD_RULES: readonly string[] = [
  'Wind of 55 mph or more is No Travel for any load.',
  'Wind of 45–54 mph with a load over 30,000 lb is No Travel.',
  'Wind of 35–44 mph with a load over 40,000 lb is Severe.',
]

/** Where each higher level starts, for charts: wind in mph, rain and snow in inches per hour. */
export const LIMITS = {
  wind: [25, 35, 45, 55],
  rain: [0.1, 0.25, 0.5, 1.0],
  snow: [0.5, 1.0, 2.0, 3.0],
} as const
