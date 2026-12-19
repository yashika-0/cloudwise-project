import { Download } from 'lucide-react'
import { useState } from 'react'
import ErrorBox from './ErrorBox.jsx'

// Builds the PDF in the browser from the estimate that is already on screen.
// The PDF code (jsPDF) is loaded only when the button is clicked.
export default function ExportPdfButton({ estimate }) {
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState(null)

  async function exportPdf() {
    setBusy(true)
    setError(null)
    try {
      const { downloadReport } = await import('../lib/pdfReport.js')
      await downloadReport(estimate)
    } catch (err) {
      console.error('PDF export failed', err)
      setError(new Error('The PDF report could not be created. Please try again.'))
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="export-bar">
      <button type="button" onClick={exportPdf} disabled={busy || !estimate}>
        <Download size={16} aria-hidden="true" /> {busy ? 'Preparing PDF...' : 'Export PDF'}
      </button>
      <ErrorBox error={error} />
    </div>
  )
}
