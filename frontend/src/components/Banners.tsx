import type { ReactNode } from 'react'
import type { ServerStatus } from '../hooks/useServerStatus'
import type { WeatherSource } from '../lib/types'

function Banner({ tone, children }: { tone: 'info' | 'warn' | 'error'; children: ReactNode }) {
  const styles = {
    info: 'border-brand-500/40 bg-brand-500/10 text-brand-400',
    warn: 'border-risk-high/40 bg-risk-high/10 text-risk-high',
    error: 'border-risk-severe/40 bg-risk-severe/10 text-risk-severe',
  }[tone]
  return (
    <div role={tone === 'error' ? 'alert' : 'status'} className={`rounded-xl border px-4 py-3 text-sm leading-relaxed wrap-anywhere ${styles}`}>
      {children}
    </div>
  )
}

function RetryButton({ onClick, children = 'Try again' }: { onClick: () => void; children?: ReactNode }) {
  return (
    <button type="button" onClick={onClick} className="mt-2 rounded-md border border-current px-3 py-1 text-sm font-semibold transition-colors hover:bg-ink-50/10">
      {children}
    </button>
  )
}

/** Explains the free-tier cold start instead of leaving the user with a dead page. */
export function ServerStatusBanner({ status, onRetry }: { status: ServerStatus; onRetry: () => void }) {
  if (status === 'waking') {
    return (
      <Banner tone="info">
        <p className="flex items-center gap-2 font-semibold">
          <span className="inline-block h-3 w-3 animate-spin rounded-full border-2 border-current border-t-transparent" aria-hidden="true" />
          Waking up the server
        </p>
        <p className="mt-1 text-ink-300">
          Our free hosting sleeps when idle, so the first visit can take up to a minute. Fill in your trip while it
          starts.
        </p>
      </Banner>
    )
  }
  if (status === 'down') {
    return (
      <Banner tone="error">
        <p className="font-semibold">The server is not responding.</p>
        <p className="mt-1 text-ink-300">Check your connection, then try again.</p>
        <RetryButton onClick={onRetry} />
      </Banner>
    )
  }
  return null
}

/** Shown whenever fake data is in use, so it can never pass for the real forecast. */
export function SyntheticWeatherBanner({ source }: { source: WeatherSource | undefined }) {
  if (source !== 'synthetic') return null
  return (
    <Banner tone="warn">
      <strong>Simulated weather.</strong> This server is in development mode, so the storm shown is made up and is not a
      real forecast.
    </Banner>
  )
}

/** Names the backup forecast source, so it is never a surprise where the numbers came from. */
export function BackupWeatherBanner({ source }: { source: WeatherSource | undefined }) {
  if (source === 'nws') {
    return (
      <Banner tone="info">
        <strong>Backup forecast.</strong> Weather comes from the US National Weather Service, which covers the United
        States only. It is real forecast data, grouped into areas of about 17 miles.
      </Banner>
    )
  }
  if (source === 'metno') {
    return (
      <Banner tone="info">
        <strong>Backup forecast.</strong> Weather comes from MET Norway, which covers the whole world. It is real forecast
        data, grouped into areas of about 14 miles (22 km).
      </Banner>
    )
  }
  return null
}

export function ErrorBanner({ message, onRetry }: { message: string; onRetry?: () => void }) {
  return (
    <Banner tone="error">
      <p>{message}</p>
      {onRetry && <RetryButton onClick={onRetry} />}
    </Banner>
  )
}

export function WarningList({ warnings }: { warnings: string[] }) {
  if (!warnings.length) return null
  return (
    <Banner tone="warn">
      <ul className="space-y-1">
        {warnings.map((w) => (
          <li key={w}>{w}</li>
        ))}
      </ul>
    </Banner>
  )
}
