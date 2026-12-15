import { Link } from 'react-router-dom'
import { RiskIcon } from '../components/RiskBadge'
import { RISK } from '../lib/risk'

/** Decorative three-route illustration: one route is clearly the safest. */
function HeroArt() {
  return (
    <svg viewBox="0 0 520 380" className="h-auto w-full" role="img" aria-label="Three routes between two cities, coloured by weather risk">
      <defs>
        <pattern id="grid" width="26" height="26" patternUnits="userSpaceOnUse">
          <path d="M26 0H0V26" fill="none" stroke="#1d2b44" strokeWidth="1" />
        </pattern>
        <radialGradient id="storm" cx="50%" cy="50%" r="50%">
          <stop offset="0" stopColor="#ef4f5e" stopOpacity=".55" />
          <stop offset="1" stopColor="#ef4f5e" stopOpacity="0" />
        </radialGradient>
        <radialGradient id="storm2" cx="50%" cy="50%" r="50%">
          <stop offset="0" stopColor="#f59e42" stopOpacity=".4" />
          <stop offset="1" stopColor="#f59e42" stopOpacity="0" />
        </radialGradient>
      </defs>
      <rect width="520" height="380" rx="20" fill="#0b1220" />
      <rect width="520" height="380" rx="20" fill="url(#grid)" />
      <circle cx="270" cy="100" r="90" fill="url(#storm)" />
      <circle cx="330" cy="290" r="70" fill="url(#storm2)" />

      {/* risky northern route */}
      <path d="M60 220C120 90 200 70 300 90S440 130 470 150" fill="none" stroke="#ef4f5e" strokeWidth="5" strokeLinecap="round" strokeDasharray="1 11" />
      {/* middling southern route */}
      <path d="M60 220C150 330 300 340 400 270S455 190 470 150" fill="none" stroke="#f59e42" strokeWidth="5" strokeLinecap="round" strokeDasharray="1 11" />
      {/* recommended route */}
      <path d="M60 220C150 210 230 210 300 190S430 170 470 150" fill="none" stroke="#2ecc9a" strokeWidth="6" strokeLinecap="round" />

      {[
        [150, 211, '#2ecc9a'],
        [225, 207, '#2ecc9a'],
        [300, 190, '#2ecc9a'],
        [385, 172, '#2ecc9a'],
      ].map(([x, y, c]) => (
        <circle key={`${x}`} cx={x as number} cy={y as number} r="5" fill={c as string} stroke="#0b1220" strokeWidth="2" />
      ))}

      <circle cx="60" cy="220" r="9" fill="#e8edf6" stroke="#0b1220" strokeWidth="3" />
      <circle cx="470" cy="150" r="9" fill="#4cc3ff" stroke="#0b1220" strokeWidth="3" />
      <g fontSize="13" fontWeight="600" fill="#cbd5e6">
        <text x="36" y="250">Origin</text>
        <text x="428" y="112">Destination</text>
      </g>

      <g transform="translate(250 235)">
        <rect width="132" height="30" rx="15" fill="#0f1829" stroke="#2ecc9a" strokeOpacity=".6" />
        <circle cx="16" cy="15" r="5" fill="#2ecc9a" />
        <text x="28" y="20" fontSize="12" fontWeight="600" fill="#e8edf6">Recommended</text>
      </g>
    </svg>
  )
}

const STEPS = [
  {
    n: '1',
    title: 'Tell us the trip',
    body: 'Origin, destination, departure time and load weight. Weight matters: heavy trucks are hit harder by wind.',
  },
  {
    n: '2',
    title: 'We read the forecast along the road',
    body: 'Three different routes get checkpoints every 10, 25 or 50 miles. At each one we look up the forecast for the hour your truck will actually be there.',
  },
  {
    n: '3',
    title: 'Get the safest route',
    body: 'Each checkpoint is rated from Low to No Travel. The route with the least Severe and High road wins, with travel time as the final tiebreaker.',
  },
]

export default function Home() {
  return (
    <>
      <section className="relative overflow-hidden border-b border-ink-700/60">
        <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(60%_50%_at_20%_0%,rgba(31,168,240,0.14),transparent)]" />
        <div className="relative mx-auto grid max-w-7xl items-center gap-12 px-4 py-16 sm:px-6 lg:grid-cols-2 lg:py-24">
          <div>
            <p className="mb-4 inline-flex items-center gap-2 rounded-full border border-ink-600 bg-ink-850 px-3 py-1 text-xs font-medium text-ink-300">
              <span className="h-1.5 w-1.5 rounded-full bg-risk-low" /> Hour-by-hour forecast · 3 routes · load-aware
            </p>
            <h1 className="text-4xl font-bold leading-[1.08] tracking-tight text-white sm:text-5xl">
              Pick the safest road,
              <br />
              <span className="text-brand-400">not just the fastest.</span>
            </h1>
            <p className="mt-5 max-w-xl text-lg leading-relaxed text-ink-300">
              SafeHaul compares three routes against the weather your truck will actually drive through — timed to
              your arrival at each point and adjusted for your load — and recommends the one with the least danger.
            </p>
            <div className="mt-8 flex flex-wrap items-center gap-3">
              <Link
                to="/plan"
                className="rounded-lg bg-brand-500 px-5 py-3 font-semibold text-ink-950 shadow-lg shadow-brand-500/20 transition-colors hover:bg-brand-400"
              >
                Plan a trip
              </Link>
              <Link
                to="/methodology"
                className="rounded-lg border border-ink-600 px-5 py-3 font-medium text-ink-100 transition-colors hover:border-ink-400 hover:bg-ink-850"
              >
                How risk is calculated
              </Link>
            </div>
          </div>
          <div className="rounded-3xl border border-ink-700 bg-ink-900 p-3 shadow-2xl shadow-black/40">
            <HeroArt />
          </div>
        </div>
      </section>

      <section className="mx-auto max-w-7xl px-4 py-16 sm:px-6" aria-labelledby="how">
        <h2 id="how" className="text-2xl font-semibold tracking-tight text-white sm:text-3xl">
          How it works
        </h2>
        <ol className="mt-8 grid gap-5 md:grid-cols-3">
          {STEPS.map((s) => (
            <li key={s.n} className="rounded-2xl border border-ink-700 bg-ink-900 p-6">
              <span className="flex h-8 w-8 items-center justify-center rounded-full bg-brand-500/15 text-sm font-bold text-brand-400">
                {s.n}
              </span>
              <h3 className="mt-4 text-lg font-semibold text-white">{s.title}</h3>
              <p className="mt-2 leading-relaxed text-ink-300">{s.body}</p>
            </li>
          ))}
        </ol>
      </section>

      <section className="border-y border-ink-700/60 bg-ink-900/50" aria-labelledby="levels">
        <div className="mx-auto max-w-7xl px-4 py-16 sm:px-6">
          <h2 id="levels" className="text-2xl font-semibold tracking-tight text-white sm:text-3xl">
            Five risk levels, never colour alone
          </h2>
          <p className="mt-3 max-w-2xl text-ink-300">
            Every checkpoint gets one level, taken from the worst of wind, rain and snow — with wind raised further
            for heavy loads.
          </p>
          <ul className="mt-8 grid gap-4 sm:grid-cols-2 lg:grid-cols-5">
            {RISK.map((r) => (
              <li key={r.level} className="rounded-xl border border-ink-700 bg-ink-900 p-4">
                <div className="flex items-center gap-2 font-semibold" style={{ color: r.color }}>
                  <RiskIcon level={r.level} size={18} />
                  {r.label}
                </div>
                <p className="mt-2 text-sm leading-relaxed text-ink-300">{r.blurb}</p>
              </li>
            ))}
          </ul>
        </div>
      </section>

      <section className="mx-auto max-w-7xl px-4 py-16 text-center sm:px-6">
        <h2 className="text-2xl font-semibold tracking-tight text-white sm:text-3xl">Check your next trip</h2>
        <p className="mx-auto mt-3 max-w-xl text-ink-300">
          It takes a few seconds, and the forecast slider shows how the weather along your corridor changes over the
          next 48 hours.
        </p>
        <Link
          to="/plan"
          className="mt-6 inline-block rounded-lg bg-brand-500 px-6 py-3 font-semibold text-ink-950 transition-colors hover:bg-brand-400"
        >
          Plan a trip
        </Link>
      </section>
    </>
  )
}
