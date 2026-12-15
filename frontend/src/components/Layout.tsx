import { Link, NavLink, Outlet, useLocation } from 'react-router-dom'

function Logo() {
  return (
    <Link to="/" className="flex items-center gap-2.5 rounded-md" aria-label="SafeHaul home">
      <svg width="28" height="28" viewBox="0 0 32 32" aria-hidden="true">
        <rect width="32" height="32" rx="8" fill="#0f1829" stroke="#2a3b5a" />
        <path d="M6 23c5-1 5-8 10-8s5-7 10-8" fill="none" stroke="#4cc3ff" strokeWidth="2.6" strokeLinecap="round" />
        <circle cx="6" cy="23" r="2.6" fill="#2ecc9a" />
        <circle cx="26" cy="7" r="2.6" fill="#f59e42" />
      </svg>
      <span className="text-lg font-semibold tracking-tight">
        Safe<span className="text-brand-400">Haul</span>
      </span>
    </Link>
  )
}

const navClass = ({ isActive }: { isActive: boolean }) =>
  `whitespace-nowrap rounded-md px-3 py-1.5 text-sm transition-colors ${
    isActive ? 'bg-ink-800 text-white' : 'text-ink-300 hover:text-white'
  }`

export default function Layout() {
  const { pathname } = useLocation()
  const isApp = pathname.startsWith('/plan')

  return (
    <div className={isApp ? 'flex h-dvh flex-col' : 'flex min-h-dvh flex-col'}>
      <a
        href="#main"
        className="sr-only focus:not-sr-only focus:fixed focus:left-3 focus:top-3 focus:z-50 focus:rounded-md focus:bg-brand-500 focus:px-3 focus:py-2 focus:text-ink-950"
      >
        Skip to content
      </a>
      <header className="z-20 border-b border-ink-700/70 bg-ink-950/85 backdrop-blur">
        <div className="mx-auto flex h-14 max-w-7xl items-center justify-between px-4 sm:px-6">
          <Logo />
          <nav aria-label="Main" className="flex items-center gap-1">
            <NavLink to="/" end className={(s) => `${navClass(s)} hidden sm:block`}>
              Home
            </NavLink>
            <NavLink to="/methodology" className={navClass}>
              How risk works
            </NavLink>
            <Link
              to="/plan"
              className="ml-1 whitespace-nowrap rounded-md bg-brand-500 px-3.5 py-1.5 text-sm font-semibold text-ink-950 transition-colors hover:bg-brand-400"
            >
              Plan a trip
            </Link>
          </nav>
        </div>
      </header>

      <main id="main" className={isApp ? 'min-h-0 flex-1' : 'flex-1'}>
        <Outlet />
      </main>

      {!isApp && (
        <footer className="border-t border-ink-700/70">
          <div className="mx-auto flex max-w-7xl flex-col gap-2 px-4 py-8 text-sm text-ink-400 sm:flex-row sm:items-center sm:justify-between sm:px-6">
            <p>SafeHaul — weather-aware truck routing.</p>
            <p>
              Routing by Mapbox · Forecasts by Open-Meteo. Decision support only; always follow official road
              closures and your dispatcher.
            </p>
          </div>
        </footer>
      )}
    </div>
  )
}
