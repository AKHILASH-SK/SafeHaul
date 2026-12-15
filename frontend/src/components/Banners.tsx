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
    <div role={tone === 'error' ? 'alert' : 'status'} className={`rounded-lg border px-3.5 py-2.5 text-sm leading-relaxed wrap-anywhere ${styles}`}>
      {children}
    </div>
  )
}

/** Explains the free-tier cold start instead of leaving the user with a dead page. */
export function ServerStatusBanner({ status, onRetry }: { status: ServerStatus; onRetry: () => void }) {
  if (status === 'waking') {
    return (
      <Banner tone="info">
        <p className="flex items-center gap-2 font-medium">
          <span className="inline-block h-3 w-3 animate-spin rounded-full border-2 border-current border-t-transparent" aria-hidden="true" />
          Waking up the server…
        </p>
        <p className="mt-1 text-ink-300">
          Our free hosting sleeps when idle, so the first visit can take up to a minute. You can fill in your trip while
          it starts.
        </p>
      </Banner>
    )
  }
  if (status === 'down') {
    return (
      <Banner tone="error">
        <p className="font-medium">The server isn't responding.</p>
        <button type="button" onClick={onRetry} className="mt-1 font-semibold underline underline-offset-2 hover:text-white">
          Try again
        </button>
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

export function ErrorBanner({ message, onRetry }: { message: string; onRetry?: () => void }) {
  return (
    <Banner tone="error">
      <p>{message}</p>
      {onRetry && (
        <button type="button" onClick={onRetry} className="mt-1 font-semibold underline underline-offset-2 hover:text-white">
          Try again
        </button>
      )}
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
