import { LIMITS, RATES } from './config.js'
import { instancesNeeded } from './scaling.js'
import { round2, saas } from './pricing.js'

// Break-even maths. Everything is derived from the option totals that estimate()
// already produced plus the values in RATES: no price is written down here.
// Both functions take the partly built estimate: { workload, peakRps, options }.

const OTHER_KEYS = ['onDemandIaas', 'reservedIaas', 'paas', 'onPremise']
const CLOUD_KEYS = ['onDemandIaas', 'reservedIaas', 'paas', 'saas']
const SERIES_STEPS = 24 // number of intervals in the users series (display only)

// ---- Chart A: SaaS vs each other model, varying the number of users ----
// SaaS = users x per-user price. The other four totals do not depend on users
// (traffic, storage and transfer are separate inputs and are held fixed).
// So SaaS equals a model exactly at users = that model's total / per-user price.
export function userBreakEvens(est) {
  const { users } = est.workload
  const perUser = RATES.saasPerUserPerMonth

  const comparisons = OTHER_KEYS.map((key) => {
    const other = est.options[key]
    const exact = other.total / perUser
    return {
      key,
      name: other.name,
      monthlyTotal: other.total,
      breakEvenUsers: round2(exact),
      // users are whole numbers: SaaS costs no more than this model up to here
      saasNotDearerUpToUsers: Math.floor(exact + 1e-9),
      withinUserLimit: exact <= LIMITS.maxUsers,
      saasCheaperNow: est.options.saas.total <= other.total,
    }
  })

  // Display range: a little past the furthest crossover (and the user's own count).
  const reachable = comparisons.filter((c) => c.withinUserLimit).map((c) => c.breakEvenUsers)
  const xMax = Math.max(1, Math.min(LIMITS.maxUsers, Math.ceil(Math.max(users, ...reachable) * 1.25)))

  const xs = new Set([users])
  for (let i = 0; i <= SERIES_STEPS; i++) xs.add(Math.round((xMax * i) / SERIES_STEPS))
  const series = [...xs]
    .sort((a, b) => a - b)
    .map((u) => {
      const row = { users: u, saas: saas(u).total }
      for (const key of OTHER_KEYS) row[key] = est.options[key].total
      return row
    })

  return { currentUsers: users, perUserPrice: perUser, comparisons, xMax, series }
}

// ---- Chart B: cumulative on-premise vs cloud cost over the amortisation period ----
// On-prem: servers x (upfront paid at month 0 + upkeep every month).
// Cloud: its monthly total x months. Crossover t = upfront / (cloud monthly - upkeep).
// status: 'within'  - crossover inside the horizon
//         'beyond'  - crossover exists but is after the horizon
//         'none'    - cloud starts cheaper and never costs more per month than
//                     on-prem upkeep, so the lines never cross
export function onPremTimeline(est) {
  const horizon = RATES.onPrem.months
  const servers = instancesNeeded(est.peakRps, RATES.onPrem.capacity)
  const upfront = servers * RATES.onPrem.upfront
  const upkeep = servers * RATES.onPrem.upkeepPerMonth

  const comparisons = CLOUD_KEYS.map((key) => {
    const cloud = est.options[key]
    const margin = cloud.total - upkeep // extra monthly cloud cost over on-prem upkeep
    let status = 'none'
    let breakEvenMonth = null
    if (margin > 0) {
      const t = upfront / margin
      breakEvenMonth = round2(t)
      status = t <= horizon ? 'within' : 'beyond'
    }
    return { key, name: cloud.name, monthlyTotal: cloud.total, status, breakEvenMonth }
  })

  const series = []
  for (let m = 0; m <= horizon; m++) {
    const row = { month: m, onPremise: round2(upfront + upkeep * m) }
    for (const key of CLOUD_KEYS) row[key] = round2(est.options[key].total * m)
    series.push(row)
  }

  return { servers, upfront, upkeepPerMonth: upkeep, horizonMonths: horizon, comparisons, series }
}
