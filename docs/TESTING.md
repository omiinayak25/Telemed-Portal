# MediConnect — Testing Guide

This guide describes the testing strategy for the **MediConnect** telemedicine
platform, how to run each test layer locally, what the existing tests cover, and
how the CI pipeline exercises them.

It is grounded in the real project layout:

| Layer | Location |
|-------|----------|
| Backend unit tests (Jest) | `telemedicine-backend/src/**/*.spec.ts` |
| Backend e2e tests (Jest + Supertest) | `telemedicine-backend/test/app.e2e-spec.ts` |
| Test data builders | `telemedicine-backend/src/test-support/factories.ts` |
| Postman collection | `postman/telemedicine.postman_collection.json` |
| Frontend E2E scaffold (Playwright) | `telemedicine-frontend/e2e/` + `telemedicine-frontend/playwright.config.js` |
| CI pipeline | `.github/workflows/ci.yml` |

---

## 1. Testing strategy

MediConnect follows a layered ("test pyramid") approach, biased toward fast,
isolated unit tests at the base and a small number of full-stack checks at the
top. The current state is an **enterprise-hardening baseline**: the highest-risk
security and correctness logic (authentication, authorization/IDOR, the
appointment status state machine, pagination) is covered, with the broader
coverage target treated as documented remaining work (see
[§6 Coverage](#6-coverage)).

```mermaid
graph TD
    subgraph "Base — fast, isolated (Jest unit)"
        U1["auth.service.spec.ts<br/>register / login logic"]
        U2["prescriptions.service.spec.ts<br/>IDOR authorization"]
        U3["appointment-status.spec.ts<br/>state machine / RBAC transitions"]
        U4["paginated-result.spec.ts<br/>pagination helpers"]
    end
    subgraph "Integration — real HTTP + real Postgres (Jest e2e)"
        E1["app.e2e-spec.ts<br/>health, readiness, auth envelopes"]
    end
    subgraph "System — manual / scaffold"
        P1["Postman collection<br/>manual API exploration"]
        PW["Playwright<br/>browser smoke (scaffold)"]
    end
    U1 --> E1
    U2 --> E1
    U3 --> E1
    U4 --> E1
    E1 --> P1
    E1 --> PW
```

**Principles applied in the codebase:**

- **Unit tests are pure and dependency-free.** Services are instantiated
  directly with hand-rolled `jest.fn()` mocks for Prisma and collaborators
  (no Nest DI container spin-up), so they run in milliseconds. See
  `auth.service.spec.ts` and `prescriptions.service.spec.ts`.
- **Security logic is prioritized.** The tests that exist target privilege
  escalation (appointment state machine), IDOR (prescriptions ownership), and
  credential handling (login/register), because these are the highest-severity
  failure modes for a healthcare app.
- **The e2e suite verifies the response contract**, not just status codes: it
  asserts the standard success/error envelope shape produced by
  `TransformInterceptor` / `AllExceptionsFilter`.
- **Shared fixtures live in one place** (`src/test-support/factories.ts`) so
  tests stay readable and resilient to schema changes.

---

## 2. Backend unit tests (Jest)

### 2.1 Configuration

Jest config for unit tests lives inline in `telemedicine-backend/package.json`:

```jsonc
"jest": {
  "moduleFileExtensions": ["js", "json", "ts"],
  "rootDir": "src",
  "testRegex": ".*\\.spec\\.ts$",
  "transform": { "^.+\\.(t|j)s$": "ts-jest" },
  "collectCoverageFrom": ["**/*.(t|j)s"],
  "coverageDirectory": "../coverage",
  "testEnvironment": "node"
}
```

Key points:

- `rootDir` is `src`, and any file matching `*.spec.ts` under `src/` is picked
  up automatically — unit tests live **next to the code they test**.
- TypeScript is compiled on the fly by `ts-jest` (no separate build step).
- Coverage is collected from all `.ts`/`.js` under `src` and written to
  `telemedicine-backend/coverage/`.

### 2.2 Commands

Run from `telemedicine-backend/`:

| Command | Purpose |
|---------|---------|
| `npm test` | Run all unit specs once |
| `npm run test:watch` | Watch mode (re-run on change) |
| `npm run test:cov` | Run with coverage report |
| `npm run test:debug` | Run under the Node inspector (`--runInBand`) |

```bash
cd telemedicine-backend
npm install        # first time only
npm test           # 17 unit tests should pass
```

> Unit tests **do not require a database or any environment variables** — every
> external dependency (Prisma, TokenService, MailService, AuditService,
> ConfigService, NotificationsService) is mocked.

### 2.3 Existing unit test files & coverage

There are **4 unit spec files (17 tests)**:

| # | File | Tests | What it covers |
|---|------|:-----:|----------------|
| 1 | `src/auth/auth.service.spec.ts` | 3 | `AuthService.register` and `.login` logic |
| 2 | `src/prescriptions/prescriptions.service.spec.ts` | 4 | IDOR / ownership authorization on prescription reads |
| 3 | `src/appointments/appointment-status.spec.ts` | 6 | Appointment status state machine + role-based transitions |
| 4 | `src/common/dto/paginated-result.spec.ts` | 4 | `paginated()` / `isPaginatedResult()` helpers |

#### `auth.service.spec.ts` — authentication logic

Instantiates `AuthService` directly with mocked `prisma`, `tokenService`,
`mail`, `audit`, and `config`. Verifies:

- **`register` rejects a duplicate email** with the stable machine code
  `EMAIL_TAKEN`.
- **`register` happy path** creates the user, issues a token pair via
  `tokenService.issueTokenPair`, sends a verification email, and — critically —
  the returned `user` object **never contains a `password` field**
  (`expect(res.user).not.toHaveProperty('password')`).
- **`login` rejects an unknown user** with `INVALID_CREDENTIALS` (no user
  enumeration leak — same code path as a wrong password).

#### `prescriptions.service.spec.ts` — IDOR protection

The strongest security test in the suite. It builds users with the factories
and asserts `PrescriptionsService.findById` enforces ownership:

| Actor | Expectation |
|-------|-------------|
| Appointment's patient (`id: 'p1'`) | Allowed |
| Treating doctor (`id: 'd1'`, `DOCTOR`) | Allowed |
| Admin (any id, `ADMIN`) | Allowed |
| Unrelated patient (`id: 'p2'`) | **Rejected** — throws `/not authorized/i` (403) |

This directly guards the documented IDOR fix on prescriptions.

#### `appointment-status.spec.ts` — state machine & RBAC

Exercises the `canTransition(from, to, role)` pure function in
`src/appointments/appointment-status.ts`:

```mermaid
stateDiagram-v2
    [*] --> PENDING
    PENDING --> CONFIRMED: DOCTOR only
    PENDING --> CANCELLED: PATIENT / DOCTOR
    CONFIRMED --> COMPLETED: DOCTOR only
    COMPLETED --> [*]
    CANCELLED --> [*]
    note right of COMPLETED
      Terminal — no further transitions
    end note
    note right of CANCELLED
      Terminal — no further transitions
    end note
```

Asserted behaviors:

- A **doctor may** confirm a `PENDING` appointment; a **patient may not**.
- A **patient may NOT** move `CONFIRMED → COMPLETED` (privilege escalation
  explicitly blocked).
- A **doctor may** complete a `CONFIRMED` appointment.
- A **patient may** cancel a `PENDING` appointment.
- `COMPLETED` and `CANCELLED` are **terminal** — even an `ADMIN` cannot
  transition out of them.

#### `paginated-result.spec.ts` — pagination helpers

Covers the DTO helpers backing `meta.pagination` in list responses:

- `paginated([1,2], 5, 1, 2)` → `items: [1,2]`, `total: 5`, `totalPages: 3`.
- **Never returns 0 total pages** — an empty result set yields `totalPages: 1`.
- `isPaginatedResult()` recognizes the paginated shape and rejects plain
  objects, arrays, and `null`.

---

## 3. Backend e2e tests (Jest + Supertest against real Postgres)

### 3.1 Configuration

The e2e runner uses a separate config, `telemedicine-backend/test/jest-e2e.json`:

```jsonc
{
  "moduleFileExtensions": ["js", "json", "ts"],
  "rootDir": ".",
  "testEnvironment": "node",
  "testRegex": ".e2e-spec.ts$",
  "transform": { "^.+\\.(t|j)s$": "ts-jest" }
}
```

The suite boots the **entire application** the same way production does — it
imports `AppModule` and applies the shared `configureApp()` from
`src/app.setup.ts`, so the global prefix, URI versioning, ValidationPipe,
`TransformInterceptor`, and `AllExceptionsFilter` are all active. Requests are
driven with **Supertest** against the real Nest HTTP server.

```mermaid
sequenceDiagram
    participant J as Jest (e2e)
    participant App as Nest App (AppModule + configureApp)
    participant PG as PostgreSQL
    J->>App: beforeAll — createNestApplication + init
    J->>App: GET /api/v1/health
    App-->>J: { success:true, data:{ status:'ok' } }
    J->>App: GET /api/v1/health/ready
    App->>PG: SELECT 1
    PG-->>App: ok
    App-->>J: { data:{ checks:{ database:'up' } } }
    J->>App: POST /api/v1/auth/login (bad creds)
    App-->>J: 401 { success:false, errorCode:'INVALID_CREDENTIALS' }
    J->>App: afterAll — app.close()
```

> **A real PostgreSQL database is required.** The readiness test executes a live
> `SELECT 1` through Prisma, and `AppModule` connects on boot. `DATABASE_URL`
> and a valid `JWT_SECRET` (≥ 16 chars, enforced by
> `src/config/env.validation.ts`) must be set, or the app will fail-fast on
> startup.

### 3.2 Commands

```bash
cd telemedicine-backend

# 1. Point at a database and set required env
export DATABASE_URL="postgresql://postgres:postgres@localhost:5432/telemedicine_test?schema=public"
export JWT_SECRET="local-test-secret-at-least-16-characters-long"

# 2. Apply migrations (creates schema in the target DB)
npx prisma migrate deploy

# 3. Run the e2e suite (5 tests)
npm run test:e2e
```

`npm run test:e2e` maps to `jest --config ./test/jest-e2e.json`.

### 3.3 What the e2e suite covers

`test/app.e2e-spec.ts` contains **5 tests** that pin the public contract:

| # | Request | Assertion |
|---|---------|-----------|
| 1 | `GET /api/v1/health` | `200`; `success === true`; `data.status === 'ok'` (liveness envelope) |
| 2 | `GET /api/v1/health/ready` | `200`; `data.checks.database === 'up'` (real DB `SELECT 1`) |
| 3 | `POST /api/v1/auth/login` (bad credentials) | `401`; `success === false`; `errorCode === 'INVALID_CREDENTIALS'` |
| 4 | `POST /api/v1/auth/login` (`email: 'not-an-email'`, `password: 'x'`) | `400`; `success === false` (ValidationPipe rejects) |
| 5 | `GET /api/v1/appointments/my/patient` (no token) | `401` (JWT guard blocks unauthenticated access) |

These verify three cross-cutting guarantees at once: the **success envelope**
shape, the **error envelope** shape with stable `errorCode` machine codes, and
that **auth guards + validation** are wired globally.

---

## 4. Test data builders (`src/test-support/factories.ts`)

Shared fixtures keep tests concise and decoupled from Prisma's full model
shapes. All builders accept a `Partial<>` override object and auto-generate
unique IDs via an internal sequence.

| Builder | Returns | Defaults | Notable overrides |
|---------|---------|----------|-------------------|
| `buildUser(overrides?)` | `AuthenticatedUser` | `role: PATIENT`, `isActive: true`, `doctorProfile: null`, auto id/email | `id`, `role`, `email` |
| `buildDoctor(overrides?)` | `AuthenticatedUser` | `role: DOCTOR` + `doctorProfile { specialization: 'Cardiology', isApproved: true }` | any `buildUser` field |
| `buildAppointment(overrides?)` | plain appointment object | `status: PENDING`, `deletedAt: null`, auto ids | `id`, `patientId`, `doctorId`, `status`, `deletedAt` |

Example — the IDOR spec uses `buildUser` to create the different actors:

```ts
import { buildUser } from '../test-support/factories';
import { Role } from '@prisma/client';

const patient  = buildUser({ id: 'p1' });                    // treated patient
const doctor   = buildUser({ id: 'd1', role: Role.DOCTOR }); // treating doctor
const admin    = buildUser({ id: 'zzz', role: Role.ADMIN }); // admin
const stranger = buildUser({ id: 'p2' });                    // unrelated → 403
```

> `buildUser` intentionally returns the `AuthenticatedUser` shape (from
> `src/common/types/authenticated-user.ts`) — i.e. the `req.user` object with
> the password already stripped — mirroring what `JwtStrategy` injects at
> runtime.

---

## 5. Postman collection (`postman/`)

`postman/telemedicine.postman_collection.json` (schema v2.1.0) is a manual API
exploration collection covering the main flows.

### 5.1 Setup

1. Import the collection into Postman (or run with Newman).
2. Confirm the collection variable `baseUrl` → `http://localhost:3000/api/v1`.
3. Run **Auth → Login** first. Its test script captures `accessToken` and
   `refreshToken` into collection variables automatically:

   ```js
   const d = pm.response.json().data;
   if (d) {
     pm.collectionVariables.set('accessToken', d.accessToken);
     pm.collectionVariables.set('refreshToken', d.refreshToken);
   }
   ```

   The collection-level auth is `bearer {{accessToken}}`, so subsequent
   authenticated requests just work.

### 5.2 Collection variables

| Variable | Default | Notes |
|----------|---------|-------|
| `baseUrl` | `http://localhost:3000/api/v1` | Backend base path (`/api` + v1) |
| `accessToken` | *(empty)* | Set automatically by the Login request |
| `refreshToken` | *(empty)* | Set automatically by the Login request |
| `doctorProfileId` | *(empty)* | Fill from a Doctors → List response |
| `appointmentId` | *(empty)* | Fill after booking an appointment |

### 5.3 Requests by folder

| Folder | Requests |
|--------|----------|
| **Health** | Liveness (`GET /health`), Readiness (`GET /health/ready`) |
| **Auth** | Register, Login, Refresh, Profile (`GET /auth/profile`), Request Password Reset, Logout |
| **Doctors** | List (paginated), Specializations, Detail |
| **Appointments** | Book (Patient), My (Patient), My (Doctor), Update Status |
| **Prescriptions** | My (Patient), By Appointment |
| **Payments** | Create Intent, My Payments |
| **Notifications** | List, Unread Count, Mark All Read |
| **Admin** | Dashboard, Pending Doctors, Users (paginated), Payments |

> Default login uses the seeded demo patient `patient1@test.com` / `patient123`.
> To hit admin/doctor endpoints, log in as `admin@telemedicine.com` / `admin123`
> or `dr.smith@telemedicine.com` / `doctor123` and re-run the flow.

### 5.4 Running headless with Newman (optional)

```bash
npx newman run postman/telemedicine.postman_collection.json
```

---

## 6. Coverage

Generate a coverage report from `telemedicine-backend/`:

```bash
npm run test:cov      # jest --coverage
```

Output is written to `telemedicine-backend/coverage/` (HTML report at
`coverage/lcov-report/index.html`).

### Honest status

- **Current line coverage: ~12.7%.**
- **Target: 90%.** This is explicitly **documented remaining work**, not a
  claim of completion.

The existing tests were deliberately concentrated on the highest-severity
paths — authentication, IDOR/authorization, the appointment state machine, and
pagination — so the low percentage reflects **breadth not yet built out**, not
untested critical security logic. Closing the gap to 90% is tracked as
outstanding work and should prioritize, in rough order:

1. Controller-level guard/role coverage (`RolesGuard`, `@Roles`, self-or-admin
   checks on users/appointments).
2. `TokenService` issue/rotate/revoke and refresh-token rotation.
3. Payments service (Stripe demo-mode fallback, idempotency, ownership,
   webhook signature verification).
4. Notifications producers and the WebSocket handshake auth (`ws-auth.ts`).
5. Additional e2e flows (authenticated booking → status transition →
   prescription → payment) against the seeded database.

---

## 7. Frontend E2E scaffold (Playwright)

Playwright is present as a **scaffold** — the config and a smoke spec exist, but
Playwright is **not yet a dependency** in `telemedicine-frontend/package.json`
(no `test` script there either), so a one-time install is required before the
suite can run.

### 7.1 Files

| File | Role |
|------|------|
| `telemedicine-frontend/playwright.config.js` | Config: `testDir: './e2e'`, 30s timeout, `chromium` project, `baseURL` = `E2E_BASE_URL` or `http://localhost:5173` |
| `telemedicine-frontend/e2e/smoke.spec.js` | Smoke tests for landing, login/role-routing, and public doctor browsing |

### 7.2 Prerequisites

The smoke tests drive the **real, running app** end-to-end, so before running:

1. Backend running on `:3000` with the database **seeded** (the tests log in
   with seeded demo credentials).
2. Frontend dev server running on `:5173` (`npm run dev`) — its Vite proxy
   forwards `/api` and `/socket.io` to the backend.

### 7.3 Setup & run

```bash
cd telemedicine-frontend

# One-time: add Playwright and download browser binaries
npm i -D @playwright/test
npx playwright install          # REQUIRED — installs browser binaries

# Run the smoke suite (chromium)
npx playwright test

# Override the base URL if the frontend runs elsewhere
E2E_BASE_URL=http://localhost:4173 npx playwright test
```

### 7.4 What the smoke suite covers

`e2e/smoke.spec.js` (`describe('MediConnect smoke')`) contains 4 tests:

| Test | Flow | Assertion |
|------|------|-----------|
| landing page renders | `GET /` | Text matching `/MediConnect|Your Health/i` is visible |
| patient login → dashboard | `/login`, fill `patient1@test.com` / `patient123`, click Login | URL becomes `/patient/dashboard` |
| admin login → admin dashboard | `/login`, fill `admin@telemedicine.com` / `admin123`, click Login | URL becomes `/admin/dashboard` |
| public doctor browsing | `/doctors` | "Find a Doctor" text is visible (no auth required) |

These validate the critical login flow, **role-based routing**, and that the
public doctor directory is browsable without authentication.

---

## 8. How CI runs tests (`.github/workflows/ci.yml`)

CI triggers on **push** and **pull_request** to `main`, `master`, and
`develop`, running two independent jobs on `ubuntu-latest` with Node 22 and
npm caching.

```mermaid
flowchart LR
    Trigger["push / PR to<br/>main · master · develop"] --> Backend
    Trigger --> Frontend

    subgraph Backend["Job: backend (with Postgres service)"]
        direction TB
        B1["npm ci"] --> B2["prisma generate"]
        B2 --> B3["prisma migrate deploy"]
        B3 --> B4["npm run lint"]
        B4 --> B5["npm run build"]
        B5 --> B6["npm test -- --ci<br/>(17 unit)"]
        B6 --> B7["npm run test:e2e<br/>(5 e2e)"]
    end

    subgraph Frontend["Job: frontend"]
        direction TB
        F1["npm ci"] --> F2["npm run lint"]
        F2 --> F3["npm run build"]
    end
```

### 8.1 Backend job

Runs in `telemedicine-backend/` with a **PostgreSQL 16** service container:

- Service: `postgres:16-alpine`, DB `telemedicine_test`, health-checked with
  `pg_isready` before steps proceed.
- Environment:
  - `DATABASE_URL=postgresql://postgres:postgres@localhost:5432/telemedicine_test?schema=public`
  - `JWT_SECRET=ci-test-secret-at-least-16-characters-long` (satisfies the
    ≥ 16-char env validation)
  - `NODE_ENV=test`
- Steps, in order:
  1. `npm ci`
  2. `npx prisma generate`
  3. `npx prisma migrate deploy` — builds the schema in the service DB
  4. `npm run lint`
  5. `npm run build`
  6. `npm test -- --ci` — the 17 unit tests
  7. `npm run test:e2e` — the 5 e2e tests, hitting the live Postgres service

### 8.2 Frontend job

Runs in `telemedicine-frontend/`:

1. `npm ci`
2. `npm run lint`
3. `npm run build`

> The frontend job **does not run Playwright** — the browser smoke suite is a
> local/manual scaffold (it needs a running backend + seeded DB), so CI limits
> the frontend to lint + build.

---

## 9. Quick reference

| I want to… | Command | From |
|------------|---------|------|
| Run backend unit tests | `npm test` | `telemedicine-backend/` |
| Watch unit tests | `npm run test:watch` | `telemedicine-backend/` |
| Get coverage | `npm run test:cov` | `telemedicine-backend/` |
| Run backend e2e (needs Postgres + `DATABASE_URL`/`JWT_SECRET`) | `npm run test:e2e` | `telemedicine-backend/` |
| Explore the API manually | Import `postman/telemedicine.postman_collection.json`, run **Auth → Login** first | Postman / Newman |
| Run frontend smoke tests | `npm i -D @playwright/test && npx playwright install && npx playwright test` | `telemedicine-frontend/` |

**Test totals today:** 17 backend unit tests (4 files) + 5 backend e2e tests
(1 file), all passing; 4 Playwright smoke tests (scaffold); coverage ~12.7%
(target 90%, remaining work).
