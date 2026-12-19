import { buildReport, pdfSafe } from './reportModel.js'

// Draws the report described by reportModel.js into an A4 PDF, entirely in the browser.
// jsPDF and jspdf-autotable are imported only when a report is generated, so they are
// not part of the initial page load.

// Page layout in millimetres
const PAGE_W = 210
const PAGE_H = 297
const MARGIN = 15
const WIDTH = PAGE_W - 2 * MARGIN
const TOP = 22 // first content line on every page after the header
const BOTTOM = 282 // content stops here; the footer sits below

const BRAND = [29, 78, 216]
const DARK = [31, 41, 55]
const MUTED = [107, 114, 128]
const LINE = [229, 231, 235]
const LABEL_BG = [248, 250, 252]
const HIGHLIGHT = { good: [220, 252, 231], bad: [254, 226, 226] }

const KEEP_TOGETHER_MAX_ROWS = 12 // tables up to this size are never split across pages
// Text that comes right before one of these stays on the same page as it.
const ATTACH_TO = new Set(['table', 'kv', 'grid', 'subheading'])
const PT_TO_MM = 0.3528
const lineHeight = (size) => size * PT_TO_MM * 1.3

export async function renderReport(report) {
  const [{ jsPDF }, tableLib] = await Promise.all([import('jspdf'), import('jspdf-autotable')])
  const autoTable = tableLib.autoTable ?? tableLib.default

  // Streams are left uncompressed: the report is small, and plain text keeps it easy to test.
  const doc = new jsPDF({ unit: 'mm', format: 'a4', compress: false })
  doc.setProperties({
    title: `${report.title} report - ${report.reportDate}`,
    subject: report.subtitle,
    author: report.title,
    creator: report.title,
  })

  let y = MARGIN
  // Headings wait here until the content under them is placed, so a heading is never
  // left alone at the bottom of a page.
  let pending = []

  const style = (size, fontStyle = 'normal', color = DARK) => {
    doc.setFont('helvetica', fontStyle)
    doc.setFontSize(size)
    doc.setTextColor(...color)
  }
  const newPage = () => {
    doc.addPage()
    y = TOP
  }
  const ensure = (height) => {
    if (y + height > BOTTOM) newPage()
  }
  // Make room for the waiting headings plus the first `contentHeight` mm of what follows
  // them (moving to a new page if needed), then draw the headings.
  const place = (contentHeight) => {
    const total = pending.reduce((sum, p) => sum + p.height, 0) + contentHeight
    if (y + total > BOTTOM && y > TOP + 0.5) newPage()
    pending.forEach((p) => p.draw())
    pending = []
  }
  const tableMargin = { top: TOP, bottom: PAGE_H - BOTTOM, left: MARGIN, right: MARGIN }

  // Wrapped text that may continue onto the next page line by line.
  // With `attach`, the text is held back like a heading so it stays on the same page as
  // the table that follows it.
  const paragraph = (str, { size = 10, fontStyle = 'normal', color = DARK, indent = 0, after = 2, attach = false } = {}) => {
    style(size, fontStyle, color)
    const lh = lineHeight(size)
    const lines = doc.splitTextToSize(pdfSafe(str), WIDTH - indent)
    const drawLines = (placeFirst) => {
      lines.forEach((line, i) => {
        if (i === 0 && placeFirst) place(lh * Math.min(2, lines.length)) // never strand a single line
        else ensure(lh)
        style(size, fontStyle, color)
        doc.text(line, MARGIN + indent, y, { baseline: 'top' })
        y += lh
      })
      y += after
    }
    if (attach) pending.push({ height: lines.length * lh + after, draw: () => drawLines(false) })
    else drawLines(true)
  }

  const bullets = (items) => {
    const size = 10
    const lh = lineHeight(size)
    items.forEach((item, n) => {
      style(size)
      const lines = doc.splitTextToSize(pdfSafe(item), WIDTH - 6)
      lines.forEach((line, i) => {
        if (n === 0 && i === 0) place(lh)
        else ensure(lh)
        style(size)
        if (i === 0) {
          doc.setFillColor(...DARK)
          doc.circle(MARGIN + 1.6, y + lh / 2 - 0.2, 0.6, 'F')
        }
        doc.text(line, MARGIN + 5, y, { baseline: 'top' })
        y += lh
      })
      y += 1.2
    })
    y += 1.5
  }

  const heading = (str) => {
    pending.push({
      height: 14,
      draw: () => {
        y += 3
        style(14, 'bold', BRAND)
        doc.text(pdfSafe(str), MARGIN, y, { baseline: 'top' })
        y += 7
        doc.setDrawColor(...BRAND)
        doc.setLineWidth(0.4)
        doc.line(MARGIN, y, MARGIN + WIDTH, y)
        y += 4
      },
    })
  }

  const subheading = (str) => {
    pending.push({
      height: 7,
      draw: () => {
        y += 1
        style(10.5, 'bold')
        doc.text(pdfSafe(str), MARGIN, y, { baseline: 'top' })
        y += 6
      },
    })
  }

  // Draw a table. Short tables are measured on a scratch page first, so they move to
  // the next page whole (with their heading). Longer tables split between rows and
  // repeat their header row on every page.
  const baseTable = (options, rowCount) => {
    const full = {
      margin: tableMargin,
      tableWidth: WIDTH,
      theme: 'grid',
      rowPageBreak: 'avoid',
      showHead: 'everyPage',
      styles: { font: 'helvetica', fontSize: 9, cellPadding: 2, textColor: DARK, lineColor: LINE, lineWidth: 0.2, overflow: 'linebreak' },
      ...options,
    }
    let firstChunk = 40 // header row plus a few body rows
    if (rowCount <= KEEP_TOGETHER_MAX_ROWS) {
      const scratch = new jsPDF({ unit: 'mm', format: 'a4' })
      autoTable(scratch, { ...full, startY: TOP })
      if (scratch.getNumberOfPages() === 1) firstChunk = scratch.lastAutoTable.finalY - TOP
    }
    place(firstChunk)
    autoTable(doc, { ...full, startY: y })
    y = doc.lastAutoTable.finalY + 5
  }

  const keyValueTable = (rows) =>
    baseTable({
      body: rows.map(([k, v]) => [pdfSafe(k), pdfSafe(v)]),
      styles: { font: 'helvetica', fontSize: 9.5, cellPadding: 2.2, textColor: DARK, lineColor: LINE, lineWidth: 0.2 },
      columnStyles: { 0: { fontStyle: 'bold', cellWidth: 75, fillColor: LABEL_BG }, 1: { cellWidth: WIDTH - 75 } },
    }, rows.length)

  const gridTable = (rows) =>
    baseTable({
      body: rows.map((r) => r.map(pdfSafe)),
      styles: { font: 'helvetica', fontSize: 8.5, cellPadding: 1.8, textColor: DARK, lineColor: LINE, lineWidth: 0.2, halign: 'center' },
    }, rows.length)

  const dataTable = (block) => {
    const align = block.align ?? []
    const highlight = new Set(block.highlightRows ?? [])
    const fill = HIGHLIGHT[block.highlight] ?? HIGHLIGHT.good
    baseTable({
      head: [block.head.map(pdfSafe)],
      body: block.body.map((r) => r.map(pdfSafe)),
      headStyles: { fillColor: BRAND, textColor: [255, 255, 255], fontStyle: 'bold' },
      columnStyles: Object.fromEntries((block.widths ?? []).map((w, i) => [i, { cellWidth: w }])),
      didParseCell: (data) => {
        if (align[data.column.index]) data.cell.styles.halign = align[data.column.index]
        if (data.section === 'body' && highlight.has(data.row.index)) data.cell.styles.fillColor = fill
      },
    }, block.body.length)
  }

  // ---- title block (first page only)
  style(26, 'bold', BRAND)
  doc.text(pdfSafe(report.title), MARGIN, y, { baseline: 'top' })
  y += 12
  style(13)
  doc.text(pdfSafe(report.subtitle), MARGIN, y, { baseline: 'top' })
  y += 7
  style(10, 'normal', MUTED)
  doc.text(pdfSafe(`Report date: ${report.reportDate}`), MARGIN, y, { baseline: 'top' })
  y += 6
  paragraph(report.intro, { size: 9, color: MUTED, after: 1 })
  doc.setDrawColor(...LINE)
  doc.setLineWidth(0.3)
  doc.line(MARGIN, y, MARGIN + WIDTH, y)
  y += 2

  // ---- sections
  for (const section of report.sections) {
    heading(section.heading)
    section.blocks.forEach((block, i) => {
      const attach = ATTACH_TO.has(section.blocks[i + 1]?.type)
      switch (block.type) {
        case 'subheading': subheading(block.text); break
        case 'text': paragraph(block.text, { fontStyle: block.bold ? 'bold' : 'normal', attach }); break
        case 'note': paragraph(block.text, { size: 8.5, color: MUTED, attach }); break
        case 'bullets': bullets(block.items); break
        case 'kv': keyValueTable(block.rows); break
        case 'grid': gridTable(block.rows); break
        case 'table': dataTable(block); break
        default: break
      }
    })
  }

  place(0) // draw any heading that has no content after it

  // ---- header and footer on every page, now that the page count is known
  const pages = doc.getNumberOfPages()
  for (let p = 1; p <= pages; p++) {
    doc.setPage(p)
    if (p > 1) {
      style(8.5, 'bold', BRAND)
      doc.text(pdfSafe(report.title), MARGIN, 10, { baseline: 'top' })
      style(8.5, 'normal', MUTED)
      doc.text(pdfSafe(report.subtitle), PAGE_W - MARGIN, 10, { baseline: 'top', align: 'right' })
      doc.setDrawColor(...LINE)
      doc.setLineWidth(0.3)
      doc.line(MARGIN, 15, PAGE_W - MARGIN, 15)
    }
    doc.setDrawColor(...LINE)
    doc.setLineWidth(0.3)
    doc.line(MARGIN, 287, PAGE_W - MARGIN, 287)
    style(8.5, 'normal', MUTED)
    doc.text(pdfSafe(`CloudWise report - ${report.reportDate}`), MARGIN, 289.5, { baseline: 'top' })
    doc.text(`Page ${p} of ${pages}`, PAGE_W - MARGIN, 289.5, { baseline: 'top', align: 'right' })
  }

  return doc
}

// Build the PDF for an estimate that is already calculated. No pricing is recomputed here.
export async function createReportPdf(estimate, date = new Date()) {
  const report = buildReport(estimate, date)
  const doc = await renderReport(report)
  return { doc, fileName: report.fileName }
}

// Generate the report and hand it to the browser as a file download.
export async function downloadReport(estimate, date = new Date()) {
  const { doc, fileName } = await createReportPdf(estimate, date)
  const blob = new Blob([doc.output('arraybuffer')], { type: 'application/pdf' })
  const url = URL.createObjectURL(blob)
  const link = document.createElement('a')
  link.href = url
  link.download = fileName
  link.style.display = 'none'
  document.body.appendChild(link)
  link.click()
  link.remove()
  setTimeout(() => URL.revokeObjectURL(url), 1000)
  return fileName
}
