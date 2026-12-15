/** Where to go after signing in. Only same-site paths are allowed, so a crafted link cannot redirect elsewhere. */
export function safeNext(raw: string | null, fallback = '/plan'): string {
  if (!raw || !raw.startsWith('/') || raw.startsWith('//') || raw.includes('\\') || raw.includes('://')) return fallback
  return raw
}
