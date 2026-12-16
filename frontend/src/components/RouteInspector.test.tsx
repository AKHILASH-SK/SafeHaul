import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'
import { UnitsProvider } from '../units/UnitsProvider'
import type { Checkpoint, RouteResult } from '../lib/types'
import RouteInspector from './RouteInspector'

const NAMES = ['Low', 'Moderate', 'High', 'Severe', 'No Travel']

function cp(index: number, segment_miles: number, level: number, wind: number, rain = 0, snow = 0): Checkpoint {
  const windLevel = wind >= 35 ? 2 : wind >= 25 ? 1 : 0
  return {
    index,
    mile: index * 50,
    lat: 40,
    lon: -100,
    eta: `2026-01-01T${String(10 + index).padStart(2, '0')}:00:00Z`,
    segment_miles,
    weather: { wind_mph: wind, rain_in_hr: rain, snow_in_hr: snow },
    risk: {
      level: level as never,
      label: NAMES[level],
      wind: NAMES[windLevel],
      rain: rain >= 0.25 ? 'High' : 'Low',
      snow: 'Low',
      reasons: [],
    },
  }
}

function route(id: string, over: Partial<RouteResult> = {}, cps?: Checkpoint[]): RouteResult {
  const checkpoints = cps ?? [cp(0, 25, 0, 10), cp(1, 50, 0, 12), cp(2, 25, 0, 11)]
  return {
    id,
    label: `Route ${id}`,
    rank: 1,
    recommended: id === 'A',
    blocked: false,
    distance_mi: 100,
    duration_s: 7200,
    arrival: '2026-01-01T12:00:00Z',
    geometry: [],
    summary: { worst: { level: 0 as never, label: 'Low' }, severe_miles: 0, high_miles: 0, no_travel_miles: 0, avg_risk: 0 },
    checkpoints,
    ...over,
  }
}

const CALM = route('A')
const STORMY = route(
  'B',
  {
    rank: 2,
    recommended: false,
    summary: { worst: { level: 2 as never, label: 'High' }, severe_miles: 0, high_miles: 50, no_travel_miles: 0, avg_risk: 0.9 },
    duration_s: 9000,
  },
  [cp(0, 25, 0, 10), cp(1, 25, 2, 38, 0.3), cp(2, 25, 2, 41), cp(3, 25, 0, 9)],
)

function setup(selected: RouteResult = STORMY, onFocus = vi.fn(), onSelect = vi.fn()) {
  localStorage.setItem('safehaul.units', 'imperial')
  render(
    <UnitsProvider>
      <RouteInspector routes={[CALM, STORMY]} route={selected} departure="2026-01-01T10:00:00Z" onSelect={onSelect} onFocus={onFocus} />
    </UnitsProvider>,
  )
  return { onFocus, onSelect }
}

describe('RouteInspector overview', () => {
  it('says plainly when the road is calm', () => {
    setup(CALM)
    expect(screen.getByText('Low risk the whole way')).toBeInTheDocument()
    expect(screen.getByText(/Nothing above Moderate/)).toBeInTheDocument()
  })

  it('names the trouble spot with where, when and why, and shows it on the map', async () => {
    const { onFocus } = setup(STORMY)
    expect(screen.getByText('High risk on 50 mi')).toBeInTheDocument()
    const spots = screen.getByRole('heading', { name: 'Trouble spots' }).closest('section')!
    expect(within(spots).getByText(/Mile 25 to 75/)).toBeInTheDocument()
    expect(within(spots).getByText(/Wind 38 mph: High/)).toBeInTheDocument()
    await userEvent.click(within(spots).getByRole('button', { name: 'Show on map' }))
    expect(onFocus).toHaveBeenCalledWith(1) // the worst stop in the stretch: strong wind and rain together
  })

  it('lists every risk level with its miles', () => {
    setup(STORMY)
    const levels = screen.getByRole('heading', { name: 'Risk along the route' }).closest('section')!
    for (const name of NAMES) expect(within(levels).getByText(name)).toBeInTheDocument()
    expect(within(levels).getAllByText('50 mi').length).toBe(2) // 50 mi Low and 50 mi High
  })
})

describe('RouteInspector tabs', () => {
  it('moves between tabs with the arrow keys', async () => {
    setup(STORMY)
    expect(screen.getByRole('tab', { name: 'Overview' })).toHaveAttribute('aria-selected', 'true')
    screen.getByRole('tab', { name: 'Overview' }).focus()
    await userEvent.keyboard('{ArrowRight}')
    expect(screen.getByRole('tab', { name: 'Weather' })).toHaveAttribute('aria-selected', 'true')
    await userEvent.keyboard('{End}')
    expect(screen.getByRole('tab', { name: 'Stops' })).toHaveAttribute('aria-selected', 'true')
  })

  it('shows the strongest wind and the charts on the weather tab', async () => {
    setup(STORMY)
    await userEvent.click(screen.getByRole('tab', { name: 'Weather' }))
    expect(screen.getByText('Strongest wind')).toBeInTheDocument()
    expect(screen.getByText('Strongest wind').parentElement).toHaveTextContent('41 mph')
    expect(screen.getByText('No snow expected along this route.')).toBeInTheDocument()
  })

  it('focuses a stop from a chart bar', async () => {
    const { onFocus } = setup(STORMY)
    await userEvent.click(screen.getByRole('tab', { name: 'Weather' }))
    await userEvent.click(screen.getByRole('button', { name: /^Wind 41 mph at mile 100/ }))
    expect(onFocus).toHaveBeenCalledWith(2)
  })

  it('compares the routes and marks the best value in each row', async () => {
    const { onSelect } = setup(STORMY)
    await userEvent.click(screen.getByRole('tab', { name: 'Compare' }))
    const row = screen.getByRole('row', { name: /Drive time/ })
    expect(within(row).getByText('2 h')).toBeInTheDocument()
    expect(within(row).getAllByText('(best in this row)')).toHaveLength(1) // only route A's 2 h beats 2 h 30 min
    await userEvent.click(screen.getByRole('button', { name: /Route A/ }))
    expect(onSelect).toHaveBeenCalledWith('A')
  })

  it('lists the stops with the reason a risky one is risky', async () => {
    setup(STORMY)
    await userEvent.click(screen.getByRole('tab', { name: 'Stops' }))
    expect(screen.getByText('Every weather stop')).toBeInTheDocument()
    expect(screen.getAllByText(/Wind 38 mph: High · Rain 0.30 in\/hr: High/).length).toBe(1)
  })
})

describe('units', () => {
  it('switches every figure to kilometres', async () => {
    setup(STORMY)
    await userEvent.click(screen.getByRole('radio', { name: 'km' }))
    expect(screen.getByText('High risk on 80 km')).toBeInTheDocument()
    expect(screen.getByText(/Km 40 to 121/)).toBeInTheDocument()
    expect(screen.getByText(/Wind 61 km\/h: High/)).toBeInTheDocument()
  })
})
