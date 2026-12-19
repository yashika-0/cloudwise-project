// POST /api/estimate
// Body: workload JSON (see README). Returns the full cost breakdown as JSON.
import { estimate } from '../shared/estimate.js'
import { validateWorkload } from '../shared/validate.js'
import { methodNotAllowed, readJsonBody, sendError } from './_lib/http.js'

export default function handler(req, res) {
  if (req.method !== 'POST') return methodNotAllowed(res, ['POST'])

  const parsed = readJsonBody(req)
  if (!parsed.ok) return sendError(res, 400, 'Send a valid JSON body with Content-Type: application/json.')

  const check = validateWorkload(parsed.body)
  if (!check.ok) return sendError(res, 400, 'Invalid workload.', check.errors)

  res.status(200).json(estimate(check.workload))
}
