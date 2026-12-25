# NimbusLab

## 1. Project Overview

- **Project Name:** NimbusLab
- **Student Name:** Soumya Verma
- **University Roll Number:** `2500320101176`
- **Section:** `<REPLACE_WITH_SECTION>`
- **Problem Chosen:** Problem 1 — NimbusLab (Mini IaaS Console)
- **Summary:** Multi-tenant mini IaaS console simulating VM placement, lifecycle, live migration, and metered billing.

*(13 words — within the 15-word requirement.)*

---

## 2. System Parameters

All system parameters are centralized in a single configuration file so they are easy to inspect and update during viva evaluation:

- **Config file location:** [`backend/src/config/system.config.ts`](backend/src/config/system.config.ts)

| Parameter | Value | Config Key |
|---|---|---|
| Physical hosts | 4 | `PHYSICAL_HOST_COUNT` |
| Physical CPU per host | 16 cores | `PHYSICAL_CPU_PER_HOST` |
| Physical RAM per host | 32 GB | `PHYSICAL_RAM_PER_HOST_GB` |
| CPU overcommit ratio | 1.5 | `CPU_OVERCOMMIT_RATIO` |
| Virtual CPU capacity per host | 24 vCPU (`16 × 1.5`) | `VIRTUAL_CPU_PER_HOST` |
| RAM overcommit | Not allowed (`false`, max 32 GB/host) | `ALLOW_RAM_OVERCOMMIT` |
| Default placement policy | Best-Fit (admin can switch to First-Fit) | `DEFAULT_PLACEMENT_POLICY` |
| CPU billing rate | ₹3 per vCPU-hour | `CPU_COST_PER_VCPU_HOUR` |
| RAM billing rate | ₹0.50 per GB-hour | `RAM_COST_PER_GB_HOUR` |

The frontend fetches these exact values dynamically from `GET /api/config` rather than hardcoding them.

---

## 3. Technical Architecture

![NimbusLab Architecture Diagram](docs/architecture.svg)

| Layer | Technology | Where It Runs | Service Model | Why This Model |
|---|---|---|---|---|
| **Frontend (UI)** | React 18, TypeScript, Vite, Tailwind CSS, Recharts | Vercel Hobby | **PaaS / Static CDN** | Vercel builds and serves the SPA globally over HTTPS with automatic GitHub deployments and zero server maintenance. |
| **Backend (API)** | Node.js, Express, TypeScript, Zod, JWT, `bcryptjs` | Vercel Hobby (Serverless Function / Fluid Compute) | **PaaS / FaaS** | Vercel runs our stateless Express API (`backend/api/index.ts`) on demand with HTTPS, automatic scaling, and zero server management. |
| **Database** | PostgreSQL (`pg` pool + ACID transactions) | Supabase Free | **PaaS (DBaaS)** | Managed PostgreSQL persists hosts, VMs, tenants, users, migrations, and immutable billing events with `FOR UPDATE` row locking to prevent race-condition overcommits. |
| **Object Storage** | Not needed | — | — | All application data is structured relational state; no user file uploads or blob storage are required. |
| **Code & CI/CD** | Git & GitHub (public repository) | GitHub | **SaaS** | Version control, commit history, and webhook-triggered builds for Vercel and Render. |

### Statelessness & Data Integrity
- No VM records, bills, or user sessions live in server RAM or local disk.
- Allocated CPU/RAM per host is derived dynamically inside PostgreSQL transactions (`SELECT ... FOR UPDATE`) from `virtual_machines WHERE state = 'running'`.
- Billing is derived strictly from the immutable `vm_events` log using actual Running start/stop timestamps (never elapsed time since creation), preventing double-counting and ensuring stopped VMs incur zero cost.

---

## 4. Proof of Zero Cost

Every cloud service used in NimbusLab runs strictly on a free tier:

| Service | Tier | Included Free Quota |
|---|---|---|
| Vercel (`nimbuslab-console` + `nimbuslab-api`) | Hobby (Free) | Personal non-commercial hosting (~100 GB bandwidth, 100 GB-hrs functions/month) |
| Supabase (`Nimbus_Lab`) | Free Plan | 500 MB PostgreSQL storage, 5 GB egress |
| GitHub | Free Public Repo | Unlimited public repository hosting & Git history |

**Confirmation:** No credit card or debit card was entered on any platform, and no paid plan or pay-as-you-go upgrade was started.

---

## 5. Scaling to 800 Users

If **800 students** access NimbusLab simultaneously during a lab session or evaluation:

1. **What fails first:**
   - **Database connection pool limits** on Supabase Free (small direct connection limit) hit saturation first if 800 concurrent students trigger simultaneous writes and logins.
   - **Cold starts & burst concurrency:** Although Vercel Functions (Fluid Compute) auto-scale horizontally and share warm instances, `bcrypt` CPU bursts across many cold containers can increase tail latency.
   - **Row-lock contention** during extreme simultaneous VM creation spikes (`SELECT ... FOR UPDATE` serializes placement per cluster so RAM is never overcommitted).
2. **How elasticity handles it:**
   - **Elastic compute (Backend):** Because the Express API is 100% stateless (JWT auth + PostgreSQL state), Vercel Functions / Fluid Compute automatically spin up additional instances on traffic spikes with zero manual scaling.
   - **Connection pooling (Database):** Route all traffic through Supabase's **PgBouncer Transaction Pooler** (port `6543`) and cache read-heavy endpoints (`GET /api/config`, short-TTL host summaries) in Redis.
   - **Edge caching (Frontend):** Vercel's global CDN serves static React assets directly to 800+ concurrent browsers without invoking the backend.
   - **Scoped locking:** `FOR UPDATE` locks run only inside brief write transactions (`POST /api/vms`, `PATCH /api/vms/:id`), keeping dashboard reads fast and lock-free.

---

## 6. Setup and API

### Local Installation

#### Prerequisites
- Node.js 20+ and npm
- A free **Supabase PostgreSQL** project (connection string `DATABASE_URL`)

#### 1. Backend Setup
```bash
cd backend
npm install
cp .env.example .env
# Fill in DATABASE_URL, JWT_SECRET, STUDENT_ROLL_NO, SEED_ADMIN_PASSWORD, SEED_DEMO_TENANT_PASSWORD
npm run db:setup   # runs schema.sql migrations + idempotent seed (4 hosts, tenants, users)
npm run dev        # starts API on http://localhost:5000
```

#### 2. Frontend Setup
```bash
cd frontend
npm install
cp .env.example .env
# Set VITE_API_URL=http://localhost:5000
npm run dev        # starts Vite on http://localhost:5173
```

#### 3. Run Tests & Production Builds
```bash
cd backend && npm run typecheck && npm run build && npm test
cd frontend && npm run typecheck && npm run build
```

### Environment Variable Names (from `.env.example`)

**Backend (`backend/.env.example`)**
- `PORT`
- `NODE_ENV`
- `DATABASE_URL`
- `DATABASE_SSL`
- `JWT_SECRET`
- `JWT_EXPIRES_IN`
- `CORS_ORIGIN`
- `STUDENT_ROLL_NO`
- `PROBLEM_NUMBER`
- `GIT_COMMIT_SHA` *(optional; auto-detected from `RENDER_GIT_COMMIT` / `VERCEL_GIT_COMMIT_SHA` / `git rev-parse`)*
- `SEED_ADMIN_EMAIL`
- `SEED_ADMIN_PASSWORD`
- `SEED_DEMO_TENANT_PASSWORD`

**Frontend (`frontend/.env.example`)**
- `VITE_API_URL`
- `VITE_DEMO_ADMIN_PASSWORD` *(optional; enables one-click password fill in the Credentials popover)*
- `VITE_DEMO_TENANT_PASSWORD` *(optional; enables one-click password fill in the Credentials popover)*

### REST API Endpoints

| Method | Endpoint | Auth | Description |
|---|---|---|---|
| `GET` | `/health` | Public | Returns `{ "roll_no", "problem": 1, "commit" }` |
| `GET` | `/api/config` | Public | Returns centralized parameters from `system.config.ts` and active policy |
| `PATCH` | `/api/config` | Admin | Switches active placement policy (`best-fit` or `first-fit`) |
| `POST` | `/api/auth/login` | Public | Authenticates user and returns signed JWT |
| `POST` | `/api/auth/register` | Public | Self-service tenant signup (creates isolated tenant + user) |
| `GET` | `/api/auth/me` | Auth | Returns current authenticated user profile |
| `GET` | `/api/hosts` | Auth | Lists all 4 physical hosts with live used/free CPU & RAM |
| `PATCH` | `/api/hosts/:id` | Admin | Powers host `active` or `powered_off` (blocks if VMs running) |
| `GET` | `/api/vms` | Auth | Lists VMs (tenant sees only own; admin sees all; supports filters) |
| `GET` | `/api/vms/:id` | Auth | Gets single VM details (enforces tenant isolation) |
| `POST` | `/api/vms` | Auth | Creates VM via active policy (Best-Fit / First-Fit); rejects with exact reason if full |
| `PATCH` | `/api/vms/:id` | Auth | Actions: `start`, `stop`, `terminate`, and `migrate` (admin only) |
| `GET` | `/api/tenants` | Auth | Lists tenants with live VM counts and accrued bills (isolated for tenant users) |
| `POST` | `/api/tenants` | Admin | Creates a new tenant |
| `GET` | `/api/tenants/:id/bill` | Auth | Computes event-log derived invoice for tenant (strictly isolated) |
| `GET` | `/api/events` | Auth | Returns immutable VM lifecycle event log |
| `GET` | `/api/events/migrations` | Auth | Returns live migration audit log |
| `GET` | `/api/bonus/consolidation/preview` | Admin | Previews FFD bin-packing consolidation plan & energy saved |
| `POST` | `/api/bonus/consolidation/apply` | Admin | Executes consolidation migrations & powers off empty hosts |
| `GET` | `/api/bonus/heatmap` | Auth | Returns host utilization snapshot history over time |
| `GET` | `/api/bonus/autoscale-groups` | Auth | Lists auto-scaling groups |
| `POST` | `/api/bonus/autoscale-groups` | Auth | Creates an auto-scaling group template |
| `POST` | `/api/bonus/autoscale-groups/:id/evaluate` | Auth | Evaluates avg CPU vs threshold and provisions VM from template if exceeded |

---

## 7. Important Links

- **Live Demo (Frontend):** https://nimbuslab-console.vercel.app
- **Health Endpoint (Backend):** https://nimbuslab-api.vercel.app/health
- **GitHub Repository:** https://github.com/soumyaverma9918-dotcom/nimbuslab
- **Architecture Diagram:** [`docs/architecture.svg`](docs/architecture.svg) *(export to PNG/PDF for form upload)*
- **Demo Video (2–3 min):** `<ADD_UNLISTED_YOUTUBE_OR_DRIVE_LINK>`

---

## 8. Declaration

I declare that this submission is my own individual work completed for Cloud Hackathon 2026 (25VA302), and I understand and can explain every file, parameter, API route, and architectural decision in this repository.

**AI Tools Used:**
- Google Antigravity (AI coding assistant) was used to help scaffold code structure, implement TypeScript modules, write unit tests, design UI components, and draft documentation. All architecture decisions, configurations, database setup, and final verifications were reviewed and controlled by me.
