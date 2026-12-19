import { onDemandIaas, reservedIaas, paas, saas, onPremise } from './pricing.js'
import { recommend } from './recommend.js'
import { onPremTimeline, userBreakEvens } from './breakeven.js'
import { RATES, SYSTEM } from './config.js'

// The one function the whole app uses. Pure: same workload in, same answer out.
// `workload` must already be validated (see validate.js).
export function estimate(workload) {
  const { users, traffic, storageGb, dataOutGb } = workload

  const od = onDemandIaas(traffic, storageGb, dataOutGb)
  const options = {
    onDemandIaas: od.option,
    reservedIaas: reservedIaas(traffic, storageGb, dataOutGb),
    paas: paas(traffic, storageGb, dataOutGb),
    saas: saas(users),
    onPremise: onPremise(traffic),
  }

  const list = Object.values(options)
  const cheapest = list.reduce((a, b) => (b.total < a.total ? b : a))

  const peakRps = Math.max(...traffic)
  const breakEven = {
    users: userBreakEvens({ workload, peakRps, options }),
    onPrem: onPremTimeline({ workload, peakRps, options }),
  }

  return {
    workload,
    peakRps,
    parameters: { ...SYSTEM, targetUtilisationPercent: SYSTEM.targetUtilisation * 100, rates: RATES },
    options,
    cheapestOption: cheapest.key,
    recommendation: recommend(workload, options),
    // Elasticity is simulated for the cheapest on-demand IaaS VM size.
    elasticity: { vmSize: od.size.name, ...od.simulation },
    breakEven,
  }
}
