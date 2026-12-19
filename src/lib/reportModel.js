import { hourLabel, yesNo } from './format.js'

// Turns the estimate that is already on screen into a plain description of the PDF:
// headings, key/value lists, bullet lists and tables. It does NO pricing maths:
// every number comes straight from the estimate object it is given, and anything
// missing is shown as "N/A" or a short "not available" note instead of crashing.
// pdfReport.js turns this description into the actual PDF.

const OPTION_ORDER = ['onDemandIaas', 'reservedIaas', 'paas', 'saas', 'onPremise']
const OPTION_NAMES = {
  onDemandIaas: 'On-demand IaaS',
  reservedIaas: 'Reserved IaaS',
  paas: 'PaaS',
  saas: 'SaaS',
  onPremise: 'On-premise',
}
const NA = 'N/A'

const isNum = (v) => typeof v === 'number' && Number.isFinite(v)
const isObj = (v) => v !== null && typeof v === 'object' && !Array.isArray(v)

// The built-in PDF fonts only cover Western (Latin-1) characters. Swap the few
// characters we can (rupee sign, fancy dashes and quotes) and show '?' for the rest,
// so text such as a pasted name can never produce garbled output.
export function pdfSafe(value) {
  return String(value)
    .replace(/\u20B9/g, 'Rs ')
    .replace(/[\u2013\u2014\u2212]/g, '-')
    .replace(/[\u2018\u2019]/g, "'")
    .replace(/[\u201C\u201D]/g, '"')
    .replace(/\u2264/g, '<=')
    .replace(/\u2265/g, '>=')
    .replace(/\u2026/g, '...')
    .replace(/[^\x20-\x7E\xA0-\xFF]/g, '?')
}

const fmt = (n, max = 2) => n.toLocaleString('en-IN', { minimumFractionDigits: 0, maximumFractionDigits: max })
const rs = (n) => (isNum(n) ? `Rs ${fmt(n)}` : NA) // the built-in fonts have no rupee sign, so "Rs"
const num = (n) => (isNum(n) ? fmt(n) : NA)
const text = (v) => (v === undefined || v === null || v === '' ? NA : pdfSafe(v))
const yn = (v) => (typeof v === 'boolean' ? yesNo(v) : NA)
const list = (v) => (Array.isArray(v) ? v : [])

export function formatReportDate(date) {
  return date.toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric' })
}

export function reportFileName(date) {
  const p = (n) => String(n).padStart(2, '0')
  return `cloudwise-report-${date.getFullYear()}-${p(date.getMonth() + 1)}-${p(date.getDate())}.pdf`
}

const note = (t) => ({ type: 'note', text: t })
const unavailable = (what) => note(`${what} is not available for this estimate.`)
const bulletsOrNote = (items, what) => (items.length > 0 ? { type: 'bullets', items: items.map(pdfSafe) } : unavailable(what))

// ---------------------------------------------------------------- sections

function workloadSection(est) {
  const w = isObj(est.workload) ? est.workload : null
  const blocks = []
  if (!w) {
    blocks.push(unavailable('Workload information'))
    return { heading: 'Workload inputs', blocks }
  }
  blocks.push({
    type: 'kv',
    rows: [
      ['Users', num(w.users)],
      ['Peak traffic (req/s)', num(est.peakRps)],
      ['Storage (GB)', num(w.storageGb)],
      ['Data transferred out per month (GB)', num(w.dataOutGb)],
      ['OS-level control needed', yn(w.osControl)],
      ['Data must stay on campus', yn(w.campusData)],
    ],
  })
  blocks.push({ type: 'subheading', text: 'Requests per second at each hour (hour 0 = midnight)' })
  if (Array.isArray(w.traffic) && w.traffic.length === 24) {
    const perRow = 6
    const rows = []
    for (let start = 0; start < 24; start += perRow) {
      rows.push(w.traffic.slice(start, start + perRow).map((rps, i) => `${hourLabel(start + i)}  ${num(rps)}`))
    }
    blocks.push({ type: 'grid', rows })
  } else {
    blocks.push(unavailable('The hourly traffic curve'))
  }
  return { heading: 'Workload inputs', blocks }
}

function recommendationSection(est) {
  const rec = est.recommendation
  const blocks = []
  if (!isObj(rec)) {
    blocks.push(unavailable('The recommendation'))
    return { heading: 'Recommendation', blocks }
  }
  blocks.push({
    type: 'kv',
    rows: [
      ['Recommended service model', text(rec.serviceModel)],
      ['Recommended deployment model', text(rec.deploymentModel)],
    ],
  })
  blocks.push({ type: 'subheading', text: `Why ${text(rec.serviceModel)}?` })
  blocks.push(bulletsOrNote(list(rec.serviceReasons), 'The explanation'))
  blocks.push({ type: 'subheading', text: `Why ${text(rec.deploymentModel)} cloud?` })
  blocks.push(bulletsOrNote(list(rec.deploymentReasons), 'The explanation'))
  return { heading: 'Recommendation', blocks }
}

function costSection(est) {
  const options = isObj(est.options) ? est.options : null
  const blocks = []
  if (!options) {
    blocks.push(unavailable('The cost comparison'))
    return { heading: 'Monthly cost comparison', blocks }
  }
  const cheapestKey = est.cheapestOption
  const body = []
  const highlightRows = []
  OPTION_ORDER.forEach((key) => {
    const o = isObj(options[key]) ? options[key] : {}
    const name = text(o.name ?? OPTION_NAMES[key])
    if (key === cheapestKey) highlightRows.push(body.length)
    body.push([key === cheapestKey ? `${name} (cheapest)` : name, rs(o.compute), rs(o.storage), rs(o.transfer), rs(o.total)])
  })
  blocks.push({
    type: 'table',
    head: ['Option', 'Compute', 'Storage', 'Transfer', 'Total / month'],
    body,
    align: ['left', 'right', 'right', 'right', 'right'],
    highlightRows,
    highlight: 'good',
    widths: [54, 28, 28, 28, 42],
  })

  const cheapest = isObj(options[cheapestKey]) ? options[cheapestKey] : null
  blocks.push({
    type: 'text',
    bold: true,
    text: cheapest
      ? `Cheapest option: ${text(cheapest.name)} at ${rs(cheapest.total)} per month.`
      : 'Cheapest option: not available for this estimate.',
  })
  const basis = OPTION_ORDER.filter((key) => isObj(options[key]) && options[key].detail)
  if (basis.length > 0) {
    blocks.push({ type: 'subheading', text: 'How each option is sized' })
    blocks.push({ type: 'bullets', items: basis.map((key) => `${text(options[key].name)}: ${text(options[key].detail)}`) })
  }
  blocks.push(note(
    'The cheapest option is not always the recommended one: the recommendation also depends on OS control and data location. ' +
    'SaaS includes storage and transfer; on-premise has no provider charge for them.',
  ))
  return { heading: 'Monthly cost comparison', blocks }
}

function elasticitySection(est) {
  const el = est.elasticity
  const blocks = []
  if (!isObj(el)) {
    blocks.push(unavailable('The elasticity simulation'))
    return { heading: 'Elasticity simulation', blocks }
  }
  const delay = est.parameters?.scaleUpDelayHours
  blocks.push(note(
    `Instances needed each hour vs. a fixed fleet sized for the peak, using the cheapest on-demand VM (${text(el.vmSize)}). ` +
    (isNum(delay) ? `Scale-up takes ${delay} hour(s), so a sudden rise is served late.` : 'Scale-up is delayed, so a sudden rise is served late.'),
  ))
  const breachCount = Array.isArray(el.breachHours) ? el.breachHours.length : null
  blocks.push({
    type: 'kv',
    rows: [
      ['Over-provisioning waste', isNum(el.wastePercent) ? `${fmt(el.wastePercent)}% of a fixed peak fleet is idle` : NA],
      ['Saved by scaling', isNum(el.monthlySavings) ? `${rs(el.monthlySavings)} per month` : NA],
      ['Fixed fleet cost (sized for peak)', isNum(el.monthlyFixedCost) ? `${rs(el.monthlyFixedCost)} per month` : NA],
      ['Elastic cost', isNum(el.monthlyElasticCost) ? `${rs(el.monthlyElasticCost)} per month` : NA],
      ['Peak instances', num(el.peakInstances)],
      ['SLA breach hours', breachCount === null ? NA : `${breachCount} per day, caused by the scale-up delay`],
    ],
  })

  const hours = list(el.hours)
  blocks.push({ type: 'subheading', text: 'SLA breach hours' })
  if (breachCount === null) {
    blocks.push(unavailable('The SLA breach list'))
  } else if (breachCount === 0) {
    blocks.push({ type: 'text', text: 'No breaches: capacity was always ready in time.' })
  } else {
    blocks.push({
      type: 'bullets',
      items: hours
        .filter((r) => r.breach)
        .map((r) => `${hourLabel(r.hour)} to ${hourLabel((r.hour + 1) % 24)}: traffic ${num(r.rps)} req/s needs ${num(r.needed)} instance(s) but only ${num(r.provisioned)} running.`),
    })
  }

  blocks.push({ type: 'subheading', text: 'Hour-by-hour table' })
  if (hours.length === 0) {
    blocks.push(unavailable('The hour-by-hour table'))
  } else {
    blocks.push({
      type: 'table',
      head: ['Hour', 'Req/s', 'Needed', 'Running', 'Fixed', 'SLA'],
      body: hours.map((r) => [hourLabel(r.hour), num(r.rps), num(r.needed), num(r.provisioned), num(r.fixed), r.breach ? 'BREACH' : 'ok']),
      align: ['left', 'right', 'right', 'right', 'right', 'left'],
      highlightRows: hours.map((r, i) => (r.breach ? i : -1)).filter((i) => i >= 0),
      highlight: 'bad',
      widths: [40, 28, 28, 28, 28, 28],
    })
  }
  return { heading: 'Elasticity simulation', blocks }
}

const STATUS_LABEL = { within: 'Within horizon', beyond: 'Beyond horizon', none: 'No crossover' }

function usersDetail(c, currentUsers) {
  if (!c.withinUserLimit) return 'SaaS stays cheaper for every allowed user count.'
  const now = c.saasCheaperNow ? 'SaaS is cheaper or equal.' : `${text(c.name)} is cheaper.`
  return `SaaS is no dearer up to ${num(c.saasNotDearerUpToUsers)} users; above that ${text(c.name)} is cheaper. At ${num(currentUsers)} users, ${now}`
}

function onPremDetail(c, horizon) {
  if (c.status === 'within') return `Break-even at month ${num(c.breakEvenMonth)}, inside the ${num(horizon)}-month horizon: on-premise is cheaper after that.`
  if (c.status === 'beyond') return `Crossover would be at month ${num(c.breakEvenMonth)}, after the ${num(horizon)}-month horizon: no break-even within ${num(horizon)} months, cloud stays cheaper.`
  if (c.status === 'none') return 'This cloud option costs less per month than on-premise upkeep alone, so it stays cheaper at every month.'
  return NA
}

function breakEvenSection(est) {
  const be = est.breakEven
  const blocks = []
  if (!isObj(be)) {
    blocks.push(unavailable('The break-even analysis'))
    return { heading: 'Break-even analysis', blocks }
  }
  blocks.push(note(
    'Cost only: it ignores SLA breaches, and the recommendation also depends on OS control and data location. ' +
    'SaaS includes storage and transfer; on-premise has no provider charge for them.',
  ))

  // A: SaaS vs the other models, by number of users
  blocks.push({ type: 'subheading', text: 'A. SaaS vs the other models, by number of users' })
  const u = be.users
  if (!isObj(u) || !Array.isArray(u.comparisons)) {
    blocks.push(unavailable('The user break-even analysis'))
  } else {
    blocks.push({
      type: 'text',
      text: `SaaS costs ${rs(u.perUserPrice)} per user per month. The other models do not depend on the user count here ` +
        '(traffic, storage and transfer are held at your values), so SaaS crosses each of them once.',
    })
    blocks.push({
      type: 'table',
      head: ['SaaS vs', 'Monthly total', 'Break-even users', 'Result'],
      body: u.comparisons.map((c) => [
        text(c.name),
        rs(c.monthlyTotal),
        c.withinUserLimit ? num(c.breakEvenUsers) : 'above the user limit',
        usersDetail(c, u.currentUsers),
      ]),
      align: ['left', 'right', 'right', 'left'],
      widths: [30, 30, 28, 92],
    })
  }

  // B: on-premise vs cloud over time
  blocks.push({ type: 'subheading', text: `B. On-premise vs cloud, cumulative cost over ${num(be.onPrem?.horizonMonths)} months` })
  const t = be.onPrem
  if (!isObj(t) || !Array.isArray(t.comparisons)) {
    blocks.push(unavailable('The on-premise timeline'))
  } else {
    blocks.push({
      type: 'kv',
      rows: [
        ['On-premise servers', num(t.servers)],
        ['Upfront cost (paid at month 0)', rs(t.upfront)],
        ['Upkeep per month', rs(t.upkeepPerMonth)],
        ['Horizon (on-premise amortisation period)', `${num(t.horizonMonths)} months`],
      ],
    })
    blocks.push({
      type: 'table',
      head: ['On-premise vs', 'Cloud monthly total', 'Status', 'Result'],
      body: t.comparisons.map((c) => [text(c.name), rs(c.monthlyTotal), STATUS_LABEL[c.status] ?? NA, onPremDetail(c, t.horizonMonths)]),
      align: ['left', 'right', 'left', 'left'],
      widths: [30, 32, 28, 90],
    })
    blocks.push(note(
      'Assumes constant workload and prices, 30-day months, no resale value, discounting or hardware refresh. ' +
      `The ${num(t.horizonMonths)}-month horizon is the on-premise amortisation period from the rate card.`,
    ))
  }
  return { heading: 'Break-even analysis', blocks }
}

// ------------------------------------------------------------------- report

export function buildReport(estimate, date = new Date()) {
  const est = isObj(estimate) ? estimate : {}
  const p = est.parameters
  const intro =
    'Monthly costs use the (fictional) ABES Cloud rate card' +
    (isNum(p?.daysPerMonth) ? ` and a ${p.daysPerMonth}-day month` : '') +
    (isNum(p?.targetUtilisationPercent) ? `; each instance is planned at ${p.targetUtilisationPercent}% utilisation` : '') +
    '.'
  return {
    title: 'CloudWise',
    subtitle: 'Cloud cost and deployment report',
    reportDate: formatReportDate(date),
    fileName: reportFileName(date),
    intro,
    sections: [workloadSection(est), recommendationSection(est), costSection(est), elasticitySection(est), breakEvenSection(est)],
  }
}
