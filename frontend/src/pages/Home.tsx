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
    <figure className="rounded-2xl border border-ink-700 bg-ink-900 p-4 shadow-2xl shadow-black/50 sm:p-5">
      <figcaption className="flex items-baseline justify-between gap-3 border-b border-ink-700 pb-3">
        <span className="font-display text-lg font-bold text-white">Denver to Omaha</span>
        <span className="text-sm text-ink-400">42,000 lb, example</span>
      </figcaption>

      <ul className="mt-2 divide-y divide-ink-700/70">
        {SAMPLE.map((r, i) => (
          <li key={r.id} className={`py-4 ${r.best ? '-mx-2 rounded-xl bg-ink-850 px-2 outline outline-1 outline-sign/70' : ''}`}>
            <div className="flex items-center gap-3">
              <span className={`route-badge ${r.best ? '' : 'route-badge-muted'}`}>{r.id}</span>
              <span className="font-semibold text-white">{r.name}</span>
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
      <section className="border-b border-ink-700/60">
        <div className="mx-auto grid max-w-7xl items-center gap-12 px-4 py-14 sm:px-6 lg:grid-cols-[1.05fr_1fr] lg:gap-16 lg:py-24">
          <div>
            <h1 className="text-[2.6rem] font-extrabold leading-[1.03] text-white sm:text-6xl">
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
              <Link to="/methodology" className="font-medium text-ink-100 underline decoration-ink-500 underline-offset-[6px] transition-colors hover:decoration-white">
                See how risk is rated
              </Link>
            </div>
          </div>
          <RouteBoard />
        </div>
      </section>

      <section className="mx-auto max-w-7xl px-4 py-20 sm:px-6" aria-labelledby="how">
        <h2 id="how" className="max-w-2xl text-3xl font-bold text-white sm:text-4xl">
          From a pickup address to a decision in three steps
        </h2>
        <ol className="mt-12 grid gap-10 md:grid-cols-3 md:gap-8">
          {STEPS.map((s, i) => (
            <li key={s.title}>
              <div className="flex items-center gap-3" aria-hidden="true">
                <span className="route-badge">{i + 1}</span>
                {i < STEPS.length - 1 && <span className="hidden h-0 flex-1 border-t-2 border-dashed border-ink-600 md:block" />}
              </div>
              <h3 className="mt-5 text-xl font-bold text-white">{s.title}</h3>
              <p className="mt-2 max-w-sm leading-relaxed text-ink-300">{s.body}</p>
            </li>
          ))}
        </ol>
      </section>

      <section className="border-y border-ink-700/60 bg-ink-900/50" aria-labelledby="levels">
        <div className="mx-auto max-w-7xl px-4 py-20 sm:px-6">
          <h2 id="levels" className="max-w-2xl text-3xl font-bold text-white sm:text-4xl">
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
          <Link to="/methodology" className="mt-10 inline-block font-medium text-brand-400 underline underline-offset-4 hover:text-white">
            Every threshold for wind, rain and snow
          </Link>
        </div>
      </section>

      <section className="mx-auto max-w-7xl px-4 py-20 sm:px-6" aria-labelledby="heavy">
        <h2 id="heavy" className="max-w-2xl text-3xl font-bold text-white sm:text-4xl">
          A heavier load changes the answer
        </h2>
        <p className="mt-4 max-w-2xl leading-relaxed text-ink-300">
          A tall, loaded trailer catches the wind. The same gust that is fine for a light truck can close a road for yours.
        </p>
        <dl className="mt-12 grid divide-y divide-ink-700 border-y border-ink-700 md:grid-cols-3 md:divide-x md:divide-y-0">
          {HEAVY.map((h) => (
            <div key={h.big} className="py-8 md:px-8 md:first:pl-0 md:last:pr-0">
              <dt className="font-display text-4xl font-extrabold text-white">{h.big}</dt>
              <dd className="mt-3 max-w-xs leading-relaxed text-ink-300">{h.rule}</dd>
            </div>
          ))}
        </dl>
      </section>

      <section className="border-t border-ink-700/60 bg-ink-900/50" aria-labelledby="try">
        <div className="mx-auto grid max-w-7xl gap-10 px-4 py-20 sm:px-6 lg:grid-cols-[1fr_1.3fr]">
          <div>
            <h2 id="try" className="text-3xl font-bold text-white sm:text-4xl">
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
                    <span className="block font-display text-xl font-bold text-white">{p.title}</span>
                    <span className="mt-0.5 block text-sm text-ink-300">{p.note}</span>
                  </span>
                  <span className="flex shrink-0 items-center gap-3 text-sm text-ink-400">
                    {p.load_lb.toLocaleString('en-US')} lb
                    <svg width="18" height="18" viewBox="0 0 18 18" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" className="transition-transform group-hover:translate-x-1 group-hover:text-white" aria-hidden="true">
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
