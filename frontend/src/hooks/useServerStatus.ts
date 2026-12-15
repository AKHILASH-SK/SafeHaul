import { useCallback, useEffect, useState } from 'react'
import { pingHealth } from '../lib/api'

/**
 * 'checking' : first ping in flight
 * 'waking'   : no answer after a couple of seconds, the free-tier server is probably asleep
 * 'ready'    : the API answered
 * 'down'     : still nothing after about a minute and a half
 */
export type ServerStatus = 'checking' | 'waking' | 'ready' | 'down'

export const WAKING_AFTER_MS = 2500
export const GIVE_UP_AFTER_MS = 90_000
const RETRY_EVERY_MS = 3000
const PING_TIMEOUT_MS = 20_000

/** An abort signal that fires when `parent` aborts or after `ms` (no AbortSignal.any/timeout: older Safari lacks them). */
function attemptSignal(parent: AbortSignal, ms: number): { signal: AbortSignal; done: () => void } {
  const controller = new AbortController()
  const abort = () => controller.abort()
  parent.addEventListener('abort', abort)
  const timer = setTimeout(abort, ms)
  return {
    signal: controller.signal,
    done: () => {
      clearTimeout(timer)
      parent.removeEventListener('abort', abort)
    },
  }
}

export function useServerStatus(): { status: ServerStatus; retry: () => void } {
  const [status, setStatus] = useState<ServerStatus>('checking')
  const [attempt, setAttempt] = useState(0)

  useEffect(() => {
    let cancelled = false
    const controller = new AbortController()
    const started = Date.now()

    const wakingTimer = setTimeout(() => setStatus((s) => (s === 'checking' ? 'waking' : s)), WAKING_AFTER_MS)

    async function loop() {
      while (!cancelled) {
        try {
          const ping = attemptSignal(controller.signal, PING_TIMEOUT_MS)
          try {
            await pingHealth(ping.signal)
          } finally {
            ping.done()
          }
          if (!cancelled) setStatus('ready')
          return
        } catch {
          if (cancelled) return
          if (Date.now() - started > GIVE_UP_AFTER_MS) {
            setStatus('down')
            return
          }
          await new Promise((r) => setTimeout(r, RETRY_EVERY_MS))
        }
      }
    }
    void loop()

    return () => {
      cancelled = true
      controller.abort()
      clearTimeout(wakingTimer)
    }
  }, [attempt])

  const retry = useCallback(() => {
    setStatus('checking')
    setAttempt((a) => a + 1)
  }, [])
  return { status, retry }
}
