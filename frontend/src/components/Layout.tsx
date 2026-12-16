import { Link, NavLink, Outlet, useLocation } from 'react-router-dom'
import ThemeToggle from './ThemeToggle'
import UserMenu from './UserMenu'

export function LogoMark({ size = 30 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 32 32" aria-hidden="true">
      <rect width="32" height="32" rx="7" fill="var(--color-sign)" />
      <rect x="2" y="2" width="28" height="28" rx="5" fill="none" stroke="var(--color-ink-950)" strokeOpacity=".85" strokeWidth="1.2" />
      <path d="M7 22c4.5-.5 5-7 9-7s4.5-5.5 9-6" fill="none" stroke="var(--color-ink-950)" strokeWidth="2.6" strokeLinecap="round" />
      <circle cx="7" cy="22" r="2.4" fill="#2ecc9a" stroke="var(--color-ink-950)" strokeWidth="1.2" />
      <circle cx="25" cy="9" r="2.4" fill="#ef4f5e" stroke="var(--color-ink-950)" strokeWidth="1.2" />
    </svg>
  )
}

function Logo() {
  return (
    <Link to="/" className="flex items-center gap-2.5 rounded-md" aria-label="SafeHaul home">
      <LogoMark />
      <span className="font-display text-xl font-extrabold tracking-tight text-ink-50">SafeHaul</span>
    </Link>
  )
}

const navClass = ({ isActive }: { isActive: boolean }) =>
  `whitespace-nowrap rounded-md px-3 py-1.5 text-sm font-medium transition-colors ${
    isActive ? 'text-ink-50 underline decoration-2 underline-offset-[10px]' : 'text-ink-300 hover:text-ink-50'
  }`

export default function Layout() {
  const { pathname } = useLocation()
  const isApp = pathname.startsWith('/plan')

  return (
    <div className={isApp ? 'flex h-dvh flex-col' : 'flex min-h-dvh flex-col'}>
      <a
        href="#main"
        className="sr-only focus:not-sr-only focus:fixed focus:left-3 focus:top-3 focus:z-50 focus:rounded-md focus:bg-sign focus:px-3 focus:py-2 focus:text-ink-950"
      >
        Skip to content
      </a>
      <header className="z-20 border-b border-ink-700/70 bg-ink-950/90 backdrop-blur">
        <div className={`flex h-14 items-center justify-between px-4 sm:px-6 ${isApp ? '' : 'mx-auto max-w-7xl'}`}>
          <Logo />
          <nav aria-label="Main" className="flex items-center gap-1">
            <NavLink to="/" end className={(s) => `${navClass(s)} hidden sm:block`}>
              Home
            </NavLink>
            <NavLink to="/methodology" className={(s) => `${navClass(s)} hidden sm:block`}>
              How risk works
            </NavLink>
            <Link to="/plan" className="btn-sign ml-1 whitespace-nowrap px-3.5 py-1.5 text-sm sm:ml-2 sm:px-4">
              Plan a trip
            </Link>
            <ThemeToggle />
            <UserMenu />
          </nav>
        </div>
      </header>

      <main id="main" className={isApp ? 'min-h-0 flex-1' : 'flex-1'}>
        <Outlet />
      </main>

      {!isApp && (
        <footer className="border-t border-ink-700/70 bg-ink-900/40">
          <div className="mx-auto grid max-w-7xl gap-8 px-4 py-10 text-sm text-ink-300 sm:px-6 md:grid-cols-[1.2fr_1fr_1fr]">
            <div>
              <div className="flex items-center gap-2.5">
                <LogoMark size={26} />
                <span className="font-display text-lg font-extrabold text-ink-50">SafeHaul</span>
              </div>
              <p className="mt-3 max-w-xs leading-relaxed">Weather-aware route planning for heavy trucks.</p>
            </div>
            <nav aria-label="Footer" className="flex flex-col gap-2">
              <Link to="/plan" className="w-fit hover:text-ink-50">
                Plan a trip
              </Link>
              <Link to="/methodology" className="w-fit hover:text-ink-50">
                How risk is rated
              </Link>
              <a href="https://github.com/AKHILASH-SK/SafeHaul" className="w-fit hover:text-ink-50" rel="noreferrer" target="_blank">
                Source code on GitHub
              </a>
            </nav>
            <p className="leading-relaxed text-ink-400">
              Routes by Mapbox, forecasts by Open-Meteo. SafeHaul supports your decision; always follow official road
              closures and your dispatcher.
            </p>
          </div>
        </footer>
      )}
    </div>
  )
}
