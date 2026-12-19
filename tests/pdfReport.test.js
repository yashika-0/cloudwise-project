// Run with: npm test
// Covers the PDF export: what the report says (model), the real PDF file (jsPDF in Node),
// page splitting, graceful handling of missing data, and the download step.
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { RATES } from '../shared/config.js'
import { estimate } from '../shared/estimate.js'
import { TEMPLATES } from '../shared/templates.js'
import { createReportPdf, downloadReport, renderReport } from '../src/lib/pdfReport.js'
import { buildReport, pdfSafe, reportFileName } from '../src/lib/reportModel.js'

const DATE = new Date(2026, 11, 19) // 19 December 2026 (local time)
const erpWorkload = { users: 500, traffic: TEMPLATES.erp.traffic, storageGb: 100, dataOutGb: 50, osControl: false, campusData: false }
const foodWorkload = { users: 20, traffic: TEMPLATES.food.traffic, storageGb: 100, dataOutGb: 50, osControl: false, campusData: true }

// Every string in the report model, in one list.
function modelStrings(report) {
  const out = []
  const walk = (v) => {
    if (typeof v === 'string') out.push(v)
    else if (Array.isArray(v)) v.forEach(walk)
    else if (v && typeof v === 'object') Object.values(v).forEach(walk)
  }
  walk(report)
  return out
}
const modelText = (report) => modelStrings(report).join('\n')

// Every string drawn in the PDF: the (text) Tj operators of the uncompressed content streams.
function pdfStrings(arrayBuffer) {
  const raw = Buffer.from(arrayBuffer).toString('latin1')
  return [...raw.matchAll(/\(((?:\\.|[^\\)])*)\) Tj/g)].map((m) => m[1].replace(/\\([()\\])/g, '$1'))
}

function withRates(change, run) {
  const saved = structuredClone(RATES)
  try {
    change(RATES)
    return run()
  } finally {
    Object.assign(RATES, saved)
  }
}

// ---------------------------------------------------------------- the report model

test('report has every required section, in order, with title and date', () => {
  const r = buildReport(estimate(erpWorkload), DATE)
  assert.equal(r.title, 'CloudWise')
  assert.equal(r.reportDate, '19 December 2026')
  assert.equal(r.fileName, 'cloudwise-report-2026-12-19.pdf')
  assert.deepEqual(
    r.sections.map((s) => s.heading),
    ['Workload inputs', 'Recommendation', 'Monthly cost comparison', 'Elasticity simulation', 'Break-even analysis'],
  )
})

test('workload inputs: users, traffic, storage, transfer, OS control and campus data', () => {
  const r = buildReport(estimate({ ...foodWorkload, osControl: true }), DATE)
  const section = r.sections[0]
  const kv = Object.fromEntries(section.blocks.find((b) => b.type === 'kv').rows)
  assert.equal(kv['Users'], '20')
  assert.equal(kv['Peak traffic (req/s)'], '380')
  assert.equal(kv['Storage (GB)'], '100')
  assert.equal(kv['Data transferred out per month (GB)'], '50')
  assert.equal(kv['OS-level control needed'], 'Yes')
  assert.equal(kv['Data must stay on campus'], 'Yes')
  // all 24 hourly values are listed
  const grid = section.blocks.find((b) => b.type === 'grid')
  assert.equal(grid.rows.flat().length, 24)
  assert.equal(grid.rows[0][0], '00:00  10') // food template, hour 0
  assert.equal(grid.rows[3][5], '23:00  30')
})

test('recommendation shows both models and their reasons', () => {
  const est = estimate(foodWorkload) // campus data, peak 380 -> PaaS + Hybrid
  const r = buildReport(est, DATE)
  const text = modelText(r)
  assert.ok(text.includes(est.recommendation.serviceModel) && text.includes(est.recommendation.deploymentModel))
  for (const reason of [...est.recommendation.serviceReasons, ...est.recommendation.deploymentReasons]) {
    assert.ok(text.includes(reason), `missing reason: ${reason}`)
  }
})

test('cost comparison lists all five models with every cost part, and names the cheapest', () => {
  const est = estimate(erpWorkload)
  const r = buildReport(est, DATE)
  const table = r.sections[2].blocks.find((b) => b.type === 'table')
  assert.equal(table.body.length, 5)
  assert.deepEqual(table.head, ['Option', 'Compute', 'Storage', 'Transfer', 'Total / month'])
  // ERP, 500 users, 100 GB, 50 GB out (hand-worked in calc.test.js style): on-demand 5,040 + 200 + 250
  const onDemand = table.body.find((row) => row[0].startsWith('On-demand IaaS'))
  assert.deepEqual(onDemand.slice(1), ['Rs 5,040', 'Rs 200', 'Rs 250', 'Rs 5,490'])
  assert.deepEqual(table.body.find((row) => row[0] === 'SaaS').slice(1), ['Rs 75,000', 'Rs 0', 'Rs 0', 'Rs 75,000'])
  assert.ok(onDemand[0].endsWith('(cheapest)'))
  assert.deepEqual(table.highlightRows, [0])
  assert.ok(modelText(r).includes('Cheapest option: On-demand IaaS at Rs 5,490 per month.'))
})

test('elasticity: savings, waste percentage and SLA breach hours', () => {
  const est = estimate(erpWorkload)
  const text = modelText(buildReport(est, DATE))
  assert.ok(text.includes('52.08% of a fixed peak fleet is idle'))
  assert.ok(text.includes('Rs 6,480 per month')) // saved by scaling
  assert.ok(text.includes('4 per day, caused by the scale-up delay')) // 08, 09, 10 and 14 o'clock
  assert.ok(text.includes('14:00 to 15:00: traffic 230 req/s needs 4 instance(s) but only 3 running.'))
  const hourTable = buildReport(est, DATE).sections[3].blocks.find((b) => b.type === 'table')
  assert.equal(hourTable.body.length, 24)
  assert.deepEqual(hourTable.highlightRows, [8, 9, 10, 14])
})

test('elasticity with no breaches says so', () => {
  const est = estimate({ ...erpWorkload, traffic: Array(24).fill(100) })
  assert.ok(modelText(buildReport(est, DATE)).includes('No breaches: capacity was always ready in time.'))
})

test('break-even: user crossovers and the three on-premise statuses are all reported', () => {
  const est = estimate(erpWorkload) // 500 users: SaaS dearer than all four; reserved/paas/on-demand beyond horizon, SaaS within
  const text = modelText(buildReport(est, DATE))
  assert.ok(text.includes('SaaS costs Rs 150 per user per month'))
  assert.ok(text.includes('36.6')) // on-demand 5,490 / 150
  assert.ok(text.includes('Within horizon') && text.includes('Beyond horizon'))
  assert.ok(text.includes('Break-even at month 3.33, inside the 36-month horizon'))
  assert.ok(text.includes('no break-even within 36 months'))
  // "No crossover" appears when a cloud option stays below on-premise upkeep (campus food template, 20 users)
  const none = modelText(buildReport(estimate(foodWorkload), DATE))
  assert.ok(none.includes('No crossover'))
  assert.ok(none.includes('so it stays cheaper at every month'))
})

test('the report uses the estimate it is given and recalculates nothing', () => {
  const est = structuredClone(estimate(erpWorkload))
  est.options.paas.total = 123456.78
  est.elasticity.monthlySavings = 999999
  est.breakEven.users.comparisons[0].breakEvenUsers = 4242.42
  est.breakEven.onPrem.comparisons[0].breakEvenMonth = 17.5
  est.breakEven.onPrem.comparisons[0].status = 'within'
  const text = modelText(buildReport(est, DATE))
  assert.ok(text.includes('Rs 1,23,456.78')) // Indian digit grouping, as in the app
  assert.ok(text.includes('Rs 9,99,999 per month'))
  assert.ok(text.includes('4,242.42'))
  assert.ok(text.includes('month 17.5'))
  // the cost table shows the supplied PaaS total, not one recomputed from the rate card
  const costTable = buildReport(est, DATE).sections[2].blocks.find((b) => b.type === 'table')
  assert.equal(costTable.body.find((row) => row[0] === 'PaaS')[4], 'Rs 1,23,456.78')
  assert.ok(!costTable.body.flat().includes('Rs 6,570'))
})

test('report follows rate-card changes (no rates are hardcoded in the report)', () => {
  const doubled = withRates(
    (rates) => { rates.saasPerUserPerMonth = 300 },
    () => modelText(buildReport(estimate(erpWorkload), DATE)),
  )
  assert.ok(doubled.includes('SaaS costs Rs 300 per user per month'))
  assert.ok(doubled.includes('Rs 1,50,000')) // 500 users x 300
  assert.ok(modelText(buildReport(estimate(erpWorkload), DATE)).includes('Rs 150 per user per month')) // restored
})

// ---------------------------------------------------------------- missing data

test('missing estimate parts become "not available" notes, never errors', () => {
  for (const input of [undefined, null, {}, 'oops', []]) {
    const text = modelText(buildReport(input, DATE))
    assert.ok(text.includes('Workload information is not available'), String(input))
    assert.ok(text.includes('The break-even analysis is not available'), String(input))
    assert.ok(text.includes('The elasticity simulation is not available'), String(input))
  }
  const partial = estimate(erpWorkload)
  delete partial.breakEven
  delete partial.elasticity
  delete partial.recommendation
  const text = modelText(buildReport(partial, DATE))
  assert.ok(text.includes('The break-even analysis is not available'))
  assert.ok(text.includes('The recommendation is not available'))
  assert.ok(text.includes('Rs 5,490')) // the parts that exist are still reported
})

test('missing or invalid numbers show N/A', () => {
  const est = structuredClone(estimate(erpWorkload))
  est.options.paas.total = null
  est.options.saas.compute = Number.NaN
  est.elasticity.wastePercent = undefined
  delete est.options.onPremise
  delete est.cheapestOption
  const r = buildReport(est, DATE)
  const table = r.sections[2].blocks.find((b) => b.type === 'table')
  assert.equal(table.body.find((row) => row[0] === 'PaaS')[4], 'N/A')
  assert.equal(table.body.find((row) => row[0] === 'SaaS')[1], 'N/A')
  assert.equal(table.body.find((row) => row[0] === 'On-premise')[4], 'N/A') // still listed, as N/A
  assert.ok(modelText(r).includes('Cheapest option: not available'))
  assert.ok(modelText(r).includes('N/A'))
})

test('text the PDF fonts cannot draw is made safe', () => {
  assert.equal(pdfSafe('\u20B9 5,000'), 'Rs  5,000')
  assert.equal(pdfSafe('a\u2013b \u201Cq\u201D it\u2019s'), 'a-b "q" it\'s')
  assert.equal(pdfSafe('\u4F60\u597D'), '??')
  assert.equal(reportFileName(new Date(2026, 0, 5)), 'cloudwise-report-2026-01-05.pdf')
})

// ---------------------------------------------------------------- the real PDF

test('generated PDF is valid, multi-page, numbered, and holds every section and key values', async () => {
  const est = estimate(erpWorkload)
  const { doc, fileName } = await createReportPdf(est, DATE)
  assert.equal(fileName, 'cloudwise-report-2026-12-19.pdf')
  const bytes = doc.output('arraybuffer')
  const head = Buffer.from(bytes).toString('latin1')
  assert.ok(head.startsWith('%PDF-') && head.trimEnd().endsWith('%%EOF'))

  const pages = doc.getNumberOfPages()
  assert.ok(pages >= 3, `expected a multi-page report, got ${pages}`)
  const strings = pdfStrings(bytes)
  for (let p = 1; p <= pages; p++) assert.ok(strings.includes(`Page ${p} of ${pages}`), `page ${p} is not numbered`)

  for (const expected of [
    'CloudWise', 'Cloud cost and deployment report', 'Report date: 19 December 2026',
    'Workload inputs', 'Recommendation', 'Monthly cost comparison', 'Elasticity simulation', 'Break-even analysis',
    'Users', '500', 'On-demand IaaS (cheapest)', 'Rs 5,490', 'Rs 75,000', 'Rs 9,666.67',
    'Cheapest option: On-demand IaaS at Rs 5,490 per month.',
    '52.08% of a fixed peak fleet is idle', 'Rs 6,480 per month', 'BREACH',
    'Within horizon', 'Beyond horizon',
  ]) {
    assert.ok(strings.includes(expected), `PDF is missing: ${expected}`)
  }
})

test('every price, breach hour and break-even figure on screen also appears in the PDF', async () => {
  const est = estimate(foodWorkload)
  const { doc } = await createReportPdf(est, DATE)
  const strings = pdfStrings(doc.output('arraybuffer'))
  const fmt = (n) => `Rs ${n.toLocaleString('en-IN', { maximumFractionDigits: 2 })}`
  for (const o of Object.values(est.options)) assert.ok(strings.includes(fmt(o.total)), `${o.key} total`)
  for (const h of est.elasticity.breachHours) assert.ok(strings.some((s) => s.startsWith(`${String(h).padStart(2, '0')}:00 to `)), `breach hour ${h}`)
  for (const c of est.breakEven.users.comparisons) assert.ok(strings.includes(String(c.breakEvenUsers)), `${c.key} break-even users`)
  for (const c of est.breakEven.onPrem.comparisons.filter((x) => x.status !== 'none')) {
    assert.ok(strings.some((s) => s.includes(`month ${c.breakEvenMonth}`)), `${c.key} break-even month`)
  }
  assert.ok(strings.includes('No crossover'))
})

test('PDF is still produced when parts of the estimate are missing', async () => {
  const { doc } = await createReportPdf({}, DATE)
  const strings = pdfStrings(doc.output('arraybuffer'))
  assert.ok(doc.getNumberOfPages() >= 1)
  assert.ok(strings.some((s) => s.includes('is not available for this estimate')))
  assert.ok(strings.includes('Page 1 of 1'))
})

test('a long table splits between rows, repeats its header on every page, and loses nothing', async () => {
  const rows = Array.from({ length: 80 }, (_, i) => [`row-${i}`, `value-${i}`])
  const report = {
    title: 'CloudWise', subtitle: 'Test', reportDate: '1 January 2026', intro: 'Intro.',
    sections: [{ heading: 'Long table', blocks: [{ type: 'table', head: ['HeadCol1', 'HeadCol2'], body: rows, align: ['left', 'left'], widths: [90, 90] }] }],
  }
  const doc = await renderReport(report)
  const strings = pdfStrings(doc.output('arraybuffer'))
  const pages = doc.getNumberOfPages()
  assert.ok(pages >= 3, `80 rows should need several pages, got ${pages}`)
  assert.equal(strings.filter((s) => s === 'HeadCol1').length, pages) // header repeated on each page
  for (let i = 0; i < 80; i++) assert.equal(strings.filter((s) => s === `row-${i}`).length, 1, `row ${i} appears exactly once`)
})

test('a short table that does not fit is moved whole to the next page, with its heading', async () => {
  // Vary how much text comes before the table so it lands at different heights on the page.
  let moved = 0
  for (let n = 36; n <= 50; n++) {
    const filler = Array.from({ length: n }, (_, i) => `Filler line ${i} of text that pushes the next heading toward the page end.`)
    const report = {
      title: 'CloudWise', subtitle: 'Test', reportDate: '1 January 2026', intro: 'Intro.',
      sections: [
        { heading: 'Filler', blocks: [{ type: 'bullets', items: filler }] },
        { heading: 'Kept together', blocks: [{ type: 'table', head: ['KeepHead'], body: Array.from({ length: 8 }, (_, i) => [`keep-${i}`]), widths: [180] }] },
      ],
    }
    const doc = await renderReport(report)
    const pageOf = (match) => {
      for (let p = 1; p <= doc.getNumberOfPages(); p++) {
        if (pdfStringsOfPage(doc, p).some(match)) return p
      }
      return -1
    }
    const headingPage = pageOf((s) => s === 'Kept together')
    assert.ok(headingPage > 0)
    // the heading, the header row and all eight rows are always on one page: nothing is stranded
    assert.equal(pageOf((s) => s === 'KeepHead'), headingPage, `n=${n}: header row`)
    for (let i = 0; i < 8; i++) assert.equal(pageOf((s) => s === `keep-${i}`), headingPage, `n=${n}: keep-${i}`)
    if (headingPage > pageOf((s) => s.startsWith(`Filler line ${n - 1} `))) moved++
  }
  assert.ok(moved > 0, 'expected at least one case where the table had to move to the next page')
})

// Strings drawn on one page: split the uncompressed file on the page content boundaries.
function pdfStringsOfPage(doc, pageNumber) {
  const raw = Buffer.from(doc.output('arraybuffer')).toString('latin1')
  const streams = raw.split(/\nstream\n/).slice(1).map((s) => s.split('\nendstream')[0])
  const contentStreams = streams.filter((s) => s.includes(' Tj'))
  return contentStreams[pageNumber - 1] ? pdfStrings(Buffer.from(contentStreams[pageNumber - 1], 'latin1')) : []
}

// ---------------------------------------------------------------- the download

test('downloadReport hands the browser a PDF file with a dated name', async () => {
  const saved = { document: globalThis.document, create: URL.createObjectURL, revoke: URL.revokeObjectURL }
  let blob = null
  let revoked = null
  let anchor = null
  let appended = false
  URL.createObjectURL = (b) => { blob = b; return 'blob:cloudwise-test' }
  URL.revokeObjectURL = (u) => { revoked = u }
  globalThis.document = {
    createElement(tag) {
      anchor = { tag, style: {}, clicked: false, removed: false, click() { this.clicked = true }, remove() { this.removed = true } }
      return anchor
    },
    body: { appendChild() { appended = true } },
  }
  try {
    const name = await downloadReport(estimate(erpWorkload), DATE)
    assert.equal(name, 'cloudwise-report-2026-12-19.pdf')
    assert.equal(anchor.tag, 'a')
    assert.equal(anchor.download, 'cloudwise-report-2026-12-19.pdf')
    assert.equal(anchor.href, 'blob:cloudwise-test')
    assert.ok(appended && anchor.clicked && anchor.removed)
    assert.equal(blob.type, 'application/pdf')
    const bytes = Buffer.from(await blob.arrayBuffer())
    assert.equal(bytes.subarray(0, 5).toString('latin1'), '%PDF-')
    assert.ok(bytes.length > 10_000)
    assert.ok(pdfStrings(bytes).includes('Monthly cost comparison'))
    await new Promise((resolve) => setTimeout(resolve, 1100)) // the object URL is released after a moment
    assert.equal(revoked, 'blob:cloudwise-test')
  } finally {
    globalThis.document = saved.document
    URL.createObjectURL = saved.create
    URL.revokeObjectURL = saved.revoke
  }
})
