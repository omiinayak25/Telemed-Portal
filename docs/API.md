# MediConnect — API Reference

Complete REST and WebSocket reference for the MediConnect telemedicine backend (NestJS 11 + Prisma 6 + PostgreSQL).

- **Base URL:** `/api/v1`
  - Global prefix `api` is set in [`src/app.setup.ts`](../telemedicine-backend/src/app.setup.ts) (`app.setGlobalPrefix('api')`).
  - URI versioning with `defaultVersion: '1'` (`app.enableVersioning({ type: VersioningType.URI, defaultVersion: '1' })`), so every route is served under `/api/v1/...`.
- **Interactive docs (Swagger UI):** `GET /api/docs` — configured in [`src/main.ts`](../telemedicine-backend/src/main.ts) via `SwaggerModule.setup('api/docs', ...)`, `persistAuthorization: true`. Note the Swagger UI path is **not** versioned; it lives at `/api/docs`, not `/api/v1/docs`.
- **Default port:** `3000` (`PORT` env, defaults to `3000` in `main.ts`). The Vite dev server proxies `/api` and `/socket.io` to `:3000`.

> Authentication scheme: **Bearer JWT** in the `Authorization: Bearer <accessToken>` header. The access token is short-lived (15 minutes); use the refresh flow to obtain a new pair.

---

## Table of contents

1. [Response envelope](#1-response-envelope)
2. [Error envelope](#2-error-envelope)
3. [Error codes](#3-error-codes)
4. [Pagination, sorting & search](#4-pagination-sorting--search)
5. [Authentication & authorization model](#5-authentication--authorization-model)
6. [Rate limiting](#6-rate-limiting)
7. [Cross-cutting request/response behaviour](#7-cross-cutting-requestresponse-behaviour)
8. [REST endpoints](#8-rest-endpoints)
   - [Auth](#81-auth)
   - [Users](#82-users)
   - [Doctors](#83-doctors)
   - [Appointments](#84-appointments)
   - [Prescriptions](#85-prescriptions)
   - [Payments](#86-payments)
   - [Notifications](#87-notifications)
   - [Admin](#88-admin)
   - [Health](#89-health)
9. [Appointment status state machine](#9-appointment-status-state-machine)
10. [WebSocket API](#10-websocket-api)

---

## 1. Response envelope

Every successful JSON response is wrapped by the global `TransformInterceptor` ([`src/common/interceptors/transform.interceptor.ts`](../telemedicine-backend/src/common/interceptors/transform.interceptor.ts)).

```jsonc
{
  "success": true,
  "data": { /* endpoint payload, or an array for list endpoints */ },
  "meta": { /* present only for paginated lists */ },
  "timestamp": "2026-07-01T12:34:56.789Z",
  "path": "/api/v1/doctors",
  "requestId": "3f0c1b2a-..."   // may be omitted if no request id was assigned
}
```

| Field       | Type                | Notes                                                                                     |
| ----------- | ------------------- | ----------------------------------------------------------------------------------------- |
| `success`   | `true`              | Always `true` for 2xx responses.                                                          |
| `data`      | object \| array \| `null` | The endpoint's return value. `null` when the handler returns nothing.               |
| `meta`      | object (optional)   | Only present for paginated collections; see below.                                        |
| `timestamp` | ISO-8601 string     | Server response time.                                                                     |
| `path`      | string              | `req.originalUrl` of the request.                                                         |
| `requestId` | string (optional)   | Correlation id; also echoed on the `x-request-id` response header.                        |

### Paginated list shape

For paginated results, services return a `PaginatedResult` marker (`{ items, total, page, limit, totalPages }` from [`src/common/dto/paginated-result.ts`](../telemedicine-backend/src/common/dto/paginated-result.ts)). The interceptor lifts `items` onto `data` and moves the counters into `meta.pagination`, so `data` is always a plain array:

```jsonc
{
  "success": true,
  "data": [ /* array of items */ ],
  "meta": {
    "pagination": {
      "total": 137,
      "page": 1,
      "limit": 20,
      "totalPages": 7
    }
  },
  "timestamp": "2026-07-01T12:34:56.789Z",
  "path": "/api/v1/admin/users?page=1&limit=20",
  "requestId": "3f0c1b2a-..."
}
```

> **Streaming exception:** `GET /api/v1/prescriptions/:id/pdf` writes the response with `@Res()` and returns raw `application/pdf` bytes. It bypasses the envelope entirely (Nest does not serialize `@Res()` responses).

---

## 2. Error envelope

Every thrown error is normalized by the global `AllExceptionsFilter` ([`src/common/filters/all-exceptions.filter.ts`](../telemedicine-backend/src/common/filters/all-exceptions.filter.ts)). Internal details and stack traces are never leaked to clients.

```jsonc
{
  "success": false,
  "statusCode": 400,
  "errorCode": "VALIDATION_ERROR",
  "message": "Validation failed",
  "errors": [ "email must be an email", "password must be longer than or equal to 8 characters" ],
  "timestamp": "2026-07-01T12:34:56.789Z",
  "path": "/api/v1/auth/register",
  "requestId": "3f0c1b2a-..."
}
```

| Field        | Type              | Notes                                                                                                  |
| ------------ | ----------------- | ------------------------------------------------------------------------------------------------------ |
| `success`    | `false`           | Always `false` for error responses.                                                                    |
| `statusCode` | number            | HTTP status.                                                                                           |
| `errorCode`  | string            | Stable machine-readable code — **switch on this, not on `message`**. See [Error codes](#3-error-codes). |
| `message`    | string            | Human-readable summary. For validation failures this is `"Validation failed"`.                         |
| `errors`     | array (optional)  | Present for `class-validator` failures — the list of field-level error strings.                        |
| `timestamp`  | ISO-8601 string   | Server time when the error was produced.                                                               |
| `path`       | string            | `req.originalUrl`.                                                                                      |
| `requestId`  | string (optional) | Correlation id (also on the `x-request-id` header).                                                    |

**Status → default error code mapping** (when a handler does not set an explicit `errorCode`), from `AllExceptionsFilter.defaultCode`:

| HTTP status | Default `errorCode`  |
| ----------- | -------------------- |
| 400         | `BAD_REQUEST`        |
| 401         | `UNAUTHENTICATED`    |
| 403         | `FORBIDDEN`          |
| 404         | `NOT_FOUND`          |
| 409         | `CONFLICT`           |
| 429         | `RATE_LIMITED`       |
| 500 / other | `INTERNAL_ERROR`     |

Unknown/unexpected (non-`HttpException`) errors always return `500` with `errorCode: INTERNAL_ERROR` and `message: "An unexpected error occurred"`.

---

## 3. Error codes

Canonical list from [`src/common/errors/error-codes.ts`](../telemedicine-backend/src/common/errors/error-codes.ts). Domain services set the specific codes; the filter fills in defaults for generic HTTP errors.

| Category | `errorCode` | Meaning |
| -------- | ----------- | ------- |
| Generic | `INTERNAL_ERROR` | Unexpected server error. |
| Generic | `VALIDATION_ERROR` | Request body/query failed `class-validator` checks (see `errors[]`). |
| Generic | `NOT_FOUND` | Resource does not exist. |
| Generic | `BAD_REQUEST` | Malformed / invalid request. |
| Generic | `CONFLICT` | State conflict (e.g. duplicate). |
| Generic | `RATE_LIMITED` | Throttler limit exceeded (HTTP 429). |
| Auth / access | `UNAUTHENTICATED` | Missing/invalid/expired credentials (HTTP 401). |
| Auth / access | `INVALID_CREDENTIALS` | Wrong email/password at login. |
| Auth / access | `ACCOUNT_DEACTIVATED` | User account has been deactivated. |
| Auth / access | `TOKEN_EXPIRED` | JWT / token has expired. |
| Auth / access | `TOKEN_INVALID` | JWT / token is invalid or tampered. |
| Auth / access | `FORBIDDEN` | Authenticated but not authorized (wrong role / not the owner). |
| Auth / access | `EMAIL_TAKEN` | Registration email already exists. |
| Domain | `DOCTOR_NOT_APPROVED` | Booking/action against a doctor not yet approved by an admin. |
| Domain | `SLOT_UNAVAILABLE` | Requested appointment slot is taken/unavailable. |
| Domain | `INVALID_STATUS_TRANSITION` | Appointment status change not permitted for the actor/current state. |
| Domain | `PRESCRIPTION_EXISTS` | A prescription already exists for the appointment. |
| Domain | `PAYMENT_ALREADY_COMPLETED` | Attempt to re-pay/modify a completed payment. |
| Domain | `PAYMENT_NOT_FOUND` | Payment record not found. |

---

## 4. Pagination, sorting & search

All list endpoints accept the shared query DTO `PaginationQueryDto` ([`src/common/dto/pagination-query.dto.ts`](../telemedicine-backend/src/common/dto/pagination-query.dto.ts)), applied via the global `ValidationPipe` (`transform: true`).

| Query param | Type | Default | Constraints | Description |
| ----------- | ---- | ------- | ----------- | ----------- |
| `page`      | integer | `1`  | `>= 1` | 1-based page number. |
| `limit`     | integer | `20` | `1 .. 100` (`MAX_PAGE_SIZE = 100`) | Page size. |
| `search`    | string  | —    | optional | Free-text search term (interpreted per resource). |
| `sortBy`    | string  | —    | optional | Field name to sort by (interpreted per resource). |
| `sortOrder` | string  | `desc` | one of `asc`, `desc` | Sort direction. |

Defaults come from `src/common/constants/app.constants.ts` (`DEFAULT_PAGE = 1`, `DEFAULT_PAGE_SIZE = 20`, `MAX_PAGE_SIZE = 100`). Invalid values (e.g. `limit=999`, `sortOrder=up`) produce a `400` with `errorCode: VALIDATION_ERROR`. The pagination counters are returned in `meta.pagination` (see [Response envelope](#paginated-list-shape)).

Some list endpoints add resource-specific filters on top of these params:

- `GET /doctors` — `specialization` (optional string).
- `GET /admin/users` — `role` (optional; enum `PATIENT` / `DOCTOR` / `ADMIN`).

---

## 5. Authentication & authorization model

- **Access token:** JWT, TTL 15 minutes (`ACCESS_TOKEN_TTL = '15m'`). Sent as `Authorization: Bearer <token>`.
- **Refresh token:** opaque, rotating, SHA-256 hashed in the `refresh_tokens` table, 7-day lifetime (`REFRESH_TOKEN_TTL_DAYS = 7`). Exchanged at `POST /auth/refresh`; revoked at `POST /auth/logout`.
- **Passwords:** bcrypt, 12 rounds (`BCRYPT_SALT_ROUNDS = 12`).
- **`req.user`:** the `JwtStrategy` strips the password before attaching the `AuthenticatedUser` to the request.
- **Roles:** `PATIENT`, `DOCTOR`, `ADMIN`. Enforced by `RolesGuard` + the `@Roles()` decorator.
- **Ownership (IDOR protection):** several read endpoints verify the caller is the owner (or an admin) inside the service — e.g. `GET /appointments/:id`, `GET /users/:id`, prescription fetch/PDF, and payment confirm.

The **Auth/role** column in the endpoint tables uses:

| Label | Meaning |
| ----- | ------- |
| Public | No authentication required. |
| JWT | Any authenticated user (valid access token). |
| JWT + `ROLE` | Authenticated **and** holding the named role. |
| JWT (owner/admin) | Authenticated; service enforces caller is the resource owner or an admin. |

---

## 6. Rate limiting

Global rate limiting via `@nestjs/throttler` (`ThrottlerGuard` registered as an `APP_GUARD` in `src/app.module.ts`).

| Scope | Window | Limit | Source |
| ----- | ------ | ----- | ------ |
| Global (all routes) | 60 s (`RATE_LIMIT_TTL_MS`) | 120 requests (`RATE_LIMIT_MAX`) | `ThrottlerModule.forRoot` |
| Auth routes (`/auth/*`) | 60 s | 10 requests (`AUTH_RATE_LIMIT_MAX`) | `@Throttle(...)` on `AuthController` |
| Stripe webhook (`/payments/webhook`) | — | Exempt (`@SkipThrottle()`) | `PaymentsWebhookController` |

Exceeding a limit returns HTTP `429` with `errorCode: RATE_LIMITED`.

---

## 7. Cross-cutting request/response behaviour

Configured in [`src/app.setup.ts`](../telemedicine-backend/src/app.setup.ts):

- **Security headers:** `helmet()`.
- **Compression:** `compression()`.
- **CORS:** allowlist from `CORS_ORIGINS` (defaults to `http://localhost:5173,http://localhost:5174`), `credentials: true`, methods `GET, POST, PATCH, PUT, DELETE, OPTIONS`.
- **Validation:** global `ValidationPipe` with `whitelist: true`, `forbidNonWhitelisted: true`, `transform: true`. Unknown body/query properties are rejected with `400`.
- **Request id / correlation id:** `RequestContextMiddleware` assigns/echoes `x-request-id` and `x-correlation-id` headers; the id flows into the envelope `requestId`.
- **Logging:** `StructuredLogger` (JSON) + `LoggingInterceptor`.
- **Graceful shutdown:** `app.enableShutdownHooks()`.
- **Env validation:** fail-fast at boot (`src/config/env.validation.ts`; `JWT_SECRET` must be ≥ 16 chars, no fallback secret).

---

## 8. REST endpoints

> Paths below are relative to the base `/api/v1`. Example: `POST /auth/login` = `POST /api/v1/auth/login`.

### 8.1 Auth

Controller: [`src/auth/auth.controller.ts`](../telemedicine-backend/src/auth/auth.controller.ts). All routes carry the stricter auth rate limit (10 / 60 s).

| Method | Path | Auth/role | Body | Notes |
| ------ | ---- | --------- | ---- | ----- |
| POST | `/auth/register` | Public | `RegisterDto` | Registers a new PATIENT or DOCTOR. Triggers an email verification token. |
| POST | `/auth/login` | Public | `LoginDto` | Returns access + refresh token pair; `INVALID_CREDENTIALS` on mismatch. |
| POST | `/auth/refresh` | Public | `RefreshTokenDto` | Rotates the refresh token, returns a new pair. |
| POST | `/auth/logout` | Public | `RefreshTokenDto` | Revokes the supplied refresh token. |
| POST | `/auth/verify-email` | Public | `VerifyEmailDto` | Verifies email using the emailed token. |
| POST | `/auth/request-password-reset` | Public | `RequestPasswordResetDto` | Sends a password-reset email (no user enumeration). |
| POST | `/auth/reset-password` | Public | `ResetPasswordDto` | Sets a new password using the reset token. |
| GET | `/auth/profile` | JWT | — | Returns the current user's profile. |

**DTO fields** (from [`register.dto.ts`](../telemedicine-backend/src/auth/dto/register.dto.ts), [`login.dto.ts`](../telemedicine-backend/src/auth/dto/login.dto.ts), [`auth-tokens.dto.ts`](../telemedicine-backend/src/auth/dto/auth-tokens.dto.ts)):

| DTO | Fields |
| --- | ------ |
| `RegisterDto` | `email` (email), `password` (string, min 8), `firstName` (non-empty), `lastName` (non-empty), `phone?` (string), `role` (enum `PATIENT`/`DOCTOR`/`ADMIN`) |
| `LoginDto` | `email` (email), `password` (string, min 6) |
| `RefreshTokenDto` | `refreshToken` (non-empty string) |
| `VerifyEmailDto` | `token` (non-empty string) |
| `RequestPasswordResetDto` | `email` (email) |
| `ResetPasswordDto` | `token` (non-empty string), `password` (string, min 8) |

### 8.2 Users

Controller: [`src/users/users.controller.ts`](../telemedicine-backend/src/users/users.controller.ts). Controller-level guards: `JwtAuthGuard` + `RolesGuard`.

| Method | Path | Auth/role | Body | Notes |
| ------ | ---- | --------- | ---- | ----- |
| GET | `/users` | JWT + `ADMIN` | — | Paginated + searchable list of all users. Accepts `page`, `limit`, `search`, `sortBy`, `sortOrder`. |
| GET | `/users/me` | JWT | — | Current user's details. |
| GET | `/users/:id` | JWT (owner/admin) | — | Fetch a user by id; `403 FORBIDDEN` unless `id` is the caller or caller is ADMIN. |
| PATCH | `/users/me` | JWT | `UpdateUserDto` | Update own profile. |

**`UpdateUserDto`** ([`update-user.dto.ts`](../telemedicine-backend/src/users/dto/update-user.dto.ts)): all optional — `firstName?`, `lastName?`, `phone?`, `avatar?` (strings).

### 8.3 Doctors

Controller: [`src/doctors/doctors.controller.ts`](../telemedicine-backend/src/doctors/doctors.controller.ts). Guards are applied per-route (the list/detail routes are public).

| Method | Path | Auth/role | Body | Notes |
| ------ | ---- | --------- | ---- | ----- |
| GET | `/doctors` | Public | — | Paginated list of **approved** doctors. Extra optional query: `specialization`. Also accepts `page`, `limit`, `search`, `sortBy`, `sortOrder`. |
| GET | `/doctors/specializations` | Public | — | List of available specializations. |
| GET | `/doctors/:id` | Public | — | Get a doctor by **doctor profile** id. |
| POST | `/doctors/profile` | JWT + `DOCTOR` | `CreateDoctorProfileDto` | Create or update the calling doctor's profile. |
| POST | `/doctors/availability` | JWT + `DOCTOR` | `SetAvailabilityDto` | Add an availability slot. |
| GET | `/doctors/my/availability` | JWT + `DOCTOR` | — | The calling doctor's availability slots. |

**DTO fields:**

| DTO | Fields |
| --- | ------ |
| `CreateDoctorProfileDto` ([file](../telemedicine-backend/src/doctors/dto/create-doctor-profile.dto.ts)) | `specialization` (non-empty), `experience` (number ≥ 0), `qualification` (non-empty), `bio?` (string), `fee` (number ≥ 0) |
| `SetAvailabilityDto` ([file](../telemedicine-backend/src/doctors/dto/set-availability.dto.ts)) | `day` (non-empty string, e.g. `MONDAY`), `startTime` (e.g. `09:00`), `endTime` (e.g. `17:00`) |

> **Path note:** `/doctors/specializations` and `/doctors/my/availability` are declared so they resolve ahead of the `:id` param route.

### 8.4 Appointments

Controller: [`src/appointments/appointments.controller.ts`](../telemedicine-backend/src/appointments/appointments.controller.ts). Controller-level guard: `JwtAuthGuard` (all routes require JWT).

| Method | Path | Auth/role | Body | Notes |
| ------ | ---- | --------- | ---- | ----- |
| POST | `/appointments` | JWT + `PATIENT` | `CreateAppointmentDto` | Book an appointment. May return `DOCTOR_NOT_APPROVED` or `SLOT_UNAVAILABLE`. |
| GET | `/appointments/my/patient` | JWT + `PATIENT` | — | Paginated list of the patient's appointments. |
| GET | `/appointments/my/doctor` | JWT + `DOCTOR` | — | Paginated list of the doctor's appointments. |
| GET | `/appointments/:id` | JWT (participant/admin) | — | Appointment details; only the appointment's patient, doctor, or an admin may read it. |
| PATCH | `/appointments/:id/status` | JWT | `UpdateAppointmentStatusDto` | Transition status; validated against the state machine + role. Invalid moves return `INVALID_STATUS_TRANSITION`. |

**DTO fields:**

| DTO | Fields |
| --- | ------ |
| `CreateAppointmentDto` ([file](../telemedicine-backend/src/appointments/dto/create-appointment.dto.ts)) | `doctorId` (non-empty string), `date` (ISO date string, e.g. `2026-04-10`), `time` (non-empty string, e.g. `10:00`), `notes?` (string) |
| `UpdateAppointmentStatusDto` ([file](../telemedicine-backend/src/appointments/dto/update-appointment-status.dto.ts)) | `status` (enum `AppointmentStatus`: `PENDING`, `CONFIRMED`, `IN_PROGRESS`, `COMPLETED`, `CANCELLED`) |

See [Appointment status state machine](#9-appointment-status-state-machine) for the allowed transitions and which role may perform them.

### 8.5 Prescriptions

Controller: [`src/prescriptions/prescriptions.controller.ts`](../telemedicine-backend/src/prescriptions/prescriptions.controller.ts). Controller-level guard: `JwtAuthGuard`.

| Method | Path | Auth/role | Body | Notes |
| ------ | ---- | --------- | ---- | ----- |
| POST | `/prescriptions` | JWT + `DOCTOR` | `CreatePrescriptionDto` | Create a prescription for an appointment. `PRESCRIPTION_EXISTS` if one already exists. |
| GET | `/prescriptions/appointment/:appointmentId` | JWT (authorized party) | — | Prescription for an appointment; access limited to the appointment's participants/admin. |
| GET | `/prescriptions/my` | JWT + `PATIENT` | — | All of the calling patient's prescriptions. |
| GET | `/prescriptions/:id/pdf` | JWT (authorized party) | — | Streams the prescription as `application/pdf` (`Content-Disposition: attachment`). **Bypasses the JSON envelope.** |

**`CreatePrescriptionDto`** ([file](../telemedicine-backend/src/prescriptions/dto/create-prescription.dto.ts)):

| Field | Type | Notes |
| ----- | ---- | ----- |
| `appointmentId` | string, non-empty | Target appointment. |
| `diagnosis` | string, non-empty | Diagnosis text. |
| `medicines` | array | Each item: `{ name, dosage, duration, instructions }`. |
| `notes?` | string | Optional follow-up notes. |

### 8.6 Payments

Controllers: [`src/payments/payments.controller.ts`](../telemedicine-backend/src/payments/payments.controller.ts) (`JwtAuthGuard` at controller level) and [`src/payments/payments-webhook.controller.ts`](../telemedicine-backend/src/payments/payments-webhook.controller.ts).

| Method | Path | Auth/role | Body | Notes |
| ------ | ---- | --------- | ---- | ----- |
| POST | `/payments/create-intent` | JWT | `CreatePaymentDto` | Create a Stripe PaymentIntent (idempotent via `idempotencyKey`). Demo-mode fallback when Stripe is not configured. |
| POST | `/payments/confirm/:transactionId` | JWT (owner) | — | Confirm a payment; server verifies the PaymentIntent status with Stripe. `PAYMENT_ALREADY_COMPLETED` if already paid. |
| POST | `/payments/:id/refund` | JWT + `ADMIN` | — | Refund a completed payment. Writes an audit log + notification. |
| GET | `/payments/my` | JWT | — | The caller's payment history. |
| POST | `/payments/webhook` | **Public** (Stripe-signed) | raw body | Stripe webhook receiver. `@SkipThrottle()`, excluded from Swagger. Verifies the `stripe-signature` header against the raw request body; no JWT. |

**`CreatePaymentDto`** ([file](../telemedicine-backend/src/payments/dto/create-payment.dto.ts)):

| Field | Type | Notes |
| ----- | ---- | ----- |
| `appointmentId` | string, non-empty | Appointment being paid for. |
| `amount` | number ≥ 1 | Payment amount. |
| `idempotencyKey?` | string | Client-generated key to safely retry intent creation. |

> The webhook route requires the **raw** request body; the app is bootstrapped with `rawBody: true` in `main.ts` specifically for Stripe signature verification.

### 8.7 Notifications

Controller: [`src/notifications/notifications.controller.ts`](../telemedicine-backend/src/notifications/notifications.controller.ts). Controller-level guard: `JwtAuthGuard`.

| Method | Path | Auth/role | Body | Notes |
| ------ | ---- | --------- | ---- | ----- |
| GET | `/notifications` | JWT | — | The caller's notifications. |
| GET | `/notifications/unread-count` | JWT | — | Count of unread notifications. |
| PATCH | `/notifications/:id/read` | JWT | — | Mark one notification as read (scoped to the caller). |
| PATCH | `/notifications/read-all` | JWT | — | Mark all of the caller's notifications as read. |

Notifications are produced on: appointment booked, appointment status change, prescription created, payment completed/refunded, and doctor approved/rejected. They are persisted and pushed in real time over the `/notifications` WebSocket namespace.

### 8.8 Admin

Controller: [`src/admin/admin.controller.ts`](../telemedicine-backend/src/admin/admin.controller.ts). Controller-level guards + role: `JwtAuthGuard` + `RolesGuard` + `@Roles(ADMIN)` — **every route requires ADMIN.**

| Method | Path | Auth/role | Body | Notes |
| ------ | ---- | --------- | ---- | ----- |
| GET | `/admin/dashboard` | JWT + `ADMIN` | — | Aggregate dashboard statistics. |
| GET | `/admin/doctors/pending` | JWT + `ADMIN` | — | Doctors awaiting approval. |
| PATCH | `/admin/doctors/:id/approve` | JWT + `ADMIN` | — | Approve a doctor. Fires a notification + audit log. |
| DELETE | `/admin/doctors/:id/reject` | JWT + `ADMIN` | — | Reject a doctor (soft delete). Fires a notification + audit log. |
| GET | `/admin/users` | JWT + `ADMIN` | — | Paginated, searchable users. Extra optional query: `role` (enum). Also `page`, `limit`, `search`, `sortBy`, `sortOrder`. |
| PATCH | `/admin/users/:id/toggle-status` | JWT + `ADMIN` | — | Activate / deactivate a user. |
| GET | `/admin/payments` | JWT + `ADMIN` | — | Paginated list of all payments. |

### 8.9 Health

Controller: [`src/health/health.controller.ts`](../telemedicine-backend/src/health/health.controller.ts). Both routes are public (no auth) and used by orchestrators / load balancers.

| Method | Path | Auth/role | Body | Notes |
| ------ | ---- | --------- | ---- | ----- |
| GET | `/health` | Public | — | Liveness probe. Returns `{ status: "ok", uptimeSeconds }`. |
| GET | `/health/ready` | Public | — | Readiness probe. Runs `SELECT 1`; returns `{ status: "ready", checks: { database: "up" } }`, or `503` with `errorCode: DB_UNAVAILABLE` if the DB is unreachable. |

> Both health responses are still wrapped by the success envelope, so the payload above appears under `data`.

---

## 9. Appointment status state machine

Transitions are enforced in [`src/appointments/appointment-status.ts`](../telemedicine-backend/src/appointments/appointment-status.ts). `COMPLETED` and `CANCELLED` are terminal. Each transition lists the roles allowed to make it; a disallowed move returns `INVALID_STATUS_TRANSITION`.

| From | To | Allowed roles |
| ---- | -- | ------------- |
| `PENDING` | `CONFIRMED` | DOCTOR, ADMIN |
| `PENDING` | `CANCELLED` | DOCTOR, PATIENT, ADMIN |
| `CONFIRMED` | `IN_PROGRESS` | DOCTOR, ADMIN |
| `CONFIRMED` | `COMPLETED` | DOCTOR, ADMIN |
| `CONFIRMED` | `CANCELLED` | DOCTOR, PATIENT, ADMIN |
| `IN_PROGRESS` | `COMPLETED` | DOCTOR, ADMIN |
| `COMPLETED` | — (terminal) | — |
| `CANCELLED` | — (terminal) | — |

A patient can cancel a `PENDING` or `CONFIRMED` appointment but cannot confirm, start, or complete one.

```mermaid
stateDiagram-v2
    [*] --> PENDING
    PENDING --> CONFIRMED: DOCTOR / ADMIN
    PENDING --> CANCELLED: DOCTOR / PATIENT / ADMIN
    CONFIRMED --> IN_PROGRESS: DOCTOR / ADMIN
    CONFIRMED --> COMPLETED: DOCTOR / ADMIN
    CONFIRMED --> CANCELLED: DOCTOR / PATIENT / ADMIN
    IN_PROGRESS --> COMPLETED: DOCTOR / ADMIN
    COMPLETED --> [*]
    CANCELLED --> [*]
```

---

## 10. WebSocket API

Two Socket.IO namespaces are served from the same origin/port as the REST API. Both authenticate the connection during the handshake using the **same JWT** as the REST API, via [`src/common/ws/ws-auth.ts`](../telemedicine-backend/src/common/ws/ws-auth.ts). The token is read from `handshake.auth.token` (preferred) or `handshake.query.token`; a leading `Bearer ` prefix is stripped. If the token is missing or invalid, the socket is immediately disconnected. **The user identity is derived server-side from the JWT — clients cannot supply their own `userId`.**

### Handshake example

```js
import { io } from 'socket.io-client';

const socket = io('/chat', {              // or '/notifications'
  auth: { token: accessToken },           // JWT access token
});
```

```mermaid
sequenceDiagram
    participant C as Client
    participant WS as Gateway (/chat or /notifications)
    C->>WS: connect (handshake.auth.token = JWT)
    WS->>WS: verify JWT (JWT_SECRET)
    alt valid
        WS-->>C: connected (join user room / register online)
    else invalid or missing
        WS-->>C: disconnect
    end
```

### `/chat` namespace

Gateway: [`src/chat/chat.gateway.ts`](../telemedicine-backend/src/chat/chat.gateway.ts). Tracks online users (`userId → socketId`).

**Client → server events**

| Event | Payload | Behaviour |
| ----- | ------- | --------- |
| `sendMessage` | `{ receiverId: string, appointmentId?: string, message: string }` | Persists a `chatMessage` with `senderId` = authenticated user. Emits `newMessage` to the receiver if online, and `messageSent` back to the sender. Empty/whitespace messages are ignored. |
| `getMessages` | `{ otherUserId: string, appointmentId?: string }` | Returns the conversation (scoped to the authenticated user) ordered by `createdAt asc`, and marks messages from `otherUserId` as read. |
| `joinRoom` | `{ appointmentId: string }` | Joins the socket to the room named by `appointmentId`. |

**Server → client events**

| Event | Payload | When |
| ----- | ------- | ---- |
| `userOnline` | `{ userId }` | Broadcast when a user connects. |
| `userOffline` | `{ userId }` | Broadcast when a user disconnects. |
| `newMessage` | `chatMessage` | Sent to the receiver's socket when a new message arrives. |
| `messageSent` | `chatMessage` | Acknowledgement sent to the sender. |

### `/notifications` namespace

Gateway: [`src/notifications/notifications.gateway.ts`](../telemedicine-backend/src/notifications/notifications.gateway.ts). On connect, each authenticated socket joins a private room `user:<id>`.

**Server → client events**

| Event | Payload | When |
| ----- | ------- | ---- |
| `notification` | `Notification` record | Emitted into the `user:<id>` room by `NotificationsService` (appointment booked, status change, prescription created, payment completed/refunded, doctor approved/rejected). |

This namespace does not define client → server message handlers; it is push-only. Use the REST notifications endpoints ([8.7](#87-notifications)) to list, count, and mark notifications as read.

---

## Appendix — demo credentials (seed)

From `prisma/seed.ts` (idempotent; resets these credentials with bcrypt 12 and marks users email-verified):

| Role | Email | Password |
| ---- | ----- | -------- |
| Admin | `admin@telemedicine.com` | `admin123` |
| Doctor | `dr.smith@telemedicine.com` | `doctor123` |
| Patient | `patient1@test.com` | `patient123` |

> For the full, always-current schema of every request/response DTO, use the live Swagger UI at **`/api/docs`**.
