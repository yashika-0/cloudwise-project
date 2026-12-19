// Run with: npm test
// Expected numbers come from the rate card (see calc.test.js for the totals they build on).
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { RATES } from '../shared/config.js'
import { estimate } from '../shared/estimate.js'
import { saas } from '../shared/pricing.js'
import { TEMPLATES } from '../shared/templates.js'

const flat = (rps) => Array(24).fill(rps)
const base = { users: 100, storageGb: 50, dataOutGb: 10, osControl: false, campusData: false }
const near = (actual, expected, tol, msg) =>
  assert.ok(Math.abs(actual - expected) <= tol, `${msg ?? ''} expected ${expected}, got ${actual}`)
const byKey = (list, key) => list.find((c) => c.key === key)

// Rates are shared module state, so every rate-change test restores what it touched.
function withRates(change, run) {
  const saved = structuredClone(RATES)
  try {
    change(RATES)
    return run()
  } finally {
    Object.assign(RATES, saved)
    Object.assign(RATES.onPrem, saved.onPrem)
  }
}

test('chart A: SaaS break-even users = other total / per-user price (flat 100 rps)', () => {
  const r = estimate({ ...base, traffic: flat(100) })
  const c = r.breakEven.users.comparisons
  assert.equal(c.length, 4)
  // totals from calc.test.js: on-demand 5910, reserved 3606, PaaS 4470, on-prem 9666.67
  near(byKey(c, 'onDemandIaas').breakEvenUsers, 5910 / 150, 0.01)
  near(byKey(c, 'reservedIaas').breakEvenUsers, 3606 / 150, 0.01)
  near(byKey(c, 'paas').breakEvenUsers, 4470 / 150, 0.01)
  near(byKey(c, 'onPremise').breakEvenUsers, 9666.67 / 150, 0.01)
  assert.equal(byKey(c, 'paas').saasNotDearerUpToUsers, 29)
  assert.equal(byKey(c, 'reservedIaas').saasNotDearerUpToUsers, 24)
})

test('chart A: SaaS equals the other model at the crossover, cheaper just below, dearer just above', () => {
  const r = estimate({ ...base, traffic: flat(100) })
  for (const c of r.breakEven.users.comparisons) {
    const u = c.saasNotDearerUpToUsers
    assert.ok(saas(u).total <= c.monthlyTotal, `${c.key}: SaaS at ${u} users should not be dearer`)
    assert.ok(saas(u + 1).total > c.monthlyTotal, `${c.key}: SaaS at ${u + 1} users should be dearer`)
    // rounded break-even is within half a paisa of the true crossing
    near(RATES.saasPerUserPerMonth * c.breakEvenUsers, c.monthlyTotal, RATES.saasPerUserPerMonth * 0.005 + 1e-6)
  }
  // 100 users is past every crossover here, so SaaS is dearer than all four
  assert.ok(r.breakEven.users.comparisons.every((c) => c.saasCheaperNow === false))
})

test('chart A: 281 rps needs 2 on-prem servers, which moves the on-prem crossover', () => {
  const r = estimate({ ...base, traffic: flat(281) })
  assert.equal(r.options.onPremise.total, 19333.33) // 2 x 9666.67
  near(byKey(r.breakEven.users.comparisons, 'onPremise').breakEvenUsers, 19333.33 / 150, 0.01)
})

test('chart A: series is sorted, includes the current users, and SaaS points come from saas()', () => {
  const r = estimate({ ...base, traffic: flat(100) })
  const { series, currentUsers, xMax } = r.breakEven.users
  assert.ok(series.some((p) => p.users === currentUsers))
  for (let i = 1; i < series.length; i++) assert.ok(series[i].users > series[i - 1].users)
  assert.ok(series.at(-1).users >= Math.max(...r.breakEven.users.comparisons.map((c) => c.breakEvenUsers)))
  assert.ok(xMax >= 1)
  for (const p of series) {
    assert.equal(p.saas, saas(p.users).total)
    assert.equal(p.paas, r.options.paas.total) // flat in users
  }
})

test('chart B: crossover month matches the formula and both lines meet there (ERP template)', () => {
  const r = estimate({ ...base, traffic: TEMPLATES.erp.traffic }) // peak 240 -> 1 server
  const t = r.breakEven.onPrem
  assert.equal(t.servers, 1)
  assert.equal(t.upfront, RATES.onPrem.upfront)
  assert.equal(t.upkeepPerMonth, RATES.onPrem.upkeepPerMonth)
  const reserved = byKey(t.comparisons, 'reservedIaas')
  const expected = RATES.onPrem.upfront / (reserved.monthlyTotal - RATES.onPrem.upkeepPerMonth)
  near(reserved.breakEvenMonth, expected, 0.01)
  // month is rounded to 2 decimals, so allow half a hundredth of a month at the cloud's monthly cost
  near(t.upfront + t.upkeepPerMonth * reserved.breakEvenMonth, reserved.monthlyTotal * reserved.breakEvenMonth, reserved.monthlyTotal * 0.005 + 1)
})

test('chart B: at the end of the horizon cumulative on-prem equals horizon x the on-prem monthly total', () => {
  for (const traffic of [flat(100), flat(281), TEMPLATES.food.traffic]) {
    const r = estimate({ ...base, traffic })
    const t = r.breakEven.onPrem
    assert.equal(t.series.length, t.horizonMonths + 1)
    assert.equal(t.series[0].onPremise, t.upfront) // upfront paid at month 0
    assert.equal(t.series[0].paas, 0)
    near(t.series.at(-1).onPremise, t.horizonMonths * r.options.onPremise.total, 0.5)
  }
})

test('chart B: statuses are within / beyond / none', () => {
  // SaaS at 100 users = 15000/month: crosses on-prem at 240000 / 12000 = month 20 (inside 36)
  const erp = estimate({ ...base, traffic: TEMPLATES.erp.traffic })
  const saasC = byKey(erp.breakEven.onPrem.comparisons, 'saas')
  assert.equal(saasC.status, 'within')
  near(saasC.breakEvenMonth, 20, 0.01)
  // reserved IaaS (7062/month) crosses at about month 59: after the 36-month horizon
  const reservedC = byKey(erp.breakEven.onPrem.comparisons, 'reservedIaas')
  assert.equal(reservedC.status, 'beyond')
  assert.ok(reservedC.breakEvenMonth > erp.breakEven.onPrem.horizonMonths)
  // 10 users = 1500/month SaaS is below the 3000 on-prem upkeep, so the lines never cross
  const small = estimate({ ...base, users: 10, traffic: TEMPLATES.erp.traffic })
  const none = byKey(small.breakEven.onPrem.comparisons, 'saas')
  assert.equal(none.status, 'none')
  assert.equal(none.breakEvenMonth, null)
  // and it really is cheaper in every month of the series
  assert.ok(small.breakEven.onPrem.series.slice(1).every((p) => p.saas < p.onPremise))
})

test('rate change: doubling the SaaS price halves every user break-even', () => {
  const w = { ...base, traffic: flat(100) }
  const before = estimate(w).breakEven.users.comparisons
  const after = withRates((rates) => { rates.saasPerUserPerMonth *= 2 }, () => estimate(w).breakEven.users.comparisons)
  for (const b of before) near(byKey(after, b.key).breakEvenUsers, b.breakEvenUsers / 2, 0.01, b.key)
  // restored afterwards
  assert.equal(estimate(w).breakEven.users.comparisons[0].breakEvenUsers, before[0].breakEvenUsers)
})

test('rate change: doubling the on-prem upfront doubles the crossover month; a shorter life moves the horizon', () => {
  const w = { ...base, traffic: TEMPLATES.erp.traffic }
  const before = estimate(w).breakEven.onPrem
  const doubled = withRates((rates) => { rates.onPrem.upfront *= 2 }, () => estimate(w).breakEven.onPrem)
  near(byKey(doubled.comparisons, 'reservedIaas').breakEvenMonth, byKey(before.comparisons, 'reservedIaas').breakEvenMonth * 2, 0.02)
  const short = withRates((rates) => { rates.onPrem.months = 12 }, () => estimate(w).breakEven.onPrem)
  assert.equal(short.horizonMonths, 12)
  assert.equal(short.series.length, 13)
  assert.equal(before.horizonMonths, 36)
})
