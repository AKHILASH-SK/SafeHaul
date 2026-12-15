import { lazy, Suspense, useEffect } from 'react'
import { BrowserRouter, Route, Routes, useLocation } from 'react-router-dom'
import Layout from './components/Layout'
import Home from './pages/Home'
import Methodology from './pages/Methodology'

// The planner pulls in the map library, so it loads only when someone opens /plan.
const Planner = lazy(() => import('./pages/Planner'))

function PageLoading() {
  return (
    <div className="flex h-full min-h-64 items-center justify-center text-ink-300" role="status">
      Loading…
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
      <h1 className="text-3xl font-bold text-white">Page not found</h1>
      <p className="mt-3 text-ink-300">That page doesn't exist. Head back to the start.</p>
    </div>
  )
}

export default function App() {
  return (
    <BrowserRouter>
      <ScrollToTop />
      <Routes>
        <Route element={<Layout />}>
          <Route index element={<Home />} />
          <Route
            path="plan"
            element={
              <Suspense fallback={<PageLoading />}>
                <Planner />
              </Suspense>
            }
          />
          <Route path="methodology" element={<Methodology />} />
          <Route path="*" element={<NotFound />} />
        </Route>
      </Routes>
    </BrowserRouter>
  )
}
