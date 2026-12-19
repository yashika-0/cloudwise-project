import { CartesianGrid, Legend, Line, LineChart, ReferenceDot, ReferenceLine, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import { inr } from '../lib/format.js'

const COLORS = {
  saas: '#dc2626',
  onDemandIaas: '#2563eb',
  reservedIaas: '#16a34a',
  paas: '#9333ea',
  onPremise: '#6b7280',
}
const NAMES = {
  saas: 'SaaS',
  onDemandIaas: 'On-demand IaaS',
  reservedIaas: 'Reserved IaaS',
  paas: 'PaaS',
  onPremise: 'On-premise',
}

const num = (n) => Number(n).toLocaleString('en-IN', { maximumFractionDigits: 2 })

function UsersChart({ data }) {
  return (
    <>
      <h3>A. SaaS vs the other models, by number of users</h3>
      <p className="muted">
        SaaS costs {inr(data.perUserPrice)} per user per month. The other four models do not depend on the user count
        here (traffic, storage and transfer are held at your values), so each is a flat line and SaaS crosses it exactly once.
      </p>
      <div className="chart">
        <ResponsiveContainer width="100%" height={320}>
          <LineChart data={data.series} margin={{ top: 8, right: 16, bottom: 8, left: 8 }}>
            <CartesianGrid strokeDasharray="3 3" />
            <XAxis dataKey="users" type="number" domain={[0, data.xMax]} label={{ value: 'Users', position: 'insideBottom', offset: -4 }} />
            <YAxis tickFormatter={inr} width={80} />
            <Tooltip formatter={(v) => inr(v)} labelFormatter={(u) => `${num(u)} users`} />
            <Legend verticalAlign="top" />
            <ReferenceLine x={data.currentUsers} stroke="#111827" strokeDasharray="4 3" label={{ value: 'Your users', position: 'insideTopRight', fontSize: 12 }} />
            {['saas', 'onDemandIaas', 'reservedIaas', 'paas', 'onPremise'].map((key) => (
              <Line key={key} type="linear" dataKey={key} name={NAMES[key]} stroke={COLORS[key]} strokeWidth={key === 'saas' ? 3 : 2} dot={false} />
            ))}
          </LineChart>
        </ResponsiveContainer>
      </div>
      <div className="table-wrap">
        <table>
          <thead>
            <tr><th>SaaS vs</th><th className="num">Monthly total</th><th className="num">Break-even users</th><th>Result</th></tr>
          </thead>
          <tbody>
            {data.comparisons.map((c) => (
              <tr key={c.key}>
                <td>{c.name}</td>
                <td className="num">{inr(c.monthlyTotal)}</td>
                <td className="num">{c.withinUserLimit ? num(c.breakEvenUsers) : 'above the user limit'}</td>
                <td>
                  {c.withinUserLimit
                    ? `SaaS is no dearer up to ${num(c.saasNotDearerUpToUsers)} users; more users make ${c.name} cheaper. At ${num(data.currentUsers)} users, ${c.saasCheaperNow ? 'SaaS is cheaper or equal.' : `${c.name} is cheaper.`}`
                    : `SaaS stays cheaper for every allowed user count.`}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </>
  )
}

function statusText(c, horizon) {
  if (c.status === 'within') return `Break-even at month ${num(c.breakEvenMonth)} (inside the ${horizon}-month horizon): on-premise is cheaper after that.`
  if (c.status === 'beyond') return `Break-even would be at month ${num(c.breakEvenMonth)}, beyond the ${horizon}-month horizon: no break-even within ${horizon} months, cloud stays cheaper.`
  return 'No crossover: this cloud option costs less to run per month than on-premise upkeep alone, so it stays cheaper at every month.'
}

function OnPremChart({ data }) {
  const within = data.comparisons.filter((c) => c.status === 'within')
  return (
    <>
      <h3>B. On-premise vs cloud, cumulative cost over {data.horizonMonths} months</h3>
      <p className="muted">
        On-premise: {data.servers} server(s), {inr(data.upfront)} paid upfront at month 0 plus {inr(data.upkeepPerMonth)} upkeep per month.
        Cloud: monthly total x months. Assumes constant workload and prices, 30-day months, no resale value, discounting or hardware refresh.
        The {data.horizonMonths}-month horizon is the on-premise amortisation period from the rate card.
      </p>
      <div className="chart">
        <ResponsiveContainer width="100%" height={320}>
          <LineChart data={data.series} margin={{ top: 8, right: 16, bottom: 8, left: 8 }}>
            <CartesianGrid strokeDasharray="3 3" />
            <XAxis dataKey="month" type="number" domain={[0, data.horizonMonths]} label={{ value: 'Months', position: 'insideBottom', offset: -4 }} />
            <YAxis tickFormatter={inr} width={90} />
            <Tooltip formatter={(v) => inr(v)} labelFormatter={(m) => `Month ${m}`} />
            <Legend verticalAlign="top" />
            {['onPremise', 'onDemandIaas', 'reservedIaas', 'paas', 'saas'].map((key) => (
              <Line key={key} type="linear" dataKey={key} name={NAMES[key]} stroke={COLORS[key]} strokeWidth={key === 'onPremise' ? 3 : 2} dot={false} />
            ))}
            {within.map((c) => (
              <ReferenceDot key={c.key} x={c.breakEvenMonth} y={data.upfront + data.upkeepPerMonth * c.breakEvenMonth} r={5} fill={COLORS[c.key]} stroke="#fff" />
            ))}
          </LineChart>
        </ResponsiveContainer>
      </div>
      <div className="table-wrap">
        <table>
          <thead>
            <tr><th>On-premise vs</th><th className="num">Cloud monthly total</th><th>Break-even</th></tr>
          </thead>
          <tbody>
            {data.comparisons.map((c) => (
              <tr key={c.key}>
                <td>{c.name}</td>
                <td className="num">{inr(c.monthlyTotal)}</td>
                <td>{statusText(c, data.horizonMonths)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </>
  )
}

export default function BreakEven({ breakEven }) {
  return (
    <section className="card">
      <h2>Break-even analysis</h2>
      <p className="muted">
        Cost only. It ignores SLA breaches, and the recommendation also depends on OS control and data location (see "How we decide").
        SaaS includes storage and transfer; on-premise has no provider charge for them.
      </p>
      <UsersChart data={breakEven.users} />
      <OnPremChart data={breakEven.onPrem} />
    </section>
  )
}
