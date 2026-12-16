import { useEffect, useRef, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { useAuth } from '../auth/useAuth'

/** Header control: a Sign in link, or the person's avatar with a small account menu. */
export default function UserMenu() {
  const { status, user, signOut } = useAuth()
  const [open, setOpen] = useState(false)
  const box = useRef<HTMLDivElement>(null)
  const navigate = useNavigate()

  useEffect(() => {
    if (!open) return
    const close = (e: MouseEvent) => {
      if (!box.current?.contains(e.target as Node)) setOpen(false)
    }
    const esc = (e: KeyboardEvent) => e.key === 'Escape' && setOpen(false)
    document.addEventListener('mousedown', close)
    document.addEventListener('keydown', esc)
    return () => {
      document.removeEventListener('mousedown', close)
      document.removeEventListener('keydown', esc)
    }
  }, [open])

  if (status === 'unavailable') return null
  if (status === 'loading') return <span className="ml-2 h-8 w-8 rounded-full skeleton" aria-hidden="true" />

  if (!user) {
    return (
      <Link to="/signin" className="ml-1 whitespace-nowrap rounded-md px-3 py-1.5 text-sm font-medium text-ink-300 transition-colors hover:text-ink-50">
        Sign in
      </Link>
    )
  }

  const name = user.displayName || user.email || 'Account'
  const initial = name.trim().charAt(0).toUpperCase()

  return (
    <div ref={box} className="relative ml-1">
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        aria-haspopup="menu"
        aria-expanded={open}
        aria-label={`Account menu for ${name}`}
        className="flex h-8 w-8 items-center justify-center overflow-hidden rounded-full border border-ink-500 bg-ink-800 font-display text-sm font-bold text-ink-50 transition-colors hover:border-ink-300"
      >
        {user.photoURL ? <img src={user.photoURL} alt="" referrerPolicy="no-referrer" className="h-full w-full object-cover" /> : initial}
      </button>
      {open && (
        <div role="menu" className="absolute right-0 z-40 mt-2 w-64 rounded-xl border border-ink-600 bg-ink-850 p-1.5 shadow-2xl shadow-black/60">
          <div className="border-b border-ink-700 px-3 py-2.5">
            <p className="truncate text-sm font-semibold text-ink-50">{name}</p>
            {user.email && user.email !== name && <p className="truncate text-xs text-ink-400">{user.email}</p>}
          </div>
          <Link
            to="/trips"
            role="menuitem"
            onClick={() => setOpen(false)}
            className="mt-1 block rounded-lg px-3 py-2 text-sm text-ink-100 transition-colors hover:bg-ink-700"
          >
            My trips
          </Link>
          <button
            type="button"
            role="menuitem"
            onClick={() => {
              setOpen(false)
              void signOut().then(() => navigate('/'))
            }}
            className="block w-full rounded-lg px-3 py-2 text-left text-sm text-ink-100 transition-colors hover:bg-ink-700"
          >
            Sign out
          </button>
        </div>
      )}
    </div>
  )
}
