import { useCallback, useEffect, useMemo, useState, type ReactNode } from 'react'
import { getProfile, saveProfile } from '../lib/api'
import type { Profile, ProfileInput } from '../lib/roles'
import { ProfileContext, type ProfileApi } from './useProfile'
import { useAuth } from './useAuth'

interface Result {
  key: string
  profile: Profile | null
  error: string
}

/**
 * Loads the person's saved details once they are signed in with a verified email.
 * "Not signed in" is derived from the auth state, so signing out clears it with no extra code.
 */
export function ProfileProvider({ children }: { children: ReactNode }) {
  const { status, user, getIdToken } = useAuth()
  const [attempt, setAttempt] = useState(0)
  const [result, setResult] = useState<Result | null>(null)

  const wanted = status === 'signed-in' && user?.emailVerified ? `${user.uid}:${attempt}` : null

  useEffect(() => {
    if (!wanted) return
    let cancelled = false
    getIdToken()
      .then((token) => getProfile(token))
      .then(
        (profile) => !cancelled && setResult({ key: wanted, profile, error: '' }),
        (err: unknown) =>
          !cancelled &&
          setResult({ key: wanted, profile: null, error: err instanceof Error && err.message ? err.message : 'Could not load your account.' }),
      )
    return () => {
      cancelled = true
    }
  }, [wanted, getIdToken])

  const current = wanted && result?.key === wanted ? result : null

  const save = useCallback(
    async (input: ProfileInput) => {
      const profile = await saveProfile(await getIdToken(), input)
      if (wanted) setResult({ key: wanted, profile, error: '' })
    },
    [getIdToken, wanted],
  )
  const retry = useCallback(() => setAttempt((n) => n + 1), [])

  const api = useMemo<ProfileApi>(
    () => ({
      status: !wanted ? 'idle' : !current ? 'loading' : current.error ? 'error' : 'ready',
      profile: current?.profile ?? null,
      error: current?.error ?? '',
      retry,
      save,
    }),
    [wanted, current, retry, save],
  )

  return <ProfileContext.Provider value={api}>{children}</ProfileContext.Provider>
}
