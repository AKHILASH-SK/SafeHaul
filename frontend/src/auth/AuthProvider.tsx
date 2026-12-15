import { useCallback, useEffect, useMemo, useState, type ReactNode } from 'react'
import type { User } from 'firebase/auth'
import { friendlyAuthError, isQuietAuthError } from '../lib/authErrors'
import { authConfigured, loadAuth } from '../lib/firebase'
import { AuthContext, AuthFailure, type AuthApi, type AuthState, type AuthUser } from './useAuth'

function toUser(u: User): AuthUser {
  return { uid: u.uid, email: u.email, displayName: u.displayName, photoURL: u.photoURL, emailVerified: u.emailVerified }
}

/** Runs an auth action and converts any failure into a message that is safe to show. */
async function guarded<T>(action: () => Promise<T>): Promise<T> {
  try {
    return await action()
  } catch (err) {
    if (err instanceof AuthFailure) throw err
    throw new AuthFailure(friendlyAuthError(err))
  }
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const [state, setState] = useState<AuthState>(
    authConfigured ? { status: 'loading', user: null } : { status: 'unavailable', user: null },
  )

  useEffect(() => {
    if (!authConfigured) return
    let cancelled = false
    let unsubscribe: (() => void) | undefined
    loadAuth()
      .then(({ auth, mod }) => {
        if (cancelled) return
        unsubscribe = mod.onAuthStateChanged(auth, (u) =>
          setState(u ? { status: 'signed-in', user: toUser(u) } : { status: 'signed-out', user: null }),
        )
        // Finishes a Google sign-in that used a full-page redirect (when popups are blocked).
        void mod.getRedirectResult(auth).catch(() => undefined)
      })
      .catch(() => {
        if (!cancelled) setState({ status: 'unavailable', user: null })
      })
    return () => {
      cancelled = true
      unsubscribe?.()
    }
  }, [])

  const signInWithGoogle = useCallback(
    () =>
      guarded(async () => {
        const { auth, mod } = await loadAuth()
        const provider = new mod.GoogleAuthProvider()
        provider.setCustomParameters({ prompt: 'select_account' })
        try {
          await mod.signInWithPopup(auth, provider)
          return true
        } catch (err) {
          if (isQuietAuthError(err)) return false
          if ((err as { code?: string }).code === 'auth/popup-blocked') {
            await mod.signInWithRedirect(auth, provider)
            return true
          }
          throw err
        }
      }),
    [],
  )

  const signInWithEmail = useCallback(
    (email: string, password: string) =>
      guarded(async () => {
        const { auth, mod } = await loadAuth()
        await mod.signInWithEmailAndPassword(auth, email.trim(), password)
      }),
    [],
  )

  const signUpWithEmail = useCallback(
    (name: string, email: string, password: string) =>
      guarded(async () => {
        const { auth, mod } = await loadAuth()
        const cred = await mod.createUserWithEmailAndPassword(auth, email.trim(), password)
        await mod.updateProfile(cred.user, { displayName: name.trim() })
        await mod.sendEmailVerification(cred.user)
        setState({ status: 'signed-in', user: toUser(cred.user) }) // now includes the name
      }),
    [],
  )

  const sendPasswordReset = useCallback(
    (email: string) =>
      guarded(async () => {
        const { auth, mod } = await loadAuth()
        await mod.sendPasswordResetEmail(auth, email.trim())
      }),
    [],
  )

  const resendVerification = useCallback(
    () =>
      guarded(async () => {
        const { auth, mod } = await loadAuth()
        if (auth.currentUser) await mod.sendEmailVerification(auth.currentUser)
      }),
    [],
  )

  const refreshUser = useCallback(
    () =>
      guarded(async () => {
        const { auth } = await loadAuth()
        const u = auth.currentUser
        if (!u) return
        await u.reload()
        await u.getIdToken(true) // the verified flag lives in the token the API checks
        setState({ status: 'signed-in', user: toUser(u) })
      }),
    [],
  )

  const getIdToken = useCallback(
    () =>
      guarded(async () => {
        const { auth } = await loadAuth()
        if (!auth.currentUser) throw new AuthFailure('Please sign in again.')
        return auth.currentUser.getIdToken()
      }),
    [],
  )

  const signOut = useCallback(
    () =>
      guarded(async () => {
        const { auth, mod } = await loadAuth()
        await mod.signOut(auth)
      }),
    [],
  )

  const api = useMemo<AuthApi>(
    () => ({ ...state, signInWithGoogle, signInWithEmail, signUpWithEmail, sendPasswordReset, resendVerification, refreshUser, getIdToken, signOut }),
    [state, signInWithGoogle, signInWithEmail, signUpWithEmail, sendPasswordReset, resendVerification, refreshUser, getIdToken, signOut],
  )

  return <AuthContext.Provider value={api}>{children}</AuthContext.Provider>
}
