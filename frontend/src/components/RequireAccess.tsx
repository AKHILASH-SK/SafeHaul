import type { ReactNode } from 'react'
import { Navigate, useLocation } from 'react-router-dom'
import { useAuth } from '../auth/useAuth'
import { useProfile } from '../auth/useProfile'
import VerifyEmail from '../pages/VerifyEmail'
import Welcome from '../pages/Welcome'
import AccessShell, { Spinner } from './AccessShell'

/**
 * The doorway to the planner and saved trips. Nobody gets past it until they have
 * signed in, verified their email and filled in their details (stored with their account).
 */
export default function RequireAccess({ children }: { children: ReactNode }) {
  const { status, user } = useAuth()
  const profile = useProfile()
  const location = useLocation()

  // A copy started without Firebase settings has no accounts to ask for (local development).
  if (status === 'unavailable') return <>{children}</>
  if (status === 'loading') return <Spinner label="Checking your account" />
  if (status === 'signed-out' || !user) {
    const next = encodeURIComponent(location.pathname + location.search)
    return <Navigate to={`/signin?next=${next}`} replace />
  }
  if (!user.emailVerified) return <VerifyEmail />

  if (profile.status === 'idle' || profile.status === 'loading') return <Spinner label="Opening your account" />
  if (profile.status === 'error') {
    return (
      <AccessShell title="We could not open your account" intro={profile.error}>
        <button type="button" onClick={profile.retry} className="btn-sign px-6 py-3">
          Try again
        </button>
      </AccessShell>
    )
  }
  if (!profile.profile) return <Welcome />

  return <>{children}</>
}
