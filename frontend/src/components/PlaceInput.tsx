import { useEffect, useId, useRef, useState } from 'react'
import { hasGeocodingToken, searchPlaces, type Suggestion } from '../lib/geocode'
import type { Place } from '../lib/types'

interface Props {
  label: string
  value: Place | null
  onChange: (place: Place | null) => void
  placeholder?: string
  error?: string
}

/** Accessible place-search combobox (ARIA 1.2 list-box pattern). */
export default function PlaceInput({ label, value, onChange, placeholder, error }: Props) {
  const uid = useId()
  const listId = `${uid}-list`
  const [text, setText] = useState(value?.label ?? '')
  const [items, setItems] = useState<Suggestion[]>([])
  const [open, setOpen] = useState(false)
  const [active, setActive] = useState(-1)
  const [failed, setFailed] = useState(false)
  const [searching, setSearching] = useState(false)
  const boxRef = useRef<HTMLDivElement>(null)

  // Keep the text in step when the parent sets the place (presets, swap button).
  // Only when a place is set: typing clears the place and must not erase the text.
  const [seenValue, setSeenValue] = useState(value)
  if (value !== seenValue) {
    setSeenValue(value)
    if (value) setText(value.label)
  }

  const query = text.trim()
  const searchable = open && query.length >= 2 && !(value && value.label === text)

  // Debounced search; stale requests are cancelled.
  useEffect(() => {
    if (!searchable) return
    const q = query
    const controller = new AbortController()
    const timer = setTimeout(async () => {
      setSearching(true)
      try {
        const found = await searchPlaces(q, controller.signal)
        setItems(found)
        setFailed(false)
        setActive(found.length ? 0 : -1)
      } catch (err) {
        if (!(err instanceof DOMException && err.name === 'AbortError')) {
          setFailed(true)
          setItems([])
        }
      } finally {
        if (!controller.signal.aborted) setSearching(false)
      }
    }, 250)
    return () => {
      clearTimeout(timer)
      controller.abort()
    }
  }, [searchable, query])

  useEffect(() => {
    const close = (e: MouseEvent) => {
      if (!boxRef.current?.contains(e.target as Node)) setOpen(false)
    }
    document.addEventListener('mousedown', close)
    return () => document.removeEventListener('mousedown', close)
  }, [])

  function choose(s: Suggestion) {
    onChange({ lat: s.lat, lon: s.lon, label: s.label })
    setText(s.label)
    setOpen(false)
  }

  function onKeyDown(e: React.KeyboardEvent) {
    if (e.key === 'ArrowDown') {
      e.preventDefault()
      setOpen(true)
      setActive((a) => Math.min(a + 1, items.length - 1))
    } else if (e.key === 'ArrowUp') {
      e.preventDefault()
      setActive((a) => Math.max(a - 1, 0))
    } else if (e.key === 'Enter' && open && active >= 0 && items[active]) {
      e.preventDefault()
      choose(items[active])
    } else if (e.key === 'Escape') {
      setOpen(false)
    }
  }

  const showList = searchable && items.length > 0
  const missingToken = !hasGeocodingToken()

  return (
    <div ref={boxRef} className="relative">
      <label htmlFor={`${uid}-input`} className="mb-1.5 block text-xs font-medium uppercase tracking-wide text-ink-300">
        {label}
      </label>
      <input
        id={`${uid}-input`}
        type="text"
        role="combobox"
        aria-expanded={showList}
        aria-controls={listId}
        aria-autocomplete="list"
        aria-activedescendant={showList && active >= 0 ? `${uid}-opt-${active}` : undefined}
        aria-invalid={error ? true : undefined}
        aria-describedby={error ? `${uid}-err` : undefined}
        autoComplete="off"
        value={text}
        placeholder={placeholder}
        onChange={(e) => {
          setText(e.target.value)
          setOpen(true)
          if (value) onChange(null) // typing invalidates the previous choice
        }}
        onFocus={() => setOpen(true)}
        onKeyDown={onKeyDown}
        className={`w-full rounded-lg border bg-ink-900 px-3 py-2.5 text-sm text-white placeholder:text-ink-400 ${
          error ? 'border-risk-severe' : 'border-ink-600 hover:border-ink-400'
        }`}
      />
      {error && (
        <p id={`${uid}-err`} className="mt-1 text-xs text-risk-severe">
          {error}
        </p>
      )}
      {missingToken && <p className="mt-1 text-xs text-risk-high">Place search needs a Mapbox token (VITE_MAPBOX_TOKEN).</p>}
      {failed && searchable && <p className="mt-1 text-xs text-risk-high">Place search is unavailable right now.</p>}

      {showList && (
        <ul
          id={listId}
          role="listbox"
          aria-label={`${label} suggestions`}
          className="absolute z-30 mt-1 max-h-64 w-full overflow-auto rounded-lg border border-ink-600 bg-ink-850 py-1 shadow-xl shadow-black/50"
        >
          {items.map((s, i) => (
            <li
              key={s.id}
              id={`${uid}-opt-${i}`}
              role="option"
              aria-selected={i === active}
              onMouseDown={(e) => {
                e.preventDefault()
                choose(s)
              }}
              onMouseEnter={() => setActive(i)}
              className={`cursor-pointer px-3 py-2 text-sm ${i === active ? 'bg-ink-700' : ''}`}
            >
              <span className="font-medium text-white">{s.name}</span>
              <span className="ml-1.5 text-ink-300">{s.detail}</span>
            </li>
          ))}
        </ul>
      )}
      {searching && searchable && !showList && <p className="mt-1 text-xs text-ink-400">Searching…</p>}
    </div>
  )
}
