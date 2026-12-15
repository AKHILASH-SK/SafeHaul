import { createContext, useContext } from 'react'

export type AuthStatus = 'loading' | 'signed-in' | 'signed-out' | 'unavailable'

export interface AuthUser {
  uid: string
  email: string | null
  displayName: string | null
  photoURL: string | null
  emailVerified: boolean
}

/** An error whose message is safe to show to the person using the app. */
export class AuthFailure extends Error {
  override name = 'AuthFailure'
}

export interface AuthState {
  status: AuthStatus
  user: AuthUser | null
}

export interface AuthApi extends AuthState {
  /** Resolves false when the person closed the Google window without choosing. */
  signInWithGoogle: () => Promise<boolean>
  signInWithEmail: (email: string, password: string) => Promise<void>
  signUpWithEmail: (name: string, email: string, password: string) => Promise<void>
  sendPasswordReset: (email: string) => Promise<void>
  resendVerification: () => Promise<void>
  /** Re-reads the account, e.g. after the person clicked the link in the verification email. */
  refreshUser: () => Promise<void>
  /** A fresh Firebase ID token to send to the API with the person's requests. */
  getIdToken: () => Promise<string>
  signOut: () => Promise<void>
}

export const AuthContext = createContext<AuthApi | null>(null)


export function useAuth(): AuthApi {
  const ctx = useContext(AuthContext)
  if (!ctx) throw new Error('useAuth must be used inside <AuthProvider>')
  return ctx
}
