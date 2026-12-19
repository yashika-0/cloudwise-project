import { RATES, SYSTEM } from './config.js'
import { instancesNeeded, simulate } from './scaling.js'

export const round2 = (n) => Math.round(n * 100) / 100

// Build one option object. total = compute + storage + transfer.
function makeOption(key, name, detail, compute, storage, transfer) {
  const c = round2(compute)
  const s = round2(storage)
  const t = round2(transfer)
  return { key, name, detail, compute: c, storage: s, transfer: t, total: round2(c + s + t) }
}

export const storageCost = (gb) => gb * RATES.storagePerGbMonth
export const transferCost = (gb) => gb * RATES.transferPerGb

// On-demand IaaS: elastic (pay per provisioned instance-hour). Try all three VM sizes, keep the cheapest.
export function onDemandIaas(traffic, storageGb, dataOutGb) {
  const sizes = RATES.iaasSizes.map((size) => {
    const sim = simulate(traffic, size.capacity, size.pricePerHour)
    return { size, sim, compute: sim.monthlyElasticCost }
  })
  const best = sizes.reduce((a, b) => (b.compute < a.compute ? b : a)) // ties keep the smaller VM
  const option = makeOption(
    'onDemandIaas',
    'On-demand IaaS',
    `VM ${best.size.name}, up to ${best.sim.peakInstances} instance(s), ${best.sim.provisionedInstanceHours} instance-hours/day`,
    best.compute,
    storageCost(storageGb),
    transferCost(dataOutGb),
  )
  option.sizeComparison = sizes.map((s) => ({ size: s.size.key, name: s.size.name, compute: s.compute }))
  return { option, size: best.size, simulation: best.sim }
}

// Reserved IaaS: instances sized for the peak, running (and billed) all 720 hours at 40% off.
export function reservedIaas(traffic, storageGb, dataOutGb) {
  const peakRps = Math.max(...traffic)
  const sizes = RATES.iaasSizes.map((size) => {
    const count = instancesNeeded(peakRps, size.capacity)
    const compute = count * size.pricePerHour * (1 - RATES.reservedDiscount) * SYSTEM.hoursPerMonth
    return { size, count, compute }
  })
  const best = sizes.reduce((a, b) => (b.compute < a.compute ? b : a))
  return makeOption(
    'reservedIaas',
    'Reserved IaaS',
    `${best.count} x ${best.size.name}, all ${SYSTEM.hoursPerMonth} hours, ${RATES.reservedDiscount * 100}% off`,
    best.compute,
    storageCost(storageGb),
    transferCost(dataOutGb),
  )
}

// PaaS: elastic like IaaS, but one fixed instance type (150 req/s, Rs 6/h).
export function paas(traffic, storageGb, dataOutGb) {
  const sim = simulate(traffic, RATES.paas.capacity, RATES.paas.pricePerHour)
  return makeOption(
    'paas',
    'PaaS',
    `up to ${sim.peakInstances} app instance(s), ${sim.provisionedInstanceHours} instance-hours/day`,
    sim.monthlyElasticCost,
    storageCost(storageGb),
    transferCost(dataOutGb),
  )
}

// SaaS: per-user subscription. Storage and transfer are bundled in the subscription (assumption).
export function saas(users) {
  return makeOption('saas', 'SaaS', `${users} user(s) x Rs ${RATES.saasPerUserPerMonth}`, users * RATES.saasPerUserPerMonth, 0, 0)
}

// On-premise: fixed servers sized for the peak at the same 70% utilisation.
// Per server per month = upfront / 36 months + upkeep. Own storage and bandwidth: no provider charge (assumption).
export function onPremise(traffic) {
  const peakRps = Math.max(...traffic)
  const servers = instancesNeeded(peakRps, RATES.onPrem.capacity)
  const perServer = RATES.onPrem.upfront / RATES.onPrem.months + RATES.onPrem.upkeepPerMonth
  return makeOption(
    'onPremise',
    'On-premise',
    `${servers} server(s) x (Rs ${RATES.onPrem.upfront} / ${RATES.onPrem.months} months + Rs ${RATES.onPrem.upkeepPerMonth} upkeep)`,
    servers * perServer,
    0,
    0,
  )
}
