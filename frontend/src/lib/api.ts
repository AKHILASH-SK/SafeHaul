import type { AnalyzeResponse, HeatmapResponse, TripRequest } from './types'

const BASE: string = (import.meta.env.VITE_API_URL ?? '').replace(/\/$/, '')

export type ApiErrorKind = 'network' | 'validation' | 'upstream' | 'server' | 'aborted'

export class ApiError extends Error {
  readonly kind: ApiErrorKind
  readonly status?: number

  constructor(kind: ApiErrorKind, message: string, status?: number) {
    super(message)
    this.name = 'ApiError'
    this.kind = kind
    this.status = status
  }
}

/** Turn DRF's `{field: ["msg"]}` validation payload into one readable sentence. */
export function describeValidation(body: unknown): string {
  if (body && typeof body === 'object') {
    const parts: string[] = []
    for (const [field, value] of Object.entries(body as Record<string, unknown>)) {
      const text = Array.isArray(value) ? value.map(String).join(' ') : typeof value === 'object' ? describeValidation(value) : String(value)
      const name = field === 'non_field_errors' ? '' : `${field.replace(/_/g, ' ')}: `
      parts.push(`${name}${text}`)
    }
    if (parts.length) return parts.join(' · ')
  }
  return 'Some of the trip details are not valid.'
}

interface RequestOptions {
  body?: unknown
  /** Firebase ID token for endpoints that need a signed-in person. */
  token?: string
  signal?: AbortSignal
}

async function request<T>(method: string, path: string, { body, token, signal }: RequestOptions = {}): Promise<T> {
  const headers: Record<string, string> = {}
  if (body !== undefined) headers['Content-Type'] = 'application/json'
  if (token) headers.Authorization = `Bearer ${token}`

  let res: Response
  try {
    res = await fetch(`${BASE}${path}`, {
      method,
      headers,
      body: body === undefined ? undefined : JSON.stringify(body),
      signal,
    })
  } catch (err) {
    if (err instanceof DOMException && err.name === 'AbortError') throw new ApiError('aborted', 'Request cancelled')
    throw new ApiError('network', "Can't reach the SafeHaul server. Check your connection and try again.")
  }

  let data: unknown = null
  try {
    data = await res.json()
  } catch {
    /* empty or non-JSON body: handled below */
  }

  if (res.ok) return data as T
  if (res.status === 400) throw new ApiError('validation', describeValidation(data), 400)
  if (res.status === 429) throw new ApiError('upstream', 'Too many requests. Please wait a moment and try again.', 429)
  const message = (data as { error?: string } | null)?.error
  if (res.status === 502) throw new ApiError('upstream', message ?? 'A data provider is unavailable. Please try again.', 502)
  throw new ApiError('server', message ?? 'Something went wrong on our side. Please try again.', res.status)
}

const post = <T,>(path: string, body: unknown, signal?: AbortSignal) => request<T>('POST', path, { body, signal })

export const analyzeTrip = (req: TripRequest, signal?: AbortSignal) => post<AnalyzeResponse>('/api/analyze/', req, signal)

export const fetchHeatmap = (
  routes: [number, number][][],
  depart_at: string,
  load_lb: number,
  signal?: AbortSignal,
) => post<HeatmapResponse>('/api/heatmap/', { routes, depart_at, load_lb }, signal)

/** Saved trips (the server checks the Firebase token and only ever returns the caller's own). */
export const listSavedTrips = (token: string, signal?: AbortSignal) =>
  request<{ trips: unknown[] }>('GET', '/api/trips/', { token, signal }).then((r) => r.trips)

export const createSavedTrip = (token: string, trip: Pick<TripRequest, 'origin' | 'destination' | 'load_lb' | 'interval_mi'>) =>
  request<unknown>('POST', '/api/trips/', { token, body: trip })

export const removeSavedTrip = (token: string, id: string) =>
  request<null>('DELETE', `/api/trips/${encodeURIComponent(id)}/`, { token })

/** Resolves when the API answers; used to wake a sleeping free-tier server. */
export async function pingHealth(signal?: AbortSignal): Promise<void> {
  const res = await fetch(`${BASE}/api/health/`, { signal, cache: 'no-store' })
  if (!res.ok) throw new Error(`health check failed: ${res.status}`)
}

/** Fire-and-forget wake-up call so the server is already warm when the user gets to the planner. */
export function warmServer(): void {
  pingHealth().catch(() => undefined)
}
