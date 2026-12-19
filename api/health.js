// GET /health  (rewritten to /api/health in vercel.json)
// Deliberately self-contained: no database, no imports, so it can never fail
// because of anything else in the app. The roll number matches ROLL_NO in shared/config.js.
export default function handler(req, res) {
  res.status(200).json({
    roll_no: '2500321540226',
    problem: 2,
    commit: (process.env.VERCEL_GIT_COMMIT_SHA || 'local').slice(0, 7),
  })
}
