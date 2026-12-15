import { useState } from 'react'
import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import { describe, expect, it, vi } from 'vitest'
import { AuthContext, AuthFailure, type AuthApi } from '../auth/useAuth'
import SignIn from './SignIn'

function fakeAuth(over: Partial<AuthApi> = {}): AuthApi {
  return {
    status: 'signed-out',
    user: null,
    signInWithGoogle: vi.fn().mockResolvedValue(true),
    signInWithEmail: vi.fn().mockResolvedValue(undefined),
    signUpWithEmail: vi.fn().mockResolvedValue(undefined),
    sendPasswordReset: vi.fn().mockResolvedValue(undefined),
    resendVerification: vi.fn().mockResolvedValue(undefined),
    refreshUser: vi.fn().mockResolvedValue(undefined),
    getIdToken: vi.fn().mockResolvedValue('token'),
    signOut: vi.fn().mockResolvedValue(undefined),
    ...over,
  }
}

const SIGNED_IN = { uid: 'u1', email: 'a@b.co', displayName: 'A', photoURL: null, emailVerified: true }

/** Like the real provider: a successful sign-in flips the auth state, which moves the page on. */
function Harness({ auth }: { auth: AuthApi }) {
  const [signedIn, setSignedIn] = useState(false)
  const wrap = (fn: (...a: never[]) => Promise<unknown>) => async (...a: never[]) => {
    const out = await fn(...a)
    setSignedIn(true)
    return out
  }
  const api: AuthApi = signedIn
    ? { ...auth, status: 'signed-in', user: SIGNED_IN }
    : {
        ...auth,
        signInWithGoogle: wrap(auth.signInWithGoogle) as AuthApi['signInWithGoogle'],
        signInWithEmail: wrap(auth.signInWithEmail) as AuthApi['signInWithEmail'],
        signUpWithEmail: wrap(auth.signUpWithEmail) as AuthApi['signUpWithEmail'],
      }
  return <AuthContext.Provider value={api}>{<Routes>
    <Route path="/signin" element={<SignIn />} />
    <Route path="/plan" element={<p>planner page</p>} />
    <Route path="/trips" element={<p>trips page</p>} />
  </Routes>}</AuthContext.Provider>
}

function renderPage(auth: AuthApi, url = '/signin') {
  return render(
    <MemoryRouter initialEntries={[url]}>
      <Harness auth={auth} />
    </MemoryRouter>,
  )
}

describe('SignIn', () => {
  it('shows what is missing and sends nothing when the form is empty', async () => {
    const auth = fakeAuth()
    renderPage(auth)
    await userEvent.click(screen.getByRole('button', { name: 'Sign in' }))
    expect(screen.getByText('Enter a valid email address.')).toBeInTheDocument()
    expect(screen.getByText('Enter your password.')).toBeInTheDocument()
    expect(auth.signInWithEmail).not.toHaveBeenCalled()
  })

  it('signs in with the typed email and goes to the requested page', async () => {
    const auth = fakeAuth()
    renderPage(auth, '/signin?next=/trips')
    await userEvent.type(screen.getByLabelText('Email'), 'driver@example.com')
    await userEvent.type(screen.getByLabelText('Password'), 'hunter2hunter2')
    await userEvent.click(screen.getByRole('button', { name: 'Sign in' }))
    expect(auth.signInWithEmail).toHaveBeenCalledWith('driver@example.com', 'hunter2hunter2')
    expect(await screen.findByText('trips page')).toBeInTheDocument()
  })

  it('ignores a next link that points off-site', async () => {
    renderPage(fakeAuth(), '/signin?next=https://evil.example')
    await userEvent.type(screen.getByLabelText('Email'), 'driver@example.com')
    await userEvent.type(screen.getByLabelText('Password'), 'hunter2hunter2')
    await userEvent.click(screen.getByRole('button', { name: 'Sign in' }))
    expect(await screen.findByText('planner page')).toBeInTheDocument()
  })

  it('shows the sign-in service message when it fails, and stays on the page', async () => {
    const auth = fakeAuth({ signInWithEmail: vi.fn().mockRejectedValue(new AuthFailure('That email and password do not match an account.')) })
    renderPage(auth)
    await userEvent.type(screen.getByLabelText('Email'), 'driver@example.com')
    await userEvent.type(screen.getByLabelText('Password'), 'wrongpassword')
    await userEvent.click(screen.getByRole('button', { name: 'Sign in' }))
    expect(await screen.findByRole('alert')).toHaveTextContent('do not match an account')
    expect(screen.queryByText('planner page')).not.toBeInTheDocument()
  })

  it('asks for a name and an 8 character password when creating an account', async () => {
    const auth = fakeAuth()
    renderPage(auth)
    await userEvent.click(screen.getByRole('button', { name: 'Create an account' }))
    await userEvent.type(screen.getByLabelText('Email'), 'driver@example.com')
    await userEvent.type(screen.getByLabelText('Password'), 'short')
    await userEvent.click(screen.getByRole('button', { name: 'Create account' }))
    expect(screen.getByText('Enter your name.')).toBeInTheDocument()
    expect(screen.getByText('Use at least 8 characters.')).toBeInTheDocument()
    expect(auth.signUpWithEmail).not.toHaveBeenCalled()
  })

  it('creates the account with the typed details and then moves on to the gate', async () => {
    const auth = fakeAuth()
    renderPage(auth)
    await userEvent.click(screen.getByRole('button', { name: 'Create an account' }))
    await userEvent.type(screen.getByLabelText('Your name'), 'Ana Driver')
    await userEvent.type(screen.getByLabelText('Email'), 'new@example.com')
    await userEvent.type(screen.getByLabelText('Password'), 'longenough1')
    await userEvent.click(screen.getByRole('button', { name: 'Create account' }))
    expect(auth.signUpWithEmail).toHaveBeenCalledWith('Ana Driver', 'new@example.com', 'longenough1')
    expect(await screen.findByText('planner page')).toBeInTheDocument()
  })

  it('explains why the person was sent here when they came from the planner', () => {
    renderPage(fakeAuth(), '/signin?next=/plan')
    expect(screen.getByRole('note')).toHaveTextContent('Sign in or create a free account')
  })

  it('shows no such notice on a plain visit', () => {
    renderPage(fakeAuth())
    expect(screen.queryByRole('note')).not.toBeInTheDocument()
  })

  it('sends a reset link and does not reveal whether the account exists', async () => {
    const auth = fakeAuth()
    renderPage(auth)
    await userEvent.click(screen.getByRole('button', { name: 'Forgot password?' }))
    await userEvent.type(screen.getByLabelText('Email'), 'driver@example.com')
    await userEvent.click(screen.getByRole('button', { name: 'Send reset link' }))
    expect(auth.sendPasswordReset).toHaveBeenCalledWith('driver@example.com')
    expect(await screen.findByText(/If an account exists/)).toBeInTheDocument()
  })

  it('moves on when the person is already signed in', async () => {
    renderPage(fakeAuth({ status: 'signed-in', user: SIGNED_IN }))
    expect(await screen.findByText('planner page')).toBeInTheDocument()
  })

  it('explains that sign-in is not set up when the deployment has no Firebase settings', () => {
    renderPage(fakeAuth({ status: 'unavailable' }))
    expect(screen.getByRole('heading', { name: 'Sign-in is not set up here' })).toBeInTheDocument()
    expect(screen.getAllByRole('link', { name: 'Plan a trip' }).length).toBeGreaterThan(0)
  })
})
