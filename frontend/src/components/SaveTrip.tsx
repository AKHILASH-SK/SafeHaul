import { useState } from 'react'
import { Link } from 'react-router-dom'
import { useAuth } from '../auth/useAuth'
import { describeSaveError, saveTrip } from '../lib/savedTrips'
import type { TripRequest } from '../lib/types'

/** Under the trip summary: save the checked trip, or explain what is needed to save it. */
export default function SaveTrip({ request }: { request: TripRequest }) {
  const { status, user, refreshUser, resendVerification, getIdToken } = useAuth()
  const [savedFor, setSavedFor] = useState<TripRequest | null>(null)
  const [busy, setBusy] = useState(false)
  const [message, setMessage] = useState('')
  const [isError, setIsError] = useState(false)

  if (status === 'unavailable' || status === 'loading') return null

  if (!user) {
    return (
      <p className="text-sm text-ink-300">
        Want to keep this trip?{' '}
        <Link to="/signin?next=/plan" className="font-semibold text-white underline underline-offset-4">
          Sign in
        </Link>{' '}
        to save it.
      </p>
    )
  }

  async function act(action: () => Promise<string | void>, failure: (e: unknown) => string) {
    setBusy(true)
    setMessage('')
    setIsError(false)
    try {
      const done = await action()
      if (done) setMessage(done)
    } catch (err) {
      setIsError(true)
      setMessage(failure(err))
    } finally {
      setBusy(false)
    }
  }

  if (!user.emailVerified) {
    return (
      <div className="rounded-xl border border-ink-700 bg-ink-900 p-3.5 text-sm">
        <p className="text-ink-200">Verify your email address to save trips. We sent a link to {user.email}.</p>
        <div className="mt-2.5 flex flex-wrap gap-2">
          <button
            type="button"
            disabled={busy}
            onClick={() => void act(async () => { await refreshUser() }, (e) => (e instanceof Error ? e.message : 'Could not check. Try again.'))}
            className="btn-ghost px-3 py-1.5"
          >
            I have verified
          </button>
          <button
            type="button"
            disabled={busy}
            onClick={() => void act(async () => { await resendVerification(); return 'Link sent again.' }, (e) => (e instanceof Error ? e.message : 'Could not send. Try again.'))}
            className="btn-ghost px-3 py-1.5"
          >
            Send the link again
          </button>
        </div>
        {message && <p role={isError ? 'alert' : 'status'} className={`mt-2 ${isError ? 'text-risk-severe' : 'text-ink-300'}`}>{message}</p>}
      </div>
    )
  }

  if (savedFor === request) {
    return (
      <p role="status" className="text-sm text-ink-200">
        Saved.{' '}
        <Link to="/trips" className="font-semibold text-white underline underline-offset-4">
          View my trips
        </Link>
      </p>
    )
  }

  return (
    <div>
      <button
        type="button"
        disabled={busy}
        onClick={() =>
          void act(async () => {
            await saveTrip(await getIdToken(), request)
            setSavedFor(request)
          }, describeSaveError)
        }
        className="btn-ghost px-3.5 py-2 text-sm"
      >
        {busy ? 'Saving…' : 'Save trip'}
      </button>
      {message && <p role={isError ? 'alert' : 'status'} className={`mt-2 text-sm ${isError ? 'text-risk-severe' : 'text-ink-300'}`}>{message}</p>}
    </div>
  )
}
