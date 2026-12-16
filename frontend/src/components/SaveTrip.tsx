import { useState } from 'react'
import { Link } from 'react-router-dom'
import { useAuth } from '../auth/useAuth'
import { describeSaveError, saveTrip } from '../lib/savedTrips'
import type { TripRequest } from '../lib/types'

/** Under the trip summary: save the checked trip to the person's account. */
export default function SaveTrip({ request }: { request: TripRequest }) {
  const { status, getIdToken } = useAuth()
  const [savedFor, setSavedFor] = useState<TripRequest | null>(null)
  const [busy, setBusy] = useState(false)
  const [message, setMessage] = useState('')
  const [isError, setIsError] = useState(false)

  // The planner sits behind the sign-in gate, so this is only ever shown to a verified account.
  if (status !== 'signed-in') return null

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

  if (savedFor === request) {
    return (
      <p role="status" className="text-sm text-ink-200">
        Saved.{' '}
        <Link to="/trips" className="font-semibold text-ink-50 underline underline-offset-4">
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
