import { render, screen, waitFor } from '@testing-library/react'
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

function renderPage(auth: AuthApi, url = '/signin') {
  return render(
    <AuthContext.Provider value={auth}>
      <MemoryRouter initialEntries={[url]}>
        <Routes>
          <Route path="/signin" element={<SignIn />} />
          <Route path="/plan" element={<p>planner page</p>} />
          <Route path="/trips" element={<p>trips page</p>} />
        </Routes>
      </MemoryRouter>
    </AuthContext.Provider>,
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

  it('keeps the "check your inbox" step even though sign-up signs the person in', async () => {
    const auth = fakeAuth()
    const signUp = vi.fn().mockImplementation(async () => {
      // Firebase signs the new person in before our code finishes.
      rerender(fakeAuth({ ...auth, status: 'signed-in', user: { uid: 'u1', email: 'new@example.com', displayName: null, photoURL: null, emailVerified: false } }))
    })
    auth.signUpWithEmail = signUp
    const { rerender: rr } = renderPage(auth)
    const rerender = (a: AuthApi) =>
      rr(
        <AuthContext.Provider value={a}>
          <MemoryRouter initialEntries={['/signin']}>
            <Routes>
              <Route path="/signin" element={<SignIn />} />
              <Route path="/plan" element={<p>planner page</p>} />
            </Routes>
          </MemoryRouter>
        </AuthContext.Provider>,
      )
    await userEvent.click(screen.getByRole('button', { name: 'Create an account' }))
    await userEvent.type(screen.getByLabelText('Your name'), 'Ana Driver')
    await userEvent.type(screen.getByLabelText('Email'), 'new@example.com')
    await userEvent.type(screen.getByLabelText('Password'), 'longenough1')
    await userEvent.click(screen.getByRole('button', { name: 'Create account' }))
    await waitFor(() => expect(screen.getByRole('heading', { name: 'Check your inbox' })).toBeInTheDocument())
    expect(screen.queryByText('planner page')).not.toBeInTheDocument()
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
    const user = { uid: 'u1', email: 'a@b.co', displayName: 'A', photoURL: null, emailVerified: true }
    renderPage(fakeAuth({ status: 'signed-in', user }))
    expect(await screen.findByText('planner page')).toBeInTheDocument()
  })

  it('explains that sign-in is not set up when the deployment has no Firebase settings', () => {
    renderPage(fakeAuth({ status: 'unavailable' }))
    expect(screen.getByRole('heading', { name: 'Sign-in is not set up here' })).toBeInTheDocument()
    expect(screen.getAllByRole('link', { name: 'Plan a trip' }).length).toBeGreaterThan(0)
  })
})
