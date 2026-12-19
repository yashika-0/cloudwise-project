// Logic behind the scenario routes. Each handler receives `getSql` so tests can pass a fake database.
import { randomBytes } from 'node:crypto'
import { LIMITS } from '../../shared/config.js'
import { estimate } from '../../shared/estimate.js'
import { validateWorkload } from '../../shared/validate.js'
import { ensureTable } from './db.js'
import { methodNotAllowed, readJsonBody, sendError } from './http.js'

const ID_PATTERN = /^[A-Za-z0-9_-]{6,32}$/

// 6 random bytes -> 8 URL-safe characters, e.g. "k3Fq9_Zx". Hard to guess, easy to share.
const newId = () => randomBytes(6).toString('base64url')

// Turn any database problem into a friendly message. Details go to the server log only,
// so the connection string can never leak into a response.
function databaseError(res, err) {
  console.error('Scenario API error:', err?.message)
  if (err?.message === 'DATABASE_NOT_CONFIGURED') {
    return sendError(res, 500, 'The database is not configured on the server.')
  }
  return sendError(res, 500, 'Could not reach the database. Please try again.')
}

const toSummary = (row) => ({ id: row.id, name: row.name, createdAt: row.created_at })

// /api/scenarios  ->  GET = list recent scenarios, POST = save a new one
export async function listOrCreate(req, res, getSql) {
  if (req.method !== 'GET' && req.method !== 'POST') return methodNotAllowed(res, ['GET', 'POST'])

  if (req.method === 'POST') {
    const parsed = readJsonBody(req)
    if (!parsed.ok || typeof parsed.body !== 'object' || parsed.body === null) {
      return sendError(res, 400, 'Send a valid JSON body with Content-Type: application/json.')
    }
    const { name, workload } = parsed.body

    let cleanName = 'Untitled scenario'
    if (name !== undefined) {
      if (typeof name !== 'string' || name.trim().length === 0 || name.trim().length > LIMITS.maxNameLength) {
        return sendError(res, 400, `name must be 1 to ${LIMITS.maxNameLength} characters.`)
      }
      cleanName = name.trim()
    }

    const check = validateWorkload(workload)
    if (!check.ok) return sendError(res, 400, 'Invalid workload.', check.errors)

    try {
      const sql = getSql()
      await ensureTable(sql)
      const id = newId()
      await sql`INSERT INTO scenarios (id, name, workload) VALUES (${id}, ${cleanName}, ${JSON.stringify(check.workload)}::jsonb)`
      return res.status(201).json({ id, name: cleanName, url: `/scenario/${id}` })
    } catch (err) {
      return databaseError(res, err)
    }
  }

  // GET: newest first, capped so the response stays small
  try {
    const sql = getSql()
    await ensureTable(sql)
    const rows = await sql`SELECT id, name, created_at FROM scenarios ORDER BY created_at DESC LIMIT 50`
    return res.status(200).json({ scenarios: rows.map(toSummary) })
  } catch (err) {
    return databaseError(res, err)
  }
}

// /api/scenarios/:id  ->  GET = one scenario with its freshly computed estimate
export async function getOne(req, res, getSql) {
  if (req.method !== 'GET') return methodNotAllowed(res, ['GET'])

  const id = req.query?.id
  if (typeof id !== 'string' || !ID_PATTERN.test(id)) return sendError(res, 404, 'Scenario not found.')

  try {
    const sql = getSql()
    await ensureTable(sql)
    const rows = await sql`SELECT id, name, workload, created_at FROM scenarios WHERE id = ${id}`
    if (rows.length === 0) return sendError(res, 404, 'Scenario not found.')

    const row = rows[0]
    const check = validateWorkload(row.workload)
    if (!check.ok) return sendError(res, 500, 'This saved scenario is no longer valid.', check.errors)

    return res.status(200).json({ ...toSummary(row), workload: check.workload, estimate: estimate(check.workload) })
  } catch (err) {
    return databaseError(res, err)
  }
}
