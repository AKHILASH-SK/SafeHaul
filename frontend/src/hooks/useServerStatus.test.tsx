import { act, renderHook } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { GIVE_UP_AFTER_MS, useServerStatus, WAKING_AFTER_MS } from './useServerStatus'

const ping = vi.hoisted(() => vi.fn())
vi.mock('../lib/api', () => ({ pingHealth: ping }))

const advance = (ms: number) => act(() => vi.advanceTimersByTimeAsync(ms))

beforeEach(() => {
  vi.useFakeTimers()
  ping.mockReset()
})
afterEach(() => vi.useRealTimers())

describe('useServerStatus', () => {
  it('goes straight to ready when the server answers quickly', async () => {
    ping.mockResolvedValue(undefined)
    const { result } = renderHook(() => useServerStatus())
    await advance(10)
    expect(result.current.status).toBe('ready')
  })

  it('shows "waking" if the server is slow, then ready once it answers', async () => {
    let wake: () => void = () => {}
    ping.mockImplementation(() => new Promise<void>((resolve) => (wake = resolve)))
    const { result } = renderHook(() => useServerStatus())

    expect(result.current.status).toBe('checking')
    await advance(WAKING_AFTER_MS + 100)
    expect(result.current.status).toBe('waking')

    wake()
    await advance(10)
    expect(result.current.status).toBe('ready')
  })

  it('keeps retrying while the server is unreachable, and recovers when it returns', async () => {
    ping.mockRejectedValue(new Error('refused'))
    const { result } = renderHook(() => useServerStatus())
    await advance(10_000)
    expect(result.current.status).toBe('waking')
    expect(ping.mock.calls.length).toBeGreaterThan(2)

    ping.mockResolvedValue(undefined)
    await advance(3500)
    expect(result.current.status).toBe('ready')
  })

  it('gives up after about a minute and a half, and retry() starts over', async () => {
    ping.mockRejectedValue(new Error('refused'))
    const { result } = renderHook(() => useServerStatus())
    await advance(GIVE_UP_AFTER_MS + 5000)
    expect(result.current.status).toBe('down')

    ping.mockResolvedValue(undefined)
    act(() => result.current.retry())
    expect(result.current.status).toBe('checking')
    await advance(10)
    expect(result.current.status).toBe('ready')
  })

  it('stops pinging after unmount', async () => {
    ping.mockRejectedValue(new Error('refused'))
    const { unmount } = renderHook(() => useServerStatus())
    await advance(100)
    unmount()
    const calls = ping.mock.calls.length
    await advance(20_000)
    expect(ping.mock.calls.length).toBe(calls)
  })
})
