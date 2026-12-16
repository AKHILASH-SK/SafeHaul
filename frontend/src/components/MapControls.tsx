import { useEffect, useRef, useState } from 'react'
import { isBaseStyle, MAP_STYLES, type StyleId } from '../lib/mapStyles'

interface Props {
  styleId: StyleId
  onStyle: (id: StyleId) => void
  terrain: boolean
  onTerrain: (on: boolean) => void
  radar: boolean
  onRadar: (on: boolean) => void
  globe: boolean
  onGlobe: (on: boolean) => void
  fullscreen: boolean
  onFullscreen: () => void
  /** Offer "Drive the route" only once there is a route to drive. */
  canDrive: boolean
  driving: boolean
  onDrive: () => void
}

const btn =
  'flex h-10 items-center gap-2 rounded-xl border border-ink-600 bg-ink-900/95 px-3.5 text-sm font-semibold text-ink-50 shadow-lg shadow-black/40 backdrop-blur transition-colors hover:border-ink-400 aria-pressed:border-sign aria-expanded:border-sign'

function Toggle({ label, hint, checked, onChange }: { label: string; hint: string; checked: boolean; onChange: (on: boolean) => void }) {
  return (
    <label className="flex cursor-pointer items-center justify-between gap-4 rounded-lg px-2 py-2 hover:bg-ink-800">
      <span>
        <span className="block text-sm font-medium text-ink-50">{label}</span>
        <span className="block text-xs text-ink-400">{hint}</span>
      </span>
      <input type="checkbox" role="switch" checked={checked} onChange={(e) => onChange(e.target.checked)} className="peer sr-only" />
      <span
        aria-hidden="true"
        className="relative h-5 w-9 shrink-0 rounded-full bg-ink-600 transition-colors after:absolute after:left-0.5 after:top-0.5 after:h-4 after:w-4 after:rounded-full after:bg-ink-200 after:transition-transform peer-checked:bg-sign peer-checked:after:translate-x-4 peer-checked:after:bg-ink-950 peer-focus-visible:outline-2 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-brand-400"
      />
    </label>
  )
}

/** Buttons floating over the map: layers menu, drive the route, full screen. */
export default function MapControls(p: Props) {
  const [open, setOpen] = useState(false)
  const box = useRef<HTMLDivElement>(null)

  useEffect(() => {
    if (!open) return
    const close = (e: MouseEvent) => !box.current?.contains(e.target as Node) && setOpen(false)
    const esc = (e: KeyboardEvent) => e.key === 'Escape' && setOpen(false)
    document.addEventListener('mousedown', close)
    document.addEventListener('keydown', esc)
    return () => {
      document.removeEventListener('mousedown', close)
      document.removeEventListener('keydown', esc)
    }
  }, [open])

  return (
    <div className="pointer-events-none absolute left-3 top-3 z-10 flex flex-wrap items-start gap-2">
      <div ref={box} className="pointer-events-auto relative">
        <button type="button" className={btn} aria-expanded={open} aria-haspopup="dialog" onClick={() => setOpen((o) => !o)}>
          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinejoin="round" aria-hidden="true">
            <path d="m12 3 9 5-9 5-9-5 9-5Z" />
            <path d="m3 13 9 5 9-5" />
          </svg>
          Map layers
        </button>
        {open && (
          <div role="dialog" aria-label="Map layers" className="absolute left-0 mt-2 w-72 rounded-2xl border border-ink-600 bg-ink-850 p-3 shadow-2xl shadow-black/60">
            <p className="px-2 pb-2 text-sm font-semibold text-ink-200" id="map-style-label">Map style</p>
            <div role="radiogroup" aria-labelledby="map-style-label" className="grid grid-cols-4 gap-2 px-1">
              {MAP_STYLES.filter((s) => !isBaseStyle(s.id) || s.id === p.styleId).map((s) => {
                const on = s.id === p.styleId
                return (
                  <button
                    key={s.id}
                    type="button"
                    role="radio"
                    aria-checked={on}
                    onClick={() => p.onStyle(s.id)}
                    className="group flex flex-col items-center gap-1.5 rounded-lg p-1 text-xs font-medium text-ink-200 hover:text-ink-50"
                  >
                    <span
                      className={`block h-12 w-full rounded-lg border-2 transition-colors ${on ? 'border-sign' : 'border-ink-600 group-hover:border-ink-400'}`}
                      style={{ background: s.swatch }}
                    />
                    <span className={on ? 'text-ink-50' : ''}>{s.label}</span>
                  </button>
                )
              })}
            </div>
            <div className="mt-3 border-t border-ink-700 pt-2">
              <Toggle label="3D terrain" hint="Hills and mountains, tilted view" checked={p.terrain} onChange={p.onTerrain} />
              <Toggle label="Globe view" hint="See the whole earth, then zoom in" checked={p.globe} onChange={p.onGlobe} />
              <Toggle label="Live radar" hint="Where it is raining now, worldwide" checked={p.radar} onChange={p.onRadar} />
            </div>
          </div>
        )}
      </div>

      {p.canDrive && (
        <button type="button" className={`${btn} pointer-events-auto`} aria-pressed={p.driving} onClick={p.onDrive}>
          <svg width="16" height="16" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
            <path d="M12 2.5 19.5 20 12 16.2 4.5 20Z" />
          </svg>
          Drive the route
        </button>
      )}

      <button type="button" className={`${btn} pointer-events-auto px-3`} aria-pressed={p.fullscreen} onClick={p.onFullscreen} aria-label={p.fullscreen ? 'Exit full screen' : 'Full screen map'}>
        <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          {p.fullscreen ? <path d="M9 4v5H4M15 4v5h5M9 20v-5H4M15 20v-5h5" /> : <path d="M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5" />}
        </svg>
      </button>
    </div>
  )
}
