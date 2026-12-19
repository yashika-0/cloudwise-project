// Neon serverless Postgres. The connection string comes ONLY from the DATABASE_URL
// environment variable (set in Vercel project settings). It is never sent to the browser.
import { neon } from '@neondatabase/serverless'

export function getSql() {
  const url = process.env.DATABASE_URL
  if (!url) throw new Error('DATABASE_NOT_CONFIGURED')
  return neon(url)
}

// Same statement as db/schema.sql. Safe to run every time (IF NOT EXISTS),
// so the app works even if the schema was never run by hand.
export async function ensureTable(sql) {
  await sql`
    CREATE TABLE IF NOT EXISTS scenarios (
      id         TEXT PRIMARY KEY,
      name       TEXT NOT NULL,
      workload   JSONB NOT NULL,
      created_at TIMESTAMPTZ NOT NULL DEFAULT now()
    )`
}
