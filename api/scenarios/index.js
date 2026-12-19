// GET /api/scenarios (list) and POST /api/scenarios (save)
import { getSql } from '../_lib/db.js'
import { listOrCreate } from '../_lib/scenarios.js'

export default function handler(req, res) {
  return listOrCreate(req, res, getSql)
}
