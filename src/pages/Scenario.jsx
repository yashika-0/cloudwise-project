import { useCallback, useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import ErrorBox from '../components/ErrorBox.jsx'
import Results from '../components/Results.jsx'
import { getScenario } from '../lib/api.js'
import { yesNo } from '../lib/format.js'
import { useLoad } from '../lib/useLoad.js'

export default function Scenario() {
  const { id } = useParams()
  const load = useCallback(() => getScenario(id), [id])
  const { loading, data, error } = useLoad(id, load)
  const [copied, setCopied] = useState(false)

  async function copyLink() {
    try {
      await navigator.clipboard.writeText(window.location.href)
      setCopied(true)
    } catch {
      window.prompt('Copy this link:', window.location.href)
    }
  }

  if (loading) return <div className="card"><p>Loading scenario...</p></div>
  if (error) {
    return (
      <>
        <ErrorBox error={error} />
        <p><Link to="/">Back to the calculator</Link></p>
      </>
    )
  }

  const w = data.workload
  return (
    <>
      <div className="card">
        <h1>{data.name}</h1>
        <p className="muted">Saved {new Date(data.createdAt).toLocaleString()} &middot; ID {data.id}</p>
        <div className="row">
          <button type="button" className="primary" onClick={copyLink}>{copied ? 'Link copied' : 'Copy shareable link'}</button>
          <Link className="button" to={`/compare?a=${data.id}`}>Compare with another scenario</Link>
          <Link className="button" to="/">New scenario</Link>
        </div>
        <h3>Workload</h3>
        <ul className="inline">
          <li>{w.users} users</li>
          <li>Peak {data.estimate.peakRps} req/s</li>
          <li>{w.storageGb} GB storage</li>
          <li>{w.dataOutGb} GB data out</li>
          <li>OS control: {yesNo(w.osControl)}</li>
          <li>Data on campus: {yesNo(w.campusData)}</li>
        </ul>
      </div>
      <Results estimate={data.estimate} />
    </>
  )
}
