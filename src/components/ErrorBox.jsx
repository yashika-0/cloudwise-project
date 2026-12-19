import { AlertTriangle } from 'lucide-react'

export default function ErrorBox({ error }) {
  if (!error) return null
  return (
    <div className="error" role="alert">
      <AlertTriangle size={18} aria-hidden="true" />
      <div>
        <strong>{error.message || String(error)}</strong>
        {error.details?.length > 0 && (
          <ul>
            {error.details.map((d) => <li key={d}>{d}</li>)}
          </ul>
        )}
      </div>
    </div>
  )
}
