import { createContext, useContext } from 'react'
import type { Profile, ProfileInput } from '../lib/roles'

export interface ProfileApi {
  /** idle: not signed in or email not verified yet. */
  status: 'idle' | 'loading' | 'ready' | 'error'
  /** null when the person has not completed their details yet. */
  profile: Profile | null
  error: string
  retry: () => void
  save: (input: ProfileInput) => Promise<void>
}

export const ProfileContext = createContext<ProfileApi | null>(null)

export function useProfile(): ProfileApi {
  const ctx = useContext(ProfileContext)
  if (!ctx) throw new Error('useProfile must be used inside <ProfileProvider>')
  return ctx
}
