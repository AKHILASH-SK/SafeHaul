import type { RiskLevel } from './risk'

export interface Place {
  lat: number
  lon: number
  label: string
}

/** Miles between weather checks: 5 to 100, in steps of 0.1. */
export type Interval = number

export interface TripRequest {
  origin: Place
  destination: Place
  /** ISO 8601 with timezone. */
  depart_at: string
  load_lb: number
  interval_mi: Interval
}

export interface WeatherReading {
  wind_mph: number
  rain_in_hr: number
  snow_in_hr: number
}

export interface CheckpointRisk {
  level: RiskLevel
  label: string
  wind: string
  rain: string
  snow: string
  reasons: string[]
}

export interface Checkpoint {
  index: number
  mile: number
  lat: number
  lon: number
  eta: string
  segment_miles: number
  weather: WeatherReading
  risk: CheckpointRisk
}

export interface RouteSummary {
  worst: { level: RiskLevel; label: string }
  severe_miles: number
  high_miles: number
  no_travel_miles: number
  avg_risk: number
}

export interface RouteResult {
  id: string
  label: string
  /** 1 = best. */
  rank: number
  recommended: boolean
  blocked: boolean
  distance_mi: number
  duration_s: number
  arrival: string
  /** [lon, lat] pairs. */
  geometry: [number, number][]
  summary: RouteSummary
  checkpoints: Checkpoint[]
}

export type WeatherSource = 'open-meteo' | 'metno' | 'nws' | 'synthetic'

export interface AnalyzeResponse {
  weather_source: WeatherSource
  departure: string
  load_lb: number
  interval_mi: Interval
  origin: Place
  destination: Place
  recommended_route_id: string | null
  warnings: string[]
  routes: RouteResult[]
}

export interface HeatmapResponse {
  weather_source: WeatherSource
  /** ISO time of frame 0. */
  start: string
  frames: number
  /** [lat, lon, "0120..."]: one digit (risk level) per forecast hour. */
  points: [number, number, string][]
}
