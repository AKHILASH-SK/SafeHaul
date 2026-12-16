import { lazy, Suspense, useEffect } from 'react'
import { BrowserRouter, Link, Route, Routes, useLocation } from 'react-router-dom'
import { AuthProvider } from './auth/AuthProvider'
import { ProfileProvider } from './auth/ProfileProvider'
import { UnitsProvider } from './units/UnitsProvider'
import { ThemeProvider } from './theme/ThemeProvider'
import RequireAccess from './components/RequireAccess'
import Layout from './components/Layout'
import Home from './pages/Home'
import Methodology from './pages/Methodology'
import SignIn from './pages/SignIn'
import Trips from './pages/Trips'

// The planner pulls in the map library, so it loads only when someone opens /plan.
const Planner = lazy(() => import('./pages/Planner'))

function PageLoading() {
  return (
    <div className="flex h-full min-h-64 items-center justify-center gap-3 text-ink-300" role="status">
      <span className="inline-block h-4 w-4 animate-spin rounded-full border-2 border-current border-t-transparent" aria-hidden="true" />
      Loading the planner
    </div>
  )
}

function ScrollToTop() {
  const { pathname } = useLocation()
  useEffect(() => {
    window.scrollTo(0, 0)
  }, [pathname])
  return null
}

function NotFound() {
  return (
    <div className="mx-auto max-w-xl px-4 py-24 text-center">
      <h1 className="text-4xl font-extrabold text-ink-50">This road does not lead anywhere</h1>
      <p className="mt-3 text-ink-300">The page you asked for does not exist. Start from the home page or plan a trip.</p>
      <div className="mt-8 flex justify-center gap-3">
        <Link to="/plan" className="btn-sign px-6 py-3">
          Plan a trip
        </Link>
        <Link to="/" className="btn-ghost px-6 py-3">
          Go home
        </Link>
      </div>
    </div>
  )
}

export default function App() {
  return (
    <BrowserRouter>
      <ScrollToTop />
      <AuthProvider>
      <ProfileProvider>
      <ThemeProvider>
      <UnitsProvider>
      <Routes>
        <Route element={<Layout />}>
          <Route index element={<Home />} />
          <Route
            path="plan"
            element={
              <RequireAccess>
                <Suspense fallback={<PageLoading />}>
                  <Planner />
                </Suspense>
              </RequireAccess>
            }
          />
          <Route path="methodology" element={<Methodology />} />
          <Route path="signin" element={<SignIn />} />
          <Route
            path="trips"
            element={
              <RequireAccess>
                <Trips />
              </RequireAccess>
            }
          />
          <Route path="*" element={<NotFound />} />
        </Route>
      </Routes>
      </UnitsProvider>
      </ThemeProvider>
      </ProfileProvider>
      </AuthProvider>
    </BrowserRouter>
  )
}
