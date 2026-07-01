# MediConnect — Troubleshooting Guide

This guide covers the most common operational and local-development problems for the
MediConnect telemedicine platform, their root causes, and concrete commands to fix them.

- **Backend** (`telemedicine-backend/`): NestJS 11 + Prisma 6 + PostgreSQL, listens on **port 3000**.
- **Frontend** (`telemedicine-frontend/`): React 19 + Vite 8, dev server on **port 5173**.
- **API base path:** `/api/v1` (global prefix `api` + URI versioning, set in `telemedicine-backend/src/app.setup.ts`).
- **Swagger UI:** `http://localhost:3000/api/docs`.

> Every symptom below has been mapped to the actual source that produces it. File
> paths are relative to the repo root `/home/ttpl-lnv14-017/Documents/Telemedicine`.

---

## Quick Reference

| # | Symptom | Likely Cause | Jump to |
|---|---------|--------------|---------|
| 1 | App exits immediately on boot with `Invalid environment configuration` | Missing/short env var | [App won't boot](#1-app-wont-boot-env-validation) |
| 2 | `JWT_SECRET must be set and at least 16 characters long` | `JWT_SECRET` too short/unset | [JWT_SECRET too short](#2-jwt_secret-too-short-or-unset) |
| 3 | `ECONNREFUSED` / `Can't reach database server` | DB not running / bad `DATABASE_URL` | [DB connection refused](#3-database-connection-refused) |
| 4 | `The migration ... has not been applied` | Pending migrations | [Migrations pending](#4-migrations-pending) |
| 5 | Demo login returns `INVALID_CREDENTIALS` | Stale/altered seed data | [Seed / login fails](#5-seed--login-fails) |
| 6 | Repeated redirect to `/login`, 401 storm | Token/refresh problem | [401 loops](#6-401-loops-tokenrefresh) |
| 7 | Browser console: `blocked by CORS policy` | Origin not in `CORS_ORIGINS` | [CORS errors](#7-cors-errors) |
| 8 | Payment response has `demo: true` | Stripe key not configured | [Payments stuck in demo mode](#8-payments-stuck-in-demo-mode) |
| 9 | No email arrives; log shows `email.dev` | Mail dev/log mode | [Emails not sending](#9-emails-not-sending) |
| 10 | Chat socket connects then instantly disconnects | Missing token in handshake | [WebSocket won't connect](#10-websocket-wont-connect) |
| 11 | `EADDRINUSE :3000` / `:5173` | Port already in use | [Port conflicts](#11-port-conflicts-30005173) |
| 12 | Frontend request returns 404 | Wrong path (not `/api/v1`) | [Frontend calls 404](#12-frontend-calls-404) |
| 13 | `Unknown field` / type errors from Prisma | Prisma Client out of date | [Prisma client out of date](#13-prisma-client-out-of-date) |
| 14 | `429 RATE_LIMITED` | Throttler tripped | [Rate limited](#14-rate-limited-429) |

---

## Boot Sequence (where failures surface)

```mermaid
flowchart TD
    A[npm run start:dev] --> B[ConfigModule.forRoot validate: validateEnv]
    B -->|invalid env| X1[Throw: Invalid environment configuration<br/>process exits]
    B -->|valid| C[NestFactory.create AppModule]
    C --> D[configureApp: helmet, CORS, ValidationPipe, filters, prefix /api, versioning v1]
    D --> E[PrismaService connects to DATABASE_URL]
    E -->|db down / bad URL| X2[ECONNREFUSED / Can't reach database]
    E -->|ok| F[app.listen PORT 3000]
    F -->|port taken| X3[EADDRINUSE]
    F -->|ok| G[Server running on http://localhost:3000]
```

---

## 1. App won't boot (env validation)

**Symptom.** The process crashes on startup, before serving any request, with:

```
Error: Invalid environment configuration: <details>
```

**Cause.** Environment is validated **once at boot** and fails fast. The contract lives in
`telemedicine-backend/src/config/env.validation.ts` and is wired via
`ConfigModule.forRoot({ isGlobal: true, validate: validateEnv })` in
`telemedicine-backend/src/app.module.ts`. There are **no fallback secrets** — a missing
required variable stops the app immediately.

**Required variables (must be present and valid):**

| Variable | Rule (from `env.validation.ts`) | Notes |
|----------|--------------------------------|-------|
| `DATABASE_URL` | non-empty string | PostgreSQL connection string |
| `JWT_SECRET` | string, **≥ 16 chars** | no fallback; see §2 |
| `NODE_ENV` | `development` \| `production` \| `test` (optional, default `development`) | enum-validated |
| `PORT` | integer (optional, default `3000`) | |

Optional integrations (`STRIPE_*`, `CORS_ORIGINS`, `MAIL_*`, `APP_URL`, `FRONTEND_URL`,
`LOG_LEVEL`, `JWT_ACCESS_TTL`, `JWT_REFRESH_TTL_DAYS`) are validated **for format only** and
never required.

**Fix.** Create/repair `telemedicine-backend/.env` from the template:

```bash
cp telemedicine-backend/.env.example telemedicine-backend/.env
# then edit telemedicine-backend/.env and fill DATABASE_URL + JWT_SECRET
```

Verify the values are actually loaded:

```bash
cd /home/ttpl-lnv14-017/Documents/Telemedicine/telemedicine-backend
grep -E '^(DATABASE_URL|JWT_SECRET|NODE_ENV|PORT)=' .env
```

The error message tells you exactly which field failed (it joins all class-validator
constraint messages), so read the `<details>` after `Invalid environment configuration:`.

---

## 2. JWT_SECRET too short or unset

**Symptom.**

```
Invalid environment configuration: JWT_SECRET must be set and at least 16 characters long
```

**Cause.** `JWT_SECRET` is validated with `@MinLength(16)` in
`telemedicine-backend/src/config/env.validation.ts`. The same secret is required later
by the WebSocket auth (`ConfigService.getOrThrow('JWT_SECRET')` in the gateways), so a
short/absent value blocks the whole app.

**Fix.** Generate a strong secret and set it in `.env`:

```bash
# Generate a 48-char base64 secret
node -e "console.log(require('crypto').randomBytes(36).toString('base64'))"
```

Put the output in `telemedicine-backend/.env`:

```dotenv
JWT_SECRET="<paste-the-generated-value-here>"
```

> The `docker-compose.yml` backend service ships with a **placeholder** secret
> (`change-me-in-production-to-a-long-random-secret`). It is ≥ 16 chars so it boots, but
> **must be replaced** before any non-local deployment.

---

## 3. Database connection refused

**Symptom.** On boot or first DB query:

```
Can't reach database server at `localhost:5432`
Error: connect ECONNREFUSED 127.0.0.1:5432
```

and `GET /api/v1/health/ready` returns **503** with `errorCode: DB_UNAVAILABLE`
(see `telemedicine-backend/src/health/health.controller.ts`).

**Cause.** PostgreSQL isn't running, is on a different host/port, credentials are wrong, or
`DATABASE_URL` is malformed.

**Diagnose.**

```bash
# 1. Liveness works but readiness fails => DB is the problem
curl -s http://localhost:3000/api/v1/health        # {"success":true,"data":{"status":"ok",...}}
curl -s http://localhost:3000/api/v1/health/ready   # 503 if DB unreachable

# 2. Is Postgres actually listening?
pg_isready -h localhost -p 5432          # if psql client installed
docker compose ps                        # if using the bundled compose stack
```

**Fix.**

- **Local Postgres not running** — start it (or use the bundled DB):

  ```bash
  # Bundled Postgres via compose (from repo root)
  docker compose up -d db
  # health check uses: pg_isready -U postgres -d telemedicine_db
  ```

- **Wrong URL** — the readiness probe runs `SELECT 1` against `DATABASE_URL`. Confirm the
  string. The compose stack uses:

  ```
  postgresql://postgres:postgres@db:5432/telemedicine_db?schema=public
  ```

  For host-local runs, use `@localhost:5432` instead of `@db:5432`.

- **Verify connectivity through Prisma:**

  ```bash
  cd /home/ttpl-lnv14-017/Documents/Telemedicine/telemedicine-backend
  npx prisma migrate status   # errors here confirm DB reachability + migration state
  ```

---

## 4. Migrations pending

**Symptom.** Prisma reports drift or unapplied migrations, or queries fail with
`column/table does not exist`:

```
Following migration(s) have not yet been applied:
20260701000000_enterprise_upgrade
```

**Cause.** The database schema is behind the migration history in
`telemedicine-backend/prisma/migrations/` (two migrations exist:
`20260402185145_init` and `20260701000000_enterprise_upgrade`). In Docker the backend runs
`npx prisma migrate deploy` automatically at container start
(`CMD ["sh", "-c", "npx prisma migrate deploy && node dist/main"]` in
`telemedicine-backend/Dockerfile`), but local dev runs do **not**.

**Fix.**

```bash
cd /home/ttpl-lnv14-017/Documents/Telemedicine/telemedicine-backend

# Inspect what's applied vs pending
npx prisma migrate status

# Apply all pending migrations (safe for dev + prod; no schema drift edits)
npx prisma migrate deploy
```

If your **local dev DB is disposable** and you want a clean slate (this **drops all data**):

```bash
npx prisma migrate reset      # drops DB, re-applies all migrations, runs seed
```

> `migrate reset` also runs the seed (`prisma/seed.ts`). Do **not** run it against a
> database with real data.

---

## 5. Seed / login fails

**Symptom.** The demo accounts don't work; login returns:

```json
{ "success": false, "statusCode": 401, "errorCode": "INVALID_CREDENTIALS", ... }
```

or a user exists but can't authenticate / appears unverified.

**Demo credentials (from `prisma/seed.ts`):**

| Role | Email | Password |
|------|-------|----------|
| Admin | `admin@telemedicine.com` | `admin123` |
| Doctor | `dr.smith@telemedicine.com` | `doctor123` |
| Patient | `patient1@test.com` | `patient123` |

**Cause.** Passwords were changed during testing, the seed never ran, or a user got
soft-deleted/deactivated.

**Fix — re-run the idempotent seed.** The seed **upserts** each demo account and on the
`update` branch it **resets the password (bcrypt, 12 rounds), sets `emailVerified: true`,
`isActive: true`, and clears `deletedAt`** — so re-running it repairs the demo logins
without duplicating rows:

```bash
cd /home/ttpl-lnv14-017/Documents/Telemedicine/telemedicine-backend
npx prisma db seed
```

Then confirm login works end-to-end:

```bash
curl -s -X POST http://localhost:3000/api/v1/auth/login \
  -H 'Content-Type: application/json' \
  -d '{"email":"admin@telemedicine.com","password":"admin123"}'
# expect: { "success": true, "data": { "accessToken": "...", "refreshToken": "...", ... } }
```

> Note: `emailVerified` matters — seeded users are marked verified so login isn't blocked.
> If you `register` a **new** user manually, complete email verification (see §9).

---

## 6. 401 loops (token/refresh)

**Symptom.** The SPA keeps bouncing to `/login`, or the network tab shows a burst of 401s
followed by a redirect.

**How auth is supposed to work.**

```mermaid
sequenceDiagram
    participant UI as Frontend (axios api.js)
    participant API as Backend /api/v1
    UI->>API: request with Authorization: Bearer <access 15m>
    API-->>UI: 401 (access token expired)
    Note over UI: response interceptor, not an /auth/ URL, not retried yet
    UI->>API: POST /auth/refresh { refreshToken }
    alt refresh valid
        API-->>UI: { accessToken, refreshToken (rotated) }
        UI->>API: retry original request with new access token
        API-->>UI: 200
    else refresh invalid/expired/revoked
        API-->>UI: 401
        UI->>UI: clearSessionAndRedirect() -> /login
    end
```

The logic lives in `telemedicine-frontend/src/services/api.js`. Key guards that prevent an
infinite loop:

- The refresh is attempted **only once** per request (`original._retry` flag).
- Requests to `/auth/*` are **excluded** from the refresh path (so a failing refresh/login
  doesn't recurse).
- A shared `refreshPromise` de-dupes concurrent refreshes.

**Cause & fix.**

| Cause | Check | Fix |
|-------|-------|-----|
| No `refreshToken` in storage | `localStorage.getItem('refreshToken')` is null | Log in again; the interceptor can't refresh without it |
| Refresh token expired/revoked | Refresh tokens live **7 days**, are SHA-256 hashed in `refresh_tokens`, and rotate on use; logout revokes them | Log in again |
| Access token signed with a different `JWT_SECRET` | Backend restarted with a new secret | Clear storage and re-login (all old tokens are now invalid) |
| Clock skew makes 15m access tokens look expired immediately | Host clock wrong | Fix system time |

**Reset client session (fastest local fix):** in the browser console —

```js
localStorage.removeItem('token');
localStorage.removeItem('refreshToken');
localStorage.removeItem('user');
location.href = '/login';
```

**Verify the refresh endpoint directly:**

```bash
curl -s -X POST http://localhost:3000/api/v1/auth/refresh \
  -H 'Content-Type: application/json' \
  -d '{"refreshToken":"<paste-refresh-token>"}'
```

> The access token TTL is **15m** (`ACCESS_TOKEN_TTL` in
> `telemedicine-backend/src/common/constants/app.constants.ts`), so a single 401 followed
> by a successful refresh is **normal** — a *loop* means the refresh itself is failing.

---

## 7. CORS errors

**Symptom.** Browser console:

```
Access to XMLHttpRequest at 'http://localhost:3000/api/v1/...' from origin
'http://localhost:XXXX' has been blocked by CORS policy
```

**Cause.** The requesting origin isn't in the allowlist. CORS is configured in
`telemedicine-backend/src/app.setup.ts`:

```js
const corsOrigins = (process.env.CORS_ORIGINS ?? 'http://localhost:5173,http://localhost:5174')
  .split(',').map(o => o.trim()).filter(Boolean);
app.enableCors({ origin: corsOrigins, credentials: true, methods: [...] });
```

So when `CORS_ORIGINS` is **unset**, only `http://localhost:5173` and
`http://localhost:5174` are allowed. Anything else (e.g. `127.0.0.1:5173`, a custom port,
or a deployed domain) is rejected.

**Fix.** Add your exact frontend origin (scheme + host + port, comma-separated, no trailing
slash) to `telemedicine-backend/.env`:

```dotenv
CORS_ORIGINS="http://localhost:5173,http://localhost:5174,http://127.0.0.1:5173"
```

Then restart the backend so the value is re-read.

> Tips:
> - `http://localhost:5173` and `http://127.0.0.1:5173` are **different origins** — list
>   both if you use either.
> - In the compose stack the frontend is served on port **8080**, so its backend service
>   sets `CORS_ORIGINS: 'http://localhost:8080'`.
> - During local dev you can often **avoid CORS entirely** by using the Vite proxy (§12) —
>   the browser then only talks to `:5173` and Vite forwards `/api` to `:3000`.

---

## 8. Payments stuck in demo mode

**Symptom.** Creating a payment intent returns `demo: true` and a fake transaction id like
`demo_pi_...`; no charge appears in Stripe.

**Cause.** By design. `telemedicine-backend/src/payments/payments.service.ts` only uses real
Stripe when a genuine key is configured:

```js
this.stripeEnabled = /^sk_(test|live)_/.test(stripeKey) && !stripeKey.includes('your');
```

So Stripe is **disabled** (demo mode) when `STRIPE_SECRET_KEY` is empty, doesn't start with
`sk_test_`/`sk_live_`, or contains the placeholder substring `your`. In demo mode the
service generates `demo_pi_*` transaction ids and marks `method: 'demo'`.

**Fix — enable real Stripe:**

1. Set a real test/live key in `telemedicine-backend/.env`:

   ```dotenv
   STRIPE_SECRET_KEY="sk_test_<your-stripe-secret-key>"
   STRIPE_WEBHOOK_SECRET="whsec_<your-webhook-signing-secret>"
   ```

   (Make sure the value is not the `.env.example` placeholder `sk_test_...` — the literal
   `...` doesn't match `sk_test_` followed by real chars, and any value containing `your`
   is treated as unconfigured.)

2. Restart the backend.

3. **Webhooks** — the receiver is a public, throttle-skipped endpoint at
   `POST /api/v1/payments/webhook` (see `payments-webhook.controller.ts`, decorated
   `@SkipThrottle()`, no JWT). It verifies the Stripe signature using
   `STRIPE_WEBHOOK_SECRET`. Without both a real key **and** `STRIPE_WEBHOOK_SECRET`, the
   handler short-circuits to `{ received: true, demo: true }` and never updates payments.
   For local testing:

   ```bash
   stripe listen --forward-to localhost:3000/api/v1/payments/webhook
   # copy the printed whsec_... into STRIPE_WEBHOOK_SECRET, then restart the backend
   ```

> Demo mode is fully functional for local flows — `confirmPayment` simply skips the
> server-side `paymentIntents.retrieve` verification and marks the payment `COMPLETED`.
> There is **no error**; `demo: true` is the tell.

---

## 9. Emails not sending

**Symptom.** Registration/verification or password-reset emails never arrive. Backend logs
show a JSON line like:

```json
{"event":"email.dev","to":"...","subject":"Verify your MediConnect email","preview":"..."}
```

and a startup warning:

```
MAIL_* not configured — running in dev mode; emails will be logged, not sent.
```

**Cause.** By design. `telemedicine-backend/src/mail/mail.service.ts` only uses a real SMTP
transport when `MAIL_HOST`, `MAIL_USER`, and `MAIL_PASSWORD` are all set **and** neither the
user nor password contains the placeholder substring `your`. Otherwise it falls back to a
dev transport that **logs** the message instead of sending it.

**Fix (local dev — no fix needed, just read the log).** Grab the verification/reset link
straight from the backend logs. The links are built as:

- Verify: `${FRONTEND_URL}/verify-email?token=<token>`
- Reset: `${FRONTEND_URL}/reset-password?token=<token>`

(from `telemedicine-backend/src/auth/auth.service.ts`; `FRONTEND_URL` falls back to
`APP_URL` then a default). Paste the link into the browser to complete the flow.

> The `preview` field in the log is truncated to 200 chars; if the full token is cut off,
> temporarily raise `LOG_LEVEL` or read the token from the `verification_tokens` table.

**Fix (send real email).** Configure a real SMTP provider in `telemedicine-backend/.env`:

```dotenv
MAIL_HOST="smtp.yourprovider.com"
MAIL_PORT="587"
MAIL_USER="apikey-or-username"
MAIL_PASSWORD="app-password-or-api-secret"
MAIL_FROM="MediConnect <no-reply@yourdomain.com>"
```

Restart the backend; the startup warning disappears and `send()` uses nodemailer.

---

## 10. WebSocket won't connect

**Symptom.** The chat socket connects and is **immediately disconnected**, or notifications
never arrive in real time. No obvious HTTP error.

**Cause.** Both gateways authenticate the handshake with the same JWT and **disconnect any
socket without a valid token**:

- `ChatGateway` — namespace `/chat` (`telemedicine-backend/src/chat/chat.gateway.ts`)
- `NotificationsGateway` — namespace `/notifications`
  (`telemedicine-backend/src/notifications/notifications.gateway.ts`)

Both call `authenticateSocket()` (`telemedicine-backend/src/common/ws/ws-auth.ts`), which
reads the token from `handshake.auth.token` (preferred) or `handshake.query.token`,
verifies it against `JWT_SECRET`, and returns `null` on failure — the gateway then calls
`client.disconnect(true)`. Identity is derived **server-side** from the token; the client
does **not** supply a `userId`.

```mermaid
sequenceDiagram
    participant C as Client (io('/chat', { auth: { token } }))
    participant G as Gateway
    C->>G: WS handshake (auth.token = <JWT>)
    G->>G: authenticateSocket() verify token vs JWT_SECRET
    alt token missing/invalid/expired
        G-->>C: disconnect(true)
    else valid
        G->>G: join room (e.g. user:<sub>)
        G-->>C: connected
    end
```

**Frontend reference.** `telemedicine-frontend/src/components/chat/ChatRoom.jsx` connects
correctly with:

```js
const s = io('/chat', { auth: { token: localStorage.getItem('token') } });
```

**Cause & fix checklist.**

| Cause | Fix |
|-------|-----|
| No `token` in `localStorage` (user not logged in) | Log in first; ensure `auth.token` is populated before `io(...)` |
| Access token **expired** (15m) | Refresh via any REST call (§6) or re-login, then reconnect the socket |
| Dev proxy not forwarding WS upgrades | Confirm `vite.config.js` proxies `/socket.io` with `ws: true` (it does) |
| Backend restarted with a new `JWT_SECRET` | Re-login so the socket sends a token signed by the current secret |

**Verify the proxy path.** In dev, the browser hits `:5173`, and Vite forwards
`/socket.io` (WebSocket upgrade) to `:3000` — see `telemedicine-frontend/vite.config.js`.
In the Docker frontend, `nginx.conf` proxies `/socket.io` to the backend.

---

## 11. Port conflicts (3000/5173)

**Symptom.**

```
Error: listen EADDRINUSE: address already in use :::3000     # backend
```
or Vite reports `Port 5173 is in use`.

**Cause.** Another process (often a previous crashed run) already owns the port. Backend
port comes from `PORT` (default **3000**, `main.ts`); Vite dev port is **5173**
(`vite.config.js`).

**Fix.**

```bash
# Find and kill whatever holds the backend port
lsof -ti :3000 | xargs -r kill -9

# Same for the Vite dev server
lsof -ti :5173 | xargs -r kill -9
```

Or run the backend on a different port without editing code:

```bash
PORT=3001 npm run start:dev
```

> If you change the backend port, also update the Vite proxy `target` in
> `telemedicine-frontend/vite.config.js` (currently `http://localhost:3000` for both `/api`
> and `/socket.io`), or the frontend's requests and sockets will point at the wrong port.

---

## 12. Frontend calls 404

**Symptom.** A frontend/API call returns **404**, or manual `curl` to `/auth/login` (without
`/api/v1`) 404s.

**Cause.** The API is mounted under **`/api/v1`** — global prefix `api`
(`app.setGlobalPrefix('api')`) plus URI versioning defaulting to `1`
(`app.enableVersioning({ type: VersioningType.URI, defaultVersion: '1' })`), both in
`telemedicine-backend/src/app.setup.ts`. Hitting `/auth/...` or `/api/auth/...` (missing the
`v1`) is a 404.

**Correct base path:** `http://localhost:3000/api/v1/...`

**Fix.**

- **In the app:** always call through `telemedicine-frontend/src/services/api.js`, whose
  axios instance is created with `baseURL = '/api/v1'`. Endpoint helpers pass **relative**
  paths (e.g. `API.post('/auth/login')`), so they resolve to `/api/v1/auth/login`. Don't
  hardcode absolute URLs elsewhere.

- **Dev proxy:** requests to `/api/...` from `:5173` are forwarded to `:3000` by Vite
  (`vite.config.js`). So `/api/v1/auth/login` in the browser reaches the backend.

- **Manual verification (note the `/api/v1`):**

  ```bash
  # correct
  curl -i http://localhost:3000/api/v1/health          # 200
  # wrong (404) — missing prefix/version
  curl -i http://localhost:3000/health                 # 404
  curl -i http://localhost:3000/api/health             # 404
  ```

- Browse the exact route list at **`http://localhost:3000/api/docs`** (Swagger).

> A 404 always comes back in the standard error envelope:
> `{ success:false, statusCode:404, errorCode:"NOT_FOUND", ... }` — if you get a bare HTML
> 404 instead, you're likely hitting the frontend/nginx, not the API.

---

## 13. Prisma Client out of date

**Symptom.** TypeScript or runtime errors after pulling schema changes, e.g.
`Unknown field`, `Property does not exist on type`, or Prisma complaining the generated
client doesn't match `schema.prisma`.

**Cause.** The generated Prisma Client (`@prisma/client`) is stale relative to
`telemedicine-backend/prisma/schema.prisma`. The Docker build regenerates it
(`RUN npx prisma generate && npm run build` in `telemedicine-backend/Dockerfile`), but local
edits to the schema require a manual regenerate.

**Fix.**

```bash
cd /home/ttpl-lnv14-017/Documents/Telemedicine/telemedicine-backend

# Regenerate the typed client from schema.prisma
npx prisma generate

# If the schema also changed the DB shape, create/apply a migration too
npx prisma migrate dev --name <describe_change>   # dev
# or, for an existing migration set:
npx prisma migrate deploy
```

> Restart the dev server / TS language server afterward so the new types are picked up.
> If types still look wrong, delete `node_modules/.prisma` and re-run `npx prisma generate`.

---

## 14. Rate limited (429)

**Symptom.**

```json
{ "success": false, "statusCode": 429, "errorCode": "RATE_LIMITED", ... }
```

**Cause.** Global throttling via `@nestjs/throttler` (registered in
`telemedicine-backend/src/app.module.ts`). Limits (from
`telemedicine-backend/src/common/constants/app.constants.ts`):

| Scope | Limit | Window |
|-------|-------|--------|
| Global (all routes) | **120 requests** | 60 s |
| Auth routes (`/auth/*`, `@Throttle` in `auth.controller.ts`) | **10 requests** | 60 s |
| Stripe webhook (`/payments/webhook`) | **skipped** (`@SkipThrottle`) | — |

The 429 → `RATE_LIMITED` mapping is in
`telemedicine-backend/src/common/filters/all-exceptions.filter.ts`.

**Fix.**

- Wait for the 60-second window to reset.
- Reduce request bursts (e.g. avoid retry storms; the frontend already de-dupes token
  refresh via a shared promise — see §6).
- For local load/e2e testing where the limit gets in the way, temporarily raise
  `RATE_LIMIT_MAX` / `AUTH_RATE_LIMIT_MAX` in `app.constants.ts` (dev only — do not relax in
  production).

---

## Appendix A — Clean local bring-up (from scratch)

```bash
# ---- Backend ----
cd /home/ttpl-lnv14-017/Documents/Telemedicine/telemedicine-backend
cp .env.example .env                 # then set DATABASE_URL + a >=16-char JWT_SECRET
npm install
npx prisma generate                  # ensure client matches schema
npx prisma migrate deploy            # apply migrations
npx prisma db seed                   # idempotent: (re)creates demo users, resets passwords
npm run start:dev                    # http://localhost:3000  (Swagger: /api/docs)

# ---- Frontend (separate terminal) ----
cd /home/ttpl-lnv14-017/Documents/Telemedicine/telemedicine-frontend
npm install
npm run dev                          # http://localhost:5173
```

## Appendix B — Health & smoke checks

```bash
# Liveness (no DB): expect 200 { success:true, data:{ status:"ok", uptimeSeconds } }
curl -s http://localhost:3000/api/v1/health

# Readiness (runs SELECT 1): 200 when DB up, 503 errorCode:DB_UNAVAILABLE when down
curl -s -o /dev/null -w '%{http_code}\n' http://localhost:3000/api/v1/health/ready

# Auth smoke test with a demo account
curl -s -X POST http://localhost:3000/api/v1/auth/login \
  -H 'Content-Type: application/json' \
  -d '{"email":"patient1@test.com","password":"patient123"}'
```

## Appendix C — Reading structured logs

The backend emits JSON logs via `StructuredLogger`. Useful greps while debugging:

```bash
# Dev-mode emails (verification / reset links)
# look for lines with "event":"email.dev"

# Correlate a single request across logs
# each request carries a requestId (x-request-id / x-correlation-id header,
# echoed in every success and error envelope)
```

---

*All statements above were verified against source in `telemedicine-backend/` and
`telemedicine-frontend/`. If behavior diverges, the source files cited in each section are
the source of truth.*
