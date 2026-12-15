/** Human-friendly formatting for durations, distances, times and weights. */

export function formatDuration(seconds: number): string {
  const totalMin = Math.max(0, Math.round(seconds / 60))
  const h = Math.floor(totalMin / 60)
  const m = totalMin % 60
  if (h === 0) return `${m} min`
  return m === 0 ? `${h} h` : `${h} h ${m} min`
}

export function formatMiles(mi: number): string {
  return `${Math.round(mi).toLocaleString('en-US')} mi`
}

export function formatPounds(lb: number): string {
  return `${Math.round(lb).toLocaleString('en-US')} lb`
}

/** e.g. "Tue 6:00 AM" in the viewer's timezone. */
export function formatDateTime(iso: string): string {
  return new Date(iso).toLocaleString('en-US', { weekday: 'short', hour: 'numeric', minute: '2-digit' })
}

export function formatTime(iso: string): string {
  return new Date(iso).toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' })
}

export function timezoneLabel(): string {
  return new Intl.DateTimeFormat('en-US', { timeZoneName: 'short' })
    .formatToParts(new Date())
    .find((p) => p.type === 'timeZoneName')?.value ?? ''
}

/** Value for <input type="datetime-local"> (local time, minute precision). */
export function toLocalInputValue(date: Date): string {
  const pad = (n: number) => String(n).padStart(2, '0')
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(date.getHours())}:${pad(date.getMinutes())}`
}

/** The next whole hour, at least 30 minutes from now. */
export function defaultDeparture(now: Date = new Date()): Date {
  const d = new Date(now.getTime() + 30 * 60_000)
  d.setMinutes(0, 0, 0)
  d.setHours(d.getHours() + 1)
  return d
}

/** Mile marker, one decimal only when it matters. */
export function formatMile(mi: number): string {
  return Number.isInteger(mi) ? String(mi) : mi.toFixed(1)
}

/** "Denver, Colorado, United States" becomes "Denver, Colorado". */
export function shortPlace(label: string): string {
  return label.replace(/,\s*United States$/, '')
}
