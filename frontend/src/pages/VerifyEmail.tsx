import { useEffect, useState } from 'react'
import AccessShell from '../components/AccessShell'
import { useAuth } from '../auth/useAuth'

const COOLDOWN_S = 30

/** Shown in place of the planner until the person has opened the link we emailed them. */
export default function VerifyEmail() {
  const { user, resendVerification, refreshUser, signOut } = useAuth()
  const [busy, setBusy] = useState(false)
  const [message, setMessage] = useState('')
  const [isError, setIsError] = useState(false)
  const [cooldown, setCooldown] = useState(0)

  // Coming back from the mail app: check again without making the person press anything.
  useEffect(() => {
    const check = () => void refreshUser().catch(() => undefined)
    window.addEventListener('focus', check)
    return () => window.removeEventListener('focus', check)
  }, [refreshUser])

  useEffect(() => {
    if (cooldown <= 0) return
    const id = setTimeout(() => setCooldown((c) => c - 1), 1000)
    return () => clearTimeout(id)
  }, [cooldown])

  async function act(action: () => Promise<string>) {
    setBusy(true)
    setMessage('')
    setIsError(false)
    try {
      setMessage(await action())
    } catch (err) {
      setIsError(true)
      setMessage(err instanceof Error && err.message ? err.message : 'Something went wrong. Please try again.')
    } finally {
      setBusy(false)
    }
  }

  const check = () =>
    act(async () => {
      await refreshUser()
      return 'Not verified yet. Open the link in the email, then check again.'
    })
  const resend = () =>
    act(async () => {
      await resendVerification()
      setCooldown(COOLDOWN_S)
      return 'We sent the link again.'
    })

  return (
    <AccessShell
      title="Verify your email to continue"
      intro={
        <>
          We sent a link to <strong className="text-ink-50 wrap-anywhere">{user?.email}</strong>. Open it to confirm this is your
          address, then come back here. It can take a minute, and it may land in spam.
        </>
      }
    >
      <div className="flex flex-wrap items-center gap-3">
        <button type="button" onClick={() => void check()} disabled={busy} className="btn-sign px-6 py-3">
          I have verified
        </button>
        <button type="button" onClick={() => void resend()} disabled={busy || cooldown > 0} className="btn-ghost px-5 py-3">
          {cooldown > 0 ? `Send again in ${cooldown}s` : 'Send the link again'}
        </button>
      </div>
      {message && (
        <p role={isError ? 'alert' : 'status'} className={`mt-4 text-sm ${isError ? 'text-risk-severe' : 'text-ink-200'}`}>
          {message}
        </p>
      )}
      <p className="mt-10 text-sm text-ink-400">
        Wrong address?{' '}
        <button type="button" onClick={() => void signOut()} className="text-ink-200 underline underline-offset-4 hover:text-ink-50">
          Sign out and use another account
        </button>
      </p>
    </AccessShell>
  )
}
