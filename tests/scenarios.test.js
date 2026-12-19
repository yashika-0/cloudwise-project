// Tests the scenario routes against an in-memory FAKE database.
// This checks routing, validation, ids, error handling and the save -> load round trip.
// It does NOT test real SQL or the Neon connection (see README "Smoke test against Neon").
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { getOne, listOrCreate } from '../api/_lib/scenarios.js'

function makeFakeSql() {
  const rows = []
  const sql = async (strings, ...values) => {
    const text = strings.join('?').replace(/\s+/g, ' ').trim()
    if (text.startsWith('CREATE TABLE')) return []
    if (text.startsWith('INSERT INTO scenarios')) {
      const [id, name, workloadJson] = values
      rows.push({ id, name, workload: JSON.parse(workloadJson), created_at: new Date().toISOString() })
      return []
    }
    if (text.startsWith('SELECT id, name, created_at')) return [...rows].reverse()
    if (text.startsWith('SELECT id, name, workload')) return rows.filter((r) => r.id === values[0])
    throw new Error('Unexpected SQL in test: ' + text)
  }
  return { sql, rows }
}

function call(fn, req, getSql) {
  return new Promise((resolve) => {
    const out = { status: null, body: null }
    const res = {
      status(code) { out.status = code; return res },
      json(body) { out.body = body; resolve(out); return res },
      setHeader() {},
    }
    fn(req, res, getSql)
  })
}

const workload = { users: 200, template: 'food', storageGb: 100, dataOutGb: 20, osControl: false, campusData: true }

test('save, list and open a scenario (round trip)', async () => {
  const { sql, rows } = makeFakeSql()
  const getSql = () => sql

  const saved = await call(listOrCreate, { method: 'POST', body: { name: '  Food app  ', workload } }, getSql)
  assert.equal(saved.status, 201)
  assert.match(saved.body.id, /^[A-Za-z0-9_-]{8}$/)
  assert.equal(saved.body.url, `/scenario/${saved.body.id}`)
  assert.equal(rows[0].name, 'Food app')
  assert.equal(rows[0].workload.traffic.length, 24) // template expanded before saving

  const list = await call(listOrCreate, { method: 'GET' }, getSql)
  assert.equal(list.status, 200)
  assert.equal(list.body.scenarios[0].id, saved.body.id)
  assert.equal('workload' in list.body.scenarios[0], false)

  const one = await call(getOne, { method: 'GET', query: { id: saved.body.id } }, getSql)
  assert.equal(one.status, 200)
  assert.equal(one.body.name, 'Food app')
  assert.equal(one.body.estimate.workload.campusData, true)
  assert.ok(one.body.estimate.options.paas.total > 0)
})

test('ids are unique', async () => {
  const { sql } = makeFakeSql()
  const ids = new Set()
  for (let i = 0; i < 50; i++) {
    const r = await call(listOrCreate, { method: 'POST', body: { workload } }, () => sql)
    ids.add(r.body.id)
  }
  assert.equal(ids.size, 50)
})

test('bad requests and unknown ids', async () => {
  const { sql } = makeFakeSql()
  const getSql = () => sql
  assert.equal((await call(listOrCreate, { method: 'POST', body: { workload: { users: 0 } } }, getSql)).status, 400)
  assert.equal((await call(listOrCreate, { method: 'POST', body: { name: '', workload } }, getSql)).status, 400)
  assert.equal((await call(listOrCreate, { method: 'POST', body: { name: 'x'.repeat(81), workload } }, getSql)).status, 400)
  assert.equal((await call(listOrCreate, { method: 'POST' }, getSql)).status, 400)
  assert.equal((await call(listOrCreate, { method: 'DELETE' }, getSql)).status, 405)
  assert.equal((await call(getOne, { method: 'GET', query: { id: 'nope-nope' } }, getSql)).status, 404)
  assert.equal((await call(getOne, { method: 'GET', query: { id: "'; DROP TABLE" } }, getSql)).status, 404)
  assert.equal((await call(getOne, { method: 'POST', query: { id: 'abcdefgh' } }, getSql)).status, 405)
})

test('database errors never leak the connection string', async () => {
  const secret = 'postgres://user:SECRET@host/db'
  const failing = () => { throw new Error('connect failed ' + secret) }
  const originalError = console.error
  console.error = () => {}
  try {
    const out = await call(listOrCreate, { method: 'GET' }, failing)
    assert.equal(out.status, 500)
    assert.equal(JSON.stringify(out.body).includes('SECRET'), false)
    const missing = await call(listOrCreate, { method: 'GET' }, () => { throw new Error('DATABASE_NOT_CONFIGURED') })
    assert.match(missing.body.error, /not configured/)
  } finally {
    console.error = originalError
  }
})
