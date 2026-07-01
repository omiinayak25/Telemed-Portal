# MediConnect — Security Guide

This document describes the security posture of the MediConnect telemedicine platform and the specific hardening implemented across the NestJS backend (`telemedicine-backend`). Every control below is grounded in the actual source; file references are provided so claims can be independently verified.

- Backend stack: NestJS 11 + Prisma 6 + PostgreSQL
- API surface: global prefix `/api` + URI versioning → base path `/api/v1`
- Cross-cutting configuration is centralized in [`src/app.setup.ts`](../telemedicine-backend/src/app.setup.ts) and shared verbatim by the production bootstrap ([`src/main.ts`](../telemedicine-backend/src/main.ts)) and the e2e test suite, so tests exercise identical security behaviour.

> **Scope note.** This is a modernized reference implementation. It is *not* certified for production processing of Protected Health Information (PHI). See [PHI / HIPAA-Relevant Handling](#phi--hipaa-relevant-handling) and [Remaining Recommendations](#remaining-recommendations) before any real-world clinical deployment.

---

## 1. Security Posture at a Glance

| Domain | Control | Source |
|---|---|---|
| Authentication | Short-lived JWT access + rotating opaque refresh tokens | [`src/auth/token.service.ts`](../telemedicine-backend/src/auth/token.service.ts) |
| Password storage | bcrypt, 12 salt rounds | [`src/common/constants/app.constants.ts`](../telemedicine-backend/src/common/constants/app.constants.ts) |
| Secret management | Fail-fast env validation, no fallback secret | [`src/config/env.validation.ts`](../telemedicine-backend/src/config/env.validation.ts) |
| Authorization | `JwtAuthGuard` + `RolesGuard` + `@Roles()` | [`src/auth/guards/`](../telemedicine-backend/src/auth/guards) |
| Object-level access (IDOR) | Ownership/participant checks in services | prescriptions / appointments / users |
| Business-logic integrity | Appointment status state machine | [`src/appointments/appointment-status.ts`](../telemedicine-backend/src/appointments/appointment-status.ts) |
| Realtime | JWT-authenticated Socket.IO handshakes | [`src/common/ws/ws-auth.ts`](../telemedicine-backend/src/common/ws/ws-auth.ts) |
| Payments | Ownership + server-side verification + webhook signature + idempotency | [`src/payments/`](../telemedicine-backend/src/payments) |
| Transport / headers | `helmet`, compression | [`src/app.setup.ts`](../telemedicine-backend/src/app.setup.ts) |
| CORS | Explicit allowlist via `CORS_ORIGINS` | [`src/app.setup.ts`](../telemedicine-backend/src/app.setup.ts) |
| Rate limiting | `@nestjs/throttler` (global + stricter auth) | [`src/app.module.ts`](../telemedicine-backend/src/app.module.ts) |
| Input validation | Global `ValidationPipe` (whitelist + forbid + transform) | [`src/app.setup.ts`](../telemedicine-backend/src/app.setup.ts) |
| Error handling | Consistent envelope, no internal leakage | [`src/common/filters/all-exceptions.filter.ts`](../telemedicine-backend/src/common/filters/all-exceptions.filter.ts) |
| Auditing | Append-only audit trail | [`src/common/audit/audit.service.ts`](../telemedicine-backend/src/common/audit/audit.service.ts) |
| Data lifecycle | Soft delete (`deletedAt`) on sensitive entities | [`prisma/schema.prisma`](../telemedicine-backend/prisma/schema.prisma) |
| Account recovery | Password reset + email verification with anti-enumeration | [`src/auth/auth.service.ts`](../telemedicine-backend/src/auth/auth.service.ts) |

---

## 2. Authentication

### 2.1 Token model

Authentication uses a **split-token model**: a short-lived JWT access token plus a long-lived, opaque, rotating refresh token. This limits the blast radius of a leaked access token while still allowing long-lived sessions.

| Token | Type | Lifetime | Storage | Source |
|---|---|---|---|---|
| Access token | Signed JWT (`{ sub, email, role }`) | `15m` (`ACCESS_TOKEN_TTL`) | Client only; never persisted server-side | `token.service.ts` |
| Refresh token | Opaque random `randomBytes(48)` hex | `7` days (`REFRESH_TOKEN_TTL_DAYS`) | **SHA-256 hash** only, in `refresh_tokens` | `token.service.ts` |

Key hardening in [`token.service.ts`](../telemedicine-backend/src/auth/token.service.ts):

- Refresh tokens are **never stored in plaintext**. Only `createHash('sha256').update(token).digest('hex')` is persisted (`tokenHash`, `@unique` in schema). A database leak does not expose usable refresh tokens.
- **Rotation on use** — `rotate()` looks up the presented token by hash, and rejects it if it is missing, `revokedAt`, expired, or the owning user is missing / inactive / soft-deleted. On success the used token is revoked (`revokedAt`) and a fresh pair is issued. This provides one-time-use semantics for refresh tokens.
- **Bulk revocation** — `revokeAllForUser()` invalidates every active session for a user; it is called after a password reset (see [§9](#9-account-recovery--anti-enumeration)).
- Access tokens are signed with `JWT_SECRET`, which is guaranteed present and ≥16 chars by fail-fast env validation (see [§4](#4-secret-management--fail-fast-configuration)).

```mermaid
sequenceDiagram
    participant C as Client
    participant API as Auth API
    participant DB as refresh_tokens (hashed)

    C->>API: POST /auth/login (email, password)
    API->>API: bcrypt.compare (constant-time)
    API->>DB: store SHA-256(refresh)
    API-->>C: accessToken (15m) + refreshToken (opaque, 7d)

    Note over C,API: access token expires
    C->>API: POST /auth/refresh (refreshToken)
    API->>DB: lookup by SHA-256(refresh)
    API->>DB: revoke old token (rotate)
    API->>DB: store new SHA-256(refresh)
    API-->>C: new accessToken + new refreshToken

    C->>API: POST /auth/logout (refreshToken)
    API->>DB: revoke token
```

### 2.2 Password storage

Passwords are hashed with **bcrypt at 12 salt rounds** (`BCRYPT_SALT_ROUNDS = 12`), applied on registration and on password reset in [`auth.service.ts`](../telemedicine-backend/src/auth/auth.service.ts). Password hashes are never returned to clients — see [§5.4](#54-no-password-leakage-authenticateduser).

### 2.3 Endpoints

Defined in [`auth.controller.ts`](../telemedicine-backend/src/auth/auth.controller.ts) (base `/api/v1/auth`):

| Method | Path | Auth | Purpose |
|---|---|---|---|
| POST | `/auth/register` | Public | Register user, issue token pair, send verification email |
| POST | `/auth/login` | Public | Credential login |
| POST | `/auth/refresh` | Public (token in body) | Rotate refresh token |
| POST | `/auth/logout` | Public (token in body) | Revoke a refresh token |
| POST | `/auth/verify-email` | Public (token in body) | Confirm email ownership |
| POST | `/auth/request-password-reset` | Public | Request reset link (anti-enumeration) |
| POST | `/auth/reset-password` | Public (token in body) | Set new password, revoke all sessions |
| GET | `/auth/profile` | `JwtAuthGuard` | Current user profile |

The whole controller carries a stricter rate limit than the global default (see [§8](#8-rate-limiting)).

---

## 3. Authorization

### 3.1 JWT strategy and request identity

[`jwt.strategy.ts`](../telemedicine-backend/src/auth/strategies/jwt.strategy.ts) validates the bearer token and then **re-loads the user from the database** (`findFirst` with `deletedAt: null`), rejecting tokens whose user is missing, soft-deleted, or `isActive === false`. This means deactivating or deleting a user invalidates their access tokens on the next request even before expiry. `secretOrKey` comes from `configService.getOrThrow('JWT_SECRET')`.

### 3.2 Role-based access control

Roles are `PATIENT`, `DOCTOR`, `ADMIN`. Enforcement uses two guards:

- `JwtAuthGuard` ([`guards/jwt-auth.guard.ts`](../telemedicine-backend/src/auth/guards/jwt-auth.guard.ts)) — authentication.
- `RolesGuard` ([`guards/roles.guard.ts`](../telemedicine-backend/src/auth/guards/roles.guard.ts)) — reads `@Roles()` metadata via the `Reflector`; when roles are declared it returns `!!user && requiredRoles.includes(user.role)`. When no roles are declared it passes through (authorization is then enforced at the object level, see [§5](#5-idor--object-level-authorization)).

Representative role gates:

| Endpoint | Guard/decorator |
|---|---|
| `GET /users` (list all) | `@Roles(Role.ADMIN)` |
| `POST /appointments` (book) | `@Roles(Role.PATIENT)` |
| `POST /prescriptions` (create) | `@Roles(Role.DOCTOR)` |
| `GET /prescriptions/my` | `@Roles(Role.PATIENT)` |
| `POST /payments/:id/refund` | `@Roles(Role.ADMIN)` (double-checked in service) |

> **Known weakness — self-assigned role at registration.** `RegisterDto` ([`dto/register.dto.ts`](../telemedicine-backend/src/auth/dto/register.dto.ts)) accepts a client-supplied `role` with only `@IsEnum(Role)`. Nothing prevents a public caller from registering with `role: ADMIN`. This is a **privilege-escalation risk** and should be constrained (restrict to `PATIENT`/`DOCTOR`, force `PATIENT`, or gate elevated roles behind an admin flow). See [Remaining Recommendations](#remaining-recommendations).

---

## 4. Secret Management & Fail-Fast Configuration

[`config/env.validation.ts`](../telemedicine-backend/src/config/env.validation.ts) defines an `EnvironmentVariables` contract validated once at boot via `class-validator`. `ConfigModule.forRoot({ isGlobal: true, validate: validateEnv })` wires it in ([`app.module.ts`](../telemedicine-backend/src/app.module.ts)). If any required variable is missing or malformed the process **throws and refuses to start**, with a clear aggregated message.

- `DATABASE_URL` — required, non-empty.
- `JWT_SECRET` — required, **`@MinLength(16)`**. There is **no fallback/default secret anywhere** in the codebase; a weak or absent secret is a hard boot failure. The comment in `jwt.strategy.ts` explicitly relies on this guarantee.
- Optional integrations (`STRIPE_SECRET_KEY`, `STRIPE_WEBHOOK_SECRET`, `MAIL_*`, `CORS_ORIGINS`, `APP_URL`/`FRONTEND_URL`) are validated for *format only* and are never required, so the app runs in a safe degraded/demo mode when they are absent.

This eliminates the classic "silent insecure default secret" footgun.

---

## 5. IDOR / Object-Level Authorization

Role checks alone do not stop a user from reaching *another user's* records of the same type. MediConnect enforces object-level ownership in the service layer for sensitive resources. Every one of these queries also filters `deletedAt: null`.

### 5.1 Prescriptions

[`prescriptions.service.ts`](../telemedicine-backend/src/prescriptions/prescriptions.service.ts) centralizes access in `assertCanAccess()`:

> Only the appointment's patient, its doctor, or an `ADMIN` may read a prescription.

Applied to:
- `findByAppointment(appointmentId, user)` → `GET /prescriptions/appointment/:appointmentId`
- `findById(id, user)` → used by PDF download
- `generatePdf(id, user)` → `GET /prescriptions/:id/pdf` (calls `findById`, so the ownership check applies to the PDF too — the highly sensitive clinical document cannot be enumerated by ID)

Creation (`create`) additionally verifies `appointment.doctorId === doctorId` before writing, so a doctor cannot prescribe against another doctor's appointment.

### 5.2 Appointments

[`appointments.service.ts`](../telemedicine-backend/src/appointments/appointments.service.ts) uses `assertParticipant()`:

> Access allowed only if the caller is the appointment's `patientId` or `doctorId`, or an `ADMIN`.

Applied to `findOne(id, user)` (`GET /appointments/:id`) and `updateStatus(...)`. List endpoints are inherently scoped: `findPatientAppointments` filters by `patientId`, `findDoctorAppointments` by `doctorId`.

### 5.3 Users

[`users.controller.ts`](../telemedicine-backend/src/users/users.controller.ts): `GET /users/:id` enforces `id !== user.id && user.role !== ADMIN → ForbiddenException`, so a user can only fetch their own record by id (admins can fetch anyone). `GET /users` is `@Roles(ADMIN)`-only. `GET /users/me` and `PATCH /users/me` operate strictly on the authenticated `userId` from the token.

### 5.4 No password leakage (`AuthenticatedUser`)

`JwtStrategy.validate()` selects an explicit, non-sensitive column set; the password hash is never attached to `req.user`. The `AuthenticatedUser` type ([`common/types/authenticated-user.ts`](../telemedicine-backend/src/common/types/authenticated-user.ts)) documents this by deliberately omitting `password`. `AuthService.publicUser()` also strips `password` from any user object returned by REST endpoints.

---

## 6. Business-Logic Integrity — Appointment State Machine

Previously "any party could set any status". This is now governed by an explicit state machine in [`appointment-status.ts`](../telemedicine-backend/src/appointments/appointment-status.ts), the single source of truth for the lifecycle. `canTransition(from, to, role)` allows a transition only if the target state is reachable *and* the caller's role is permitted.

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

Security-relevant consequences:
- A **patient cannot mark an appointment `COMPLETED`** (or `CONFIRMED`, or `IN_PROGRESS`) — only cancel it. This prevents patients from unilaterally forcing billable/clinical states.
- `COMPLETED` and `CANCELLED` are terminal.
- `updateStatus()` in the service first calls `assertParticipant()` (object-level check, [§5.2](#52-appointments)) and then `canTransition(...)`, throwing `INVALID_STATUS_TRANSITION` otherwise. Every change is stamped with `updatedBy: user.id` for auditing.

Booking integrity is further protected by a **partial unique index** on active slots `(doctorId, date, time)` where `status <> 'CANCELLED'`; a race that violates it surfaces as Prisma `P2002` and is mapped to `SLOT_UNAVAILABLE` rather than a 500.

---

## 7. Authenticated Realtime (WebSockets)

Both gateways authenticate the Socket.IO **handshake** using the same JWT as the REST API, via `authenticateSocket()` in [`common/ws/ws-auth.ts`](../telemedicine-backend/src/common/ws/ws-auth.ts). The token is read from `handshake.auth.token` (preferred) or `handshake.query.token`, an optional `Bearer ` prefix is stripped, and it is verified with `JWT_SECRET`. An invalid/absent token returns `null` and the socket is **immediately disconnected** (`client.disconnect(true)`).

- **ChatGateway** (`namespace: /chat`, [`chat/chat.gateway.ts`](../telemedicine-backend/src/chat/chat.gateway.ts)) — the authenticated `user.sub` is stored as `client.data.userId` and is the **only** source of `senderId` when persisting a message. Clients can no longer impersonate another user by supplying an arbitrary id (the prior insecure behaviour). `getMessages` always scopes queries with `OR: [{ senderId: userId }, { receiverId: userId }]`, so a user can only read conversations they are part of.
- **NotificationsGateway** (`namespace: /notifications`, [`notifications/notifications.gateway.ts`](../telemedicine-backend/src/notifications/notifications.gateway.ts)) — each authenticated socket joins a private room `user:<id>`; `emitToUser()` targets that room, so a user only receives their own notifications.

> **Hardening opportunity.** Both gateways set `cors: { origin: true }` on the WS layer (permissive) whereas the REST CORS uses a strict allowlist. Consider aligning the WebSocket CORS origin with `CORS_ORIGINS`.

---

## 8. Rate Limiting

Global throttling is provided by `@nestjs/throttler` registered as an `APP_GUARD` in [`app.module.ts`](../telemedicine-backend/src/app.module.ts).

| Scope | Window | Limit | Source |
|---|---|---|---|
| Global default | `60_000` ms | `120` req (`RATE_LIMIT_MAX`) | `ThrottlerModule.forRoot` |
| Auth controller | `60_000` ms | `10` req (`AUTH_RATE_LIMIT_MAX`) | `@Throttle(...)` on `AuthController` |
| Stripe webhook | — | `@SkipThrottle()` | `payments-webhook.controller.ts` |

The tighter auth limit throttles credential-stuffing / brute-force and password-reset abuse. The webhook is intentionally exempt because Stripe controls its call rate and the endpoint is protected by signature verification instead ([§10.3](#103-webhook-signature-verification)).

---

## 9. Input Validation

A global `ValidationPipe` is applied in [`app.setup.ts`](../telemedicine-backend/src/app.setup.ts) with:

- `whitelist: true` — strips properties not present in the DTO.
- `forbidNonWhitelisted: true` — **rejects** requests that include unknown properties (mass-assignment / parameter-pollution defense).
- `transform: true` + `enableImplicitConversion` — coerces payloads to typed DTO instances.

DTOs use `class-validator` decorators (e.g. `@IsEmail`, `@IsEnum(Role)`, `@MinLength`, `@IsNotEmpty`). Validation failures are surfaced as `VALIDATION_ERROR` with the field-level messages under `errors` ([§11](#11-structured-error-handling-without-leakage)).

> **Note on password policy.** `RegisterDto` enforces `@MinLength(8)` while `LoginDto` enforces `@MinLength(6)`. Registration is the authoritative gate; the login minimum is a lenient input check only. There is no complexity/breach-list check today — see recommendations.

---

## 10. Payments Security

Implemented in [`payments.service.ts`](../telemedicine-backend/src/payments/payments.service.ts), [`payments.controller.ts`](../telemedicine-backend/src/payments/payments.controller.ts) and [`payments-webhook.controller.ts`](../telemedicine-backend/src/payments/payments-webhook.controller.ts). Stripe is used when a genuine `sk_(test|live)_...` key is configured; otherwise a **demo mode** fallback runs (no live charges, no signature to verify).

### 10.1 Ownership checks

- `createPaymentIntent` — loads the appointment and rejects unless `appointment.patientId === userId` (`ForbiddenException`, "pay for your own appointments"), and rejects if a payment is already `COMPLETED` (`PAYMENT_ALREADY_COMPLETED`).
- `confirmPayment` — rejects unless `payment.userId === userId`.
- `refund` — re-checks `actor.role === ADMIN` **in the service** (defense in depth on top of `@Roles(ADMIN)` on the route), and only allows refunding `COMPLETED` payments.

### 10.2 Server-side verification (never trust the client)

On `confirmPayment`, when real Stripe is enabled, the service calls `stripe.paymentIntents.retrieve(transactionId)` and only marks the payment `COMPLETED` if `intent.status === 'succeeded'`. The client cannot self-report success. Every state change writes an `AuditLog` (`PAYMENT_COMPLETED`) and a `Notification`.

### 10.3 Webhook signature verification

`POST /api/v1/payments/webhook` is a **public, unauthenticated** endpoint (Stripe cannot present a JWT) and is `@SkipThrottle()`. Instead of a JWT it is protected by:

- **Raw body** — `NestFactory.create(AppModule, { rawBody: true })` in `main.ts` preserves the exact bytes; the controller reads `req.rawBody` and passes it through unmodified.
- **Signature verification** — `stripe.webhooks.constructEvent(rawBody, signature, STRIPE_WEBHOOK_SECRET)`. A verification failure throws `BAD_REQUEST`; a forged webhook cannot mark payments paid.
- Only `payment_intent.succeeded` / `payment_intent.payment_failed` mutate payment status. This webhook is the **server-authoritative** confirmation path.

### 10.4 Idempotency

`createPaymentIntent` derives an idempotency key (`dto.idempotencyKey ?? "appt_<appointmentId>"`) and passes it to Stripe's `{ idempotencyKey }` option, and the `payments.idempotencyKey` column is `@unique` in the schema. A retried request cannot create duplicate charges; the DB constraint backs the API behaviour.

```mermaid
flowchart TD
    A[Client confirm] -->|transactionId| B{Owner?}
    B -- no --> F[403 Forbidden]
    B -- yes --> C{Stripe enabled?}
    C -- yes --> D[Retrieve PaymentIntent]
    D -->|status != succeeded| E[BAD_REQUEST]
    D -->|succeeded| G[Mark COMPLETED + Audit + Notify]
    C -- demo --> G
    H[Stripe webhook] -->|raw body + signature| I{constructEvent valid?}
    I -- no --> J[BAD_REQUEST]
    I -- yes --> G
```

---

## 11. Structured Error Handling Without Leakage

The global [`AllExceptionsFilter`](../telemedicine-backend/src/common/filters/all-exceptions.filter.ts) (`@Catch()`) converts every thrown error into a stable envelope:

```json
{
  "success": false,
  "statusCode": 401,
  "errorCode": "UNAUTHENTICATED",
  "message": "…",
  "errors": ["…"],
  "timestamp": "…",
  "path": "/api/v1/…",
  "requestId": "…"
}
```

Anti-leakage properties:
- **Unknown / unexpected errors** (anything not an `HttpException`) are always reported as `INTERNAL_ERROR` with the generic message `"An unexpected error occurred"` — internal exception messages and stack traces are **never** sent to the client.
- **Stack traces are logged, not returned.** 5xx are logged at `error` with the stack; 4xx at `warn`, as a compact JSON line including `requestId`, method and path.
- **Stable machine codes** live in [`error-codes.ts`](../telemedicine-backend/src/common/errors/error-codes.ts) (e.g. `INVALID_CREDENTIALS`, `TOKEN_INVALID`, `FORBIDDEN`, `RATE_LIMITED`, `SLOT_UNAVAILABLE`, `INVALID_STATUS_TRANSITION`). Clients switch on `errorCode`, not on human-readable text, which lets messages stay generic without breaking clients.
- Every request carries a `requestId` (see [§12](#12-request-tracing--audit-logging)) so operators can correlate a client-visible error to server logs without exposing internals.

---

## 12. Request Tracing & Audit Logging

### 12.1 Request context

`RequestContextMiddleware` ([`middleware/request-context.middleware.ts`](../telemedicine-backend/src/common/middleware/request-context.middleware.ts)) assigns a `requestId` (honouring an inbound `x-request-id`) and a `correlationId` (`x-correlation-id`), attaches them to the request, and echoes both back as response headers. Combined with the `StructuredLogger` (JSON logs) and `LoggingInterceptor`, this gives end-to-end traceability.

### 12.2 Audit trail

`AuditService.record()` ([`audit/audit.service.ts`](../telemedicine-backend/src/common/audit/audit.service.ts)) writes to the append-only `audit_logs` table (`userId`, `action`, `entity`, `entityId`, `metadata`, `ip`). Writes are **best-effort**: an audit failure is logged loudly but never breaks the primary operation.

Audited actions observed in source:

| Action | Where |
|---|---|
| `USER_REGISTERED`, `USER_LOGIN` | `auth.service.ts` |
| `PASSWORD_RESET` | `auth.service.ts` |
| `PAYMENT_COMPLETED` | `payments.service.ts` (confirm) |
| `PAYMENT_WEBHOOK_SUCCEEDED` | `payments.service.ts` (webhook) |
| `PAYMENT_REFUNDED` | `payments.service.ts` (refund) |

Appointments also carry `createdBy`/`updatedBy` audit columns and prescriptions carry `createdBy` in the schema.

---

## 13. Data Lifecycle — Soft Delete

Sensitive entities are **soft-deleted** via a nullable `deletedAt` column rather than being physically removed, preserving history and auditability. Per [`prisma/schema.prisma`](../telemedicine-backend/prisma/schema.prisma), soft delete applies to `users`, `doctor_profiles`, `appointments`, `prescriptions`, and `medical_records`. Security-relevant read paths consistently filter `deletedAt: null`:

- `JwtStrategy.validate` (soft-deleted users can't authenticate),
- `TokenService.rotate` (refresh rejected for soft-deleted users),
- prescriptions/appointments queries.

There are indexes on `deletedAt` (e.g. `users`, `doctor_profiles`) to keep filtered reads efficient. FK columns are indexed throughout; `refresh_tokens.tokenHash`, `verification_tokens.token`, `payments.idempotencyKey`, and `users.email` are `@unique`; availabilities are unique on `(doctorProfileId, day)`.

---

## 14. Account Recovery & Anti-Enumeration

Implemented in [`auth.service.ts`](../telemedicine-backend/src/auth/auth.service.ts) using single-use `verification_tokens` (32-byte random hex) with typed purpose (`EMAIL_VERIFICATION`, `PASSWORD_RESET`), expiry, and a `usedAt` marker.

- **Login enumeration resistance.** `login()` uses a single generic `INVALID_CREDENTIALS` message whether the user exists or not, and — when the user is absent/soft-deleted — still runs `bcrypt.compare` against a precomputed `DUMMY_HASH` to equalize response timing, defeating timing-based user enumeration.
- **Password-reset enumeration resistance.** `requestPasswordReset()` **always** returns the same generic message ("If an account exists for that email, a reset link has been sent.") regardless of whether the email exists; the email is only sent for a real, non-deleted user.
- **Reset token safety.** `resetPassword()` rejects tokens that are the wrong type, already used, or expired (1h TTL); on success it re-hashes with bcrypt-12, marks the token `usedAt` in a transaction, and calls `revokeAllForUser()` to **invalidate all existing sessions**. `PASSWORD_RESET` is audited.
- **Email verification.** 24h TTL, single-use, wrong-type/used/expired tokens rejected with `TOKEN_INVALID`.
- **Mail transport.** `MailService` sends via SMTP when `MAIL_*` is configured; otherwise a dev fallback **logs** the email (a warning states emails are logged, not sent) — no accidental silent misdelivery, and no crash. Registration never fails if verification email delivery fails.

---

## 15. Transport Hardening & CORS

From [`app.setup.ts`](../telemedicine-backend/src/app.setup.ts):

- **`helmet()`** sets security response headers (CSP defaults, `X-Content-Type-Options`, HSTS, frameguard, etc.).
- **`compression()`** for response payloads.
- **CORS allowlist.** Origins come from `CORS_ORIGINS` (comma-separated, trimmed) with `credentials: true` and an explicit method list (`GET, POST, PATCH, PUT, DELETE, OPTIONS`). It is an explicit allowlist, not a wildcard. The dev default is `http://localhost:5173,http://localhost:5174`.
- **Graceful shutdown** via `enableShutdownHooks()` so in-flight work and DB connections close cleanly.

---

## 16. OWASP Top 10 (2021) Mapping

| OWASP | Relevant controls in MediConnect | Status |
|---|---|---|
| **A01 Broken Access Control** | `JwtAuthGuard` + `RolesGuard` + `@Roles()`; object-level ownership checks for prescriptions/appointments/users; appointment state machine; DB re-load of user in `JwtStrategy` | Addressed (except self-assigned `role` at register — see A04) |
| **A02 Cryptographic Failures** | bcrypt-12 passwords; refresh tokens stored only as SHA-256; JWT signed with validated ≥16-char secret; no plaintext secrets/tokens at rest | Addressed at app layer; field-level encryption at rest of PHI still recommended |
| **A03 Injection** | Prisma parameterized queries (no raw SQL in app paths); global `ValidationPipe` with whitelist + `forbidNonWhitelisted`; typed DTOs | Addressed |
| **A04 Insecure Design** | Split-token auth with rotation; appointment state machine; idempotent payments; anti-enumeration flows | Mostly addressed; **register-time role self-assignment is a design gap** |
| **A05 Security Misconfiguration** | `helmet`; strict CORS allowlist; fail-fast env validation (no default secret); errors never leak internals; Swagger enabled (should be gated in prod) | Largely addressed; disable/protect `/api/docs` in production |
| **A06 Vulnerable & Outdated Components** | Modern pinned stack (NestJS 11, Prisma 6, Stripe SDK); CI runs install/build/test | Ongoing — add automated dependency/vuln scanning |
| **A07 Identification & Authentication Failures** | Short-lived access + rotating refresh; bulk revocation on reset; strict auth rate limiting; generic credential errors + timing equalization | Addressed; MFA not implemented |
| **A08 Software & Data Integrity Failures** | Stripe webhook signature verification over raw body; server-side payment verification; idempotency keys | Addressed for payments |
| **A09 Security Logging & Monitoring Failures** | Structured JSON logs; per-request `requestId`/correlation id; append-only `audit_logs` for auth/payment events | Addressed at app layer; centralized SIEM/alerting still recommended |
| **A10 Server-Side Request Forgery (SSRF)** | No user-controlled outbound URL fetching in reviewed code | Not applicable in current surface |

---

## 17. PHI / HIPAA-Relevant Handling

MediConnect stores clinically sensitive data (diagnoses, medicines, prescription notes, chat between patient and doctor, medical records). The controls above map to several HIPAA Security Rule themes, but **this codebase is a reference implementation and is not a certified HIPAA-compliant system.** Treat the following as the *responsible-handling baseline that is present*, not as a compliance attestation.

**What is in place (supports HIPAA-relevant goals):**
- **Access control (§164.312(a)) — partial.** Authentication, RBAC, and object-level ownership checks restrict PHI (prescriptions, appointments, chat, notifications) to the patient, the treating doctor, and admins.
- **Audit controls (§164.312(b)) — partial.** Append-only `audit_logs` records authentication and payment events with `userId`, `entity`, `entityId`, and `ip`; every request is traceable via `requestId`. Note: PHI *read* access (e.g. viewing a prescription/PDF) is **not** yet audited — only auth and payment actions are.
- **Integrity (§164.312(c)).** Soft delete preserves records; the appointment state machine and payment verification prevent unauthorized state changes.
- **Transmission security (§164.312(e)) — partial.** Strict CORS, JWT-authenticated WebSockets. TLS/HTTPS termination is expected at the deployment/proxy layer (nginx / load balancer) and is *not* configured inside the app.
- **Person/entity authentication (§164.312(d)).** Password + email-verification flows; sessions revocable.

**Gaps to close before handling real PHI:**
- **No encryption at rest of PHI fields.** Diagnoses, notes, medicine lists, and chat message bodies are stored in plaintext columns. See recommendations.
- **No audit logging of PHI reads.** Consider recording prescription/record/PDF views.
- **No BAA/vendor governance** documented for Stripe/SMTP providers.
- **No enforced session timeout / MFA** for clinician accounts.
- **Swagger UI** (`/api/docs`) is enabled unconditionally and should be disabled or access-controlled in production.

---

## 18. Remaining Recommendations

Prioritized hardening backlog:

1. **Fix register-time role escalation (High).** Do not accept `role: ADMIN` (and likely not `DOCTOR`) from unauthenticated `RegisterDto`. Force `PATIENT`, or gate elevated roles behind an admin-only provisioning flow.
2. **Adopt a secrets manager (High).** Move `JWT_SECRET`, `STRIPE_SECRET_KEY`, `STRIPE_WEBHOOK_SECRET`, DB and mail credentials out of environment files into a managed secret store (AWS Secrets Manager / GCP Secret Manager / HashiCorp Vault) with rotation. Env validation already fails fast if they are missing.
3. **Field-level encryption at rest of PHI (High).** Encrypt sensitive columns (diagnosis, notes, medicines, chat `message`, medical records) using envelope encryption with a KMS-managed key, so a database compromise does not expose clinical content in plaintext.
4. **Independent penetration test & threat model (High).** Commission a third-party pen test (auth, IDOR, payment tampering, webhook forgery, WebSocket abuse) and maintain a living threat model.
5. **Audit PHI read access (Medium).** Extend `AuditService` calls to prescription/record/PDF views to satisfy HIPAA audit-control expectations.
6. **Protect API documentation in production (Medium).** Disable `/api/docs` outside non-prod or place it behind authentication.
7. **Add MFA and enforced session/idle timeouts (Medium)** for clinician and admin accounts.
8. **Tighten WebSocket CORS (Medium).** Align gateway `cors.origin` with the `CORS_ORIGINS` allowlist instead of `origin: true`.
9. **Strengthen password policy (Medium).** Enforce complexity and breached-password checks; align the login minimum length with registration.
10. **Automated dependency & container scanning (Medium).** Add SCA (e.g. `npm audit`/Dependabot/Snyk) and image scanning to CI.
11. **Refresh-token reuse detection (Low/Medium).** On presentation of an already-revoked (rotated) refresh token, treat it as theft and revoke the whole session family.
12. **Centralized logging/alerting (Low).** Ship structured logs and audit events to a SIEM with alerting on anomalous auth/payment patterns.

---

### Appendix — Key Files

| Concern | File |
|---|---|
| App-wide security wiring | [`src/app.setup.ts`](../telemedicine-backend/src/app.setup.ts) |
| Throttler + middleware | [`src/app.module.ts`](../telemedicine-backend/src/app.module.ts) |
| Env validation | [`src/config/env.validation.ts`](../telemedicine-backend/src/config/env.validation.ts) |
| Tokens | [`src/auth/token.service.ts`](../telemedicine-backend/src/auth/token.service.ts) |
| Auth flows | [`src/auth/auth.service.ts`](../telemedicine-backend/src/auth/auth.service.ts) |
| JWT strategy | [`src/auth/strategies/jwt.strategy.ts`](../telemedicine-backend/src/auth/strategies/jwt.strategy.ts) |
| Guards | [`src/auth/guards/`](../telemedicine-backend/src/auth/guards) |
| Appointment state machine | [`src/appointments/appointment-status.ts`](../telemedicine-backend/src/appointments/appointment-status.ts) |
| WebSocket auth | [`src/common/ws/ws-auth.ts`](../telemedicine-backend/src/common/ws/ws-auth.ts) |
| Payments | [`src/payments/payments.service.ts`](../telemedicine-backend/src/payments/payments.service.ts), [`src/payments/payments-webhook.controller.ts`](../telemedicine-backend/src/payments/payments-webhook.controller.ts) |
| Error filter | [`src/common/filters/all-exceptions.filter.ts`](../telemedicine-backend/src/common/filters/all-exceptions.filter.ts) |
| Error codes | [`src/common/errors/error-codes.ts`](../telemedicine-backend/src/common/errors/error-codes.ts) |
| Audit | [`src/common/audit/audit.service.ts`](../telemedicine-backend/src/common/audit/audit.service.ts) |
| Schema | [`prisma/schema.prisma`](../telemedicine-backend/prisma/schema.prisma) |
