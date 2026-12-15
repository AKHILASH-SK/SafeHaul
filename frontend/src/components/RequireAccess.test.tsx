import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter, Route, Routes, useLocation } from 'react-router-dom'
import { describe, expect, it, vi } from 'vitest'
import { AuthContext, type AuthApi, type AuthUser } from '../auth/useAuth'
import { ProfileContext, type ProfileApi } from '../auth/useProfile'
import RequireAccess from './RequireAccess'

const VERIFIED: AuthUser = { uid: 'u1', email: 'ana@example.com', displayName: 'Ana Driver', photoURL: null, emailVerified: true }
const PROFILE = { name: 'Ana Driver', role: 'driver' as const, company: '', email: 'ana@example.com' }

function fakeAuth(over: Partial<AuthApi> = {}): AuthApi {
  return {
    status: 'signed-in',
    user: VERIFIED,
    signInWithGoogle: vi.fn(),
    signInWithEmail: vi.fn(),
    signUpWithEmail: vi.fn(),
    sendPasswordReset: vi.fn(),
    resendVerification: vi.fn().mockResolvedValue(undefined),
    refreshUser: vi.fn().mockResolvedValue(undefined),
    getIdToken: vi.fn().mockResolvedValue('token'),
    signOut: vi.fn().mockResolvedValue(undefined),
    ...over,
  }
}

function fakeProfile(over: Partial<ProfileApi> = {}): ProfileApi {
  return { status: 'ready', profile: PROFILE, error: '', retry: vi.fn(), save: vi.fn().mockResolvedValue(undefined), ...over }
}

function Where() {
  const l = useLocation()
  return <p>at {l.pathname}{l.search}</p>
}

function renderGate(auth: AuthApi, profile: ProfileApi, url = '/plan?trip=denver-omaha') {
  return render(
    <AuthContext.Provider value={auth}>
      <ProfileContext.Provider value={profile}>
        <MemoryRouter initialEntries={[url]}>
          <Routes>
            <Route path="/signin" element={<Where />} />
            <Route path="/plan" element={<RequireAccess><p>planner page</p></RequireAccess>} />
          </Routes>
        </MemoryRouter>
      </ProfileContext.Provider>
    </AuthContext.Provider>,
  )
}

describe('RequireAccess', () => {
  it('sends a signed-out visitor to sign in and remembers where they were going', () => {
    renderGate(fakeAuth({ status: 'signed-out', user: null }), fakeProfile({ status: 'idle', profile: null }))
    expect(screen.getByText('at /signin?next=%2Fplan%3Ftrip%3Ddenver-omaha')).toBeInTheDocument()
    expect(screen.queryByText('planner page')).not.toBeInTheDocument()
  })

  it('waits while the account is being checked', () => {
    renderGate(fakeAuth({ status: 'loading', user: null }), fakeProfile({ status: 'idle', profile: null }))
    expect(screen.getByRole('status')).toHaveTextContent('Checking your account')
    expect(screen.queryByText('planner page')).not.toBeInTheDocument()
  })

  it('holds back an unverified email and lets them resend or check again', async () => {
    const auth = fakeAuth({ user: { ...VERIFIED, emailVerified: false } })
    renderGate(auth, fakeProfile({ status: 'idle', profile: null }))
    expect(screen.getByRole('heading', { name: 'Verify your email to continue' })).toBeInTheDocument()
    expect(screen.queryByText('planner page')).not.toBeInTheDocument()

    await userEvent.click(screen.getByRole('button', { name: 'Send the link again' }))
    expect(auth.resendVerification).toHaveBeenCalled()
    expect(await screen.findByText('We sent the link again.')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: /Send again in/ })).toBeDisabled()

    await userEvent.click(screen.getByRole('button', { name: 'I have verified' }))
    expect(auth.refreshUser).toHaveBeenCalled()
    expect(await screen.findByText(/Not verified yet/)).toBeInTheDocument()
  })

  it('asks for details before the planner when none are stored', () => {
    renderGate(fakeAuth(), fakeProfile({ profile: null }))
    expect(screen.getByRole('heading', { name: 'Tell us who is driving' })).toBeInTheDocument()
    expect(screen.queryByText('planner page')).not.toBeInTheDocument()
  })

  it('does not open the planner when the account could not be loaded, and offers a retry', async () => {
    const profile = fakeProfile({ status: 'error', profile: null, error: 'Could not reach the server.' })
    renderGate(fakeAuth(), profile)
    expect(screen.getByText('Could not reach the server.')).toBeInTheDocument()
    await userEvent.click(screen.getByRole('button', { name: 'Try again' }))
    expect(profile.retry).toHaveBeenCalled()
    expect(screen.queryByText('planner page')).not.toBeInTheDocument()
  })

  it('opens the planner for a verified, completed account', () => {
    renderGate(fakeAuth(), fakeProfile())
    expect(screen.getByText('planner page')).toBeInTheDocument()
  })

  it('lets everyone in when this copy has no sign-in settings', () => {
    renderGate(fakeAuth({ status: 'unavailable', user: null }), fakeProfile({ status: 'idle', profile: null }))
    expect(screen.getByText('planner page')).toBeInTheDocument()
  })
})

describe('Welcome', () => {
  it('needs a name and a role, then saves what was entered', async () => {
    const profile = fakeProfile({ profile: null })
    renderGate(fakeAuth({ user: { ...VERIFIED, displayName: null } }), profile)

    await userEvent.click(screen.getByRole('button', { name: 'Continue to the planner' }))
    expect(screen.getByText('Enter your name.')).toBeInTheDocument()
    expect(screen.getByText('Choose the option that fits you best.')).toBeInTheDocument()
    expect(profile.save).not.toHaveBeenCalled()

    await userEvent.type(screen.getByLabelText('Your name'), '  Ana Driver ')
    await userEvent.click(screen.getByRole('radio', { name: /Dispatcher/ }))
    await userEvent.type(screen.getByLabelText(/Company/), 'Blue Ridge Freight')
    await userEvent.click(screen.getByRole('button', { name: 'Continue to the planner' }))
    expect(profile.save).toHaveBeenCalledWith({ name: 'Ana Driver', role: 'dispatcher', company: 'Blue Ridge Freight' })
  })

  it('starts with the name the sign-in provider gave us', () => {
    renderGate(fakeAuth(), fakeProfile({ profile: null }))
    expect(screen.getByLabelText('Your name')).toHaveValue('Ana Driver')
  })

  it('shows the server message when saving fails and keeps the form', async () => {
    const profile = fakeProfile({ profile: null, save: vi.fn().mockRejectedValue(new Error('Verify your email address to continue.')) })
    renderGate(fakeAuth(), profile)
    await userEvent.click(screen.getByRole('radio', { name: /Driver/ }))
    await userEvent.click(screen.getByRole('button', { name: 'Continue to the planner' }))
    expect(await screen.findByRole('alert')).toHaveTextContent('Verify your email address to continue.')
    expect(screen.getByLabelText('Your name')).toBeInTheDocument()
  })
})
