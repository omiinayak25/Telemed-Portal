# MediConnect — Deployment Guide

This document explains how to build, run, and operate the **MediConnect** telemedicine
platform across environments: local development, the Docker Compose stack, and
production container images. It also covers the CI pipeline, environment
variables, database migrations, graceful shutdown, and the health/readiness
probes used by orchestrators.

The monorepo contains two deployable applications:

| App | Path | Stack | Container base |
|-----|------|-------|----------------|
| Backend API | `telemedicine-backend/` | NestJS 11 + Prisma 6 + PostgreSQL | `node:22-alpine` → runtime |
| Frontend SPA | `telemedicine-frontend/` | React 19 + Vite 8 + Tailwind CSS 4 | `nginx:1.27-alpine` |

The API is served under the global prefix `/api` with URI versioning, so the
effective base path is **`/api/v1`**. Swagger UI is exposed at `/api/docs`.

---

## 1. Topology Overview

```mermaid
flowchart LR
    subgraph Client
      B[Browser / SPA]
    end

    subgraph Frontend["frontend (nginx:1.27-alpine)"]
      NX[nginx :80]
      STATIC[/dist static assets/]
    end

    subgraph Backend["backend (node:22-alpine)"]
      API[NestJS API :3000<br/>/api/v1]
    end

    subgraph Data["db (postgres:16-alpine)"]
      PG[(PostgreSQL :5432)]
    end

    B -->|HTTP/WS| NX
    NX -->|static /| STATIC
    NX -->|proxy /api/| API
    NX -->|proxy /socket.io/ upgrade| API
    API -->|Prisma / SQL| PG
```

In the Compose stack, nginx is the single public entry point (port `8080` on the
host). It serves the built SPA and reverse-proxies both the REST API (`/api/`)
and the Socket.IO WebSocket traffic (`/socket.io/`) to the backend container.
The database is reachable only inside the Compose network (though its port is
also published to the host for local inspection).

---

## 2. Local Development

Local development runs the two apps directly on the host (no containers), against
a PostgreSQL instance you provide (local install or a Docker `postgres` container).

### 2.1 Prerequisites

- **Node.js 22** (matches the CI and Docker images).
- **PostgreSQL** reachable via `DATABASE_URL`.
- npm (bundled with Node).

### 2.2 Backend

```bash
cd telemedicine-backend
cp .env.example .env          # then edit values (see §6)
npm install
npx prisma migrate deploy     # apply migrations to your dev DB
npx prisma db seed            # idempotent; resets demo credentials
npm run start:dev             # watch mode on http://localhost:3000
```

Useful backend scripts (from `telemedicine-backend/package.json`):

| Script | Command | Purpose |
|--------|---------|---------|
| `start:dev` | `nest start --watch` | Hot-reload dev server |
| `start:prod` | `node dist/main` | Run the compiled build |
| `build` | `nest build` | Compile TypeScript to `dist/` |
| `lint` | `eslint ... --fix` | Lint and auto-fix |
| `test` | `jest` | Unit tests |
| `test:e2e` | `jest --config ./test/jest-e2e.json` | End-to-end tests |
| `db:migrate` | `npx prisma migrate dev` | Create/apply a dev migration |
| `db:seed` | `npx prisma db seed` | Seed demo data (`prisma/seed.ts`) |
| `db:generate` | `npx prisma generate` | Regenerate the Prisma client |
| `db:studio` | `npx prisma studio` | Open Prisma Studio |

The API boots via `src/main.ts`, which calls `configureApp()` in
`src/app.setup.ts` and listens on `PORT` (default `3000`). On boot it logs the
server URL and the Swagger docs URL.

> **Fail-fast environment validation:** `src/config/env.validation.ts` validates
> the environment at startup. If `DATABASE_URL` is missing/empty or `JWT_SECRET`
> is shorter than 16 characters, the process throws
> `Invalid environment configuration: ...` and exits — there is **no** fallback
> secret.

### 2.3 Frontend

```bash
cd telemedicine-frontend
npm install
npm run dev                   # Vite dev server on http://localhost:5173
```

Frontend scripts (from `telemedicine-frontend/package.json`):

| Script | Command | Purpose |
|--------|---------|---------|
| `dev` | `vite` | Dev server on port `5173` |
| `build` | `vite build` | Production build to `dist/` |
| `preview` | `vite preview` | Preview a production build |
| `lint` | `eslint .` | Lint |

During local development the Vite dev server proxies API and WebSocket traffic to
the backend, so the browser only ever talks to `http://localhost:5173`. From
`telemedicine-frontend/vite.config.js`:

- `/api` → `http://localhost:3000`
- `/socket.io` → `http://localhost:3000`

### 2.4 Demo credentials

The seed (`prisma/seed.ts`) is idempotent, resets these passwords (bcrypt, 12
rounds), and marks the accounts as email-verified:

| Role | Email | Password |
|------|-------|----------|
| Admin | `admin@telemedicine.com` | `admin123` |
| Doctor | `dr.smith@telemedicine.com` | `doctor123` |
| Patient | `patient1@test.com` | `patient123` |

---

## 3. Docker Compose Stack

The root `docker-compose.yml` brings up the full stack — database, backend, and
frontend — with health-gated startup ordering.

### 3.1 Services, ports, and dependencies

| Service | Image / Build | Host port → Container | Depends on (condition) |
|---------|---------------|-----------------------|------------------------|
| `db` | `postgres:16-alpine` | `5432 → 5432` | — |
| `backend` | build `./telemedicine-backend` | `3000 → 3000` | `db` (`service_healthy`) |
| `frontend` | build `./telemedicine-frontend` | `8080 → 80` | `backend` (`service_healthy`) |

Named volume `db_data` persists PostgreSQL data at `/var/lib/postgresql/data`.

```mermaid
sequenceDiagram
    participant C as docker compose up
    participant DB as db (postgres:16)
    participant BE as backend (NestJS)
    participant FE as frontend (nginx)

    C->>DB: start
    Note over DB: healthcheck: pg_isready<br/>interval 5s, retries 10
    DB-->>C: healthy
    C->>BE: start (db healthy)
    Note over BE: entrypoint: prisma migrate deploy<br/>then node dist/main
    Note over BE: healthcheck GET /api/v1/health<br/>interval 10s, retries 5
    BE-->>C: healthy
    C->>FE: start (backend healthy)
    Note over FE: nginx serves SPA + proxies /api, /socket.io
```

### 3.2 Healthchecks

| Service | Test | Interval | Timeout | Retries |
|---------|------|----------|---------|---------|
| `db` | `pg_isready -U postgres -d telemedicine_db` | 5s | 5s | 10 |
| `backend` | `node` HTTP GET `http://localhost:3000/api/v1/health` — exits 0 only on HTTP 200 | 10s | 5s | 5 |
| `frontend` | none defined | — | — | — |

The backend healthcheck runs entirely inside the container using Node's `http`
module (no `curl`/`wget` dependency in the Alpine image):

```
node -e "require('http').get('http://localhost:3000/api/v1/health',
  r=>process.exit(r.statusCode===200?0:1)).on('error',()=>process.exit(1))"
```

Because `backend` `depends_on: db (service_healthy)` and `frontend`
`depends_on: backend (service_healthy)`, Compose starts each tier only after the
previous one reports healthy — this avoids the "backend races the database"
class of startup failures.

### 3.3 Environment (as wired in Compose)

The `backend` service sets these variables directly in `docker-compose.yml`:

| Variable | Compose value |
|----------|---------------|
| `NODE_ENV` | `production` |
| `PORT` | `3000` |
| `DATABASE_URL` | `postgresql://postgres:postgres@db:5432/telemedicine_db?schema=public` |
| `JWT_SECRET` | `change-me-in-production-to-a-long-random-secret` |
| `JWT_ACCESS_TTL` | `15m` |
| `JWT_REFRESH_TTL_DAYS` | `7` |
| `CORS_ORIGINS` | `http://localhost:8080` |
| `FRONTEND_URL` | `http://localhost:8080` |
| `LOG_LEVEL` | `log` |

The `db` service uses `POSTGRES_USER=postgres`, `POSTGRES_PASSWORD=postgres`,
`POSTGRES_DB=telemedicine_db` — matching the `DATABASE_URL` host `db` and
database name above.

> **Security note:** The `JWT_SECRET` and `db` credentials in `docker-compose.yml`
> are development defaults. For any non-local deployment, override them (e.g. via
> a `.env` file consumed by Compose, `docker compose --env-file`, or an
> orchestrator secret) with strong, unique values.

### 3.4 Running the stack

```bash
# from the repo root
docker compose up --build          # build images and start all services
docker compose up --build -d       # detached
docker compose logs -f backend     # follow backend logs
docker compose ps                  # show health status
docker compose down                # stop and remove containers (keeps db_data)
docker compose down -v             # also remove the db_data volume
```

Once healthy:

- SPA + proxied API: <http://localhost:8080>
- API directly (published for convenience): <http://localhost:3000/api/v1>
- Swagger UI: <http://localhost:3000/api/docs>
- Health: <http://localhost:3000/api/v1/health>

The frontend does **not** run migrations or seed data. If the database is empty
on first boot, run the seed once against the running DB, e.g.:

```bash
docker compose exec backend npx prisma db seed
```

---

## 4. Production Docker Images (Multi-Stage)

Both Dockerfiles use multi-stage builds so the final runtime image contains only
what is needed to run — build toolchains and dev artifacts are discarded.

### 4.1 Backend image — `telemedicine-backend/Dockerfile`

```mermaid
flowchart LR
    A["deps<br/>node:22-alpine<br/>npm ci"] --> B["build<br/>node:22-alpine<br/>prisma generate + npm run build"]
    B --> C["production<br/>node:22-alpine<br/>node_modules + dist + prisma"]
```

| Stage | Base | Does |
|-------|------|------|
| `deps` | `node:22-alpine` | `COPY package*.json`, `npm ci` (full deps, cacheable) |
| `build` | `node:22-alpine` | Copies `node_modules` from `deps`, copies source, runs `npx prisma generate && npm run build` |
| `production` | `node:22-alpine` | `ENV NODE_ENV=production`; copies `node_modules`, `dist`, `prisma`, and `package*.json`; `EXPOSE 3000` |

**Startup command** (runs migrations, then the API):

```dockerfile
CMD ["sh", "-c", "npx prisma migrate deploy && node dist/main"]
```

The `prisma` CLI is intentionally retained in the production `node_modules` so
`prisma migrate deploy` can run at container startup (see §7). The compiled entry
point is `dist/main`.

### 4.2 Frontend image — `telemedicine-frontend/Dockerfile`

```mermaid
flowchart LR
    A["build<br/>node:22-alpine<br/>npm ci + npm run build"] --> B["production<br/>nginx:1.27-alpine<br/>serve /dist"]
```

| Stage | Base | Does |
|-------|------|------|
| `build` | `node:22-alpine` | `npm ci`, then `npm run build` (Vite) → static assets in `/app/dist` |
| `production` | `nginx:1.27-alpine` | Copies `nginx.conf` to `/etc/nginx/conf.d/default.conf`, copies `/app/dist` to `/usr/share/nginx/html`; `EXPOSE 80`; runs `nginx -g "daemon off;"` |

### 4.3 nginx configuration — `telemedicine-frontend/nginx.conf`

The nginx server (`listen 80`) does three things:

1. **SPA fallback** — `location /` uses `try_files $uri $uri/ /index.html` so
   client-side routes (react-router) resolve to the SPA shell.
2. **API reverse proxy** — `location /api/` proxies to `http://backend:3000`,
   forwarding `Host`, `X-Real-IP`, `X-Forwarded-For`, and `X-Forwarded-Proto`.
3. **WebSocket proxy** — `location /socket.io/` proxies to `http://backend:3000`
   with `proxy_http_version 1.1` and the `Upgrade`/`Connection: upgrade` headers
   required for Socket.IO WebSocket upgrades.

> The upstream host `backend` is the Compose service name. In another
> orchestrator (Kubernetes, ECS, etc.) point this at the backend Service/DNS name
> and rebuild, or template `nginx.conf` at deploy time.

### 4.4 Building images independently

```bash
# Backend
docker build -t mediconnect-backend:latest ./telemedicine-backend

# Frontend
docker build -t mediconnect-frontend:latest ./telemedicine-frontend
```

---

## 5. CI Pipeline — `.github/workflows/ci.yml`

The workflow is named **CI** and runs on `push` and `pull_request` targeting the
`main`, `master`, and `develop` branches. It has two independent jobs.

```mermaid
flowchart TD
    T[push / PR to main·master·develop] --> BJ[Job: backend]
    T --> FJ[Job: frontend]

    subgraph BJ[Backend job — ubuntu-latest]
      direction TB
      B0[postgres:16-alpine service] --> B1[checkout + setup-node 22 + npm cache]
      B1 --> B2[npm ci]
      B2 --> B3[npx prisma generate]
      B3 --> B4[npx prisma migrate deploy]
      B4 --> B5[npm run lint]
      B5 --> B6[npm run build]
      B6 --> B7[npm test -- --ci]
      B7 --> B8[npm run test:e2e]
    end

    subgraph FJ[Frontend job — ubuntu-latest]
      direction TB
      F1[checkout + setup-node 22 + npm cache] --> F2[npm ci]
      F2 --> F3[npm run lint]
      F3 --> F4[npm run build]
    end
```

### 5.1 Backend job

- **Runner:** `ubuntu-latest`; working directory `telemedicine-backend`.
- **Service container:** `postgres:16-alpine` with `POSTGRES_USER=postgres`,
  `POSTGRES_PASSWORD=postgres`, `POSTGRES_DB=telemedicine_test`, published on
  `5432:5432`, gated by `pg_isready` (interval 5s, timeout 5s, retries 10).
- **Job env:**
  - `DATABASE_URL=postgresql://postgres:postgres@localhost:5432/telemedicine_test?schema=public`
  - `JWT_SECRET=ci-test-secret-at-least-16-characters-long` (satisfies the ≥16-char rule)
  - `NODE_ENV=test`
- **Steps:** `checkout@v4` → `setup-node@v4` (Node 22, npm cache keyed on
  `telemedicine-backend/package-lock.json`) → `npm ci` → `npx prisma generate` →
  `npx prisma migrate deploy` → `npm run lint` → `npm run build` →
  `npm test -- --ci` → `npm run test:e2e`.

### 5.2 Frontend job

- **Runner:** `ubuntu-latest`; working directory `telemedicine-frontend`.
- **Steps:** `checkout@v4` → `setup-node@v4` (Node 22, npm cache keyed on
  `telemedicine-frontend/package-lock.json`) → `npm ci` → `npm run lint` →
  `npm run build`.

> The CI pipeline validates code and runs migrations/tests against a throwaway
> Postgres service. It does **not** currently build or publish Docker images; add
> a `docker build`/push job (or use the Dockerfiles above) if you need image
> artifacts in CI.

---

## 6. Environment Variables

The template lives at `telemedicine-backend/.env.example`. Copy it to `.env` and
fill in values. Variables are validated at boot by
`src/config/env.validation.ts`; required ones cause a **fail-fast** startup error
if missing or malformed.

| Variable | Required | Default (if optional) | Validation / Notes |
|----------|:--------:|-----------------------|--------------------|
| `NODE_ENV` | No | `development` | One of `development` \| `production` \| `test` |
| `PORT` | No | `3000` | Integer; port the API listens on |
| `DATABASE_URL` | **Yes** | — | Non-empty string; PostgreSQL connection string used by Prisma |
| `JWT_SECRET` | **Yes** | — | String, **min 16 chars**; no fallback — the process refuses to start otherwise |
| `JWT_ACCESS_TTL` | No | `15m` (app default) | Access-token lifetime |
| `JWT_REFRESH_TTL_DAYS` | No | `7` (app default) | Refresh-token lifetime in days |
| `CORS_ORIGINS` | No | `http://localhost:5173,http://localhost:5174` | Comma-separated allowlist consumed in `app.setup.ts` |
| `APP_URL` | No | — | Base URL of the API |
| `FRONTEND_URL` | No | — | Base URL of the SPA; used to build email links |
| `STRIPE_SECRET_KEY` | No | — | Stripe secret key; **unset → payments run in DEMO mode** |
| `STRIPE_WEBHOOK_SECRET` | No | — | Webhook signing secret for `/api/v1/payments/webhook` |
| `MAIL_HOST` | No | — | SMTP host; **all `MAIL_*` unset → emails logged in dev mode** |
| `MAIL_PORT` | No | — | SMTP port (e.g. `587`) |
| `MAIL_USER` | No | — | SMTP username |
| `MAIL_PASSWORD` | No | — | SMTP password / app password |
| `MAIL_FROM` | No | — | From header, e.g. `MediConnect <no-reply@example.com>` |
| `LOG_LEVEL` | No | `log` | One of `error` \| `warn` \| `log` \| `debug` \| `verbose` |

Notes:
- Only **`DATABASE_URL`** and **`JWT_SECRET`** are strictly required. Every other
  variable is `@IsOptional()` in the validation schema and is validated only for
  type/format when present.
- Optional integrations degrade gracefully: **Stripe** falls back to a demo mode
  when its keys are placeholders/unset, and **email** falls back to logging when
  `MAIL_*` are unset.
- The frontend build has no required runtime environment variables in the
  container; it is a static bundle served by nginx and reaches the backend via
  the nginx proxy paths (`/api`, `/socket.io`).

### 6.1 Cross-cutting runtime behavior driven by env

Configured in `src/app.setup.ts` and `src/app.module.ts`:

- **CORS** allowlist from `CORS_ORIGINS` (with credentials; methods GET/POST/
  PATCH/PUT/DELETE/OPTIONS).
- **Security & compression:** `helmet()` and `compression()` applied globally.
- **Validation:** global `ValidationPipe` with `whitelist`,
  `forbidNonWhitelisted`, and `transform` enabled.
- **Rate limiting** via `@nestjs/throttler` (`src/common/constants/app.constants.ts`):
  global window `RATE_LIMIT_TTL_MS = 60_000` ms with `RATE_LIMIT_MAX = 120`
  requests, and a tighter `AUTH_RATE_LIMIT_MAX = 10` for auth routes.
- **Structured JSON logging** at `LOG_LEVEL` via `StructuredLogger`.

---

## 7. Database Migrations in Production

Migrations are managed by Prisma. The migration directory is
`telemedicine-backend/prisma/migrations/` (including
`20260701000000_enterprise_upgrade`).

### 7.1 `prisma migrate deploy`

Production uses `prisma migrate deploy`, which applies **all pending, committed
migrations** in order and never generates or edits migration files (unlike
`migrate dev`). It is idempotent — already-applied migrations are skipped.

This command runs automatically at backend container startup (from the backend
`Dockerfile` `CMD`):

```dockerfile
CMD ["sh", "-c", "npx prisma migrate deploy && node dist/main"]
```

So the deploy flow is:

```mermaid
flowchart TD
    S[Container starts] --> M[npx prisma migrate deploy]
    M -->|success| A[node dist/main]
    M -->|failure| X[Process exits non-zero<br/>container marked unhealthy]
    A --> R[App listens on PORT, serves /api/v1]
```

Operational guidance:

- **Single-runner migrations:** running `migrate deploy` on every backend replica
  is safe (Prisma advisory-locks and skips applied migrations), but for
  multi-replica rollouts prefer running migrations as a one-shot **init/job**
  step before scaling app replicas, to avoid contention and to keep app
  containers focused on serving traffic.
- **Seeding is separate:** the container `CMD` does **not** seed. Run
  `npx prisma db seed` deliberately (e.g. `docker compose exec backend
  npx prisma db seed`) — the seed is idempotent and will reset demo credentials.
- **CI parity:** the CI backend job also runs `npx prisma migrate deploy` against
  its Postgres service, so migrations are exercised on every push/PR.
- **Rollbacks:** Prisma has no automatic down-migration; roll forward with a new
  migration or restore from a database backup.

---

## 8. Graceful Shutdown

`configureApp()` in `src/app.setup.ts` calls `app.enableShutdownHooks()`. This
wires NestJS lifecycle hooks (`OnModuleDestroy` / `OnApplicationShutdown`) to
OS termination signals (`SIGTERM`, `SIGINT`), so on shutdown the application:

- Stops accepting new connections and allows in-flight work to complete.
- Runs module teardown, including Prisma disconnect, closing DB connections
  cleanly.

This matters for container orchestration: when Docker/Kubernetes sends `SIGTERM`
during a stop, rollout, or scale-down, the process shuts down deterministically
instead of being force-killed mid-request. To preserve this behavior:

- Ensure the process is **PID 1** or run under an init that forwards signals
  (the backend `CMD` uses `sh -c "... && node dist/main"`; verify `SIGTERM`
  reaches Node — use `docker run --init` / an orchestrator that forwards signals,
  or an exec-form entrypoint if you need stricter signal propagation).
- Set an appropriate orchestrator **termination grace period** so in-flight
  requests can drain before `SIGKILL`.

---

## 9. Health & Readiness Probes

The `HealthController` (`src/health/health.controller.ts`) exposes two **public,
unauthenticated** endpoints under `/api/v1/health`, intended for orchestrators
and load balancers.

| Probe | Endpoint | Method | Checks | Response |
|-------|----------|--------|--------|----------|
| **Liveness** | `/api/v1/health` | GET | Process is up | `{ status: "ok", uptimeSeconds }` |
| **Readiness** | `/api/v1/health/ready` | GET | DB connectivity via `SELECT 1` | `{ status: "ready", checks: { database: "up" } }` |

- **Liveness** returns `200` with the process uptime whenever the event loop is
  responsive. Use it to decide whether to **restart** a container.
- **Readiness** executes `SELECT 1` through Prisma. If the database is
  unreachable it throws `ServiceUnavailableException` → HTTP **503** with
  `errorCode: "DB_UNAVAILABLE"`. Use it to decide whether to **route traffic** to
  the instance (it will fail closed if the DB is down, keeping the instance out
  of rotation until the DB recovers).

> Both responses are wrapped in the standard success envelope by the
> `TransformInterceptor` (`{ success, data, ... }`), except readiness failures,
> which are emitted as the standard error envelope by `AllExceptionsFilter`.

### 9.1 Docker Compose

The Compose `backend` healthcheck targets **liveness** (`/api/v1/health`) so that
`frontend` waits for a running backend before starting (see §3.2).

### 9.2 Kubernetes (example)

```yaml
livenessProbe:
  httpGet:
    path: /api/v1/health
    port: 3000
  initialDelaySeconds: 10
  periodSeconds: 10
  failureThreshold: 3

readinessProbe:
  httpGet:
    path: /api/v1/health/ready
    port: 3000
  initialDelaySeconds: 5
  periodSeconds: 10
  failureThreshold: 3
```

A `startupProbe` against `/api/v1/health` is also recommended when the pod must
run `prisma migrate deploy` at startup, so liveness/readiness are not evaluated
until the app has finished migrating and is listening.

---

## 10. Deployment Checklist

- [ ] Set a strong, unique `JWT_SECRET` (≥ 16 chars) — never ship the Compose
      default.
- [ ] Point `DATABASE_URL` at the managed/production PostgreSQL instance.
- [ ] Set `CORS_ORIGINS` and `FRONTEND_URL` to the real public origin(s).
- [ ] Configure `STRIPE_SECRET_KEY` + `STRIPE_WEBHOOK_SECRET` for live payments
      (otherwise payments run in demo mode).
- [ ] Configure `MAIL_*` for real email delivery (otherwise emails are logged).
- [ ] Confirm migrations are applied (`prisma migrate deploy`) before scaling app
      replicas; run the seed only where demo data is desired.
- [ ] Wire orchestrator probes to `/api/v1/health` (liveness) and
      `/api/v1/health/ready` (readiness).
- [ ] Set a termination grace period so graceful shutdown can drain in-flight
      requests.
- [ ] Update `nginx.conf` upstream (`backend:3000`) to the real backend
      service DNS if not using Compose.

---

## Referenced Files

| Concern | File |
|---------|------|
| Compose stack | `docker-compose.yml` |
| Backend image | `telemedicine-backend/Dockerfile` |
| Frontend image | `telemedicine-frontend/Dockerfile` |
| nginx / SPA + proxy | `telemedicine-frontend/nginx.conf` |
| CI pipeline | `.github/workflows/ci.yml` |
| Env template | `telemedicine-backend/.env.example` |
| Env validation | `telemedicine-backend/src/config/env.validation.ts` |
| App bootstrap | `telemedicine-backend/src/main.ts` |
| Cross-cutting setup | `telemedicine-backend/src/app.setup.ts` |
| Rate-limit constants | `telemedicine-backend/src/common/constants/app.constants.ts` |
| Health probes | `telemedicine-backend/src/health/health.controller.ts` |
| Migrations | `telemedicine-backend/prisma/migrations/` |
| Seed | `telemedicine-backend/prisma/seed.ts` |
| Frontend dev proxy | `telemedicine-frontend/vite.config.js` |
