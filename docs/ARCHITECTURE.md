# MediConnect — Architecture

> Enterprise-modernized telemedicine platform. This document describes the backend
> architecture (NestJS 11 + Prisma 6 + PostgreSQL) and how it interacts with the
> React 19 frontend. Every claim below is grounded in the actual source under
> `telemedicine-backend/src`; file references are given inline.

---

## Table of Contents

1. [System Context](#1-system-context)
2. [Architectural Style](#2-architectural-style)
3. [Layered / Clean Architecture](#3-layered--clean-architecture)
4. [Module Map](#4-module-map)
5. [Module Dependency Graph](#5-module-dependency-graph)
6. [Cross-Cutting Concerns](#6-cross-cutting-concerns)
7. [Request Lifecycle](#7-request-lifecycle)
8. [Response-Envelope Contract](#8-response-envelope-contract)
9. [Authentication & Refresh Flow](#9-authentication--refresh-flow)
10. [Authorization Model](#10-authorization-model)
11. [Realtime Flow (Chat + Notifications)](#11-realtime-flow-chat--notifications)
12. [Payments Flow](#12-payments-flow)
13. [Bootstrap & Application Setup](#13-bootstrap--application-setup)
14. [Persistence Layer](#14-persistence-layer)
15. [Configuration & Fail-Fast](#15-configuration--fail-fast)

---

## 1. System Context

MediConnect is a monorepo with two deployable services plus a database, orchestrated
by `docker-compose.yml` at the repo root.

```mermaid
flowchart LR
    subgraph Clients
        Browser["Patient / Doctor / Admin<br/>Browser (React 19 SPA)"]
        Stripe["Stripe<br/>(webhooks)"]
    end

    subgraph Frontend["telemedicine-frontend (nginx)"]
        SPA["Vite build served by nginx<br/>SPA fallback + /api & /socket.io proxy"]
    end

    subgraph Backend["telemedicine-backend (NestJS 11)"]
        REST["REST API<br/>/api/v1/*"]
        WS["WebSocket Gateways<br/>/chat, /notifications"]
        SwaggerUI["Swagger UI<br/>/api/docs"]
    end

    DB[("PostgreSQL<br/>Prisma 6")]
    Mail["SMTP / Mail<br/>(nodemailer, dev log fallback)"]

    Browser -->|HTTPS REST| SPA
    Browser -->|WebSocket| SPA
    SPA -->|proxy /api| REST
    SPA -->|proxy /socket.io| WS
    Browser -.->|socket.io-client direct| WS
    Stripe -->|POST /api/v1/payments/webhook| REST
    REST --> DB
    WS --> DB
    REST --> Mail
    Backend -->|Stripe SDK| Stripe
```

| Concern | Value | Source |
|---|---|---|
| API base path | `/api/v1` (global prefix `api` + URI versioning, default `1`) | `src/app.setup.ts` L48-49 |
| API docs | Swagger UI at `/api/docs` | `src/main.ts` L32 |
| Backend port | `3000` (`PORT` env) | `src/main.ts` L36 |
| Frontend dev port | `5173` (Vite proxy → `:3000`) | env context |
| Realtime | Socket.IO namespaces `/chat`, `/notifications` | `src/chat/chat.gateway.ts`, `src/notifications/notifications.gateway.ts` |

---

## 2. Architectural Style

The backend follows a **modular, layered (clean) NestJS architecture**:

- **Feature modules** encapsulate a bounded slice of the domain (auth, doctors,
  appointments, prescriptions, payments, chat, notifications, admin, users, health).
- **Cross-cutting concerns** (validation, logging, error handling, response shaping,
  request context, rate limiting, auth) are implemented once as pipes, filters,
  interceptors, middleware, and guards — never duplicated inside handlers.
- **Dependency inversion via Nest DI**: controllers depend on service abstractions;
  services depend on `PrismaService`. There is no direct database access from
  controllers.
- **Shared kernel** lives in `src/common/**` (errors, DTOs, decorators, constants,
  types, logging, WS auth helper, audit).
- **Global infrastructure modules** (`PrismaModule`, `MailModule`, `AuditModule`)
  are declared `@Global()` so their providers are injectable everywhere without
  re-importing (`src/prisma/prisma.module.ts`, `src/mail/mail.module.ts`,
  `src/common/audit/audit.module.ts`).

---

## 3. Layered / Clean Architecture

Every HTTP feature is expressed as the same vertical slice: **Controller → Service →
Prisma (data)**. Controllers are thin (routing, guards, decorators, DTO binding);
business rules and persistence live in services; Prisma is the only data-access
mechanism.

```mermaid
flowchart TD
    subgraph Presentation["Presentation Layer"]
        C["Controller<br/>(routes, @UseGuards, DTO binding, @CurrentUser)"]
    end
    subgraph Application["Application / Domain Layer"]
        S["Service<br/>(business rules, invariants,<br/>state machines, producers)"]
        SM["Domain rules<br/>e.g. appointment-status.ts,<br/>DomainException + ErrorCode"]
    end
    subgraph Infrastructure["Infrastructure Layer"]
        P["PrismaService<br/>(PostgreSQL)"]
        N["NotificationsService"]
        A["AuditService"]
        M["MailService"]
    end

    C --> S
    S --> SM
    S --> P
    S --> N
    S --> A
    S --> M
```

**Concrete example — appointment booking** (`src/appointments/appointments.controller.ts`,
`appointments.service.ts`):

| Layer | Responsibility | Evidence |
|---|---|---|
| Controller | `@Post()` guarded by `JwtAuthGuard` + `RolesGuard`, `@Roles(Role.PATIENT)`; binds `CreateAppointmentDto`; injects `@CurrentUser('id')` | `appointments.controller.ts` L30-39 |
| Service | Validates doctor exists/approved, enforces availability window, creates the row, fires a notification, maps a Prisma `P2002` unique-violation into a `SLOT_UNAVAILABLE` `DomainException` | `appointments.service.ts` L26-90 |
| Data | `prisma.appointment.create(...)`, guarded by the partial unique index on active slots | `appointments.service.ts` L53-67 |

The service never returns raw HTTP; it throws typed `DomainException`s (with stable
`ErrorCode`s) that the global filter renders into the error envelope.

---

## 4. Module Map

Root module: `src/app.module.ts`. Imported modules (order matters for global
providers):

| Module | Type | Controllers | Key Providers | Notable deps |
|---|---|---|---|---|
| `ConfigModule` | infra (global) | — | env via `validateEnv` | fail-fast validation |
| `ThrottlerModule` | infra (global guard) | — | `ThrottlerGuard` (APP_GUARD) | 120 req / 60s default |
| `PrismaModule` | infra (`@Global`) | — | `PrismaService` | PostgreSQL |
| `MailModule` | infra (`@Global`) | — | `MailService` | nodemailer + dev log fallback |
| `AuditModule` | infra (`@Global`) | — | `AuditService` | append-only audit trail |
| `AuthModule` | feature | `AuthController` | `AuthService`, `TokenService`, `JwtStrategy` | exports `AuthService`, `TokenService`, `JwtModule` |
| `UsersModule` | feature | `UsersController` | `UsersService` | — |
| `DoctorsModule` | feature | `DoctorsController` | `DoctorsService` | — |
| `AppointmentsModule` | feature | `AppointmentsController` | `AppointmentsService` | imports `NotificationsModule` |
| `PrescriptionsModule` | feature | `PrescriptionsController` | `PrescriptionsService` | imports `NotificationsModule` |
| `PaymentsModule` | feature | `PaymentsController`, `PaymentsWebhookController` | `PaymentsService` | imports `NotificationsModule` |
| `ChatModule` | realtime | — | `ChatGateway` | imports `AuthModule` (JwtService) |
| `NotificationsModule` | realtime + feature | `NotificationsController` | `NotificationsService`, `NotificationsGateway` | imports `AuthModule`; exports `NotificationsService` |
| `AdminModule` | feature | `AdminController` | `AdminService` | imports `NotificationsModule` |
| `HealthModule` | infra | `HealthController` | — (uses global `PrismaService`) | liveness + readiness |

**Global middleware wiring** (`src/app.module.ts` L50-53): `AppModule` implements
`NestModule` and applies `RequestContextMiddleware` to `'*'` (all routes).

**Global guard** (`src/app.module.ts` L45-48): `ThrottlerGuard` is registered via
`APP_GUARD`, so rate limiting applies to every route unless a handler opts out with
`@SkipThrottle()` or overrides with `@Throttle()`.

---

## 5. Module Dependency Graph

```mermaid
flowchart TD
    App[AppModule]

    App --> Config[ConfigModule<br/>global]
    App --> Throttler[ThrottlerModule<br/>global guard]
    App --> Prisma[PrismaModule<br/>@Global]
    App --> Mail[MailModule<br/>@Global]
    App --> Audit[AuditModule<br/>@Global]
    App --> Auth[AuthModule]
    App --> Users[UsersModule]
    App --> Doctors[DoctorsModule]
    App --> Appts[AppointmentsModule]
    App --> Presc[PrescriptionsModule]
    App --> Pay[PaymentsModule]
    App --> Chat[ChatModule]
    App --> Notif[NotificationsModule]
    App --> Admin[AdminModule]
    App --> Health[HealthModule]

    Appts --> Notif
    Presc --> Notif
    Pay --> Notif
    Admin --> Notif

    Chat --> Auth
    Notif --> Auth

    Auth -. exports .-> AuthEx["AuthService<br/>TokenService<br/>JwtModule"]

    %% Global providers injected everywhere
    Prisma -. PrismaService .-> Auth
    Prisma -. PrismaService .-> Appts
    Prisma -. PrismaService .-> Pay
    Audit -. AuditService .-> Auth
    Audit -. AuditService .-> Pay
    Mail -. MailService .-> Auth
```

Key relationships (verified in each `*.module.ts`):

- `AppointmentsModule`, `PrescriptionsModule`, `PaymentsModule`, `AdminModule` all
  import `NotificationsModule` to reuse the exported `NotificationsService` as a
  **notification producer**.
- `ChatModule` and `NotificationsModule` import `AuthModule` because their gateways
  need `JwtService` (exported via `JwtModule`) to authenticate the socket handshake.
- `PrismaService`, `MailService`, and `AuditService` are injectable everywhere
  because their modules are `@Global()`.

---

## 6. Cross-Cutting Concerns

All cross-cutting configuration is centralized in `configureApp()`
(`src/app.setup.ts`), which is shared by production bootstrap (`main.ts`) and the e2e
tests so both exercise identical behaviour.

| Concern | Implementation | Scope | Source |
|---|---|---|---|
| Security headers | `helmet()` | all responses | `app.setup.ts` L18 |
| Compression | `compression()` | all responses | `app.setup.ts` L19 |
| CORS allowlist | `enableCors` from `CORS_ORIGINS` (default `localhost:5173/5174`), `credentials: true` | all responses | `app.setup.ts` L21-31 |
| Input validation | Global `ValidationPipe` — `whitelist`, `forbidNonWhitelisted`, `transform`, implicit conversion | all DTOs | `app.setup.ts` L33-40 |
| Error handling | `AllExceptionsFilter` (global filter) | all errors | `app.setup.ts` L42; `common/filters/all-exceptions.filter.ts` |
| Access logging | `LoggingInterceptor` (global) | all HTTP requests | `app.setup.ts` L43-46; `common/interceptors/logging.interceptor.ts` |
| Response envelope | `TransformInterceptor` (global) | all successful JSON | `app.setup.ts` L43-46; `common/interceptors/transform.interceptor.ts` |
| Request context | `RequestContextMiddleware` (all routes) | request/response ids | `app.module.ts` L52; `common/middleware/request-context.middleware.ts` |
| Rate limiting | `ThrottlerGuard` via `APP_GUARD`; `@Throttle`/`@SkipThrottle` overrides | all routes | `app.module.ts` L28-47 |
| Structured logging | `StructuredLogger` (JSON per line) registered as app logger | process-wide | `main.ts` L13; `common/logging/structured-logger.service.ts` |
| Graceful shutdown | `enableShutdownHooks()` | process | `app.setup.ts` L50 |
| Audit trail | `AuditService.record(...)` (best-effort, append-only) | security/PHI actions | `common/audit/audit.service.ts` |

### 6.1 Interceptor ordering

`useGlobalInterceptors(new LoggingInterceptor(), new TransformInterceptor())`
registers `LoggingInterceptor` first. On the way **out**, interceptors unwind in
reverse registration order, so `TransformInterceptor` shapes the envelope, then
`LoggingInterceptor` records the final `statusCode`/`durationMs`
(`app.setup.ts` L43-46).

### 6.2 Request/correlation ids

`RequestContextMiddleware` reads `x-request-id` (or mints a UUID) and honours an
inbound `x-correlation-id`, attaches both to the Express request, and echoes them as
response headers. The `getRequestId(req)` helper is consumed by both the transform
interceptor and the exception filter so the same id appears in the response body and
in every log line (`common/middleware/request-context.middleware.ts` L18-38).

### 6.3 Structured logging

`StructuredLogger` implements Nest's `LoggerService` and emits one JSON object per
line (`timestamp`, `level`, `context`, `message`, plus meta). `error` goes to stderr,
everything else to stdout, filtered by `LOG_LEVEL`. Because it is registered on the
app (`main.ts` L13), even framework logs are serialized as JSON, ready for
ELK/Loki/CloudWatch (`common/logging/structured-logger.service.ts`).

---

## 7. Request Lifecycle

A typical authenticated REST call traverses the following pipeline. Note that Nest
runs guards **after** the request-context middleware but **before** the route
handler, and interceptors wrap the handler on both sides.

```mermaid
sequenceDiagram
    autonumber
    participant Client
    participant MW as RequestContextMiddleware
    participant TG as ThrottlerGuard (global)
    participant JG as JwtAuthGuard
    participant RG as RolesGuard
    participant VP as ValidationPipe
    participant LI as LoggingInterceptor
    participant TI as TransformInterceptor
    participant Ctrl as Controller
    participant Svc as Service
    participant DB as Prisma / PostgreSQL
    participant EF as AllExceptionsFilter

    Client->>MW: HTTP request (Bearer token)
    MW->>MW: assign x-request-id / x-correlation-id
    MW->>TG: next()
    TG->>TG: rate-limit check (120/min or 10/min on /auth)
    TG->>JG: allowed
    JG->>DB: JwtStrategy.validate() → load user (no password)
    JG->>RG: req.user set (AuthenticatedUser)
    RG->>RG: check @Roles() metadata vs user.role
    RG->>VP: authorized
    VP->>Ctrl: validated + transformed DTO
    Note over LI,TI: interceptors wrap handler (LI outer, TI inner)
    Ctrl->>Svc: delegate
    Svc->>DB: query / mutate
    DB-->>Svc: rows
    Svc-->>Ctrl: domain result / PaginatedResult
    Ctrl-->>TI: return payload
    TI-->>LI: wrap in success envelope
    LI-->>Client: log line (status, durationMs, requestId) + envelope

    Note over Svc,EF: On any throw
    Svc--xEF: DomainException / HttpException / Error
    EF-->>Client: error envelope (success:false, errorCode, requestId)
```

Handlers that stream via `@Res()` / raw body (e.g. prescription PDF download, the
Stripe webhook) bypass `TransformInterceptor`, because Nest does not serialize their
return value (documented in `transform.interceptor.ts` L26-31).

---

## 8. Response-Envelope Contract

The contract is enforced globally so clients can rely on a single shape.

### 8.1 Success envelope (`TransformInterceptor`)

```jsonc
{
  "success": true,
  "data": <payload>,          // object, primitive, or (for lists) an array
  "meta": { ... },            // present only for paginated results
  "timestamp": "2026-07-01T00:00:00.000Z",
  "path": "/api/v1/...",
  "requestId": "..."
}
```

For **paginated** results, services return a `PaginatedResult<T>`
(`{ items, total, page, limit, totalPages }`). `TransformInterceptor` detects this
shape via `isPaginatedResult(...)`, lifts `items` onto `data` (always an array), and
places the pagination info under `meta.pagination`
(`common/dto/paginated-result.ts`, `common/interceptors/transform.interceptor.ts`
L49-57):

```jsonc
{
  "success": true,
  "data": [ /* items */ ],
  "meta": { "pagination": { "total": 42, "page": 1, "limit": 20, "totalPages": 3 } },
  "timestamp": "...",
  "path": "...",
  "requestId": "..."
}
```

### 8.2 Error envelope (`AllExceptionsFilter`)

```jsonc
{
  "success": false,
  "statusCode": 409,
  "errorCode": "EMAIL_TAKEN",   // stable machine code — branch on this, not message
  "message": "Email already registered",
  "errors": [ ... ],            // present for class-validator failures (string[])
  "timestamp": "...",
  "path": "...",
  "requestId": "..."
}
```

The filter (`common/filters/all-exceptions.filter.ts`):

- Maps `HttpException` status to an `ErrorCode` (`400→BAD_REQUEST`, `401→UNAUTHENTICATED`,
  `403→FORBIDDEN`, `404→NOT_FOUND`, `409→CONFLICT`, `429→RATE_LIMITED`, else `INTERNAL_ERROR`).
- Reads an explicit `errorCode` off `DomainException` payloads.
- Collapses class-validator array messages into `message: "Validation failed"` +
  `errors: string[]` + `errorCode: VALIDATION_ERROR`.
- **Never leaks internals**: unknown errors become `INTERNAL_ERROR` / "An unexpected
  error occurred"; stack traces are logged (5xx → `logger.error`, else `logger.warn`)
  but never returned.

### 8.3 Stable error codes

Defined once in `src/common/errors/error-codes.ts` and thrown via `DomainException`
(`common/errors/domain.exception.ts`):

| Category | Codes |
|---|---|
| Generic | `INTERNAL_ERROR`, `VALIDATION_ERROR`, `NOT_FOUND`, `BAD_REQUEST`, `CONFLICT`, `RATE_LIMITED` |
| Auth / access | `UNAUTHENTICATED`, `INVALID_CREDENTIALS`, `ACCOUNT_DEACTIVATED`, `TOKEN_EXPIRED`, `TOKEN_INVALID`, `FORBIDDEN`, `EMAIL_TAKEN` |
| Domain | `DOCTOR_NOT_APPROVED`, `SLOT_UNAVAILABLE`, `INVALID_STATUS_TRANSITION`, `PRESCRIPTION_EXISTS`, `PAYMENT_ALREADY_COMPLETED`, `PAYMENT_NOT_FOUND` |

---

## 9. Authentication & Refresh Flow

**Design** (`src/auth/*`, `src/common/constants/app.constants.ts`):

- **Access token**: short-lived JWT (default `15m`, `JWT_ACCESS_TTL` override),
  payload `{ sub, email, role }`, signed with `JWT_SECRET`.
- **Refresh token**: 48-byte opaque random string (7 days,
  `JWT_REFRESH_TTL_DAYS` override). Only its **SHA-256 hash** is stored in the
  `refresh_tokens` table; it is **rotated** on every use.
- **Passwords**: bcrypt, 12 salt rounds (`BCRYPT_SALT_ROUNDS`).
- **JwtStrategy** re-loads the user from the DB on every request and returns an
  `AuthenticatedUser` **without the password hash** (`strategies/jwt.strategy.ts`
  L28-52). Inactive / soft-deleted users are rejected.

### 9.1 Login → issue token pair

```mermaid
sequenceDiagram
    autonumber
    participant Client
    participant AC as AuthController
    participant AS as AuthService
    participant TS as TokenService
    participant DB as Prisma
    participant AU as AuditService

    Client->>AC: POST /api/v1/auth/login {email,password}
    AC->>AS: login(dto, {ip,userAgent})
    AS->>DB: findUnique(user) incl. doctorProfile
    alt user missing / deleted
        AS->>AS: bcrypt.compare vs DUMMY_HASH (timing-safe)
        AS-->>Client: 401 INVALID_CREDENTIALS
    else valid
        AS->>AS: bcrypt.compare(password, user.password)
        AS->>TS: issueTokenPair(id,email,role,meta)
        TS->>TS: sign JWT (15m) + randomBytes(48) refresh
        TS->>DB: insert refresh_tokens (SHA-256 hash, expiresAt, ip, userAgent)
        TS-->>AS: {accessToken, refreshToken}
        AS->>AU: record(USER_LOGIN)
        AS-->>Client: {user, accessToken, refreshToken}
    end
```

Login uses a constant-format dummy bcrypt hash for the "user not found" branch to
mitigate user-enumeration via timing, and returns the same generic
`INVALID_CREDENTIALS` message in both branches (`auth.service.ts` L79-100).

### 9.2 Refresh rotation

```mermaid
sequenceDiagram
    autonumber
    participant Client
    participant AC as AuthController
    participant TS as TokenService
    participant DB as Prisma

    Client->>AC: POST /api/v1/auth/refresh {refreshToken}
    AC->>TS: rotate(refreshToken, meta)
    TS->>DB: findUnique(refresh_tokens by SHA-256 hash) incl. user
    alt invalid / revoked / expired / user inactive|deleted
        TS-->>Client: 401 Unauthorized
    else valid
        TS->>DB: update old token → revokedAt = now
        TS->>DB: insert NEW refresh token (rotation)
        TS->>TS: sign NEW access token
        TS-->>Client: {accessToken, refreshToken}
    end
```

`TokenService.rotate` revokes the presented token and issues a brand-new pair, so a
leaked refresh token is single-use (`token.service.ts` L72-116). `revoke` (logout)
and `revokeAllForUser` (password reset / force logout) mark tokens `revokedAt`.

### 9.3 Endpoints & related flows

| Method | Path | Auth | Purpose |
|---|---|---|---|
| POST | `/api/v1/auth/register` | public | Create user, send verification email, issue tokens |
| POST | `/api/v1/auth/login` | public | Authenticate, issue token pair |
| POST | `/api/v1/auth/refresh` | public (refresh token) | Rotate refresh token |
| POST | `/api/v1/auth/logout` | public (refresh token) | Revoke a refresh token |
| POST | `/api/v1/auth/verify-email` | public (token) | Mark `emailVerified` |
| POST | `/api/v1/auth/request-password-reset` | public | Email a reset link (generic response) |
| POST | `/api/v1/auth/reset-password` | public (token) | Set new password + revoke all sessions |
| GET | `/api/v1/auth/profile` | Bearer JWT (`JwtAuthGuard`) | Current user profile |

All `/auth` routes are throttled at `AUTH_RATE_LIMIT_MAX` (10 / 60s) via a
class-level `@Throttle(...)` (`auth.controller.ts` L23), tighter than the global 120.
Email verification and password reset use single-use, expiring `verification_tokens`
(24h for verification, 1h for reset). A successful password reset calls
`revokeAllForUser` to invalidate every session (`auth.service.ts` L236-237).

---

## 10. Authorization Model

Two guards compose to protect routes:

1. **`JwtAuthGuard`** (`AuthGuard('jwt')`) — validates the Bearer token via
   `JwtStrategy`, which loads the fresh user and attaches an `AuthenticatedUser` to
   `req.user` (no password hash).
2. **`RolesGuard`** — reads `@Roles(...)` metadata with `Reflector.getAllAndOverride`
   (handler then class) and allows the request only if `user.role` is in the required
   set. No metadata ⇒ open to any authenticated user (`auth/guards/roles.guard.ts`).

Roles are `PATIENT | DOCTOR | ADMIN` (`common/decorators/roles.decorator.ts`, backed
by the Prisma `Role` enum). The `@CurrentUser()` param decorator injects the whole
user or a single field, e.g. `@CurrentUser('id')`
(`common/decorators/current-user.decorator.ts`).

**Domain-level authorization** goes beyond role checks:

- **Ownership / IDOR protection**: appointment `GET :id` is participants-or-admin
  only (`appointments.controller.ts` L63-69, service enforces it); payments verify
  `payment.userId === userId` before confirm (`payments.service.ts` L115-117);
  refunds require `Role.ADMIN` both at the controller (`@Roles(Role.ADMIN)`) and again
  inside the service (`payments.service.ts` L199-201).
- **Appointment state machine** (`appointments/appointment-status.ts`): allowed
  transitions are keyed by both source status and the role permitted to make them.
  `COMPLETED` and `CANCELLED` are terminal; a patient may cancel but cannot confirm
  or complete. Illegal transitions raise `INVALID_STATUS_TRANSITION`.

```mermaid
stateDiagram-v2
    [*] --> PENDING
    PENDING --> CONFIRMED: DOCTOR / ADMIN
    PENDING --> CANCELLED: PATIENT / DOCTOR / ADMIN
    CONFIRMED --> IN_PROGRESS: DOCTOR / ADMIN
    CONFIRMED --> COMPLETED: DOCTOR / ADMIN
    CONFIRMED --> CANCELLED: PATIENT / DOCTOR / ADMIN
    IN_PROGRESS --> COMPLETED: DOCTOR / ADMIN
    COMPLETED --> [*]
    CANCELLED --> [*]
```

---

## 11. Realtime Flow (Chat + Notifications)

Two Socket.IO gateways share the same JWT authentication as the REST API via
`authenticateSocket(...)` (`common/ws/ws-auth.ts`), which reads the token from
`handshake.auth.token` (preferred) or `handshake.query.token`, strips a `Bearer`
prefix, and verifies it against `JWT_SECRET`. Both gateways disconnect unauthenticated
sockets immediately. **Identity is always derived server-side** — clients cannot
assert a `userId`.

| Gateway | Namespace | Server-tracked state | Source |
|---|---|---|---|
| `ChatGateway` | `/chat` | `onlineUsers: Map<userId, socketId>`; presence via `userOnline`/`userOffline` | `chat/chat.gateway.ts` |
| `NotificationsGateway` | `/notifications` | each socket joins private room `user:<id>` | `notifications/notifications.gateway.ts` |

### 11.1 Chat message flow

```mermaid
sequenceDiagram
    autonumber
    participant Sender
    participant CG as ChatGateway (/chat)
    participant DB as Prisma
    participant Receiver

    Sender->>CG: connect (handshake.auth.token)
    CG->>CG: authenticateSocket() → user.sub
    CG->>CG: onlineUsers.set(userId, socketId); emit userOnline
    Sender->>CG: sendMessage {receiverId, appointmentId?, message}
    CG->>CG: senderId = client.data.userId (server-side, trusted)
    CG->>DB: chatMessage.create({senderId, receiverId, ...})
    CG-->>Sender: messageSent (echo)
    alt receiver online
        CG-->>Receiver: newMessage
    end
    Note over CG,DB: getMessages scopes queries to the authed user;<br/>marks incoming messages isRead=true
```

`sendMessage` sets `senderId` from `client.data.userId` (never from the payload);
`getMessages` scopes every query to conversations the authenticated user participates
in (`chat.gateway.ts` L66-134).

### 11.2 Notification producer/consumer flow

`NotificationsService.create(...)` persists a `Notification` row and pushes it into the
recipient's private room via `NotificationsGateway.emitToUser`. Delivery is
**best-effort** — a failure is logged but never breaks the triggering action
(`notifications/notifications.service.ts` L19-37).

```mermaid
flowchart LR
    subgraph Producers
        Appt["AppointmentsService<br/>(booked, status change)"]
        Presc["PrescriptionsService<br/>(created)"]
        Pay["PaymentsService<br/>(completed, refunded)"]
        Admin["AdminService<br/>(doctor approved/rejected)"]
    end
    NS["NotificationsService.create()"]
    DB[("notifications table")]
    GW["NotificationsGateway<br/>room user:&lt;id&gt;"]
    Client["Client socket (/notifications)"]

    Appt --> NS
    Presc --> NS
    Pay --> NS
    Admin --> NS
    NS --> DB
    NS --> GW
    GW -->|emit 'notification'| Client
```

Consumers also read persisted notifications over REST
(`notifications/notifications.controller.ts`):

| Method | Path | Purpose |
|---|---|---|
| GET | `/api/v1/notifications` | List my notifications (latest 50) |
| GET | `/api/v1/notifications/unread-count` | Unread count |
| PATCH | `/api/v1/notifications/:id/read` | Mark one read (scoped to owner) |
| PATCH | `/api/v1/notifications/read-all` | Mark all read |

---

## 12. Payments Flow

`PaymentsService` (`src/payments/payments.service.ts`) integrates Stripe with a
**demo-mode fallback**: real Stripe is only used when `STRIPE_SECRET_KEY` matches
`^sk_(test|live)_` and is not a placeholder; otherwise deterministic `demo_pi_*` /
`demo_secret_*` values are generated (L30-37, L80-85).

Key safeguards:

- **Idempotency**: intent creation uses a client-supplied or appointment-derived
  idempotency key (`appt_<id>`) passed to Stripe and stored on the payment
  (`payments.idempotencyKey` unique), so retries never double-charge (L62-98).
- **Ownership**: only the appointment's patient may create/confirm its payment
  (L50-54, L115-117).
- **Server-side verification**: `confirmPayment` re-retrieves the PaymentIntent from
  Stripe and only marks `COMPLETED` if `intent.status === 'succeeded'` — the client's
  word is never trusted (L119-129).
- **Webhook**: `POST /api/v1/payments/webhook` is public (no JWT), `@SkipThrottle()`,
  excluded from Swagger, and verifies the Stripe signature against the **raw body**
  (`rawBody: true` in `main.ts`) using `STRIPE_WEBHOOK_SECRET`
  (`payments-webhook.controller.ts`, `payments.service.ts` L153-197).
- **Refunds**: `POST /api/v1/payments/:id/refund` is `Role.ADMIN`-only (guard +
  service check) and only completed payments can be refunded (L199-248).
- **Auditability**: every state change writes an `AuditLog` and a `Notification`
  (L136-148, L233-245, L183-187).

```mermaid
sequenceDiagram
    autonumber
    participant Patient
    participant PC as PaymentsController
    participant PS as PaymentsService
    participant Stripe
    participant DB as Prisma
    participant NS as NotificationsService
    participant AU as AuditService

    Patient->>PC: POST /payments/create-intent {appointmentId, amount, idempotencyKey?}
    PC->>PS: createPaymentIntent(userId, dto)
    PS->>DB: load appointment (+existing payment)
    PS->>PS: assert ownership; reject if already COMPLETED
    alt Stripe enabled
        PS->>Stripe: paymentIntents.create(amount, {idempotencyKey})
        Stripe-->>PS: {id, client_secret}
    else demo mode
        PS->>PS: synth demo_pi_* / demo_secret_*
    end
    PS->>DB: payment.upsert(...)
    PS-->>Patient: {payment, clientSecret, demo}

    Patient->>PC: POST /payments/confirm/:transactionId
    PC->>PS: confirmPayment(transactionId, userId)
    PS->>DB: find payment; assert ownership
    opt Stripe enabled
        PS->>Stripe: paymentIntents.retrieve(id)
        Stripe-->>PS: status must be 'succeeded'
    end
    PS->>DB: payment.status = COMPLETED
    PS->>AU: record(PAYMENT_COMPLETED)
    PS->>NS: create('Payment successful', ...)
    PS-->>Patient: updated payment

    Note over Stripe,PS: Async, server-authoritative
    Stripe->>PC: POST /payments/webhook (signed, raw body)
    PC->>PS: handleWebhook(signature, rawBody)
    PS->>Stripe: constructEvent (verify signature)
    alt payment_intent.succeeded
        PS->>DB: updateMany status = COMPLETED
        PS->>AU: record(PAYMENT_WEBHOOK_SUCCEEDED)
    else payment_intent.payment_failed
        PS->>DB: updateMany status = FAILED
    end
```

| Method | Path | Auth | Notes |
|---|---|---|---|
| POST | `/api/v1/payments/create-intent` | Bearer JWT | Idempotent; ownership-checked |
| POST | `/api/v1/payments/confirm/:transactionId` | Bearer JWT | Owner only; server-verified |
| POST | `/api/v1/payments/:id/refund` | Bearer JWT + `ADMIN` | Completed payments only |
| GET | `/api/v1/payments/my` | Bearer JWT | Payment history |
| POST | `/api/v1/payments/webhook` | public (Stripe-signed) | Raw body + signature; `@SkipThrottle` |

---

## 13. Bootstrap & Application Setup

`main.ts` creates the Nest app with `bufferLogs: true`, `rawBody: true` (required for
Stripe webhook signature verification), and the `StructuredLogger`. It then delegates
all cross-cutting configuration to `configureApp(app)` and mounts Swagger.

```mermaid
flowchart TD
    A["NestFactory.create(AppModule)<br/>bufferLogs, rawBody, StructuredLogger"] --> B["configureApp(app)"]
    B --> B1["helmet + compression"]
    B --> B2["enableCors(CORS_ORIGINS)"]
    B --> B3["ValidationPipe (whitelist/forbid/transform)"]
    B --> B4["AllExceptionsFilter"]
    B --> B5["LoggingInterceptor + TransformInterceptor"]
    B --> B6["setGlobalPrefix('api') + URI versioning v1"]
    B --> B7["enableShutdownHooks()"]
    B --> C["SwaggerModule.setup('api/docs')"]
    C --> D["app.listen(PORT=3000)"]
```

Because `configureApp` is exported and reused by the e2e suite
(`test/app.e2e-spec.ts`), production and tests share an identical prefix, versioning,
validation, envelope, and error-handling behaviour (`app.setup.ts` L12-16).

**Health probes** (`health/health.controller.ts`), public and versioned:

| Method | Path | Behaviour |
|---|---|---|
| GET | `/api/v1/health` | Liveness — `{ status: 'ok', uptimeSeconds }` |
| GET | `/api/v1/health/ready` | Readiness — runs `SELECT 1`; 503 `DB_UNAVAILABLE` if the DB is unreachable |

---

## 14. Persistence Layer

- **`PrismaService`** extends `PrismaClient` and wires connection lifecycle to Nest's
  `OnModuleInit` / `OnModuleDestroy` (`$connect` / `$disconnect`), complementing the
  app-level shutdown hooks (`prisma/prisma.service.ts`).
- Exposed via the `@Global()` `PrismaModule`, so any service can inject it directly.
- Services use Prisma transactions where multiple writes must be atomic — e.g. email
  verification and password reset wrap the user update + token consumption in
  `prisma.$transaction([...])` (`auth.service.ts` L172-181, L226-235); paginated list
  queries batch `count` + `findMany` in a single transaction
  (`appointments.service.ts` L92-116).
- Domain invariants are enforced at the database boundary and translated to stable
  error codes: the partial unique index on active appointment slots surfaces as a
  Prisma `P2002` error, which the service maps to `SLOT_UNAVAILABLE`
  (`appointments.service.ts` L77-89).

Schema highlights (per `prisma/schema.prisma`, referenced by the enterprise-upgrade
migration `20260701000000_enterprise_upgrade`): the original 9 domain tables plus
`refresh_tokens`, `verification_tokens`, and `audit_logs`; soft-delete `deletedAt` on
users/doctor_profiles/appointments/prescriptions/medical_records; audit columns
`createdBy`/`updatedBy`; FK indexes; unique `(doctorProfileId, day)` on availabilities;
a **partial** unique index on `(doctorId, date, time) WHERE status <> 'CANCELLED'`;
`payments.idempotencyKey` unique; and `users.emailVerified`.

---

## 15. Configuration & Fail-Fast

`ConfigModule.forRoot({ isGlobal: true, validate: validateEnv })` validates the
environment **once at boot** using class-validator (`config/env.validation.ts`). The
process fails fast with a clear message if a required variable is missing or malformed
— there is **no silent fallback secret**.

| Variable | Rule | Consequence |
|---|---|---|
| `DATABASE_URL` | required, non-empty string | boot fails if absent |
| `JWT_SECRET` | required, **≥ 16 chars** | boot fails; `JwtStrategy`/`JwtModule` use `getOrThrow` |
| `PORT` | optional int (default `3000`) | — |
| `NODE_ENV` | optional enum (`development` default) | — |
| `JWT_ACCESS_TTL`, `JWT_REFRESH_TTL_DAYS` | optional | override token lifetimes |
| `STRIPE_SECRET_KEY`, `STRIPE_WEBHOOK_SECRET` | optional | enables real Stripe; else demo mode |
| `CORS_ORIGINS` | optional | CORS allowlist |
| `MAIL_*`, `APP_URL`, `FRONTEND_URL`, `LOG_LEVEL` | optional | mail transport, links, log verbosity |

Because `JWT_SECRET` is validated up front, both `JwtModule` (`auth.module.ts` L19)
and `JwtStrategy` (`strategies/jwt.strategy.ts` L24) can safely call `getOrThrow`,
and the WS gateways reuse the same secret for handshake verification
(`ws-auth.ts`, `chat.gateway.ts` L47, `notifications.gateway.ts` L34).

---

*Grounded in source under `telemedicine-backend/src`. Update this document whenever
`app.module.ts`, `app.setup.ts`, `main.ts`, or the `common/**` cross-cutting layer
changes.*
