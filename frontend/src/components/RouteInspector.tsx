import { useId, useRef, useState, type KeyboardEvent } from 'react'
import type { RouteResult } from '../lib/types'
import { useUnits } from '../units/useUnits'
import CheckpointTable from './CheckpointTable'
import CompareTab from './inspector/CompareTab'
import OverviewTab from './inspector/OverviewTab'
import WeatherTab from './inspector/WeatherTab'
import { RiskIcon } from './RiskBadge'
import UnitsToggle from './UnitsToggle'

interface Props {
  routes: RouteResult[]
  route: RouteResult
  departure: string
  onSelect: (id: string) => void
  onFocus: (index: number) => void
}

const TABS = [
  { id: 'overview', label: 'Overview' },
  { id: 'weather', label: 'Weather' },
  { id: 'compare', label: 'Compare' },
  { id: 'stops', label: 'Stops' },
] as const

type TabId = (typeof TABS)[number]['id']

/** The selected route, examined: summary, trouble spots, weather charts, comparison and every stop. */
export default function RouteInspector({ routes, route, departure, onSelect, onFocus }: Props) {
  const { units } = useUnits()
  const [tab, setTab] = useState<TabId>('overview')
  const base = useId()
  const list = useRef<HTMLDivElement>(null)

  function onKey(e: KeyboardEvent) {
    const i = TABS.findIndex((t) => t.id === tab)
    const next = e.key === 'ArrowRight' ? (i + 1) % TABS.length : e.key === 'ArrowLeft' ? (i + TABS.length - 1) % TABS.length : e.key === 'Home' ? 0 : e.key === 'End' ? TABS.length - 1 : -1
    if (next < 0) return
    e.preventDefault()
    setTab(TABS[next].id)
    list.current?.querySelectorAll<HTMLElement>('[role=tab]')[next]?.focus()
  }

  return (
    <section aria-label={`${route.label} in detail`} className="rounded-2xl border border-ink-700 bg-ink-900/60">
      <header className="flex items-center justify-between gap-3 border-b border-ink-700 px-4 pt-4 pb-3">
        <div className="flex min-w-0 items-center gap-2.5">
          <span className="route-badge">{route.id}</span>
          <h3 className="truncate font-display text-xl font-bold text-ink-50">{route.label}</h3>
          {route.recommended && (
            <span className="hidden shrink-0 items-center gap-1.5 text-sm font-semibold text-risk-low min-[460px]:flex">
              <RiskIcon level={0} size={13} />
              Recommended
            </span>
          )}
        </div>
        <UnitsToggle />
      </header>

      <div ref={list} role="tablist" aria-label="Route details" onKeyDown={onKey} className="flex gap-1 overflow-x-auto overflow-y-hidden border-b border-ink-700 px-2.5">
        {TABS.map((t) => (
          <button
            key={t.id}
            id={`${base}-tab-${t.id}`}
            type="button"
            role="tab"
            aria-selected={tab === t.id}
            aria-controls={`${base}-panel-${t.id}`}
            tabIndex={tab === t.id ? 0 : -1}
            onClick={() => setTab(t.id)}
            className={`-mb-px whitespace-nowrap border-b-2 px-3 py-2.5 text-sm font-semibold transition-colors ${
              tab === t.id ? 'border-sign text-ink-50' : 'border-transparent text-ink-300 hover:text-ink-50'
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>

      <div id={`${base}-panel-${tab}`} role="tabpanel" aria-labelledby={`${base}-tab-${tab}`} tabIndex={0} className="p-4">
        {tab === 'overview' && <OverviewTab route={route} departure={departure} units={units} onFocus={onFocus} />}
        {tab === 'weather' && <WeatherTab route={route} units={units} onFocus={onFocus} />}
        {tab === 'compare' && <CompareTab routes={routes} selectedId={route.id} units={units} onSelect={onSelect} />}
        {tab === 'stops' && <CheckpointTable route={route} units={units} onFocus={onFocus} />}
      </div>
    </section>
  )
}
