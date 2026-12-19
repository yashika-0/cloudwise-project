// GET /api/scenarios/:id
import { getSql } from '../_lib/db.js'
import { getOne } from '../_lib/scenarios.js'

export default function handler(req, res) {
  return getOne(req, res, getSql)
}
