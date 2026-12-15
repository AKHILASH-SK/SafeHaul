import { describe, expect, it } from 'vitest'
import { authErrorCode, friendlyAuthError, isQuietAuthError } from './authErrors'

describe('friendlyAuthError', () => {
  it('uses the same wording for wrong password and unknown email, so accounts are not revealed', () => {
    const a = friendlyAuthError({ code: 'auth/wrong-password' })
    expect(friendlyAuthError({ code: 'auth/user-not-found' })).toBe(a)
    expect(friendlyAuthError({ code: 'auth/invalid-credential' })).toBe(a)
  })

  it('says what to do for an email that is already registered', () => {
    expect(friendlyAuthError({ code: 'auth/email-already-in-use' })).toMatch(/sign in instead/i)
  })

  it('falls back to a generic message and never echoes raw error text', () => {
    const msg = friendlyAuthError({ code: 'auth/some-new-code', message: 'Firebase: secret internals (apiKey=abc)' })
    expect(msg).toBe('Something went wrong. Please try again.')
    expect(friendlyAuthError(new Error('boom'))).toBe(msg)
    expect(friendlyAuthError(null)).toBe(msg)
  })
})

describe('quiet errors', () => {
  it('treats closing the popup as not an error', () => {
    expect(isQuietAuthError({ code: 'auth/popup-closed-by-user' })).toBe(true)
    expect(isQuietAuthError({ code: 'auth/cancelled-popup-request' })).toBe(true)
    expect(isQuietAuthError({ code: 'auth/weak-password' })).toBe(false)
  })

  it('reads the code safely from any value', () => {
    expect(authErrorCode({ code: 42 })).toBe('')
    expect(authErrorCode(undefined)).toBe('')
    expect(authErrorCode({ code: 'auth/invalid-email' })).toBe('auth/invalid-email')
  })
})
