import { CartesianGrid, Legend, Line, LineChart, ReferenceArea, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import { hourLabel, inr } from '../lib/format.js'
import BreakEven from './BreakEven.jsx'
import ExportPdfButton from './ExportPdfButton.jsx'

function Recommendation({ rec }) {
  return (
    <section className="card">
      <h2>Recommendation</h2>
      <div className="badges">
        <div className="badge"><span>Service model</span><strong>{rec.serviceModel}</strong></div>
        <div className="badge"><span>Deployment model</span><strong>{rec.deploymentModel}</strong></div>
      </div>
      <h3>Why {rec.serviceModel}?</h3>
      <ul>{rec.serviceReasons.map((r) => <li key={r}>{r}</li>)}</ul>
      <h3>Why {rec.deploymentModel} cloud?</h3>
      <ul>{rec.deploymentReasons.map((r) => <li key={r}>{r}</li>)}</ul>
    </section>
  )
}

function CostTable({ estimate }) {
  const rows = Object.values(estimate.options)
  return (
    <section className="card">
      <h2>Monthly cost comparison (30-day month)</h2>
      <div className="table-wrap">
        <table>
          <thead>
            <tr>
              <th>Option</th>
              <th className="num">Compute</th>
              <th className="num">Storage</th>
              <th className="num">Transfer</th>
              <th className="num">Total / month</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((o) => (
              <tr key={o.key} className={o.key === estimate.cheapestOption ? 'best' : ''}>
                <td>
                  <strong>{o.name}</strong>
                  {o.key === estimate.cheapestOption && <span className="tag">cheapest</span>}
                  <div className="muted">{o.detail}</div>
                </td>
                <td className="num">{inr(o.compute)}</td>
                <td className="num">{inr(o.storage)}</td>
                <td className="num">{inr(o.transfer)}</td>
                <td className="num"><strong>{inr(o.total)}</strong></td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className="muted">
        The cheapest option is not always the recommended one: the recommendation also depends on OS control and data location.
        SaaS includes storage and transfer; on-premise has no provider charge for them. See "How we decide".
      </p>
    </section>
  )
}

function Elasticity({ el }) {
  return (
    <section className="card">
      <h2>Elasticity simulator</h2>
      <p className="muted">
        Instances needed each hour vs. a fixed fleet sized for the peak, using the cheapest on-demand VM ({el.vmSize}).
        Scale-up takes 1 hour, so a sudden rise is served late.
      </p>

      <div className="stats">
        <div className="stat"><span>Over-provisioning waste</span><strong>{el.wastePercent}%</strong><small>of a fixed peak fleet is idle</small></div>
        <div className="stat"><span>Saved by scaling</span><strong>{inr(el.monthlySavings)}</strong><small>{inr(el.monthlyFixedCost)} fixed vs {inr(el.monthlyElasticCost)} elastic, per month</small></div>
        <div className="stat"><span>SLA breach hours</span><strong>{el.breachHours.length}</strong><small>per day, caused by the scale-up delay</small></div>
      </div>

      <div className="chart">
        <ResponsiveContainer width="100%" height={320}>
          <LineChart data={el.hours} margin={{ top: 8, right: 16, bottom: 8, left: 0 }}>
            <CartesianGrid strokeDasharray="3 3" />
            <XAxis dataKey="hour" type="number" domain={[0, 23]} ticks={[0, 3, 6, 9, 12, 15, 18, 21, 23]} tickFormatter={hourLabel} />
            <YAxis allowDecimals={false} label={{ value: 'Instances', angle: -90, position: 'insideLeft' }} />
            <Tooltip labelFormatter={(h) => `Hour ${hourLabel(h)}`} />
            <Legend />
            {el.hours.filter((r) => r.breach).map((r) => (
              <ReferenceArea key={r.hour} x1={r.hour} x2={r.hour + 1} fill="#dc2626" fillOpacity={0.15} />
            ))}
            <Line type="stepAfter" dataKey="fixed" name="Fixed (sized for peak)" stroke="#6b7280" strokeWidth={2} dot={false} />
            <Line type="stepAfter" dataKey="needed" name="Needed by traffic" stroke="#2563eb" strokeWidth={2} dot={false} />
            <Line type="stepAfter" dataKey="provisioned" name="Running (with 1h delay)" stroke="#16a34a" strokeWidth={2} strokeDasharray="5 3" dot={false} />
          </LineChart>
        </ResponsiveContainer>
      </div>
      <p className="muted">Red bands mark SLA breach hours.</p>

      <h3>SLA breach hours</h3>
      {el.breachHours.length === 0 ? (
        <p>No breaches: capacity was always ready in time.</p>
      ) : (
        <ul>
          {el.hours.filter((r) => r.breach).map((r) => (
            <li key={r.hour}>
              <strong>{hourLabel(r.hour)} to {hourLabel((r.hour + 1) % 24)}</strong>: traffic {r.rps} req/s needs {r.needed} instance(s) but only {r.provisioned} running.
            </li>
          ))}
        </ul>
      )}

      <details>
        <summary>Hour-by-hour table</summary>
        <div className="table-wrap">
          <table>
            <thead>
              <tr><th>Hour</th><th className="num">Req/s</th><th className="num">Needed</th><th className="num">Running</th><th className="num">Fixed</th><th>SLA</th></tr>
            </thead>
            <tbody>
              {el.hours.map((r) => (
                <tr key={r.hour} className={r.breach ? 'breach' : ''}>
                  <td>{hourLabel(r.hour)}</td>
                  <td className="num">{r.rps}</td>
                  <td className="num">{r.needed}</td>
                  <td className="num">{r.provisioned}</td>
                  <td className="num">{r.fixed}</td>
                  <td>{r.breach ? 'BREACH' : 'ok'}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </details>
    </section>
  )
}

export default function Results({ estimate }) {
  return (
    <>
      <ExportPdfButton estimate={estimate} />
      <Recommendation rec={estimate.recommendation} />
      <CostTable estimate={estimate} />
      <BreakEven breakEven={estimate.breakEven} />
      <Elasticity el={estimate.elasticity} />
    </>
  )
}
