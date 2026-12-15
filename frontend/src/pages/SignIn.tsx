import { useState, type FormEvent } from 'react'
import { Link, Navigate, useNavigate, useSearchParams } from 'react-router-dom'
import { AuthFailure, useAuth } from '../auth/useAuth'
import { safeNext } from '../auth/safeNext'

type Mode = 'signin' | 'signup' | 'reset'

const MIN_PASSWORD = 8
const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/

function GoogleMark() {
  return (
    <svg width="18" height="18" viewBox="0 0 48 48" aria-hidden="true">
      <path fill="#EA4335" d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z" />
      <path fill="#4285F4" d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z" />
      <path fill="#FBBC05" d="M10.53 28.59c-.48-1.45-.76-2.99-.76-4.59s.27-3.14.76-4.59l-7.98-6.19C.92 16.46 0 20.12 0 24c0 3.88.92 7.54 2.56 10.78l7.97-6.19z" />
      <path fill="#34A853" d="M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z" />
    </svg>
  )
}

const TITLES: Record<Mode, { h: string; sub: string }> = {
  signin: { h: 'Sign in', sub: 'Save the trips you check and run them again in one click.' },
  signup: { h: 'Create your account', sub: 'Free. Saved trips follow you to any device.' },
  reset: { h: 'Reset your password', sub: 'Enter your email and we will send you a link to choose a new one.' },
}

export default function SignIn() {
  const { status, user, signInWithGoogle, signInWithEmail, signUpWithEmail, sendPasswordReset, resendVerification } = useAuth()
  const [params] = useSearchParams()
  const navigate = useNavigate()
  const next = safeNext(params.get('next'))

  const [mode, setMode] = useState<Mode>(params.get('mode') === 'signup' ? 'signup' : 'signin')
  const [name, setName] = useState('')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [showPassword, setShowPassword] = useState(false)
  const [busy, setBusy] = useState(false)
  // Signing up signs the person in before the "check your inbox" step; don't skip that step.
  const [hold, setHold] = useState(false)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState<'reset-sent' | 'verify-sent' | null>(null)
  const [fieldErrors, setFieldErrors] = useState<{ name?: string; email?: string; password?: string }>({})

  if (status === 'unavailable') {
    return (
      <Shell>
        <h1 className="text-3xl font-extrabold text-white">Sign-in is not set up here</h1>
        <p className="mt-3 leading-relaxed text-ink-300">
          This copy of SafeHaul was started without its sign-in settings. You can still plan trips without an account.
        </p>
        <Link to="/plan" className="btn-sign mt-8 px-6 py-3">
          Plan a trip
        </Link>
      </Shell>
    )
  }

  // Already signed in (and not in the middle of signing up): go on.
  if (status === 'signed-in' && user && !hold) return <Navigate to={next} replace />

  function switchMode(m: Mode) {
    setMode(m)
    setError('')
    setFieldErrors({})
    setNotice(null)
  }

  function validate(): boolean {
    const f: typeof fieldErrors = {}
    if (mode === 'signup' && name.trim().length < 2) f.name = 'Enter your name.'
    if (!EMAIL_PATTERN.test(email.trim())) f.email = 'Enter a valid email address.'
    if (mode !== 'reset') {
      if (!password) f.password = 'Enter your password.'
      else if (mode === 'signup' && password.length < MIN_PASSWORD) f.password = `Use at least ${MIN_PASSWORD} characters.`
    }
    setFieldErrors(f)
    return Object.keys(f).length === 0
  }

  async function run(action: () => Promise<void>, after: () => void) {
    setBusy(true)
    setError('')
    try {
      await action()
      after()
    } catch (err) {
      setHold(false)
      setError(err instanceof AuthFailure ? err.message : 'Something went wrong. Please try again.')
    } finally {
      setBusy(false)
    }
  }

  function submit(ev: FormEvent) {
    ev.preventDefault()
    if (!validate()) return
    if (mode === 'signin') void run(() => signInWithEmail(email, password), () => navigate(next, { replace: true }))
    else if (mode === 'signup') {
      setHold(true)
      void run(() => signUpWithEmail(name, email, password), () => setNotice('verify-sent'))
    }
    else void run(() => sendPasswordReset(email), () => setNotice('reset-sent'))
  }

  function google() {
    void run(
      async () => {
        const done = await signInWithGoogle()
        if (done) navigate(next, { replace: true })
      },
      () => undefined,
    )
  }

  if (notice === 'verify-sent') {
    return (
      <Shell>
        <h1 className="text-3xl font-extrabold text-white">Check your inbox</h1>
        <p className="mt-3 leading-relaxed text-ink-300">
          We sent a verification link to <strong className="text-white wrap-anywhere">{email.trim()}</strong>. Open it to
          confirm your address. You need that to save trips, but you can plan trips right away.
        </p>
        <div className="mt-8 flex flex-wrap items-center gap-4">
          <button type="button" onClick={() => navigate(next, { replace: true })} className="btn-sign px-6 py-3">
            Continue
          </button>
          <button
            type="button"
            disabled={busy}
            onClick={() => void run(resendVerification, () => undefined)}
            className="font-medium text-ink-100 underline decoration-ink-500 underline-offset-[6px] hover:decoration-white"
          >
            Send the link again
          </button>
        </div>
        {error && <p role="alert" className="mt-4 text-sm text-risk-severe">{error}</p>}
      </Shell>
    )
  }

  if (notice === 'reset-sent') {
    return (
      <Shell>
        <h1 className="text-3xl font-extrabold text-white">Check your inbox</h1>
        <p className="mt-3 leading-relaxed text-ink-300">
          If an account exists for <strong className="text-white wrap-anywhere">{email.trim()}</strong>, a link to choose a new
          password is on its way. It can take a minute, and it may land in spam.
        </p>
        <button type="button" onClick={() => switchMode('signin')} className="btn-sign mt-8 px-6 py-3">
          Back to sign in
        </button>
      </Shell>
    )
  }

  const t = TITLES[mode]
  const errId = (k: string) => `${k}-error`

  return (
    <Shell>
      <h1 className="text-3xl font-extrabold text-white">{t.h}</h1>
      <p className="mt-2 leading-relaxed text-ink-300">{t.sub}</p>

      {mode !== 'reset' && (
        <>
          <button
            type="button"
            onClick={google}
            disabled={busy}
            className="mt-7 flex w-full items-center justify-center gap-3 rounded-[0.625rem] border border-ink-500 bg-white px-4 py-3 font-semibold text-[#1f1f1f] transition-colors hover:bg-ink-100 disabled:cursor-wait disabled:opacity-70"
          >
            <GoogleMark />
            Continue with Google
          </button>
          <div className="my-6 flex items-center gap-4 text-sm text-ink-400" aria-hidden="true">
            <span className="h-px flex-1 bg-ink-700" />
            or use your email
            <span className="h-px flex-1 bg-ink-700" />
          </div>
        </>
      )}

      <form onSubmit={submit} noValidate className={`space-y-4 ${mode === 'reset' ? 'mt-7' : ''}`} aria-label={t.h}>
        {mode === 'signup' && (
          <div>
            <label htmlFor="name" className="mb-1.5 block text-sm font-medium text-ink-200">Your name</label>
            <input
              id="name"
              className="field"
              autoComplete="name"
              value={name}
              onChange={(e) => setName(e.target.value)}
              aria-invalid={fieldErrors.name ? true : undefined}
              aria-describedby={fieldErrors.name ? errId('name') : undefined}
            />
            {fieldErrors.name && <p id={errId('name')} className="mt-1 text-sm text-risk-severe">{fieldErrors.name}</p>}
          </div>
        )}

        <div>
          <label htmlFor="email" className="mb-1.5 block text-sm font-medium text-ink-200">Email</label>
          <input
            id="email"
            type="email"
            className="field"
            autoComplete="email"
            inputMode="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            aria-invalid={fieldErrors.email ? true : undefined}
            aria-describedby={fieldErrors.email ? errId('email') : undefined}
          />
          {fieldErrors.email && <p id={errId('email')} className="mt-1 text-sm text-risk-severe">{fieldErrors.email}</p>}
        </div>

        {mode !== 'reset' && (
          <div>
            <div className="mb-1.5 flex items-baseline justify-between">
              <label htmlFor="password" className="text-sm font-medium text-ink-200">Password</label>
              {mode === 'signin' && (
                <button type="button" onClick={() => switchMode('reset')} className="text-sm text-brand-400 underline underline-offset-4 hover:text-white">
                  Forgot password?
                </button>
              )}
            </div>
            <div className="relative">
              <input
                id="password"
                type={showPassword ? 'text' : 'password'}
                className="field pr-16"
                autoComplete={mode === 'signup' ? 'new-password' : 'current-password'}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                aria-invalid={fieldErrors.password ? true : undefined}
                aria-describedby={fieldErrors.password ? errId('password') : mode === 'signup' ? 'password-hint' : undefined}
              />
              <button
                type="button"
                onClick={() => setShowPassword((s) => !s)}
                aria-pressed={showPassword}
                className="absolute right-2 top-1/2 -translate-y-1/2 rounded px-2 py-1 text-sm font-medium text-ink-300 hover:text-white"
              >
                {showPassword ? 'Hide' : 'Show'}
              </button>
            </div>
            {fieldErrors.password ? (
              <p id={errId('password')} className="mt-1 text-sm text-risk-severe">{fieldErrors.password}</p>
            ) : (
              mode === 'signup' && <p id="password-hint" className="mt-1 text-sm text-ink-400">At least {MIN_PASSWORD} characters.</p>
            )}
          </div>
        )}

        {error && (
          <p role="alert" className="rounded-xl border border-risk-severe/40 bg-risk-severe/10 px-4 py-3 text-sm leading-relaxed text-risk-severe">
            {error}
          </p>
        )}

        <button type="submit" disabled={busy} className="btn-sign w-full px-4 py-3.5 text-lg">
          {busy && <span className="inline-block h-4 w-4 animate-spin rounded-full border-2 border-ink-950 border-t-transparent" aria-hidden="true" />}
          {mode === 'signin' ? 'Sign in' : mode === 'signup' ? 'Create account' : 'Send reset link'}
        </button>
      </form>

      <p className="mt-6 text-center text-sm text-ink-300">
        {mode === 'signin' && (
          <>
            New to SafeHaul?{' '}
            <button type="button" onClick={() => switchMode('signup')} className="font-semibold text-white underline underline-offset-4">
              Create an account
            </button>
          </>
        )}
        {mode === 'signup' && (
          <>
            Already have an account?{' '}
            <button type="button" onClick={() => switchMode('signin')} className="font-semibold text-white underline underline-offset-4">
              Sign in
            </button>
          </>
        )}
        {mode === 'reset' && (
          <button type="button" onClick={() => switchMode('signin')} className="font-semibold text-white underline underline-offset-4">
            Back to sign in
          </button>
        )}
      </p>
    </Shell>
  )
}

function Shell({ children }: { children: React.ReactNode }) {
  return (
    <div className="mx-auto flex min-h-[calc(100dvh-3.5rem)] max-w-md flex-col justify-center px-4 py-12 sm:px-0">
      {children}
      <p className="mt-10 text-sm text-ink-400">
        You do not need an account to plan a trip.{' '}
        <Link to="/plan" className="text-ink-200 underline underline-offset-4 hover:text-white">
          Plan a trip
        </Link>
      </p>
    </div>
  )
}
