import { Link } from 'react-router-dom'
import { RiskIcon } from '../components/RiskBadge'
import RiskProfile from '../components/RiskProfile'
import { levelHeight, type ProfileSegment } from '../lib/profile'
import { PRESETS } from '../lib/presets'
import { RISK, THRESHOLDS } from '../lib/risk'
import type { RiskLevel } from '../lib/risk'

const seg = (miles: number, level: RiskLevel): ProfileSegment => ({ miles, level })

/** Illustrative only: three routes for one trip, one clearly safer. */
const SAMPLE = [
  { id: 'A', name: 'Fastest', time: '9 h 20 min', miles: 612, note: '70 mi of Severe wind', best: false, segments: [seg(180, 0), seg(60, 1), seg(70, 3), seg(90, 2), seg(212, 0)] },
  { id: 'B', name: 'Via the south', time: '9 h 55 min', miles: 648, note: 'Moderate gusts only', best: true, segments: [seg(250, 0), seg(80, 1), seg(318, 0)] },
  { id: 'C', name: 'Via the north', time: '10 h 40 min', miles: 701, note: '60 mi of High wind', best: false, segments: [seg(200, 0), seg(60, 2), seg(120, 1), seg(321, 0)] },
] as const

function RouteBoard() {
  return (
    <figure className="rise rounded-2xl border border-ink-700 bg-ink-900 p-4 shadow-2xl shadow-black/30 ring-1 ring-ink-50/5 sm:p-5" style={{ ["--i" as string]: 3 }}>
      <figcaption className="flex items-baseline justify-between gap-3 border-b border-ink-700 pb-3">
        <span className="font-display text-lg font-bold text-ink-50">Denver to Omaha</span>
        <span className="text-sm text-ink-400">42,000 lb, example</span>
      </figcaption>

      <ul className="mt-2 divide-y divide-ink-700/70">
        {SAMPLE.map((r, i) => (
          <li key={r.id} className={`py-4 ${r.best ? '-mx-2 rounded-xl bg-ink-850 px-2 outline outline-1 outline-sign/70' : ''}`}>
            <div className="flex items-center gap-3">
              <span className={`route-badge ${r.best ? '' : 'route-badge-muted'}`}>{r.id}</span>
              <span className="font-semibold text-ink-50">{r.name}</span>
              {r.best && <span className="ml-auto flex items-center gap-1.5 text-sm font-semibold text-risk-low"><RiskIcon level={0} size={13} /> Recommended</span>}
              {!r.best && <span className="ml-auto text-sm text-ink-300">{r.time}</span>}
            </div>
            <RiskProfile
              className="mt-3"
              height={40}
              animate
              delay={250 + i * 160}
              segments={[...r.segments]}
              label={`Route ${r.id}: ${r.note}`}
            />
            <div className="mt-2 flex justify-between text-sm text-ink-300">
              <span>{r.note}</span>
              <span>{r.best ? `${r.time}, ` : ''}{r.miles} mi</span>
            </div>
          </li>
        ))}
      </ul>

      <p className="mt-1 border-t border-ink-700 pt-3 text-xs text-ink-400">
        Illustration. Each bar is a stretch of road: taller and warmer means worse weather.
      </p>
    </figure>
  )
}

/** Stops along the route band, in the 1200 x 190 drawing, with the level each one is shown at. */
const BAND_STOPS: { x: number; y: number; level: RiskLevel; tag?: string }[] = [
  { x: 90, y: 140, level: 0 },
  { x: 250, y: 128, level: 0 },
  { x: 410, y: 100, level: 0 },
  { x: 560, y: 104, level: 1, tag: 'Moderate gusts' },
  { x: 710, y: 72, level: 2, tag: 'High wind at 4:40 PM' },
  { x: 860, y: 92, level: 1 },
  { x: 1010, y: 112, level: 0 },
  { x: 1110, y: 66, level: 0 },
]

/** A smooth path through every point (Catmull-Rom turned into cubic curves). */
function smoothPath(pts: { x: number; y: number }[]): string {
  let d = `M${pts[0].x} ${pts[0].y}`
  for (let i = 0; i < pts.length - 1; i++) {
    const p0 = pts[Math.max(i - 1, 0)]
    const p1 = pts[i]
    const p2 = pts[i + 1]
    const p3 = pts[Math.min(i + 2, pts.length - 1)]
    d += ` C${p1.x + (p2.x - p0.x) / 6} ${p1.y + (p2.y - p0.y) / 6} ${p2.x - (p3.x - p1.x) / 6} ${p2.y - (p3.y - p1.y) / 6} ${p2.x} ${p2.y}`
  }
  return d
}

const BAND_PATH = smoothPath(BAND_STOPS)

/** Faint contour lines behind the hero, like a topographic map. */
function Contours() {
  return (
    <svg
      className="pointer-events-none absolute inset-0 h-full w-full [mask-image:linear-gradient(to_bottom,transparent,black_25%,black_75%,transparent)]"
      viewBox="0 0 1200 520"
      preserveAspectRatio="xMidYMid slice"
      aria-hidden="true"
    >
      <g fill="none" stroke="var(--color-ink-500)" strokeOpacity="0.28" strokeWidth="1">
        {[0, 1, 2, 3, 4, 5, 6, 7].map((i) => (
          <path key={i} d={`M-40 ${70 + i * 56} C 220 ${10 + i * 66}, 420 ${170 + i * 36}, 640 ${100 + i * 48} S 1020 ${20 + i * 58}, 1260 ${90 + i * 46}`} />
        ))}
      </g>
    </svg>
  )
}

/** A route that draws itself across the page and lights up its stops one by one. */
function RouteBand() {
  return (
    <div className="relative border-b border-ink-700/60 bg-ink-900/40">
      <svg className="mx-auto block w-full max-w-[1400px]" viewBox="0 0 1200 190" role="img" aria-label="A route being checked stop by stop: Low, Low, Low, Moderate, High, Moderate, Low, Low.">
        <path d={BAND_PATH} pathLength={1} fill="none" stroke="var(--color-ink-50)" strokeOpacity="0.12" strokeWidth="16" strokeLinecap="round" />
        <path className="hero-route" d={BAND_PATH} pathLength={1} fill="none" stroke="var(--color-brand-400)" strokeWidth="3.5" strokeLinecap="round" />
        <path className="hero-lane" d={BAND_PATH} fill="none" stroke="var(--color-lane)" strokeWidth="1.6" strokeDasharray="10 22" strokeOpacity="0.85" />
        {BAND_STOPS.map((s, i) => (
          <g key={i} style={{ ['--i' as string]: i }}>
            {s.level >= 2 && <circle className="hero-ping" cx={s.x} cy={s.y} r="9" style={{ fill: RISK[s.level].color }} />}
            <circle className="hero-stop" cx={s.x} cy={s.y} r="8" style={{ fill: RISK[s.level].color }} stroke="var(--color-ink-950)" strokeWidth="2.5" />
            {s.tag && (
              <text className="hero-stop" x={s.x} y={s.y - 24} textAnchor="middle" fontSize="15" fontWeight="700" style={{ fill: RISK[s.level].color }}>
                {s.tag}
              </text>
            )}
          </g>
        ))}
      </svg>
    </div>
  )
}

const STEPS = [
  {
    title: 'Enter the trip',
    body: 'Where from, where to, when you leave and how much you are hauling. Weight matters: heavy trucks feel wind first.',
  },
  {
    title: 'We read the road ahead',
    body: 'We find three different routes, then check the forecast at points along each one, for the hour your truck will actually be there.',
  },
  {
    title: 'Take the safest route',
    body: 'Every stretch is rated from Low to No Travel. The route with the least dangerous road wins; drive time breaks ties.',
  },
]

const HEAVY = [
  { big: '55 mph or more', rule: 'wind is No Travel for every load.' },
  { big: '45 to 54 mph', rule: 'wind is No Travel when you carry over 30,000 lb.' },
  { big: '35 to 44 mph', rule: 'wind is Severe when you carry over 40,000 lb.' },
]

export default function Home() {
  const windCells = THRESHOLDS[0].cells

  return (
    <>
      <section className="relative isolate overflow-hidden border-b border-ink-700/60 bg-[radial-gradient(60rem_28rem_at_85%_-10%,color-mix(in_srgb,var(--color-brand-500)_16%,transparent),transparent)]">
        <Contours />
        <div className="relative mx-auto grid max-w-7xl items-center gap-12 px-4 py-14 sm:px-6 lg:grid-cols-[1.05fr_1fr] lg:gap-16 lg:py-20">
          <div>
            <h1 className="text-[2.6rem] font-extrabold leading-[1.03] text-ink-50 sm:text-6xl">
              Know the weather your truck will actually meet.
            </h1>
            <p className="mt-6 max-w-xl text-lg leading-relaxed text-ink-300">
              SafeHaul compares three routes against the forecast for the exact hour you reach each stretch of road,
              adjusts for how much you are hauling, and tells you which route to take.
            </p>
            <div className="mt-9 flex flex-wrap items-center gap-x-6 gap-y-4">
              <Link to="/plan" className="btn-sign px-7 py-3.5 text-lg">
                Plan a trip
              </Link>
              <Link to="/methodology" className="font-medium text-ink-100 underline decoration-ink-500 underline-offset-[6px] transition-colors hover:decoration-ink-50">
                See how risk is rated
              </Link>
            </div>
          </div>
          <RouteBoard />
        </div>
      </section>

      <RouteBand />

      <section className="mx-auto max-w-7xl px-4 py-20 sm:px-6" aria-labelledby="how">
        <h2 id="how" className="max-w-2xl text-3xl font-bold text-ink-50 sm:text-4xl">
          From a pickup address to a decision in three steps
        </h2>
        <ol className="mt-12 grid gap-10 md:grid-cols-3 md:gap-8">
          {STEPS.map((s, i) => (
            <li key={s.title}>
              <div className="flex items-center gap-3" aria-hidden="true">
                <span className="route-badge">{i + 1}</span>
                {i < STEPS.length - 1 && <span className="hidden h-0 flex-1 border-t-2 border-dashed border-ink-600 md:block" />}
              </div>
              <h3 className="mt-5 text-xl font-bold text-ink-50">{s.title}</h3>
              <p className="mt-2 max-w-sm leading-relaxed text-ink-300">{s.body}</p>
            </li>
          ))}
        </ol>
      </section>

      <section className="border-y border-ink-700/60 bg-ink-900/50" aria-labelledby="levels">
        <div className="mx-auto max-w-7xl px-4 py-20 sm:px-6">
          <h2 id="levels" className="max-w-2xl text-3xl font-bold text-ink-50 sm:text-4xl">
            Five levels you can read at a glance
          </h2>
          <p className="mt-4 max-w-2xl leading-relaxed text-ink-300">
            Each level has its own colour, shape and bar height, so a route still reads clearly if you cannot tell the
            colours apart. A stretch takes the worst of its wind, rain and snow.
          </p>
          <ul className="mt-12 grid grid-cols-2 gap-x-6 gap-y-10 sm:grid-cols-5">
            {RISK.map((r) => (
              <li key={r.level} className="flex flex-col">
                <div className="flex h-20 items-end" aria-hidden="true">
                  <div className="w-full rounded-[3px]" style={{ height: `${levelHeight(r.level) * 100}%`, background: r.color }} />
                </div>
                <div className="mt-3 flex items-center gap-2 font-display text-lg font-bold" style={{ color: r.color }}>
                  <RiskIcon level={r.level} size={16} />
                  {r.label}
                </div>
                <p className="mt-1 text-sm text-ink-200">Wind {windCells[r.level]} mph</p>
                <p className="mt-2 text-sm leading-relaxed text-ink-300">{r.blurb}</p>
              </li>
            ))}
          </ul>
          <Link to="/methodology" className="mt-10 inline-block font-medium text-brand-400 underline underline-offset-4 hover:text-ink-50">
            Every threshold for wind, rain and snow
          </Link>
        </div>
      </section>

      <section className="mx-auto max-w-7xl px-4 py-20 sm:px-6" aria-labelledby="heavy">
        <h2 id="heavy" className="max-w-2xl text-3xl font-bold text-ink-50 sm:text-4xl">
          A heavier load changes the answer
        </h2>
        <p className="mt-4 max-w-2xl leading-relaxed text-ink-300">
          A tall, loaded trailer catches the wind. The same gust that is fine for a light truck can close a road for yours.
        </p>
        <dl className="mt-12 grid divide-y divide-ink-700 border-y border-ink-700 md:grid-cols-3 md:divide-x md:divide-y-0">
          {HEAVY.map((h) => (
            <div key={h.big} className="py-8 md:px-8 md:first:pl-0 md:last:pr-0">
              <dt className="font-display text-4xl font-extrabold text-ink-50">{h.big}</dt>
              <dd className="mt-3 max-w-xs leading-relaxed text-ink-300">{h.rule}</dd>
            </div>
          ))}
        </dl>
      </section>

      <section className="border-t border-ink-700/60 bg-ink-900/50" aria-labelledby="try">
        <div className="mx-auto grid max-w-7xl gap-10 px-4 py-20 sm:px-6 lg:grid-cols-[1fr_1.3fr]">
          <div>
            <h2 id="try" className="text-3xl font-bold text-ink-50 sm:text-4xl">
              Try a real trip
            </h2>
            <p className="mt-4 max-w-md leading-relaxed text-ink-300">
              Pick one and we check it against the live forecast. The heatmap shows how the weather along the route
              changes over the next 48 hours.
            </p>
            <Link to="/plan" className="btn-sign mt-8 px-7 py-3.5 text-lg">
              Plan your own trip
            </Link>
          </div>
          <ul className="divide-y divide-ink-700 border-y border-ink-700">
            {PRESETS.map((p) => (
              <li key={p.id}>
                <Link
                  to={`/plan?trip=${p.id}`}
                  className="group flex items-center justify-between gap-4 py-5 transition-colors hover:bg-ink-850/70 sm:px-3"
                >
                  <span>
                    <span className="block font-display text-xl font-bold text-ink-50">{p.title}</span>
                    <span className="mt-0.5 block text-sm text-ink-300">{p.note}</span>
                  </span>
                  <span className="flex shrink-0 items-center gap-3 text-sm text-ink-400">
                    {p.load_lb.toLocaleString('en-US')} lb
                    <svg width="18" height="18" viewBox="0 0 18 18" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" className="transition-transform group-hover:translate-x-1 group-hover:text-ink-50" aria-hidden="true">
                      <path d="M3 9h12M10.5 4.5 15 9l-4.5 4.5" />
                    </svg>
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        </div>
      </section>
    </>
  )
}
