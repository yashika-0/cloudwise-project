import { RATES, SYSTEM } from './config.js'

// Every rule the engine uses. The "How We Decide" page prints this list,
// so the page can never drift from the code. Keep it in sync with recommend() below.
export const RULES = [
  {
    id: 'S1',
    area: 'Service model',
    rule: 'If you need OS-level control, choose IaaS.',
    why: 'Only IaaS gives you the operating system. PaaS and SaaS hide it.',
  },
  {
    id: 'S2',
    area: 'Service model',
    rule: 'If data must stay on campus (and no OS control is needed), SaaS is ruled out and PaaS is chosen.',
    why: 'SaaS stores your data in the vendor\'s cloud. PaaS can still run on a private platform.',
  },
  {
    id: 'S3',
    area: 'Service model',
    rule: 'Otherwise compare the monthly total of SaaS and PaaS. If SaaS costs the same or less, choose SaaS, else PaaS.',
    why: 'Both remove server management, so the cheaper one wins. SaaS wins ties because it needs the least effort.',
  },
  {
    id: 'D1',
    area: 'Deployment model',
    rule: 'If data does not need to stay on campus, choose Public cloud.',
    why: 'Nothing forces the data to stay in-house, and public cloud gives on-demand scaling with no upfront cost.',
  },
  {
    id: 'D2',
    area: 'Deployment model',
    rule: 'If data must stay on campus and the peak traffic fits on ONE on-premise server at 70% utilisation, choose Private cloud.',
    why: `One server serves ${RATES.onPrem.capacity} x ${SYSTEM.targetUtilisation * 100}% = ${RATES.onPrem.capacity * SYSTEM.targetUtilisation} req/s, so the campus can host it all.`,
  },
  {
    id: 'D3',
    area: 'Deployment model',
    rule: 'If data must stay on campus but the peak is more than one server can serve, choose Hybrid cloud.',
    why: 'Keep the data on campus, and use the public cloud for the extra capacity at peak hours.',
  },
]

export function recommend(workload, options) {
  const peakRps = Math.max(...workload.traffic)
  const onPremUsable = RATES.onPrem.capacity * SYSTEM.targetUtilisation
  const serviceReasons = []
  const deploymentReasons = []
  let serviceModel
  let deploymentModel

  // ---- Service model ----
  if (workload.osControl) {
    serviceModel = 'IaaS'
    serviceReasons.push('You need OS-level control, and only IaaS lets you manage the operating system (rule S1).')
  } else if (workload.campusData) {
    serviceModel = 'PaaS'
    serviceReasons.push('Your data must stay on campus, so vendor-hosted SaaS is ruled out (rule S2).')
    serviceReasons.push('You do not need OS control, so PaaS gives you scaling without managing servers.')
  } else {
    const saasTotal = options.saas.total
    const paasTotal = options.paas.total
    if (saasTotal <= paasTotal) {
      serviceModel = 'SaaS'
      serviceReasons.push(`SaaS costs Rs ${saasTotal} per month for ${workload.users} users, no more than PaaS at Rs ${paasTotal} (rule S3).`)
    } else {
      serviceModel = 'PaaS'
      serviceReasons.push(`PaaS costs Rs ${paasTotal} per month, cheaper than SaaS at Rs ${saasTotal} for ${workload.users} users (rule S3).`)
    }
    serviceReasons.push('You need no OS control and have no campus-data restriction, so a managed service fits.')
  }

  // ---- Deployment model ----
  if (!workload.campusData) {
    deploymentModel = 'Public'
    deploymentReasons.push('Data may live off campus, so the public cloud\'s on-demand scaling and pay-as-you-go pricing fit (rule D1).')
  } else if (peakRps <= onPremUsable) {
    deploymentModel = 'Private'
    deploymentReasons.push(`Data must stay on campus and your peak of ${peakRps} req/s fits on one on-premise server (${onPremUsable} req/s usable), so a private cloud is enough (rule D2).`)
  } else {
    deploymentModel = 'Hybrid'
    deploymentReasons.push(`Data must stay on campus, but your peak of ${peakRps} req/s is above one server's ${onPremUsable} req/s, so keep data on campus and burst to the public cloud at peak (rule D3).`)
  }

  return { serviceModel, deploymentModel, serviceReasons, deploymentReasons }
}
