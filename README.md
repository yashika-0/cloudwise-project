# CloudWise

## 1. Project overview

- **Project:** CloudWise
- **Name and roll number:** Yashika Singh, 2500321540226
- **Problem chosen:** 2, CloudWise (Cloud Hackathon 2026, Fundamental Cloud Computing 25VA302)
- **Summary (15 words or fewer):** Recommends cloud service and deployment models, compares monthly costs, simulates elastic scaling.

## 2. System parameters

All system parameters and every ABES Cloud rate card price live in one file: **`shared/config.js`**.

| Parameter | Value |
|---|---|
| Target utilisation | 70% per instance (also used for on-premise servers) |
| Minimum instances | 1, at every hour |
| Scale-up delay | 1 hour |
| Month | 720 hours (30 days) |

Instances needed in an hour = `ceiling(requests per second / (capacity x 0.7))`, never below the minimum.
Every rule and assumption is also written on the app's **How we decide** page.

## 3. Technical architecture

![CloudWise Architecture](docs/architecture.png)

| Layer | Where it runs | Service model | Why |
|---|---|---|---|
| Frontend (React + Vite, React Router, Recharts) | Vercel, static hosting + CDN | PaaS | We upload code; Vercel runs and scales it. No servers to manage. |
| Backend (`api/*.js`) | Vercel serverless functions | PaaS (functions) | Pay-per-use, scales with requests, scales to zero. |
| Database | Neon serverless PostgreSQL | PaaS (managed database) | Managed Postgres, no OS or backups to handle, scales to zero. |
| Source code | GitHub (public repo) | SaaS | Hosted version control. |

Deployment model: **public cloud** (Vercel and Neon are shared, multi-tenant services).
Storage: no object storage is needed. Scenarios are small JSON documents stored as rows in Postgres.

How the code is organised:
- `shared/` holds all calculations as pure functions (no network, no database). The API and tests both use it.
- `api/` holds thin serverless functions that validate input and call `shared/`.
- `src/` is the React UI. It calls the API; it does not do its own pricing.

The app is stateless: nothing important lives in server memory or on disk. A restart or redeploy loses no data.

## 4. Proof of zero cost

Free-tier services used: Vercel Hobby, Neon Free, GitHub (public repository).
No credit or debit card was entered anywhere and no paid plan was started.

## 5. Scaling to 800 users

If all 800 students open the app at once:
- **Static frontend:** served from Vercel's CDN, so this is easy.
- **Serverless functions:** Vercel starts more function instances automatically as requests arrive. `POST /api/estimate` is pure CPU math with no database call, so it is cheap.
- **What fails first: the database.** Neon Free scales to zero after 5 minutes idle (the first query is slower) and has a small compute allowance. Saving and opening scenarios is the part that would slow down or hit connection limits first. The Neon serverless driver uses HTTP, so each function call does not hold a connection open, which helps.
- **Other limits:** the Vercel Hobby plan has monthly caps on function calls and bandwidth; over the limit the project pauses (it is never billed).
- **How elasticity handles it:** functions scale out automatically (that is the elasticity this app teaches). For the database, the fix would be a larger Neon compute with autoscaling and connection pooling, or caching `GET /api/scenarios/:id` responses.

## 6. Setup and API

Run locally:

```bash
npm install
npm test                 # calculation, API and persistence tests
npm run lint
npm run build
npx vercel dev           # runs the frontend AND /api locally (free Vercel login, no card)
```

`npm run dev` starts only the Vite frontend, so `/api` calls will not work there. Use `vercel dev`.

Environment variables (names only, see `.env.example`):

| Name | Purpose |
|---|---|
| `DATABASE_URL` | Neon Postgres connection string. Set it in Vercel project settings. Never commit it. |

The table is created automatically. `db/schema.sql` has the same statement if you prefer to run it yourself in the Neon SQL editor.

### API endpoints

| Method and path | Purpose |
|---|---|
| `GET /health` | `{ "roll_no": "2500321540226", "problem": 2, "commit": "a1b2c3d" }`. No database. |
| `POST /api/estimate` | Workload JSON in, full cost breakdown out. |
| `POST /api/scenarios` | Save `{ "name": "...", "workload": {...} }`. Returns `{ id, name, url: "/scenario/<id>" }`. |
| `GET /api/scenarios` | The 50 most recent saved scenarios (id, name, createdAt). |
| `GET /api/scenarios/:id` | One saved scenario with its freshly computed estimate. |

#### `POST /api/estimate`

Request (send either `traffic` or `template`; if both, `traffic` is used):

```json
{
  "users": 500,
  "template": "erp",
  "traffic": [5, 3, 2, 2, 2, 5, 20, 60, 140, 210, 240, 230, 170, 200, 230, 220, 150, 80, 40, 25, 15, 10, 8, 6],
  "storageGb": 100,
  "dataOutGb": 50,
  "osControl": false,
  "campusData": false
}
```

| Field | Rules |
|---|---|
| `users` | whole number, 1 to 1,000,000 |
| `traffic` | exactly 24 numbers (requests per second, hour 0 first), each 0 to 1,000,000 |
| `template` | `"erp"` or `"food"` (used when `traffic` is missing) |
| `storageGb`, `dataOutGb` | numbers, 0 to 1,000,000 |
| `osControl`, `campusData` | `true` or `false` (default `false`) |

Response (shortened):

```json
{
  "workload": { "...": "the cleaned input" },
  "peakRps": 240,
  "options": {
    "onDemandIaas": { "name": "On-demand IaaS", "compute": 5040, "storage": 200, "transfer": 250, "total": 5490, "detail": "..." },
    "reservedIaas": { "...": "same fields" },
    "paas":         { "...": "same fields" },
    "saas":         { "...": "same fields" },
    "onPremise":    { "...": "same fields" }
  },
  "cheapestOption": "onDemandIaas",
  "recommendation": {
    "serviceModel": "PaaS", "deploymentModel": "Public",
    "serviceReasons": ["..."], "deploymentReasons": ["..."]
  },
  "elasticity": {
    "vmSize": "Small (2 vCPU, 4 GB)", "peakInstances": 4,
    "wastePercent": 52.08, "monthlySavings": 6480, "breachHours": [8, 9, 10, 14],
    "hours": [{ "hour": 0, "rps": 5, "needed": 1, "provisioned": 1, "fixed": 4, "breach": false }]
  }
}
```

Errors return a JSON body with a clear message, for example status `400`:
`{ "error": "Invalid workload.", "details": ["users must be a whole number between 1 and 1000000."] }`.
`405` means the wrong HTTP method; `404` means the scenario id does not exist; `500` means a database problem.

Try it:

```bash
curl -X POST https://YOUR-APP.vercel.app/api/estimate \
  -H "Content-Type: application/json" \
  -d '{"users":500,"template":"erp","storageGb":100,"dataOutGb":50}'
```

### Smoke test against the real Neon database (after deploying)

```bash
BASE=https://YOUR-APP.vercel.app
curl -s -X POST $BASE/api/scenarios -H "Content-Type: application/json" \
  -d '{"name":"smoke test","workload":{"users":50,"template":"food","storageGb":10,"dataOutGb":5}}'
# -> {"id":"abc12345", "url":"/scenario/abc12345", ...}
curl -s $BASE/api/scenarios/abc12345      # use the id returned above
```

## 7. Important links

- Live demo: https://cloudwise-project.vercel.app/
- Health check: https://cloudwise-project.vercel.app/health
- GitHub repository: https://github.com/yashika-0/cloudwise-project
- Demo video: _add the unlisted YouTube or Drive link here_

## 8. Declaration

This is my own individual work, done within the 48 hours, and I can explain every part.

AI tools used: Claude (Anthropic) was used to help plan and write code, tests and documentation. ChatGPT was used for assistance. I reviewed the code and can explain it.

