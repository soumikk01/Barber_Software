# Barber POS — Owner Administration System

A production-quality, database-connected Barber Shop Management System built as an npm-workspaces monorepo with **React + TypeScript + Vite**, **NestJS**, and **MongoDB Atlas**.

> **Stage 1 Deliverable:** Owner Admin Portal + shared backend APIs designed to power the future **Employee Billing POS** (Stage 2) without rewriting the backend or database.

---

## Architecture Overview

```text
barber-pos/
├── packages/
│   └── shared/          # Shared enums, RBAC permissions, INR paise math, IST date utils, API types
├── apps/
│   ├── api/             # NestJS REST API (/api/v1), Mongoose schemas, MongoDB transactions, Swagger
│   └── web/             # React + Vite + Tailwind + shadcn/ui Owner Admin Portal
├── package.json         # npm workspaces root
├── turbo.json           # Turborepo task pipeline
└── README.md
```

### Core Engineering Principles
- **Integer Paise Accounting:** All monetary values are stored and calculated in integer paise (`₹1.00 = 100 paise`) to prevent floating-point rounding bugs.
- **Timezone Accuracy:** All dashboard KPIs and financial reports aggregate in `Asia/Kolkata` (IST). Invoices support the Indian April–March financial year (e.g., `INV-2026-27-00001`).
- **Transaction Safety:** Billing creation, invoice cancellation/reversal, inventory adjustments, and purchase receiving execute inside MongoDB multi-document transactions with atomic conditional stock updates (`$gte`) and atomic invoice counters.
- **Immutable Auditability:** Historical invoices snapshot item names, prices, purchase costs, and taxes. Every stock change records an immutable `stock_movements` entry. Products/services use soft archive rather than destructive deletion.
- **Zero Fake Data:** Dashboard and report aggregations pull strictly from MongoDB. An empty database shows clean zero states and onboarding steps.
- **Security:** `bcryptjs` password hashing (cost 12), short-lived JWT access tokens (memory-only on frontend), rotating `HttpOnly` refresh token cookies with SHA-256 hash storage & reuse detection, Helmet, strict CORS, rate limiting, and backend-enforced `JwtAuthGuard` + `RolesGuard` + `PermissionsGuard`.

---

## Local Development Setup

### Prerequisites
- Node.js `>= 20.0.0` (tested on Node 24)
- npm `>= 10.0.0`
- MongoDB Atlas cluster (or local MongoDB replica set — transactions require a replica set)

### 1. Install dependencies
```bash
npm install
```

### 2. Configure environment variables
Copy the example env files:
```bash
cp apps/api/.env.example apps/api/.env
cp apps/web/.env.example apps/web/.env
```
Populate `apps/api/.env`:
- `MONGODB_URI` — MongoDB Atlas SRV connection string
- `JWT_ACCESS_SECRET` — random string (32+ chars in production)
- `JWT_REFRESH_SECRET` — distinct random string (32+ chars in production)
- `FRONTEND_URL` — `http://localhost:5173` (comma-separated for multiple allowed origins)

### 3. Build shared package & sync database indexes
```bash
npm run build:shared
npm run db:sync-indexes
```

### 4. Bootstrap the initial Owner account
No default admin account or public owner-registration endpoint exists. Create the first owner securely via CLI:
```bash
npm run bootstrap:owner
```
You will be prompted for name, email, phone (Indian 10-digit numbers normalize to `+91`), strong password, and shop name. You can also pass `OWNER_NAME`, `OWNER_EMAIL`, `OWNER_PHONE`, `OWNER_PASSWORD`, and `SHOP_NAME` as environment variables.

### 5. Run locally
```bash
npm run dev
```
- Owner Admin Portal: `http://localhost:5173`
- NestJS API: `http://localhost:3000/api/v1`
- Health Check: `http://localhost:3000/api/v1/health`
- Swagger API Docs: `http://localhost:3000/api/docs`

---

## Scripts

| Command | Description |
|---|---|
| `npm run dev` | Run web and api in development mode |
| `npm run build` | Build `@barber-pos/shared`, `@barber-pos/api`, and `@barber-pos/web` |
| `npm run typecheck` | Strict TypeScript type checking across all workspaces |
| `npm test` | Run backend (Jest + MongoMemoryReplSet) and frontend (Vitest) test suites |
| `npm run bootstrap:owner` | Create the initial Owner account securely |
| `npm run db:sync-indexes` | Create/sync all explicit Mongoose indexes |

---

## Deployment (Vercel + MongoDB Atlas)

Deploy as **two separate Vercel projects** pointing to the same GitHub repository:

### 1. Backend API Project (`api.yourdomain.com`)
- **Root Directory:** `apps/api`
- **Config File:** `apps/api/vercel.json` (uses `src/vercel.ts` with cached Express/NestJS instance & cached Mongoose connection pool)
- **Required Env Vars:**
  - `NODE_ENV=production`
  - `MONGODB_URI=<atlas-srv-uri>`
  - `JWT_ACCESS_SECRET=<32+-char-secret>`
  - `JWT_REFRESH_SECRET=<distinct-32+-char-secret>`
  - `FRONTEND_URL=https://admin.yourdomain.com`
  - `ACCESS_TOKEN_EXPIRY=15m`
  - `REFRESH_TOKEN_EXPIRY=7d`
  - `SWAGGER_ENABLED=false` (optional in prod)

### 2. Frontend Admin Portal Project (`admin.yourdomain.com`)
- **Root Directory:** `apps/web`
- **Config File:** `apps/web/vercel.json` (Vite build + SPA fallback rewrite)
- **Required Env Vars:**
  - `VITE_API_URL=https://api.yourdomain.com/api/v1`

> **Commercial Use Note:** Vercel Hobby is strictly for development and non-commercial testing. Use a **Vercel Pro** (or appropriate commercial) plan for live commercial barber shop operations.

### 3. MongoDB Atlas Production Checklist
- Create a dedicated least-privilege database user (`readWrite` on your database only).
- Enforce TLS/SSL (enabled by default in Atlas `mongodb+srv://`).
- Configure Network Access restrictions appropriately.
- Enable automated continuous/daily backups and periodically test restoring to a staging cluster.
- Run `npm run db:sync-indexes` after first deployment (`autoIndex` is disabled in production).

---

## Future Employee Billing POS (Phase 2 — `apps/employee-pwa`)

The **Employee POS Progressive Web App** (`apps/employee-pwa`) is built with React + TypeScript + Vite + `vite-plugin-pwa`, Zustand, TanStack Query, Axios, `@zxing/browser` (plus native `BarcodeDetector`), and paginated A5 `jsPDF` receipts.

### Local Development
```bash
cp apps/employee-pwa/.env.example apps/employee-pwa/.env
npm run dev:employee
```
- Employee POS PWA: `http://localhost:5174`
- Ensure `apps/api/.env` includes both frontend origins:
  ```env
  FRONTEND_URL=http://localhost:5173,http://localhost:5174
  ```

### Vercel Deployment (`pos.yourdomain.com`)
Deploy as a **third separate Vercel project** pointing to the same repository:
- **Root Directory:** `apps/employee-pwa`
- **Config File:** `apps/employee-pwa/vercel.json` (SPA fallback, `no-cache` headers for `/sw.js`, `/registerSW.js`, and `/manifest.webmanifest`)
- **Required Env Var:**
  ```env
  VITE_API_BASE_URL=https://api.yourdomain.com/api/v1
  ```
- Update the backend API project's `FRONTEND_URL` to include both domains:
  ```env
  FRONTEND_URL=https://admin.yourdomain.com,https://pos.yourdomain.com
  ```

### Key Safety & PWA Guarantees
- **No cached API data:** Service worker uses `NetworkOnly` for `/api/` routes and excludes `/api` from `navigateFallback`.
- **Safe online billing:** Going offline shows a banner, keeps the unsaved cart in `localStorage`, disables checkout/payment confirmation, and refreshes catalog/stock automatically on reconnect.
- **Idempotent checkout:** Stable per-cart `idempotencyKey` prevents duplicate bills on double-tap or retries.
- **Android Chrome install:** Open `https://pos.yourdomain.com` in Chrome → tap **Install Barber POS** (from Profile) or browser menu **Add to Home screen**.
