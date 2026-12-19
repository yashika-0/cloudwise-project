import { useCallback } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import ErrorBox from '../components/ErrorBox.jsx'
import { getScenario, listScenarios } from '../lib/api.js'
import { hourLabel, inr, yesNo } from '../lib/format.js'
import { useLoad } from '../lib/useLoad.js'

const OPTION_KEYS = ['onDemandIaas', 'reservedIaas', 'paas', 'saas', 'onPremise']

// Each row: label, how to read it from a scenario, and (for money rows) how to show it.
function buildRows(a, b) {
  const rows = []
  const add = (label, get, money = false) => rows.push({ label, a: get(a), b: get(b), money })

  add('Users', (s) => s.workload.users)
  add('Peak traffic (req/s)', (s) => s.estimate.peakRps)
  add('Storage (GB)', (s) => s.workload.storageGb)
  add('Data out (GB / month)', (s) => s.workload.dataOutGb)
  add('OS-level control', (s) => yesNo(s.workload.osControl))
  add('Data must stay on campus', (s) => yesNo(s.workload.campusData))
  add('Recommended service model', (s) => s.estimate.recommendation.serviceModel)
  add('Recommended deployment model', (s) => s.estimate.recommendation.deploymentModel)
  for (const key of OPTION_KEYS) {
    add(`${a.estimate.options[key].name}: monthly total`, (s) => s.estimate.options[key].total, true)
  }
  add('Cheapest option', (s) => s.estimate.options[s.estimate.cheapestOption].name)
  add('Elasticity: waste vs fixed peak fleet', (s) => `${s.estimate.elasticity.wastePercent}%`)
  add('Elasticity: saved by scaling / month', (s) => s.estimate.elasticity.monthlySavings, true)
  add('Elasticity: SLA breach hours', (s) => {
    const hours = s.estimate.elasticity.breachHours
    return hours.length === 0 ? 'none' : `${hours.length} (${hours.map(hourLabel).join(', ')})`
  })
  return rows
}

function Picker({ label, value, onChange, scenarios }) {
  return (
    <label>
      {label}
      <select value={value} onChange={(e) => onChange(e.target.value)}>
        <option value="">Choose a saved scenario...</option>
        {scenarios.map((s) => <option key={s.id} value={s.id}>{s.name} ({s.id})</option>)}
      </select>
    </label>
  )
}

export default function Compare() {
  const [params, setParams] = useSearchParams()
  const a = params.get('a') || ''
  const b = params.get('b') || ''

  const setSlot = (slot) => (id) => {
    const next = new URLSearchParams(params)
    if (id) next.set(slot, id)
    else next.delete(slot)
    setParams(next)
  }

  const list = useLoad('list', listScenarios)
  const loadA = useCallback(() => getScenario(a), [a])
  const loadB = useCallback(() => getScenario(b), [b])
  const sa = useLoad(a || null, loadA)
  const sb = useLoad(b || null, loadB)

  const scenarios = list.data?.scenarios || []
  const ready = sa.data && sb.data
  const rows = ready ? buildRows(sa.data, sb.data) : []

  return (
    <>
      <div className="card">
        <h1>Compare two scenarios</h1>
        <p className="muted">Pick two saved scenarios. Save scenarios from the <Link to="/">calculator</Link> first.</p>
        <ErrorBox error={list.error} />
        {list.loading && <p>Loading saved scenarios...</p>}
        {list.data && scenarios.length === 0 && <p>No saved scenarios yet.</p>}
        <div className="grid2">
          <Picker label="Scenario A" value={a} onChange={setSlot('a')} scenarios={scenarios} />
          <Picker label="Scenario B" value={b} onChange={setSlot('b')} scenarios={scenarios} />
        </div>
        <p className="muted">You can also paste an ID in the address bar: /compare?a=ID1&amp;b=ID2</p>
      </div>

      <ErrorBox error={sa.error} />
      <ErrorBox error={sb.error} />
      {(sa.loading || sb.loading) && <div className="card"><p>Loading...</p></div>}

      {ready && (
        <div className="card">
          <div className="table-wrap">
            <table>
              <thead>
                <tr>
                  <th></th>
                  <th><Link to={`/scenario/${sa.data.id}`}>{sa.data.name}</Link></th>
                  <th><Link to={`/scenario/${sb.data.id}`}>{sb.data.name}</Link></th>
                  <th className="num">Difference (B &minus; A)</th>
                </tr>
              </thead>
              <tbody>
                {rows.map((r) => {
                  const diff = r.money ? r.b - r.a : null
                  return (
                    <tr key={r.label}>
                      <th scope="row">{r.label}</th>
                      <td>{r.money ? inr(r.a) : r.a}</td>
                      <td>{r.money ? inr(r.b) : r.b}</td>
                      <td className="num">{diff === null ? '' : `${diff > 0 ? '+' : ''}${inr(Math.round(diff * 100) / 100)}`}</td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </>
  )
}
