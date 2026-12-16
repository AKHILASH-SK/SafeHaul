import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'
import DrivePanel from './DrivePanel'
import type { RouteResult } from '../lib/types'

const cp = (index: number, segment_miles: number, level: number, wind: number) => ({
  index,
  segment_miles,
  weather: { wind_mph: wind, rain_in_hr: 0.1, snow_in_hr: 0 },
  risk: { level, label: 'x', wind: '', rain: '', snow: '', reasons: [] },
})

const ROUTE = {
  id: 'B',
  label: 'Route B',
  distance_mi: 100,
  duration_s: 7200,
  checkpoints: [cp(0, 50, 0, 12), cp(1, 50, 3, 41)],
} as unknown as RouteResult

function setup(fraction: number, over: Partial<Parameters<typeof DrivePanel>[0]> = {}) {
  const props = {
    route: ROUTE,
    departure: '2026-01-01T10:00:00Z',
    fraction,
    onFraction: vi.fn(),
    playing: false,
    onPlaying: vi.fn(),
    speed: 2 as const,
    onSpeed: vi.fn(),
    follow: true,
    onFollow: vi.fn(),
    onClose: vi.fn(),
    ...over,
  }
  render(<DrivePanel {...props} />)
  return props
}

describe('DrivePanel', () => {
  it('shows the mile, risk and weather at the truck position', () => {
    setup(0.75)
    expect(screen.getByText(/Mile 75/)).toBeInTheDocument()
    expect(screen.getByText('Wind 41 mph')).toBeInTheDocument()
    expect(screen.getByText('Severe')).toBeInTheDocument()
  })

  it('shows the lower risk early in the trip', () => {
    setup(0.1)
    expect(screen.getByText('Wind 12 mph')).toBeInTheDocument()
    expect(screen.getByText('Low')).toBeInTheDocument()
  })

  it('plays, changes speed, stops following and closes', async () => {
    const p = setup(0.2)
    await userEvent.click(screen.getByRole('button', { name: 'Start the drive' }))
    await userEvent.click(screen.getByRole('button', { name: '4×' }))
    await userEvent.click(screen.getByRole('checkbox', { name: 'Follow the truck' }))
    await userEvent.click(screen.getByRole('button', { name: 'Close' }))
    expect(p.onPlaying).toHaveBeenCalledWith(true)
    expect(p.onSpeed).toHaveBeenCalledWith(4)
    expect(p.onFollow).toHaveBeenCalledWith(false)
    expect(p.onClose).toHaveBeenCalled()
  })

  it('starts again from the beginning when played at the end', async () => {
    const p = setup(1)
    await userEvent.click(screen.getByRole('button', { name: 'Start the drive' }))
    expect(p.onFraction).toHaveBeenCalledWith(0)
  })
})
