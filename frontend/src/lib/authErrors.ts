/** Turns Firebase auth error codes into messages that say what to do next. */

const MESSAGES: Record<string, string> = {
  'auth/invalid-credential': 'That email and password do not match an account. Check them and try again.',
  'auth/wrong-password': 'That email and password do not match an account. Check them and try again.',
  'auth/user-not-found': 'That email and password do not match an account. Check them and try again.',
  'auth/invalid-email': 'Enter a valid email address.',
  'auth/email-already-in-use': 'An account with this email already exists. Sign in instead, or reset your password.',
  'auth/weak-password': 'Choose a longer password. Use at least 8 characters.',
  'auth/too-many-requests': 'Too many attempts. Wait a few minutes, or reset your password.',
  'auth/network-request-failed': 'Could not reach the sign-in service. Check your connection and try again.',
  'auth/account-exists-with-different-credential':
    'This email is already registered with a different sign-in method. Use that method instead.',
  'auth/user-disabled': 'This account has been disabled.',
  'auth/unauthorized-domain': 'This site address is not approved for sign-in yet. Add it under Authentication settings in Firebase.',
  'auth/operation-not-allowed': 'This sign-in method is not turned on for the project yet.',
  'auth/requires-recent-login': 'Please sign in again to do that.',
}

/** Codes that just mean "the person closed the window": not worth an error message. */
const QUIET = new Set(['auth/popup-closed-by-user', 'auth/cancelled-popup-request'])

export function authErrorCode(err: unknown): string {
  const code = (err as { code?: unknown } | null)?.code
  return typeof code === 'string' ? code : ''
}

export function isQuietAuthError(err: unknown): boolean {
  return QUIET.has(authErrorCode(err))
}

export function friendlyAuthError(err: unknown): string {
  return MESSAGES[authErrorCode(err)] ?? 'Something went wrong. Please try again.'
}
