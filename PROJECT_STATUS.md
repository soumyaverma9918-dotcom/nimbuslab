# NimbusLab — Project Status & Engineering Log

> Problem 1 · Cloud Hackathon 2026 · Fundamental Cloud Computing (25VA302)  
> Primary Source of Truth: `Cloud Hackathon 2026 — Problem 1 NimbusLab.pdf`

## 1. Project Architecture

NimbusLab is a stateless, full-stack mini IaaS cloud management console using a three-tier architecture:

- **Frontend (UI):** React + TypeScript + Vite + Tailwind CSS + Lucide Icons + Recharts  
  *Target deployment:* Vercel Hobby (free tier, static SPA)
- **Backend (API):** Node.js + Express.js + TypeScript REST API  
  *Target deployment:* Render Free Web Service (stateless container/process)
- **Database (Persistence):** Supabase PostgreSQL (connected via `pg` connection pool + parameterized SQL + transactions)  
  *Target deployment:* Supabase Free (500 MB Postgres)
- **Source Control:** GitHub public repository (incremental milestone commits)

### Key Architectural Principles
1. **Single Source of Truth:** All PDF system parameters live in `backend/src/config/system.config.ts`. The frontend fetches them via `GET /api/config` instead of duplicating magic numbers.
2. **Atomic Resource Allocation:** VM creation, restart, termination, and live migration run inside PostgreSQL transactions using `SELECT ... FOR UPDATE` row locks on the `hosts` table so concurrent requests can never overcommit RAM or exceed the 1.5× CPU ratio.
3. **Event-Log Derived Billing:** Bills are never calculated from VM creation time. Instead, a deterministic state machine computes Running intervals strictly from `vm_events` (`created`/`started` → `stopped`/`terminated`), preventing double-counting and ensuring stopped VMs incur zero cost.
4. **Backend-Enforced Multi-Tenancy:** Every protected endpoint validates a signed JWT and enforces role (`admin` vs `tenant`) and `tenant_id` ownership server-side.
5. **Stateless Server:** Zero reliance on in-memory arrays or local files for application state.

## 2. Technology Choices

| Layer | Technology | Justification |
|---|---|---|
| Frontend | React 18, TypeScript, Vite, Tailwind CSS | Fast build, clean enterprise UI, native Vercel Hobby deployment |
| Charts & Icons | Recharts, Lucide React | Lightweight responsive utilization charts and crisp icons |
| Backend | Node.js, Express, TypeScript | Simple, readable REST API ideal for a 2nd-year CSE viva |
| Validation | Zod | Strict runtime request validation with clear error messages |
| Database | PostgreSQL (`pg`) on Supabase | ACID transactions, row locking for race-free placement, free tier |
| Auth | JWT (`jsonwebtoken`) + `bcryptjs` | Stateless authentication with hashed passwords |
| Testing | Vitest + Supertest | Fast TypeScript unit and API integration tests |

## 3. Centralized System Parameters (from PDF Page 1)

| Parameter | Value | Config Key |
|---|---|---|
| Physical hosts | 4 | `PHYSICAL_HOST_COUNT` |
| Physical CPU per host | 16 cores | `PHYSICAL_CPU_PER_HOST` |
| Physical RAM per host | 32 GB | `PHYSICAL_RAM_PER_HOST_GB` |
| CPU overcommit ratio | 1.5 | `CPU_OVERCOMMIT_RATIO` |
| Virtual CPU per host | 24 vCPU | `VIRTUAL_CPU_PER_HOST` (derived) |
| RAM overcommit | Not allowed | `ALLOW_RAM_OVERCOMMIT = false` |
| Default placement | Best-Fit | `DEFAULT_PLACEMENT_POLICY` |
| Alternative placement | First-Fit | `PLACEMENT_POLICIES` |
| CPU billing rate | ₹3 / vCPU-hour | `CPU_COST_PER_VCPU_HOUR` |
| RAM billing rate | ₹0.50 / GB-hour | `RAM_COST_PER_GB_HOUR` |

## 4. Development Milestones

- [x] **Stage 1:** Repository analysis, architecture plan, `PROJECT_STATUS.md`, project scaffolding
- [x] **Stage 2:** Database schema, backend config, Supabase connection, authentication
- [x] **Stage 3:** Host management & Best-Fit / First-Fit placement algorithms
- [x] **Stage 4:** VM creation and lifecycle management (`running`, `stopped`, `terminated`)
- [x] **Stage 5:** Live migration, tenant isolation, metering & billing engine
- [x] **Stage 6:** Frontend integration, enterprise dashboard & charts
- [x] **Stage 7:** Unit/API tests, error handling, edge cases & bonus features
- [x] **Stage 8:** Documentation (PDF Page 3 template), architecture diagram & deployment configs *(pending live Supabase credentials, student roll number, and cloud deployment)*

## 5. Features Completed

- Analyzed all 3 pages of the NimbusLab Hackathon PDF.
- Centralized all PDF system parameters in `backend/src/config/system.config.ts`.
- Created full PostgreSQL schema (`backend/src/db/schema.sql`), migration runner, and idempotent seed script.
- Implemented JWT authentication, bcrypt password hashing, self-service tenant registration, and backend role/tenant isolation.
- Implemented pure, unit-tested Best-Fit and First-Fit schedulers with strict 1.5× CPU overcommit (24 vCPU) and zero RAM overcommit (32 GB).
- Implemented atomic PostgreSQL transaction-locked VM creation, start, stop, terminate, and live migration endpoints.
- Implemented event-log derived metering & billing engine (`₹3/vCPU-hr`, `₹0.50/GB-hr`) preventing double-counting and stopping accrual when stopped/terminated.
- Implemented bonus features end-to-end (Backend + UI): host consolidation (FFD bin-packing + energy savings), utilization heatmap over time, and auto-scaling groups.
- Built complete enterprise React + TypeScript + Tailwind + Recharts console across all 8 pages + auth screen (`Overview`, `Virtual Machines`, `Hosts`, `Tenants`, `Billing`, `Monitoring`, `Events`, `Settings`).
- Added `GET /health` returning `{ roll_no, problem: 1, commit }`.
- Created `docs/architecture.svg` and exact PDF Page 3-ordered `README.md`.
- Added `render.yaml` and `frontend/vercel.json` deployment manifests.
- Verified backend (`tsc --noEmit`, `tsc`, 16/16 Vitest tests) and frontend (`tsc --noEmit`, `tsc -b && vite build`).

## 6. Features Remaining (User Inputs / Cloud Actions)

- **Section:** Supply college section (`CSE 1`, `CSE 2`, `CSE 3`, `CSE AIML`, or `CSE DS`) for `README.md`.
- **Live deployment:** Deploy backend on Render Free and frontend on Vercel Hobby (with env vars set in each platform), then update `README.md` Section 7 links.
- **PNG/PDF export:** Export `docs/architecture.svg` to PNG or PDF for the submission form.
- **Demo video:** Record 2–3 minute walkthrough video.
- **Security hygiene:** Rotate the local Supabase DB password and use a fresh generated `JWT_SECRET` on Render before final submission.

## 7. Known Risks & Honest Gaps

- **Supabase PostgreSQL verified live!** Schema migration (`db:migrate`), idempotent seeding (`db:seed`), and all 11 end-to-end API checks passed against the live Supabase Free project (`ap-south-1`): `/health`, admin/tenant JWT auth, 4-host capacity (`96 vCPU / 128 GB RAM`), Best-Fit VM placement, backend tenant isolation (`403`), admin-only live migration, `stop → start → terminate` lifecycle, event-log derived billing (2 distinct Running periods), and all 3 bonus API endpoints.
- No secrets, invented roll numbers, fake deployment URLs, or hardcoded demo passwords are committed.
- Render Free sleeps after 15 min idle (~50s wake-up); Supabase Free pauses after 7 days of inactivity.
