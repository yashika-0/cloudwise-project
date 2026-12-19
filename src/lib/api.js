// Thin wrappers around fetch. Every failure becomes an Error with a readable message
// (and optional `details` list) that the UI shows in an ErrorBox.

async function request(url, options) {
  let res
  try {
    res = await fetch(url, options)
  } catch {
    throw new Error('Cannot reach the server. Check your internet connection and try again.')
  }

  let data = null
  try {
    data = await res.json()
  } catch {
    // not JSON
  }

  if (!res.ok) {
    const err = new Error(data?.error || `Request failed (status ${res.status}).`)
    err.details = data?.details || []
    throw err
  }
  if (data === null) {
    throw new Error('The API did not answer with JSON. When running locally, start the app with "vercel dev" so /api works.')
  }
  return data
}

const jsonPost = (body) => ({
  method: 'POST',
  headers: { 'Content-Type': 'application/json' },
  body: JSON.stringify(body),
})

export const estimateWorkload = (workload) => request('/api/estimate', jsonPost(workload))
export const saveScenario = (name, workload) => request('/api/scenarios', jsonPost({ name, workload }))
export const listScenarios = () => request('/api/scenarios')
export const getScenario = (id) => request(`/api/scenarios/${encodeURIComponent(id)}`)
