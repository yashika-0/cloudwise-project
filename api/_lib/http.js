// Small helpers shared by the API routes. The _lib folder is not deployed as a route.

export function sendError(res, status, message, details) {
  const body = { error: message }
  if (details) body.details = details
  res.status(status).json(body)
}

export function methodNotAllowed(res, allowed) {
  res.setHeader('Allow', allowed.join(', '))
  sendError(res, 405, `Method not allowed. Use ${allowed.join(' or ')}.`)
}

// Vercel parses JSON bodies for us when the Content-Type is application/json.
// If the body arrives as a string (other content types), try to parse it ourselves.
// Returns { ok: true, body } or { ok: false }.
export function readJsonBody(req) {
  const raw = req.body
  if (raw === undefined || raw === null || raw === '') return { ok: false }
  if (typeof raw === 'string') {
    try {
      return { ok: true, body: JSON.parse(raw) }
    } catch {
      return { ok: false }
    }
  }
  return { ok: true, body: raw }
}
