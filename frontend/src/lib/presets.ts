import type { Interval, Place } from './types'

export interface TripPreset {
  id: string
  title: string
  note: string
  origin: Place
  destination: Place
  load_lb: number
  /** Saved trips remember their checkpoint spacing; examples use the default. */
  interval_mi?: Interval
}

/**
 * One-click example trips. They only pre-fill the form: the weather is always
 * the live forecast for whenever you press "Check routes".
 */
export const PRESETS: readonly TripPreset[] = [
  {
    id: 'denver-omaha',
    title: 'Denver → Omaha',
    note: 'High Plains crossing with three route options',
    origin: { label: 'Denver, Colorado, United States', lat: 39.741681, lon: -104.986109 },
    destination: { label: 'Omaha, Nebraska, United States', lat: 41.259, lon: -95.934 },
    load_lb: 44_000,
  },
  {
    id: 'rapid-city-fargo',
    title: 'Rapid City → Fargo',
    note: 'Across the Dakotas: wind and snow country',
    origin: { label: 'Rapid City, South Dakota, United States', lat: 44.0805, lon: -103.231 },
    destination: { label: 'Fargo, North Dakota, United States', lat: 46.877186, lon: -96.789803 },
    load_lb: 40_000,
  },
  {
    id: 'minneapolis-fargo',
    title: 'Minneapolis → Fargo',
    note: 'Northern Plains winter run, 3 route options',
    origin: { label: 'Minneapolis, Minnesota, United States', lat: 44.977753, lon: -93.265011 },
    destination: { label: 'Fargo, North Dakota, United States', lat: 46.877186, lon: -96.789803 },
    load_lb: 38_000,
  },
  {
    id: 'denver-dallas',
    title: 'Denver → Dallas',
    note: 'A long southern haul with three real options',
    origin: { label: 'Denver, Colorado, United States', lat: 39.741681, lon: -104.986109 },
    destination: { label: 'Dallas, Texas, United States', lat: 32.776272, lon: -96.796856 },
    load_lb: 42_000,
  },
]
