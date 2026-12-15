export type Role = 'driver' | 'dispatcher' | 'fleet_owner' | 'other'

export interface RoleOption {
  value: Role
  label: string
  hint: string
}

export const ROLES: readonly RoleOption[] = [
  { value: 'driver', label: 'Driver', hint: 'I drive the truck' },
  { value: 'dispatcher', label: 'Dispatcher', hint: 'I plan trips for drivers' },
  { value: 'fleet_owner', label: 'Fleet owner', hint: 'I run a trucking business' },
  { value: 'other', label: 'Something else', hint: 'Shipper, student, just looking' },
]

export interface Profile {
  name: string
  role: Role
  company: string
  email: string | null
}

export interface ProfileInput {
  name: string
  role: Role
  company: string
}

/** Checks what the API returned before the app trusts it. */
export function parseProfile(v: unknown): Profile | null {
  if (!v || typeof v !== 'object') return null
  const d = v as Record<string, unknown>
  const role = ROLES.find((r) => r.value === d.role)?.value
  if (typeof d.name !== 'string' || !d.name || !role) return null
  return {
    name: d.name,
    role,
    company: typeof d.company === 'string' ? d.company : '',
    email: typeof d.email === 'string' ? d.email : null,
  }
}
