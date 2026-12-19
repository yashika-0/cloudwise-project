import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import ErrorBox from '../components/ErrorBox.jsx'
import Results from '../components/Results.jsx'
import WorkloadForm from '../components/WorkloadForm.jsx'
import { estimateWorkload, saveScenario } from '../lib/api.js'
import { defaultForm, formToWorkload } from '../lib/form.js'

export default function Home() {
  const navigate = useNavigate()
  const [form, setForm] = useState(defaultForm)
  const [estimate, setEstimate] = useState(null)
  const [error, setError] = useState(null)
  const [busy, setBusy] = useState(false)
  const [name, setName] = useState('')
  const [saving, setSaving] = useState(false)
  const [saveError, setSaveError] = useState(null)

  async function calculate() {
    setBusy(true)
    setError(null)
    try {
      setEstimate(await estimateWorkload(formToWorkload(form)))
    } catch (err) {
      setEstimate(null)
      setError(err)
    } finally {
      setBusy(false)
    }
  }

  async function save(e) {
    e.preventDefault()
    setSaving(true)
    setSaveError(null)
    try {
      // Save exactly what was calculated (the server's cleaned-up copy of the workload).
      const saved = await saveScenario(name.trim() || 'Untitled scenario', estimate.workload)
      navigate(`/scenario/${saved.id}`)
    } catch (err) {
      setSaveError(err)
    } finally {
      setSaving(false)
    }
  }

  return (
    <>
      <div className="intro">
        <h1>Which cloud setup fits your startup?</h1>
        <p>
          Describe your workload and CloudWise recommends a service model and a deployment model, compares monthly costs
          on the (fictional) ABES Cloud rate card, and simulates elastic scaling over 24 hours.
        </p>
      </div>

      <WorkloadForm form={form} setForm={setForm} onSubmit={calculate} busy={busy} />
      <ErrorBox error={error} />

      {estimate && (
        <>
          <Results estimate={estimate} />
          <form className="card save" onSubmit={save}>
            <h2>Save this scenario</h2>
            <p className="muted">You get a shareable link, and you can compare it with another saved scenario.</p>
            <div className="row">
              <label className="grow">
                Scenario name
                <input type="text" maxLength="80" placeholder="e.g. Food app, 500 users" value={name} onChange={(e) => setName(e.target.value)} />
              </label>
              <button type="submit" className="primary" disabled={saving}>{saving ? 'Saving...' : 'Save and get link'}</button>
            </div>
            <ErrorBox error={saveError} />
          </form>
        </>
      )}
    </>
  )
}
