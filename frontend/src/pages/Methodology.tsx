import { RiskIcon } from '../components/RiskBadge'
import { LOAD_RULES, RISK, THRESHOLDS } from '../lib/risk'

const RANKING = [
  'Fewest Severe miles',
  'Fewest High miles',
  'Lowest average risk',
  'Shortest travel time',
]

function H2({ children, id }: { children: React.ReactNode; id: string }) {
  return (
    <h2 id={id} className="text-2xl font-bold text-ink-50 sm:text-3xl">
      {children}
    </h2>
  )
}

export default function Methodology() {
  return (
    <div className="mx-auto max-w-4xl px-4 py-14 sm:px-6 sm:py-20">
      <h1 className="text-4xl font-extrabold text-ink-50 sm:text-5xl">How risk is calculated</h1>
      <p className="mt-4 text-lg leading-relaxed text-ink-300">
        Every number on the map comes from the rules on this page. Nothing is estimated by a model and nothing is
        hidden: the same rules are unit-tested in the backend.
      </p>

      <section className="mt-12" aria-labelledby="pipeline">
        <H2 id="pipeline">From trip to recommendation</H2>
        <ol className="mt-5 list-decimal space-y-3 pl-5 leading-relaxed text-ink-200 marker:font-bold marker:text-ink-50">
          <li>We fetch up to three genuinely different routes between your two places.</li>
          <li>
            Along each route we place a checkpoint at the start, then every 10, 25 or 50 miles, and at the destination.
          </li>
          <li>
            Each checkpoint gets an arrival time, assuming the truck travels at the route's average speed from your
            departure time.
          </li>
          <li>
            We read the hourly forecast for that exact place and hour: wind speed, rain rate and snowfall rate.
          </li>
          <li>The weather and your load weight are turned into one risk level for the checkpoint.</li>
          <li>Each checkpoint stands for the road halfway to its neighbours, so risk adds up in real miles.</li>
        </ol>
      </section>

      <section className="mt-12" aria-labelledby="thresholds">
        <H2 id="thresholds">Weather thresholds</H2>
        <p className="mt-3 text-ink-300">
          Wind, rain and snow are rated separately. The checkpoint takes the worst of the three.
        </p>
        <div className="mt-4 overflow-x-auto rounded-xl border border-ink-700">
          <table className="w-full min-w-[640px] text-left text-sm">
            <caption className="sr-only">Risk level thresholds for wind, rain and snow</caption>
            <thead className="bg-ink-850 text-ink-300">
              <tr>
                <th scope="col" className="px-4 py-3 font-medium">
                  Condition
                </th>
                {RISK.map((r) => (
                  <th key={r.level} scope="col" className="px-4 py-3 font-medium">
                    <span className="inline-flex items-center gap-1.5" style={{ color: r.color }}>
                      <RiskIcon level={r.level} size={12} />
                      {r.label}
                    </span>
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-ink-700">
              {THRESHOLDS.map((row) => (
                <tr key={row.condition}>
                  <th scope="row" className="px-4 py-3 font-medium text-ink-50">
                    {row.condition} <span className="font-normal text-ink-400">({row.unit})</span>
                  </th>
                  {row.cells.map((c) => (
                    <td key={c} className="px-4 py-3 text-ink-200">
                      {c}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <p className="mt-3 text-sm text-ink-400">
          Where two ranges touch (for example 0.25 in/hr of rain), the value belongs to the lower level. Wind uses the
          sustained 10 m wind speed; rain and snow are hourly totals.
        </p>
      </section>

      <section className="mt-12" aria-labelledby="load">
        <H2 id="load">Load rules</H2>
        <p className="mt-3 text-ink-300">A heavier load can only raise the wind risk, never lower it.</p>
        <ul className="mt-4 space-y-2">
          {LOAD_RULES.map((r) => (
            <li key={r} className="rounded-lg border border-ink-700 bg-ink-900 px-4 py-3 text-ink-200">
              {r}
            </li>
          ))}
        </ul>
      </section>

      <section className="mt-12" aria-labelledby="example">
        <H2 id="example">A worked example</H2>
        <p className="mt-3 text-ink-300">
          A checkpoint on a rainy, gusty afternoon, for a truck carrying 44,000 lb.
        </p>
        <div className="mt-4 overflow-hidden rounded-xl border border-ink-700">
          <table className="w-full text-left text-sm">
            <caption className="sr-only">Step by step risk rating for one checkpoint</caption>
            <thead className="bg-ink-850 text-xs text-ink-300">
              <tr>
                <th scope="col" className="px-4 py-2.5 font-medium">Condition</th>
                <th scope="col" className="px-4 py-2.5 font-medium">Reading</th>
                <th scope="col" className="px-4 py-2.5 font-medium">Rated</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-ink-700">
              <tr>
                <th scope="row" className="px-4 py-3 font-medium text-ink-50">Wind</th>
                <td className="px-4 py-3 text-ink-200">38 mph</td>
                <td className="px-4 py-3">
                  <span className="inline-flex items-center gap-1.5 font-semibold" style={{ color: RISK[2].color }}>
                    <RiskIcon level={2} size={13} /> High
                  </span>
                </td>
              </tr>
              <tr>
                <th scope="row" className="px-4 py-3 font-medium text-ink-50">Load rule</th>
                <td className="px-4 py-3 text-ink-200">44,000 lb is over 40,000 lb</td>
                <td className="px-4 py-3">
                  <span className="inline-flex items-center gap-1.5 font-semibold" style={{ color: RISK[3].color }}>
                    <RiskIcon level={3} size={13} /> Wind raised to Severe
                  </span>
                </td>
              </tr>
              <tr>
                <th scope="row" className="px-4 py-3 font-medium text-ink-50">Rain</th>
                <td className="px-4 py-3 text-ink-200">0.12 in/hr</td>
                <td className="px-4 py-3">
                  <span className="inline-flex items-center gap-1.5 font-semibold" style={{ color: RISK[1].color }}>
                    <RiskIcon level={1} size={13} /> Moderate
                  </span>
                </td>
              </tr>
              <tr>
                <th scope="row" className="px-4 py-3 font-medium text-ink-50">Snow</th>
                <td className="px-4 py-3 text-ink-200">0 in/hr</td>
                <td className="px-4 py-3">
                  <span className="inline-flex items-center gap-1.5 font-semibold" style={{ color: RISK[0].color }}>
                    <RiskIcon level={0} size={13} /> Low
                  </span>
                </td>
              </tr>
              <tr className="bg-ink-850">
                <th scope="row" className="px-4 py-3 font-display text-base font-bold text-ink-50">Checkpoint</th>
                <td className="px-4 py-3 text-ink-200">The worst of the three</td>
                <td className="px-4 py-3">
                  <span className="inline-flex items-center gap-1.5 font-bold" style={{ color: RISK[3].color }}>
                    <RiskIcon level={3} size={14} /> Severe
                  </span>
                </td>
              </tr>
            </tbody>
          </table>
        </div>
        <p className="mt-3 text-sm text-ink-400">
          The same 38 mph wind would stay High for a truck carrying 35,000 lb.
        </p>
      </section>

      <section className="mt-12" aria-labelledby="ranking">
        <H2 id="ranking">Choosing the recommended route</H2>
        <p className="mt-3 text-ink-300">
          Routes are compared in this order. A later rule only matters when every earlier rule is tied.
        </p>
        <ol className="mt-4 space-y-2">
          {RANKING.map((r, i) => (
            <li key={r} className="flex items-center gap-3 rounded-lg border border-ink-700 bg-ink-900 px-4 py-3">
              <span className="route-badge h-6 min-w-6 text-sm">{i + 1}</span>
              <span className="text-ink-100">{r}</span>
            </li>
          ))}
        </ol>
        <p className="mt-4 text-ink-300">
          A route containing any <strong className="text-risk-notravel">No Travel</strong> stretch is never recommended
          over one without. If every route has one, SafeHaul tells you not to dispatch instead of picking a "least
          bad" option.
        </p>
      </section>

      <section className="mt-12 rounded-xl border border-ink-700 bg-ink-900 p-5" aria-labelledby="limits">
        <H2 id="limits">Limits worth knowing</H2>
        <ul className="mt-3 list-disc space-y-2 pl-5 text-ink-300 marker:text-ink-500">
          <li>
            Routes come from a general driving router, not a truck router, so low bridges and truck restrictions are not
            considered.
          </li>
          <li>Travel time is driving time only. Rest breaks and traffic are not modelled.</li>
          <li>Forecasts are model output on a grid of roughly 10 km, not a measurement at the exact roadside.</li>
          <li>SafeHaul supports decisions; it does not replace road-closure notices or your dispatcher.</li>
        </ul>
      </section>
    </div>
  )
}
