import { useEffect, useState } from 'react'
import { Link, Navigate, useNavigate } from 'react-router-dom'
import { useAuth } from '../auth/useAuth'
import { formatPounds } from '../lib/format'
import { deleteTrip, listTrips, MAX_SAVED_TRIPS, type SavedTrip } from '../lib/savedTrips'

type Load = { kind: 'loading' } | { kind: 'error'; message: string } | { kind: 'ready'; trips: SavedTrip[] }

function savedOn(d: Date | null): string {
  return d ? d.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' }) : ''
}

export default function Trips() {
  const { status, user, resendVerification, refreshUser, getIdToken } = useAuth()
  const navigate = useNavigate()
  const [load, setLoad] = useState<Load>({ kind: 'loading' })
  const [confirming, setConfirming] = useState<string | null>(null)
  const [note, setNote] = useState('')
  const uid = user?.uid

  const [attempt, setAttempt] = useState(0)

  useEffect(() => {
    if (!uid) return
    let cancelled = false
    getIdToken()
      .then(listTrips)
      .then(
        (trips) => !cancelled && setLoad({ kind: 'ready', trips }),
        (err: unknown) => !cancelled && setLoad({ kind: 'error', message: err instanceof Error ? err.message : '' }),
      )
    return () => {
      cancelled = true
    }
  }, [uid, attempt, getIdToken])

  if (status === 'unavailable') return <Navigate to="/signin" replace />
  if (status === 'signed-out') return <Navigate to="/signin?next=/trips" replace />

  async function remove(id: string) {
    if (!uid) return
    setConfirming(null)
    try {
      await deleteTrip(await getIdToken(), id)
      setLoad((l) => (l.kind === 'ready' ? { kind: 'ready', trips: l.trips.filter((t) => t.id !== id) } : l))
    } catch {
      setNote('Could not delete that trip. Please try again.')
    }
  }

  return (
    <div className="mx-auto max-w-3xl px-4 py-14 sm:px-6 sm:py-20">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-4xl font-extrabold text-white sm:text-5xl">My trips</h1>
          <p className="mt-3 max-w-xl leading-relaxed text-ink-300">
            Trips you saved from the planner. Check one again to see the latest forecast for the next departure.
          </p>
        </div>
        <Link to="/plan" className="btn-sign px-6 py-3">
          Plan a trip
        </Link>
      </div>

      {user && !user.emailVerified && (
        <div className="mt-8 rounded-xl border border-risk-moderate/40 bg-risk-moderate/10 p-4 text-sm leading-relaxed text-ink-100">
          <p>Verify your email address ({user.email}) to save new trips.</p>
          <div className="mt-3 flex flex-wrap gap-2">
            <button type="button" onClick={() => void refreshUser().then(() => setNote('')).catch(() => setNote('Could not check. Try again.'))} className="btn-ghost px-3.5 py-2">
              I have verified
            </button>
            <button type="button" onClick={() => void resendVerification().then(() => setNote('Link sent again.')).catch(() => setNote('Could not send. Try again.'))} className="btn-ghost px-3.5 py-2">
              Send the link again
            </button>
          </div>
        </div>
      )}
      {note && <p role="status" className="mt-4 text-sm text-ink-300">{note}</p>}

      <div className="mt-10">
        {(status === 'loading' || load.kind === 'loading') && (
          <ul className="space-y-3" aria-label="Loading your trips" aria-busy="true">
            {[0, 1, 2].map((i) => (
              <li key={i} className="skeleton h-24 rounded-xl border border-ink-700" />
            ))}
          </ul>
        )}

        {status === 'signed-in' && load.kind === 'error' && (
          <div role="alert" className="rounded-xl border border-risk-severe/40 bg-risk-severe/10 p-4 text-sm text-risk-severe">
            <p>{load.message || 'Could not load your trips. Check your connection and try again.'}</p>
            <button type="button" onClick={() => {
                setLoad({ kind: 'loading' })
                setAttempt((n) => n + 1)
              }} className="mt-2 rounded-md border border-current px-3 py-1 font-semibold hover:bg-white/10">
              Try again
            </button>
          </div>
        )}

        {status === 'signed-in' && load.kind === 'ready' && load.trips.length === 0 && (
          <div className="rounded-2xl border border-dashed border-ink-600 p-8 text-center">
            <h2 className="font-display text-2xl font-bold text-white">No saved trips yet</h2>
            <p className="mx-auto mt-2 max-w-md leading-relaxed text-ink-300">
              Check a trip in the planner, then choose Save trip. It will show up here.
            </p>
            <Link to="/plan" className="btn-sign mt-6 px-6 py-3">
              Plan a trip
            </Link>
          </div>
        )}

        {status === 'signed-in' && load.kind === 'ready' && load.trips.length > 0 && (
          <>
            <ul className="space-y-3">
              {load.trips.map((t) => (
                <li key={t.id} className="rounded-xl border border-ink-700 bg-ink-900 p-4 sm:p-5">
                  <div className="flex flex-wrap items-start justify-between gap-4">
                    <div className="min-w-0">
                      <h2 className="font-display text-xl font-bold text-white wrap-anywhere">{t.title}</h2>
                      <p className="mt-1 text-sm text-ink-300">
                        {formatPounds(t.load_lb)}, weather checked every {t.interval_mi} miles
                        {t.createdAt && <span className="text-ink-400">, saved {savedOn(t.createdAt)}</span>}
                      </p>
                    </div>
                    <div className="flex shrink-0 items-center gap-2">
                      {confirming === t.id ? (
                        <>
                          <span className="text-sm text-ink-200">Delete this trip?</span>
                          <button type="button" onClick={() => void remove(t.id)} className="rounded-lg border border-risk-severe px-3 py-1.5 text-sm font-semibold text-risk-severe hover:bg-risk-severe/10">
                            Delete
                          </button>
                          <button type="button" onClick={() => setConfirming(null)} className="btn-ghost px-3 py-1.5 text-sm">
                            Keep
                          </button>
                        </>
                      ) : (
                        <>
                          <button type="button" onClick={() => navigate('/plan', { state: { trip: t } })} className="btn-sign px-4 py-2 text-sm">
                            Check again
                          </button>
                          <button type="button" onClick={() => setConfirming(t.id)} className="btn-ghost px-3.5 py-2 text-sm" aria-label={`Delete ${t.title}`}>
                            Delete
                          </button>
                        </>
                      )}
                    </div>
                  </div>
                </li>
              ))}
            </ul>
            <p className="mt-4 text-sm text-ink-400">
              {load.trips.length} of {MAX_SAVED_TRIPS} saved
            </p>
          </>
        )}
      </div>
    </div>
  )
}
