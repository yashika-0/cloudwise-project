import { TEMPLATES } from '../../shared/templates.js'

export default function WorkloadForm({ form, setForm, onSubmit, busy }) {
  const set = (field) => (e) => setForm({ ...form, [field]: e.target.type === 'checkbox' ? e.target.checked : e.target.value })

  const pickTemplate = (e) => {
    const key = e.target.value
    if (key === 'custom') return setForm({ ...form, template: 'custom' })
    setForm({ ...form, template: key, traffic: TEMPLATES[key].traffic.map(String) })
  }

  const setHour = (hour) => (e) => {
    const traffic = [...form.traffic]
    traffic[hour] = e.target.value
    setForm({ ...form, traffic, template: 'custom' })
  }

  return (
    <form
      className="card"
      onSubmit={(e) => {
        e.preventDefault()
        onSubmit()
      }}
    >
      <h2>Describe your workload</h2>

      <div className="grid3">
        <label>
          Number of users
          <input type="number" min="1" step="1" value={form.users} onChange={set('users')} />
        </label>
        <label>
          Storage (GB)
          <input type="number" min="0" step="any" value={form.storageGb} onChange={set('storageGb')} />
        </label>
        <label>
          Data transferred out per month (GB)
          <input type="number" min="0" step="any" value={form.dataOutGb} onChange={set('dataOutGb')} />
        </label>
      </div>

      <div className="checks">
        <label className="check">
          <input type="checkbox" checked={form.osControl} onChange={set('osControl')} />
          I need OS-level control (install my own software, tune the operating system)
        </label>
        <label className="check">
          <input type="checkbox" checked={form.campusData} onChange={set('campusData')} />
          Data must stay on campus
        </label>
      </div>

      <label>
        Traffic pattern (24-hour curve)
        <select value={form.template} onChange={pickTemplate}>
          {Object.entries(TEMPLATES).map(([key, t]) => (
            <option key={key} value={key}>{t.label}: {t.description}</option>
          ))}
          <option value="custom">Custom (edit the hourly values below)</option>
        </select>
      </label>

      <fieldset>
        <legend>Requests per second at each hour (hour 0 = midnight)</legend>
        <div className="hours">
          {form.traffic.map((value, hour) => (
            <label key={hour} className="hour">
              <span>{String(hour).padStart(2, '0')}:00</span>
              <input type="number" min="0" step="any" value={value} onChange={setHour(hour)} aria-label={`Requests per second at hour ${hour}`} />
            </label>
          ))}
        </div>
      </fieldset>

      <button type="submit" className="primary" disabled={busy}>
        {busy ? 'Calculating...' : 'Get recommendation and costs'}
      </button>
    </form>
  )
}
