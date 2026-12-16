import { useState, type FormEvent } from 'react'
import AccessShell from '../components/AccessShell'
import { useAuth } from '../auth/useAuth'
import { useProfile } from '../auth/useProfile'
import { ROLES, type Role } from '../lib/roles'

/** First visit after signing in: a few details about the person, stored with their account. */
export default function Welcome() {
  const { user, signOut } = useAuth()
  const { save } = useProfile()
  const [name, setName] = useState(user?.displayName ?? '')
  const [role, setRole] = useState<Role | null>(null)
  const [company, setCompany] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [errors, setErrors] = useState<{ name?: string; role?: string }>({})

  async function submit(ev: FormEvent) {
    ev.preventDefault()
    const e: typeof errors = {}
    if (name.trim().length < 2) e.name = 'Enter your name.'
    if (!role) e.role = 'Choose the option that fits you best.'
    setErrors(e)
    if (!role || Object.keys(e).length) return

    setBusy(true)
    setError('')
    try {
      await save({ name: name.trim(), role, company: company.trim() })
    } catch (err) {
      setError(err instanceof Error && err.message ? err.message : 'Could not save your details. Please try again.')
      setBusy(false)
    }
    // On success the planner replaces this screen, so there is nothing to reset.
  }

  return (
    <AccessShell
      title="Tell us who is driving"
      intro="Two quick questions, then you can plan your first trip. We keep these with your account so you only answer once."
    >
      <form onSubmit={(ev) => void submit(ev)} noValidate className="space-y-6" aria-label="Your details">
        <div>
          <label htmlFor="welcome-name" className="mb-1.5 block text-sm font-medium text-ink-200">
            Your name
          </label>
          <input
            id="welcome-name"
            className="field"
            autoComplete="name"
            maxLength={80}
            value={name}
            onChange={(ev) => setName(ev.target.value)}
            aria-invalid={errors.name ? true : undefined}
            aria-describedby={errors.name ? 'welcome-name-error' : undefined}
          />
          {errors.name && <p id="welcome-name-error" className="mt-1 text-sm text-risk-severe">{errors.name}</p>}
        </div>

        <fieldset aria-describedby={errors.role ? 'welcome-role-error' : undefined}>
          <legend className="mb-2 text-sm font-medium text-ink-200">What best describes you?</legend>
          <div className="grid gap-2 sm:grid-cols-2">
            {ROLES.map((r) => (
              <label
                key={r.value}
                className={`cursor-pointer rounded-xl border p-3.5 transition-colors has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-offset-2 has-[:focus-visible]:outline-brand-400 ${
                  role === r.value ? 'border-sign bg-ink-800' : 'border-ink-600 bg-ink-900 hover:border-ink-400'
                }`}
              >
                <input
                  type="radio"
                  name="role"
                  value={r.value}
                  checked={role === r.value}
                  onChange={() => setRole(r.value)}
                  className="sr-only"
                />
                <span className="block font-display font-bold text-ink-50">{r.label}</span>
                <span className="mt-0.5 block text-sm text-ink-300">{r.hint}</span>
              </label>
            ))}
          </div>
          {errors.role && <p id="welcome-role-error" className="mt-2 text-sm text-risk-severe">{errors.role}</p>}
        </fieldset>

        <div>
          <label htmlFor="welcome-company" className="mb-1.5 block text-sm font-medium text-ink-200">
            Company <span className="font-normal text-ink-400">(optional)</span>
          </label>
          <input
            id="welcome-company"
            className="field"
            autoComplete="organization"
            maxLength={100}
            value={company}
            onChange={(ev) => setCompany(ev.target.value)}
          />
        </div>

        {error && (
          <p role="alert" className="rounded-xl border border-risk-severe/40 bg-risk-severe/10 px-4 py-3 text-sm leading-relaxed text-risk-severe">
            {error}
          </p>
        )}

        <button type="submit" disabled={busy} className="btn-sign w-full px-4 py-3.5 text-lg">
          {busy && <span className="inline-block h-4 w-4 animate-spin rounded-full border-2 border-ink-950 border-t-transparent" aria-hidden="true" />}
          Continue to the planner
        </button>
      </form>

      <p className="mt-8 text-sm leading-relaxed text-ink-400">
        Signed in as {user?.email}. We store your name, role and company with your account to show them back to you, and we
        never sell or share them.{' '}
        <button type="button" onClick={() => void signOut()} className="text-ink-200 underline underline-offset-4 hover:text-ink-50">
          Sign out
        </button>
      </p>
    </AccessShell>
  )
}
