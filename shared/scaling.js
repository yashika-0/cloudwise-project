import { SYSTEM } from './config.js'

const round2 = (n) => Math.round(n * 100) / 100

// Instances needed in one hour:
//   ceiling(rps / (capacity x target utilisation)), never below the minimum.
// The tiny epsilon stops floating point noise (e.g. 70.00000001) adding an extra instance.
export function instancesNeeded(rps, capacity) {
  const usable = capacity * SYSTEM.targetUtilisation
  const raw = Math.ceil(rps / usable - 1e-9)
  return Math.max(SYSTEM.minInstances, raw)
}

// Simulate one 24-hour day for one instance type.
//
// needed[h]      = what the traffic requires at hour h
// provisioned[h] = what is actually running at hour h
//
// Scale-UP is delayed: an instance ordered because of hour h-1's traffic only
// serves from hour h. Scale-DOWN is immediate. So:
//     provisioned[h] = min( needed[h], needed[h - delay] )
// The 24-hour curve repeats every day, so hour 0 looks back at hour 23.
// An hour is an SLA breach when provisioned < needed (traffic arrived before capacity).
export function simulate(traffic, capacity, pricePerHour) {
  const hours = SYSTEM.hoursPerDay
  const delay = SYSTEM.scaleUpDelayHours
  const needed = traffic.map((rps) => instancesNeeded(rps, capacity))
  const peak = Math.max(...needed)

  const rows = []
  const breachHours = []
  for (let h = 0; h < hours; h++) {
    const ready = needed[(h - delay + hours * 10) % hours]
    const provisioned = Math.min(needed[h], ready)
    const breach = provisioned < needed[h]
    if (breach) breachHours.push(h)
    rows.push({ hour: h, rps: traffic[h], needed: needed[h], provisioned, fixed: peak, breach })
  }

  const sum = (key) => rows.reduce((total, r) => total + r[key], 0)
  const neededHours = sum('needed')
  const provisionedHours = sum('provisioned')
  const fixedHours = peak * hours

  const monthlyElastic = provisionedHours * pricePerHour * SYSTEM.daysPerMonth
  const monthlyFixed = fixedHours * pricePerHour * SYSTEM.daysPerMonth

  return {
    capacity,
    pricePerHour,
    peakInstances: peak,
    hours: rows,
    breachHours,
    neededInstanceHours: neededHours,
    provisionedInstanceHours: provisionedHours,
    fixedInstanceHours: fixedHours,
    // Share of the fixed-for-peak fleet that is not needed by traffic.
    wastePercent: round2(((fixedHours - neededHours) / fixedHours) * 100),
    monthlyElasticCost: round2(monthlyElastic),
    monthlyFixedCost: round2(monthlyFixed),
    monthlySavings: round2(monthlyFixed - monthlyElastic),
  }
}
