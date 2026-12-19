// Run with: npm test   (uses Node's built-in test runner, no extra packages)
// Expected numbers below were worked out by hand from the rate card.
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { estimate } from '../shared/estimate.js'
import { instancesNeeded, simulate } from '../shared/scaling.js'
import { validateWorkload } from '../shared/validate.js'
import estimateHandler from '../api/estimate.js'
import healthHandler from '../api/health.js'

const flat = (rps) => Array(24).fill(rps)
const base = { users: 100, storageGb: 50, dataOutGb: 10, osControl: false, campusData: false }

test('instancesNeeded uses 70% utilisation and a minimum of 1', () => {
  assert.equal(instancesNeeded(0, 100), 1)
  assert.equal(instancesNeeded(70, 100), 1) // exactly 70 usable
  assert.equal(instancesNeeded(71, 100), 2)
  assert.equal(instancesNeeded(280, 400), 1)
  assert.equal(instancesNeeded(281, 400), 2)
  assert.equal(instancesNeeded(105, 150), 1)
  assert.equal(instancesNeeded(106, 150), 2)
})

test('flat 100 rps: every option matches the hand calculation', () => {
  const r = estimate({ ...base, traffic: flat(100) })
  // On-demand: Small needs 2 (48 inst-h/day x 4 x 30 = 5760), Medium 1 (24 x 8 x 30 = 5760), Large 11520 -> Small wins ties
  assert.equal(r.options.onDemandIaas.compute, 5760)
  assert.equal(r.options.onDemandIaas.storage, 100)
  assert.equal(r.options.onDemandIaas.transfer, 50)
  assert.equal(r.options.onDemandIaas.total, 5910)
  // Reserved: 2 x Rs4 x 0.6 x 720 = 3456
  assert.equal(r.options.reservedIaas.compute, 3456)
  assert.equal(r.options.reservedIaas.total, 3606)
  // PaaS: 1 instance x Rs6 x 720 = 4320
  assert.equal(r.options.paas.compute, 4320)
  assert.equal(r.options.paas.total, 4470)
  // SaaS: 100 x 150, storage and transfer bundled
  assert.equal(r.options.saas.total, 15000)
  assert.equal(r.options.saas.storage, 0)
  // On-prem: 1 server = 240000/36 + 3000 = 9666.67
  assert.equal(r.options.onPremise.compute, 9666.67)
  assert.equal(r.options.onPremise.total, 9666.67)
  assert.equal(r.cheapestOption, 'reservedIaas')
})

test('a one-hour spike causes exactly one SLA breach (scale-up delay)', () => {
  const traffic = flat(10)
  traffic[5] = 300 // Small: needs ceil(300/70) = 5 instances
  const sim = simulate(traffic, 100, 4)
  assert.equal(sim.peakInstances, 5)
  assert.deepEqual(sim.breachHours, [5]) // only 1 was ready at hour 5
  assert.equal(sim.hours[5].provisioned, 1)
  assert.equal(sim.hours[6].provisioned, 1) // scale-down is immediate
  assert.equal(sim.neededInstanceHours, 28) // 23 x 1 + 5
  assert.equal(sim.provisionedInstanceHours, 24)
  assert.equal(sim.fixedInstanceHours, 120) // 5 x 24
  assert.equal(sim.wastePercent, 76.67) // (120 - 28) / 120
  assert.equal(sim.monthlyFixedCost, 14400) // 120 x 4 x 30
  assert.equal(sim.monthlyElasticCost, 2880) // 24 x 4 x 30
  assert.equal(sim.monthlySavings, 11520)
})

test('a sustained rise breaks SLA only at the hour it first rises', () => {
  const traffic = flat(10)
  for (let h = 8; h < 12; h++) traffic[h] = 140 // Small needs 2
  const sim = simulate(traffic, 100, 4)
  assert.deepEqual(sim.breachHours, [8])
  assert.equal(sim.hours[9].provisioned, 2)
})

test('on-prem uses 70% utilisation too: 281 rps needs 2 servers', () => {
  const r = estimate({ ...base, traffic: flat(281) })
  assert.equal(r.options.onPremise.compute, 19333.33)
})

test('recommendation rules', () => {
  const rec = (o) => estimate({ ...base, traffic: flat(100), ...o }).recommendation
  assert.equal(rec({ osControl: true }).serviceModel, 'IaaS')
  assert.equal(rec({ campusData: true }).serviceModel, 'PaaS') // SaaS ruled out
  assert.equal(rec({ users: 100 }).serviceModel, 'PaaS') // PaaS 4470 < SaaS 15000
  assert.equal(rec({ users: 5 }).serviceModel, 'SaaS') // 750 <= PaaS
  assert.equal(rec({}).deploymentModel, 'Public')
  assert.equal(rec({ campusData: true }).deploymentModel, 'Private') // 100 <= 280
  assert.equal(rec({ campusData: true, traffic: flat(400) }).deploymentModel, 'Hybrid') // 400 > 280
})

test('validation rejects bad input with clear messages', () => {
  assert.equal(validateWorkload(null).ok, false)
  assert.equal(validateWorkload({ ...base, traffic: flat(1).slice(1) }).ok, false) // 23 values
  assert.equal(validateWorkload({ ...base, traffic: flat(-5) }).ok, false)
  assert.equal(validateWorkload({ ...base, traffic: flat('x') }).ok, false)
  assert.equal(validateWorkload({ ...base, users: 0, traffic: flat(1) }).ok, false)
  assert.equal(validateWorkload({ ...base, users: 1.5, traffic: flat(1) }).ok, false)
  assert.equal(validateWorkload({ ...base, storageGb: -1, traffic: flat(1) }).ok, false)
  assert.equal(validateWorkload({ ...base, template: 'nope' }).ok, false)
  assert.equal(validateWorkload({ ...base }).ok, false) // no traffic, no template
  assert.equal(validateWorkload({ ...base, osControl: 'yes', traffic: flat(1) }).ok, false)
  const withTemplate = validateWorkload({ ...base, template: 'erp' })
  assert.equal(withTemplate.ok, true)
  assert.equal(withTemplate.workload.traffic.length, 24)
})

// ---- API handlers, called with fake request/response objects ----
function call(handler, req) {
  const out = { status: null, body: null, headers: {} }
  const res = {
    status(code) { out.status = code; return res },
    json(body) { out.body = body; return res },
    setHeader(k, v) { out.headers[k] = v },
  }
  handler(req, res)
  return out
}

test('POST /api/estimate returns the full breakdown', () => {
  const out = call(estimateHandler, { method: 'POST', body: { ...base, template: 'erp' } })
  assert.equal(out.status, 200)
  assert.ok(out.body.options.onDemandIaas)
  assert.equal(out.body.elasticity.hours.length, 24)
  assert.ok(out.body.breakEven.users.comparisons.length === 4 && out.body.breakEven.onPrem.series.length === 37)
  assert.ok(out.body.recommendation.serviceModel)
})

test('POST /api/estimate rejects bad requests', () => {
  assert.equal(call(estimateHandler, { method: 'GET' }).status, 405)
  assert.equal(call(estimateHandler, { method: 'POST' }).status, 400)
  assert.equal(call(estimateHandler, { method: 'POST', body: '{bad json' }).status, 400)
  const out = call(estimateHandler, { method: 'POST', body: { ...base, traffic: flat(-1) } })
  assert.equal(out.status, 400)
  assert.ok(out.body.details.length > 0)
})

test('/health returns roll_no, problem and commit, with no database', () => {
  const out = call(healthHandler, { method: 'GET' })
  assert.equal(out.status, 200)
  assert.deepEqual(Object.keys(out.body), ['roll_no', 'problem', 'commit'])
  assert.equal(out.body.roll_no, '2500321540226')
  assert.equal(out.body.problem, 2)
})
