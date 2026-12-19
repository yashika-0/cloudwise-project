-- Run once in the Neon SQL editor (optional: the API also creates it if missing).
-- We store only the workload inputs. Costs are recomputed whenever a scenario is opened,
-- so a changed price or parameter in shared/config.js is reflected immediately.
CREATE TABLE IF NOT EXISTS scenarios (
  id         TEXT PRIMARY KEY,
  name       TEXT NOT NULL,
  workload   JSONB NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
