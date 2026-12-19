# CloudWise

**Cloud cost estimation, deployment recommendations and elasticity simulation.**

## 1. Project Overview

- **Project:** CloudWise
- **Student:** Yashika Singh
- **Roll Number:** 2500321540226
- **Problem Chosen:** Problem 2 — CloudWise
- **Hackathon:** Cloud Hackathon 2026 — Fundamental Cloud Computing (25VA302)
- **Summary:** Recommends cloud models, compares infrastructure costs, and simulates elastic scaling.

## 2. Key Features

- Recommends suitable cloud service and deployment models based on workload requirements.
- Compares monthly costs across five models: On-demand IaaS, Reserved IaaS, PaaS, SaaS and On-premise.
- Simulates 24-hour workload patterns and elastic resource allocation.
- Identifies SLA breach hours caused by scaling delays.
- Calculates over-provisioning waste and potential cost savings.
- Performs break-even analysis between SaaS and other models, and between on-premise and cloud options.
- Saves and retrieves workload scenarios using a database.
- Allows users to compare saved scenarios.
- Exports detailed workload, cost, elasticity and break-even reports as PDF.

## 3. System Parameters and Rate Card

![CloudWise Architecture](docs/architecture.png)

All system parameters and pricing assumptions are centralised in `shared/config.js`.

### System parameters

| Parameter | Value |
|---|---|
| Target utilisation | 70% per instance |
| Minimum instances | 1 at every hour |
| Scale-up delay | 1 hour |
| Billing month | 720 hours (30 days) |
| Reserved instance billing | All 720 hours |
| Reserved IaaS discount | 40% |

Instances required per hour:

`ceil(requests per second / (instance capacity × 0.7))`

The result is never lower than the minimum instance count.

### ABES Cloud rate card

| Resource | Capacity / Specification | Price |
|---|---|---:|
| Small VM | 2 vCPU, 4 GB RAM, 100 req/s | ₹4/hour |
| Medium VM | 4 vCPU, 8 GB RAM, 200 req/s | ₹8/hour |
| Large VM | 8 vCPU, 16 GB RAM, 400 req/s | ₹16/hour |
| PaaS instance | 150 req/s | ₹6/hour |
| SaaS | Per user | ₹150/user/month |
| Storage | Per GB/month | ₹2 |
| Data transfer out | Per GB | ₹5 |
| On-premise server | Large VM equivalent | ₹2,40,000 upfront |
| On-premise upkeep | Per server/month | ₹3,000 |

On-premise hardware cost is amortised over 36 months for monthly cost comparison.

All pricing calculations use the fictional ABES Cloud rate card and the assumptions implemented in the application. Every calculation rule is documented on the **How We Decide** page.

## 4. Technical Architecture

![CloudWise Architecture](docs/architecture.png)

### Architecture components

| Layer | Technology / Platform | Service Model | Purpose |
|---|---|---|---|
| Frontend | React 19, Vite, React Router, Recharts | PaaS hosting | User interface and workload visualisation |
| Backend | Vercel Serverless Functions | PaaS | REST API and scenario operations |
| Calculation engine | Shared JavaScript modules | Application code | Validation, pricing, scaling, recommendations and break-even calculations |
| Database | Neon PostgreSQL | DBaaS / PaaS | Persistent scenario storage |
| Version control | GitHub | SaaS | Source code management |
| Deployment | Vercel | Public cloud | Frontend hosting and serverless execution |

**Deployment model:** Public cloud. Vercel and Neon provide managed, shared cloud infrastructure.

### Code organisation

- `shared/` — Pure JavaScript calculation modules used by the API and tests.
- `api/` — Serverless API endpoints for health checks, estimates and scenario management.
- `src/` — React frontend, pages and UI components.
- `db/` — Database schema.
- `tests/` — Automated tests.
- `docs/` — Architecture diagram and source.

The calculation engine is shared application code, not a separately deployed microservice.

The application keeps persistent scenario data in PostgreSQL rather than relying on server memory or local server files.

## 5. Proof of Zero Cost

The project uses free-tier services:

| Service | Plan |
|---|---|
| Vercel | Hobby |
| Neon PostgreSQL | Free |
| GitHub | Public repository |

No paid cloud services or subscriptions are required for the deployed project.

The application was developed and deployed using the available free-tier resources. No payment card or paid plan was used for the project.

Free-tier usage is subject to provider limits and policies. The project does not depend on paid infrastructure.

## 6. Scaling to 800 Users

CloudWise uses a serverless architecture designed to support changing request volumes.

If 800 students access the application around the same time:

- **Frontend:** Static assets are served through Vercel's CDN, reducing the need for individual application-server requests.
- **Backend:** Vercel Serverless Functions can scale execution instances in response to incoming requests.
- **Estimation API:** Workload estimation is primarily calculation-based and does not require a database operation for every estimate.
- **Database:** Scenario saving and retrieval depend on Neon Free compute and connection limits. These operations may become the bottleneck under high concurrent usage.
- **Database connection handling:** The Neon serverless driver uses HTTP-based connections, avoiding the need to maintain long-lived database connections in each function.
- **Hosting limits:** Vercel Hobby and Neon Free have usage and resource limits. Exceeding those limits can affect availability or performance.

### Possible improvements for higher traffic

- Use a higher-capacity database compute configuration.
- Introduce connection pooling where appropriate.
- Cache frequently accessed scenario responses.
- Monitor function execution, database usage and request volume.

The architecture supports horizontal scaling through serverless functions, but an 800-user load test has not been performed. Actual throughput depends on provider concurrency, execution and database limits.

## 7. Local Setup

### Requirements

- Node.js and npm
- Git
- A Neon PostgreSQL database for scenario persistence

### Installation

Clone the repository:

```bash
git clone https://github.com/yashika-0/cloudwise-project.git
cd cloudwise-project
```

Install dependencies:

```bash
npm install
```

Configure the environment variable using `.env.example` as a reference.

| Variable | Purpose |
|---|---|
| `DATABASE_URL` | Neon PostgreSQL connection string |

Never commit database credentials or other secrets to GitHub.

The database schema is available in `db/schema.sql`. The deployed application uses the configured Neon database.

### Run locally

```bash
npm run dev
```

The Vite development server runs the frontend locally. The development proxy forwards API requests to the deployed CloudWise backend.

For a local frontend build:

```bash
npm run build
```

### Run checks

```bash
npm test
npm run lint
npm run build
npm audit
```

## 8. REST API Documentation

### API endpoints

| Method | Endpoint | Purpose |
|---|---|---|
| GET | `/health` | Application health check |
| POST | `/api/estimate` | Calculate workload estimates |
| POST | `/api/scenarios` | Save a workload scenario |
| GET | `/api/scenarios` | Retrieve recent saved scenarios |
| GET | `/api/scenarios/:id` | Retrieve a specific scenario and its estimate |

### Health endpoint

`GET /health`

Returns deployment and project information, including the roll number, problem number and commit identifier.

### Estimate endpoint

`POST /api/estimate`

Accepts workload details in JSON and returns the calculated cost comparison, recommendations and elasticity results.

Example request:

```json
{
  "users": 500,
  "template": "erp",
  "storageGb": 100,
  "dataOutGb": 50,
  "osControl": false,
  "campusData": false
}
```

A custom 24-hour traffic array can be provided instead of a predefined template:

```json
{
  "users": 500,
  "traffic": [
    5, 3, 2, 2, 2, 5,
    20, 60, 140, 210, 240, 230,
    170, 200, 230, 220, 150, 80,
    40, 25, 15, 10, 8, 6
  ],
  "storageGb": 100,
  "dataOutGb": 50,
  "osControl": false,
  "campusData": false
}
```

If both `traffic` and `template` are provided, the custom traffic array takes precedence.

### Input validation

| Field | Validation |
|---|---|
| `users` | Whole number from 1 to 1,000,000 |
| `traffic` | Exactly 24 numeric values, each from 0 to 1,000,000 |
| `template` | `erp` or `food` |
| `storageGb` | Number from 0 to 1,000,000 |
| `dataOutGb` | Number from 0 to 1,000,000 |
| `osControl` | Boolean |
| `campusData` | Boolean |

### Response

The estimate response includes:

- Cleaned workload information and peak traffic.
- Cost breakdown for all five pricing models.
- Cheapest available option.
- Service and deployment model recommendations with reasons.
- Elasticity simulation, instance requirements, savings and SLA breach information.
- Break-even analysis results.

The response is generated using the shared calculation modules.

### Example API request using cURL

```bash
curl -X POST https://cloudwise-project.vercel.app/api/estimate \
  -H "Content-Type: application/json" \
  -d '{"users":500,"template":"erp","storageGb":100,"dataOutGb":50}'
```

### Scenario API

Save a scenario:

`POST /api/scenarios`

Example request:

```json
{
  "name": "ERP workload",
  "workload": {
    "users": 500,
    "template": "erp",
    "storageGb": 100,
    "dataOutGb": 50
  }
}
```

The API returns a scenario identifier and URL.

Retrieve recent scenarios:

`GET /api/scenarios`

Retrieve a specific scenario:

`GET /api/scenarios/:id`

The application retrieves the saved workload and calculates its estimate.

### Error responses

The API returns JSON error messages with appropriate HTTP status codes.

| Status | Meaning |
|---|---|
| 400 | Invalid input |
| 404 | Scenario not found |
| 405 | Unsupported HTTP method |
| 500 | Server or database error |

## 9. Important Links

- **Live application:** https://cloudwise-project.vercel.app/
- **Health check:** https://cloudwise-project.vercel.app/health
- **GitHub repository:** https://github.com/yashika-0/cloudwise-project
- **Demo video:** Add the unlisted YouTube or Google Drive link here.

## 10. Declaration and AI Usage

This is my individual project developed for Cloud Hackathon 2026. I reviewed the implementation and can explain the architecture, calculations, code and design decisions.

**AI tools used:**

- Claude (Anthropic) — Assistance with planning, implementation, debugging, tests and documentation.
- ChatGPT (OpenAI) — Assistance with technical explanations, debugging, project review and documentation.

AI tools were used as development assistants. The project was reviewed and tested before submission.