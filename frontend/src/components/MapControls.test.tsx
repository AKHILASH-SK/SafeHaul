import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'
import MapControls from './MapControls'

function setup(over: Partial<Parameters<typeof MapControls>[0]> = {}) {
  const props = {
    styleId: 'dark' as const,
    onStyle: vi.fn(),
    terrain: false,
    onTerrain: vi.fn(),
    radar: false,
    onRadar: vi.fn(),
    globe: false,
    onGlobe: vi.fn(),
    fullscreen: false,
    onFullscreen: vi.fn(),
    canDrive: true,
    driving: false,
    onDrive: vi.fn(),
    ...over,
  }
  render(<MapControls {...props} />)
  return props
}

describe('MapControls', () => {
  it('opens the layers menu and picks a map style', async () => {
    const p = setup()
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
    await userEvent.click(screen.getByRole('button', { name: 'Map layers' }))
    expect(screen.getByRole('radio', { name: 'Dark' })).toBeChecked()
    await userEvent.click(screen.getByRole('radio', { name: 'Satellite' }))
    expect(p.onStyle).toHaveBeenCalledWith('satellite')
  })

  it('switches 3D terrain and live radar', async () => {
    const p = setup()
    await userEvent.click(screen.getByRole('button', { name: 'Map layers' }))
    await userEvent.click(screen.getByRole('switch', { name: /3D terrain/ }))
    await userEvent.click(screen.getByRole('switch', { name: /Live radar/ }))
    expect(p.onTerrain).toHaveBeenCalledWith(true)
    expect(p.onRadar).toHaveBeenCalledWith(true)
  })

  it('switches the globe view', async () => {
    const p = setup()
    await userEvent.click(screen.getByRole('button', { name: 'Map layers' }))
    await userEvent.click(screen.getByRole('switch', { name: /Globe view/ }))
    expect(p.onGlobe).toHaveBeenCalledWith(true)
  })

  it('closes the menu with Escape', async () => {
    setup()
    await userEvent.click(screen.getByRole('button', { name: 'Map layers' }))
    await userEvent.keyboard('{Escape}')
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
  })

  it('offers "Drive the route" only when there is a route to drive', async () => {
    const p = setup({ canDrive: false })
    expect(screen.queryByRole('button', { name: 'Drive the route' })).not.toBeInTheDocument()
    expect(p.onDrive).not.toHaveBeenCalled()
  })

  it('starts the drive and goes full screen', async () => {
    const p = setup()
    await userEvent.click(screen.getByRole('button', { name: 'Drive the route' }))
    await userEvent.click(screen.getByRole('button', { name: 'Full screen map' }))
    expect(p.onDrive).toHaveBeenCalled()
    expect(p.onFullscreen).toHaveBeenCalled()
  })
})
