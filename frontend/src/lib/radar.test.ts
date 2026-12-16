import { afterEach, describe, expect, it, vi } from 'vitest'
import { fetchRadar } from './radar'

afterEach(() => vi.unstubAllGlobals())

function stub(body: unknown, ok = true) {
  vi.stubGlobal('fetch', vi.fn().mockResolvedValue({ ok, status: ok ? 200 : 503, json: async () => body }))
}

describe('fetchRadar', () => {
  it('builds the tile URL from the newest past frame', async () => {
    stub({ host: 'https://tiles.example', radar: { past: [{ time: 100, path: '/v2/radar/old' }, { time: 200, path: '/v2/radar/new' }] } })
    const f = await fetchRadar()
    expect(f.tiles).toBe('https://tiles.example/v2/radar/new/256/{z}/{x}/{y}/2/1_1.png')
    expect(f.time.getTime()).toBe(200_000)
  })

  it('fails on a service error', async () => {
    stub({}, false)
    await expect(fetchRadar()).rejects.toThrow('radar index failed')
  })

  it('fails when there is no usable frame', async () => {
    stub({ host: 'https://tiles.example', radar: { past: [] } })
    await expect(fetchRadar()).rejects.toThrow('unexpected shape')
  })
})
