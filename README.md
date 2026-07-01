# MediConnect — Telemedicine Platform

MediConnect is a full-stack telemedicine platform that lets patients discover doctors, book appointments, chat in real time, receive prescriptions, and pay securely — while doctors manage availability and consultations and admins govern the whole system.

The codebase is an **enterprise-modernized monorepo**: a NestJS 11 + Prisma 6 + PostgreSQL backend and a React 19 + Vite 8 frontend, hardened with JWT + rotating refresh tokens, role-based access control, standardized API envelopes, structured logging, rate limiting, audit logging, real-time WebSockets, Stripe payments, containerization, and CI.

> **Modernization note.** This repository was upgraded from a prototype to enterprise standards: consistent success/error envelopes, stable machine-readable error codes, IDOR fixes, an appointment status state machine, refresh-token rotation, email verification & password reset, Stripe webhooks with signature verification, audit logs, health/readiness probes, Docker/Compose packaging, and a GitHub Actions CI pipeline.

---

## Table of Contents

- [Monorepo Layout](#monorepo-layout)
- [Architecture at a Glance](#architecture-at-a-glance)
- [Feature Summary by Role](#feature-summary-by-role)
- [Tech Stack](#tech-stack)
- [Quickstart — Local Development](#quickstart--local-development)
- [Quickstart — Docker Compose](#quickstart--docker-compose)
- [Demo Credentials](#demo-credentials)
- [API Conventions](#api-conventions)
- [Documentation](#documentation)
- [Testing & CI](#testing--ci)

---

## Monorepo Layout

```
Telemedicine/
├── telemedicine-backend/     # NestJS 11 API + Prisma 6 + PostgreSQL
│   ├── src/                  # Feature modules (auth, appointments, payments, chat, ...)
│   ├── prisma/               # schema.prisma, migrations/, seed.ts
│   ├── test/                 # e2e tests (jest-e2e.json)
│   ├── Dockerfile            # Multi-stage build; runs `prisma migrate deploy` then node dist/main
│   └── package.json
├── telemedicine-frontend/    # React 19 + Vite 8 + Tailwind CSS 4 SPA
│   ├── src/                  # pages/, components/, context/, hooks/, services/, utils/
│   ├── e2e/                  # Playwright scaffold (playwright.config.js at root)
│   ├── nginx.conf            # SPA fallback + proxy /api and /socket.io to backend
│   └── Dockerfile            # Multi-stage build → nginx static serving
├── docs/                     # Project documentation (see Documentation section)
├── postman/                  # telemedicine.postman_collection.json
├── docker-compose.yml        # postgres + backend + frontend with healthchecks
└── .github/workflows/ci.yml  # Backend + frontend CI pipeline
```

| Path | Purpose |
|------|---------|
| `telemedicine-backend/` | REST API, WebSockets, business logic, database access |
| `telemedicine-frontend/` | Single-page web client (patient / doctor / admin UIs) |
| `docs/` | Architecture, API, database, deployment, and operational guides |
| `postman/` | Importable Postman collection for manual API exploration |
| `docker-compose.yml` | One-command local stack (DB + API + web) |
| `.github/` | Continuous integration workflows |

---

## Architecture at a Glance

```mermaid
flowchart LR
    subgraph Client["telemedicine-frontend (React 19 / Vite 8)"]
        UI["SPA: patient / doctor / admin pages"]
        AX["axios (services/api.js) → /api/v1<br/>envelope unwrap + refresh-on-401"]
        WS["socket.io-client"]
    end

    subgraph Server["telemedicine-backend (NestJS 11)"]
        API["REST API<br/>/api/v1 (global prefix + URI versioning)"]
        GW["WebSocket gateways<br/>/chat · /notifications"]
        SVC["Feature modules<br/>auth · appointments · prescriptions · payments · ..."]
    end

    DB[("PostgreSQL<br/>via Prisma 6")]
    STRIPE["Stripe (demo-mode fallback)"]
    MAIL["SMTP / nodemailer<br/>(dev log fallback)"]

    UI --> AX --> API
    UI --> WS --> GW
    API --> SVC
    GW --> SVC
    SVC --> DB
    SVC --> STRIPE
    SVC --> MAIL
```

**Backend base path:** global prefix `/api` + URI versioning (`VersioningType.URI`, default version `1`) → **`/api/v1`**. Interactive API docs (Swagger UI) are served at **`/api/docs`**.

Cross-cutting concerns applied globally (see `src/app.setup.ts`): Helmet, compression, CORS allowlist (`CORS_ORIGINS`), `@nestjs/throttler` rate limiting (global limit; stricter on auth routes), a global `ValidationPipe` (`whitelist` + `forbidNonWhitelisted` + `transform`), request-context middleware (`x-request-id` / `x-correlation-id`), structured JSON logging, a logging interceptor, graceful shutdown hooks, and fail-fast environment validation (`src/config/env.validation.ts` — `JWT_SECRET` must be ≥ 16 chars, no fallback secret).

---

## Feature Summary by Role

### Patient (`Role.PATIENT`)
- Register, verify email, log in; recover access via forgot / reset password.
- Browse doctors, filter by specialization, view doctor profiles.
- Book appointments (`POST /appointments`) against available slots.
- View own appointments (`GET /appointments/my/patient`).
- Real-time chat with the doctor and live notifications.
- View and download prescriptions (`GET /prescriptions/my`, `GET /prescriptions/:id/pdf`).
- Pay for appointments via Stripe (`POST /payments/create-intent`, `POST /payments/confirm/:transactionId`) and view payment history (`GET /payments/my`).

### Doctor (`Role.DOCTOR`)
- Create / maintain a doctor profile (`POST /doctors/profile`).
- Manage availability slots (`POST /doctors/availability`, `GET /doctors/my/availability`).
- View assigned appointments (`GET /appointments/my/doctor`) and advance status (`PATCH /appointments/:id/status`, governed by the appointment status **state machine**).
- Issue prescriptions (`POST /prescriptions`, doctor-only).
- Chat with patients in real time and receive notifications.

### Admin (`Role.ADMIN`)
- Dashboard metrics (`GET /admin/dashboard`).
- Approve / reject pending doctors (`GET /admin/doctors/pending`, `PATCH /admin/doctors/:id/approve`, `DELETE /admin/doctors/:id/reject`).
- Manage users (`GET /admin/users`, `PATCH /admin/users/:id/toggle-status`; list all via `GET /users`).
- Review payments (`GET /admin/payments`) and issue refunds (`POST /payments/:id/refund`, admin-only).

> Authorization is enforced by `RolesGuard` + `@Roles()`. IDOR protections restrict access to appointments, prescriptions (including PDF), and user records to the owner or an admin. `JwtStrategy` strips the password hash from `req.user`.

---

## Tech Stack

| Layer | Technology |
|-------|-----------|
| **Backend framework** | NestJS 11 (`@nestjs/common`, `@nestjs/core`, `@nestjs/platform-express`) |
| **ORM / DB** | Prisma 6 (`@prisma/client`) + PostgreSQL 16 |
| **Auth** | `@nestjs/jwt`, `@nestjs/passport`, `passport-jwt`, `bcrypt` (12 rounds) |
| **Realtime** | `@nestjs/websockets` + `@nestjs/platform-socket.io` (Socket.IO 4) |
| **Payments** | `stripe` (v17) with demo-mode fallback |
| **Email** | `nodemailer` (dev "log" fallback when `MAIL_*` unset) |
| **PDF** | `pdfkit` (prescription PDFs) |
| **API docs** | `@nestjs/swagger` + `swagger-ui-express` |
| **Hardening** | `helmet`, `compression`, `@nestjs/throttler`, `class-validator` / `class-transformer` |
| **Frontend framework** | React 19 + Vite 8 |
| **Styling** | Tailwind CSS 4 (`@tailwindcss/vite`) |
| **Routing** | `react-router-dom` 7 (lazy-loaded, code-split routes) |
| **Data fetching** | `@tanstack/react-query` 5 + `axios` |
| **Realtime client** | `socket.io-client` 4 |
| **UI extras** | `react-hot-toast`, `react-icons`, `date-fns` |
| **Testing** | Jest (unit + e2e), Supertest, Playwright (frontend e2e scaffold) |
| **Runtime** | Node.js 22 (CI + Docker images) |
| **Containers** | Multi-stage Docker builds; nginx 1.27 for the frontend |
| **CI** | GitHub Actions (`.github/workflows/ci.yml`) |

---

## Quickstart — Local Development

**Prerequisites:** Node.js 22, npm, and a running PostgreSQL instance.

### 1. Backend (`telemedicine-backend`, port 3000)

```bash
cd telemedicine-backend
cp .env.example .env          # set DATABASE_URL, JWT_SECRET (>= 16 chars), etc.
npm install
npx prisma migrate deploy     # apply migrations
npx prisma db seed            # idempotent seed; resets demo credentials + marks users verified
npm run start:dev             # watch mode on http://localhost:3000
```

- API base URL: `http://localhost:3000/api/v1`
- Swagger UI: `http://localhost:3000/api/docs`
- Health: `GET /api/v1/health` (liveness) · `GET /api/v1/health/ready` (DB check via `SELECT 1`)

### 2. Frontend (`telemedicine-frontend`, dev port 5173)

```bash
cd telemedicine-frontend
npm install
npm run dev                   # http://localhost:5173
```

The Vite dev server proxies `/api` and `/socket.io` to the backend at `http://localhost:3000` (see `vite.config.js`), so no CORS configuration is needed in development.

---

## Quickstart — Docker Compose

Bring up the full stack (PostgreSQL + backend + frontend) from the repository root:

```bash
docker compose up --build
```

| Service | Image / Build | Host Port | Notes |
|---------|---------------|-----------|-------|
| `db` | `postgres:16-alpine` | 5432 | Healthcheck via `pg_isready`; data persisted in the `db_data` volume |
| `backend` | build `./telemedicine-backend` | 3000 | Runs `prisma migrate deploy` on start; healthcheck hits `/api/v1/health` |
| `frontend` | build `./telemedicine-frontend` | **8080** | nginx serves the SPA and proxies `/api` + `/socket.io` to `backend:3000` |

After the stack is healthy:

- Web app: **http://localhost:8080**
- API (direct): **http://localhost:3000/api/v1**
- Swagger UI: **http://localhost:3000/api/docs**

> The Compose file ships development defaults for `JWT_SECRET`, DB credentials, and CORS. **Override these before any non-local deployment.** See [DEPLOYMENT.md](docs/DEPLOYMENT.md).

The backend container does not run the seed automatically. To populate demo data, run the seed against the containerized DB, e.g. `docker compose exec backend npx prisma db seed`.

---

## Demo Credentials

Created / reset by the idempotent seed (`prisma/seed.ts`); passwords are bcrypt-hashed (12 rounds) and the accounts are marked email-verified.

| Role | Email | Password |
|------|-------|----------|
| Admin | `admin@telemedicine.com` | `admin123` |
| Doctor | `dr.smith@telemedicine.com` | `doctor123` |
| Patient | `patient1@test.com` | `patient123` |

---

## API Conventions

**Authentication:** short-lived JWT access token (15m) + rotating opaque refresh tokens (SHA-256 hashed, stored in `refresh_tokens`, 7-day lifetime). Auth endpoints:

```
POST /api/v1/auth/register           POST /api/v1/auth/verify-email
POST /api/v1/auth/login              POST /api/v1/auth/request-password-reset
POST /api/v1/auth/refresh            POST /api/v1/auth/reset-password
POST /api/v1/auth/logout             GET  /api/v1/auth/profile
```

**Success envelope** (`TransformInterceptor`):

```json
{ "success": true, "data": {}, "meta": {}, "timestamp": "...", "path": "/api/v1/...", "requestId": "..." }
```

For paginated lists, `data` is the array and `meta.pagination = { total, page, limit, totalPages }`.

**Error envelope** (`AllExceptionsFilter`):

```json
{ "success": false, "statusCode": 400, "errorCode": "STABLE_CODE", "message": "...", "errors": [], "timestamp": "...", "path": "/api/v1/...", "requestId": "..." }
```

Stable machine-readable error codes live in `src/common/errors/error-codes.ts`.

**Realtime:** two Socket.IO namespaces — `/chat` (`ChatGateway`) and `/notifications` (`NotificationsGateway`) — both authenticate the handshake via `handshake.auth.token` (`src/common/ws/ws-auth.ts`); sender identity is derived server-side.

**Payments:** Stripe integration with a demo-mode fallback, idempotency key on intent creation, server-side verification of `PaymentIntent` status on confirm, and ownership checks. The Stripe webhook receiver at `POST /api/v1/payments/webhook` is public (no JWT), `@SkipThrottle()`, and verifies the signature against the raw request body. Every payment state change writes an `AuditLog` and a `Notification`.

Explore all endpoints interactively at **`/api/docs`**, or import `postman/telemedicine.postman_collection.json`.

---

## Documentation

Detailed guides live under [`docs/`](docs/):

| Document | Contents |
|----------|----------|
| [ARCHITECTURE.md](docs/ARCHITECTURE.md) | System design, modules, cross-cutting concerns, request lifecycle |
| [API.md](docs/API.md) | Endpoint reference, envelopes, error codes, auth flows |
| [DATABASE.md](docs/DATABASE.md) | Prisma schema, tables, indexes, migrations, seeding |
| [DEPLOYMENT.md](docs/DEPLOYMENT.md) | Docker / Compose, environment variables, production hardening |
| [DEVELOPER_GUIDE.md](docs/DEVELOPER_GUIDE.md) | Local setup, conventions, module patterns, contribution workflow |
| [TESTING.md](docs/TESTING.md) | Unit/e2e strategy, test factories, coverage, running the suites |
| [SECURITY.md](docs/SECURITY.md) | Auth model, RBAC, IDOR fixes, rate limiting, audit logging |
| [TROUBLESHOOTING.md](docs/TROUBLESHOOTING.md) | Common issues and fixes for local, Docker, and CI environments |

**Interactive API docs (Swagger UI):** [`/api/docs`](http://localhost:3000/api/docs)

---

## Testing & CI

**Backend tests** (`telemedicine-backend`):

```bash
npm test              # Jest unit tests
npm run test:e2e      # e2e (test/app.e2e-spec.ts): /api/v1/health, readiness, auth error envelopes
npm run test:cov      # coverage report
```

Test data builders live in `src/test-support/factories.ts`. Current coverage is modest; raising it toward the documented 90% target is tracked remaining work.

**Frontend:** ESLint + `vite build`; a Playwright e2e scaffold sits in `telemedicine-frontend/e2e` with `playwright.config.js`.

**CI** (`.github/workflows/ci.yml`) runs on pushes/PRs to `main`, `master`, and `develop` using Node 22:

```mermaid
flowchart LR
    subgraph backend["Backend job (with postgres:16 service)"]
        b1["npm ci"] --> b2["prisma generate"] --> b3["prisma migrate deploy"] --> b4["lint"] --> b5["build"] --> b6["test"] --> b7["test:e2e"]
    end
    subgraph frontend["Frontend job"]
        f1["npm ci"] --> f2["lint"] --> f3["build"]
    end
```

---

## License

`UNLICENSED` / private (see `telemedicine-backend/package.json`).
