# MediConnect — Developer Guide

> Onboarding and day-to-day engineering reference for the MediConnect telemedicine platform.
> This guide is grounded in the actual source. File paths are absolute so you can jump straight to them.

MediConnect is a monorepo at `/home/ttpl-lnv14-017/Documents/Telemedicine` containing two apps:

| App | Path | Stack |
|-----|------|-------|
| Backend API | `telemedicine-backend/` | NestJS 11, Prisma 6, PostgreSQL |
| Web frontend | `telemedicine-frontend/` | React 19, Vite 8, Tailwind CSS 4, react-router-dom 7, TanStack Query, axios, socket.io-client |

The backend exposes a versioned REST API under `/api/v1` (Swagger UI at `/api/docs`) plus two Socket.IO namespaces (`/chat`, `/notifications`). The frontend is a single-page app that talks to the API through a thin axios layer.

---

## 1. Prerequisites

| Tool | Version / Notes |
|------|-----------------|
| Node.js | 20+ recommended (backend `@types/node` targets Node 22; frontend Vite 8 requires a modern Node) |
| npm | Ships with Node; used for both apps |
| PostgreSQL | 14+ running locally, or via the repo `docker-compose.yml` |
| Docker + Docker Compose | Optional but recommended for the full stack (`postgres + backend + frontend`) |
| Git | For version control |

Ports used locally:

| Service | Port |
|---------|------|
| Backend API | `3000` |
| Frontend (Vite dev server) | `5173` (proxies `/api` and `/socket.io` to `:3000`) |

---

## 2. First-run steps

### 2.1 Backend

```bash
cd /home/ttpl-lnv14-017/Documents/Telemedicine/telemedicine-backend

# 1. Install dependencies
npm install

# 2. Configure environment (copy the template and fill it in)
cp .env.example .env
#   -> at minimum set DATABASE_URL and a JWT_SECRET (>= 16 chars)

# 3. Apply the database schema
npx prisma migrate deploy      # production-style apply of committed migrations
#   (during active development you can use: npm run db:migrate)

# 4. Seed demo data (idempotent — safe to re-run)
npx prisma db seed

# 5. Run in watch mode
npm run start:dev
```

The environment is validated at boot by `src/config/env.validation.ts`. The process **fails fast** with a clear message if a required variable is missing or malformed — there is no silent fallback secret. Key rules:

- `DATABASE_URL` — required.
- `JWT_SECRET` — required, minimum 16 characters (`@MinLength(16)`).
- `STRIPE_*` and `MAIL_*` — optional; when unset the app runs in **demo/dev fallback** mode (Stripe demo mode, emails written to the log).

See `/home/ttpl-lnv14-017/Documents/Telemedicine/telemedicine-backend/.env.example` for the full annotated template.

### 2.2 Frontend

```bash
cd /home/ttpl-lnv14-017/Documents/Telemedicine/telemedicine-frontend
npm install
npm run dev        # Vite dev server on http://localhost:5173
```

`vite.config.js` proxies `/api` and `/socket.io` (with WebSocket upgrade) to `http://localhost:3000`, so the frontend needs no separate API URL configuration in development.

### 2.3 Docker (whole stack)

A `docker-compose.yml` at the repo root brings up `postgres`, the backend (runs `prisma migrate deploy` then `node dist/main`), and the frontend (nginx serving the built SPA and proxying `/api` + `/socket.io`), each with health checks.

### 2.4 Demo credentials

Seeded by `prisma/seed.ts` (idempotent; resets these passwords with bcrypt 12 rounds and marks the users `emailVerified`):

| Role | Email | Password |
|------|-------|----------|
| Admin | `admin@telemedicine.com` | `admin123` |
| Doctor | `dr.smith@telemedicine.com` | `doctor123` |
| Patient | `patient1@test.com` | `patient123` |

---

## 3. Project structure

### 3.1 Backend (`telemedicine-backend/src`)

Feature modules are self-contained NestJS modules. Cross-cutting concerns live under `common/`.

```
src/
├── main.ts                 # Bootstrap: StructuredLogger, configureApp(), Swagger, listen
├── app.setup.ts            # configureApp(): helmet, compression, CORS, ValidationPipe,
│                           #   global filter/interceptors, /api prefix, URI versioning, shutdown hooks
├── app.module.ts           # Root module: ConfigModule(validate), ThrottlerModule, feature modules,
│                           #   global ThrottlerGuard, RequestContextMiddleware
│
├── auth/                   # Register/login/refresh/logout, email verify, password reset
│   ├── auth.controller.ts  #   @Throttle(auth) — stricter rate limit
│   ├── auth.service.ts
│   ├── dto/                #   RegisterDto, LoginDto, auth-tokens.dto.ts
│   ├── guards/             #   jwt-auth.guard.ts, roles.guard.ts
│   └── strategies/         #   jwt.strategy.ts (loads user, strips password)
│
├── users/                  # Profile (GET/PATCH /users/me, GET /users/:id self-or-admin)
├── doctors/                # Doctor profiles, availability, specializations
├── appointments/           # Booking + status STATE MACHINE (appointment-status.ts)
├── prescriptions/          # Create + PDF download (pdfkit)
├── payments/               # Stripe + demo fallback, webhook, refund, idempotency, audit
├── chat/                   # ChatGateway (namespace /chat)
├── notifications/          # NotificationsGateway (namespace /notifications) + producers
├── admin/                  # Dashboard, doctor approvals, user management, payments
├── health/                 # GET /health (liveness), GET /health/ready (SELECT 1)
├── mail/                   # MailService (nodemailer; dev "log" fallback when MAIL_* unset)
├── prisma/                 # PrismaService / PrismaModule
├── config/                 # env.validation.ts (fail-fast env contract)
├── test-support/           # factories.ts (test data builders)
│
└── common/                 # ⭐ Cross-cutting building blocks (read these first)
    ├── constants/app.constants.ts       # pagination/rate-limit/token constants, header names
    ├── decorators/                      # @CurrentUser(), @Roles()
    ├── dto/                             # PaginationQueryDto, PaginatedResult/paginated()
    ├── errors/                          # ErrorCode enum, DomainException
    ├── filters/all-exceptions.filter.ts # → standard error envelope
    ├── interceptors/                    # TransformInterceptor (success envelope), LoggingInterceptor
    ├── logging/structured-logger.service.ts  # JSON-per-line logger
    ├── middleware/request-context.middleware.ts  # x-request-id / x-correlation-id
    ├── types/authenticated-user.ts      # shape of req.user
    ├── audit/                           # AuditService + @Global() AuditModule
    └── ws/ws-auth.ts                    # JWT auth for Socket.IO handshakes
```

### 3.2 Frontend (`telemedicine-frontend/src`)

```
src/
├── main.jsx                # Root render: ErrorBoundary → QueryClientProvider → ThemeProvider → App
├── App.jsx                 # BrowserRouter, AuthProvider, lazy-loaded routes (code splitting)
├── index.css               # Tailwind v4 entry; class-based `dark` variant
│
├── services/api.js         # ⭐ axios instance: baseURL /api/v1, token attach,
│                           #   envelope unwrap + transparent refresh-on-401, typed API functions
├── lib/queryClient.js      # Shared TanStack Query client (staleTime 30s, retry 1)
├── hooks/useDoctors.js     # Example React Query hooks (useDoctors, useSpecializations)
│
├── context/
│   ├── AuthContext.jsx     # user/loading state, loginUser/logout, token persistence
│   └── ThemeContext.jsx    # light/dark, toggles `dark` class on <html>
│
├── components/
│   ├── common/             # ErrorBoundary, LoadingSpinner, ProtectedRoute
│   ├── layout/             # DashboardLayout, Navbar, Sidebar
│   ├── chat/ChatRoom.jsx
│   └── payment/PaymentModal.jsx
│
├── pages/                  # Route components grouped by area
│   ├── auth/               # Login, Register, ForgotPassword, ResetPassword, VerifyEmail
│   ├── patient/            # Dashboard, Appointments, Prescriptions, Payments, Chat
│   ├── doctor/             # Dashboard, Appointments, Profile, Availability, Chat
│   ├── admin/              # Dashboard, DoctorApprovals, Users, Payments
│   └── (root) Landing, DoctorsList, DoctorDetail, Notifications
│
└── utils/uiClasses.js      # Shared Tailwind class maps
```

---

## 4. Conventions

These are the patterns every backend change is expected to follow. They keep the API consistent, secure, and observable.

### 4.1 Module layout

Every feature is a NestJS module with a consistent shape:

```
<feature>/
├── <feature>.module.ts       # @Module: imports, controllers, providers, exports
├── <feature>.controller.ts   # HTTP surface; guards/decorators; delegates to service
├── <feature>.service.ts      # Business logic; talks to PrismaService
└── dto/                      # Request DTOs (class-validator + @nestjs/swagger)
```

Modules import what they consume and `export` services that other modules need. For example `AppointmentsModule` imports `NotificationsModule` and exports `AppointmentsService` (`src/appointments/appointments.module.ts`). Controllers stay thin — validation via DTOs and guards, then a single service call.

### 4.2 DTO validation

DTOs use `class-validator` decorators plus `@nestjs/swagger` decorators for documentation. The global `ValidationPipe` (in `app.setup.ts`) is configured with:

```ts
new ValidationPipe({
  whitelist: true,             // strip properties not in the DTO
  transform: true,             // instantiate the DTO class + coerce types
  forbidNonWhitelisted: true,  // 400 if the body has unknown properties
  transformOptions: { enableImplicitConversion: true },
})
```

Example (`src/appointments/dto/create-appointment.dto.ts`):

```ts
export class CreateAppointmentDto {
  @ApiProperty({ example: 'doctor-uuid-here' })
  @IsString()
  @IsNotEmpty()
  doctorId: string;

  @ApiProperty({ example: '2026-04-10' })
  @IsDateString()
  date: string;

  @ApiProperty({ example: '10:00' })
  @IsString()
  @IsNotEmpty()
  time: string;

  @ApiProperty({ example: 'I have been having chest pain...' })
  @IsString()
  notes?: string;
}
```

Because `forbidNonWhitelisted` is on, any client that sends fields not declared on the DTO gets a `400` — do not rely on undeclared body fields.

### 4.3 The success envelope

Every successful JSON response is wrapped by `TransformInterceptor` (`src/common/interceptors/transform.interceptor.ts`). Handlers return **plain data**; the interceptor wraps it:

```jsonc
{
  "success": true,
  "data": { /* whatever the handler returned */ },
  "meta": { /* optional */ },
  "timestamp": "2026-07-01T12:00:00.000Z",
  "path": "/api/v1/appointments/123",
  "requestId": "…"
}
```

Rules:

- Return raw domain objects/arrays from handlers — **do not** hand-build the envelope.
- Routes that stream via `@Res()` (e.g. the prescription PDF download) bypass the envelope because Nest does not serialize their return value.

### 4.4 Pagination DTO and paginated results

List endpoints accept `PaginationQueryDto` (`src/common/dto/pagination-query.dto.ts`) and services return a `PaginatedResult` built with the `paginated()` helper (`src/common/dto/paginated-result.ts`).

`PaginationQueryDto` provides `page` (default 1), `limit` (default 20, max 100), `search`, `sortBy`, `sortOrder` (`asc`/`desc`, default `desc`), plus convenience getters `skip` and `take` for Prisma. Defaults live in `src/common/constants/app.constants.ts`.

Service side (from `AppointmentsService.findPatientAppointments`):

```ts
const [total, items] = await this.prisma.$transaction([
  this.prisma.appointment.count({ where }),
  this.prisma.appointment.findMany({ where, orderBy: { date: 'desc' }, skip: query.skip, take: query.take }),
]);
return paginated(items, total, query.page, query.limit);
```

`TransformInterceptor` detects the `PaginatedResult` shape (via `isPaginatedResult`) and lifts `items` onto `data` while moving pagination info to `meta.pagination`, so clients always receive an array on `data`:

```jsonc
{
  "success": true,
  "data": [ /* items */ ],
  "meta": { "pagination": { "total": 42, "page": 1, "limit": 20, "totalPages": 3 } },
  "timestamp": "…", "path": "…", "requestId": "…"
}
```

### 4.5 The error envelope and error codes

All thrown errors are caught by the global `AllExceptionsFilter` (`src/common/filters/all-exceptions.filter.ts`) and rendered as:

```jsonc
{
  "success": false,
  "statusCode": 400,
  "errorCode": "SLOT_UNAVAILABLE",
  "message": "This time slot is already booked",
  "errors": [ /* optional: class-validator messages */ ],
  "timestamp": "…", "path": "…", "requestId": "…"
}
```

Key behaviours:

- Clients should branch on the stable, machine-readable `errorCode`, **not** on `message`.
- class-validator failures are collapsed to `errorCode: VALIDATION_ERROR`, `message: "Validation failed"`, with the individual messages in `errors`.
- Unknown/unexpected errors return `INTERNAL_ERROR` with a generic message — internal details and stack traces are **never** leaked to clients. 5xx errors log with a stack; 4xx log a warning line.

`ErrorCode` (the single source of truth, `src/common/errors/error-codes.ts`):

| Category | Codes |
|----------|-------|
| Generic | `INTERNAL_ERROR`, `VALIDATION_ERROR`, `NOT_FOUND`, `BAD_REQUEST`, `CONFLICT`, `RATE_LIMITED` |
| Auth / access | `UNAUTHENTICATED`, `INVALID_CREDENTIALS`, `ACCOUNT_DEACTIVATED`, `TOKEN_EXPIRED`, `TOKEN_INVALID`, `FORBIDDEN`, `EMAIL_TAKEN` |
| Domain | `DOCTOR_NOT_APPROVED`, `SLOT_UNAVAILABLE`, `INVALID_STATUS_TRANSITION`, `PRESCRIPTION_EXISTS`, `PAYMENT_ALREADY_COMPLETED`, `PAYMENT_NOT_FOUND` |

### 4.6 DomainException

For business-rule failures, throw a `DomainException` (`src/common/errors/domain.exception.ts`) so the response carries a stable `errorCode`. It extends `HttpException` and defaults to HTTP 400:

```ts
throw new DomainException(
  ErrorCode.SLOT_UNAVAILABLE,
  'This time slot is already booked',
  // HttpStatus defaults to BAD_REQUEST; pass a third arg to override
);
```

Guidance:

- Use `DomainException` + a specific `ErrorCode` for anything a client should be able to detect programmatically (slot conflicts, invalid transitions, unapproved doctor, etc.).
- Plain Nest exceptions (`NotFoundException`, `ForbiddenException`, `UnauthorizedException`) are fine for generic cases; the filter maps their status to a default code (`NOT_FOUND`, `FORBIDDEN`, `UNAUTHENTICATED`, …).
- If a new business rule needs its own code, add it to the `ErrorCode` enum first.

### 4.7 AuthenticatedUser and `@CurrentUser()`

After JWT auth, `req.user` is an `AuthenticatedUser` (`src/common/types/authenticated-user.ts`) — deliberately **without** the password hash or other sensitive columns. `JwtStrategy.validate()` loads the user with an explicit `select` and returns exactly this shape:

```ts
interface AuthenticatedUser {
  id: string; email: string; firstName: string; lastName: string;
  phone: string | null; avatar: string | null;
  role: Role; isActive: boolean;
  doctorProfile?: { id: string; specialization: string; isApproved: boolean } | null;
}
```

Read it in handlers with the `@CurrentUser()` param decorator (`src/common/decorators/current-user.decorator.ts`):

```ts
findOne(@CurrentUser() user: AuthenticatedUser) { … }      // full user
create(@CurrentUser('id') patientId: string) { … }         // a single field
```

The strategy filters out soft-deleted (`deletedAt`) and inactive (`isActive === false`) users at authentication time.

### 4.8 Guards and decorators (authorization)

Two layers, applied with `@UseGuards`:

| Guard | Source | Purpose |
|-------|--------|---------|
| `JwtAuthGuard` | `src/auth/guards/jwt-auth.guard.ts` | Validates the bearer JWT (Passport `jwt` strategy), populates `req.user` |
| `RolesGuard` | `src/auth/guards/roles.guard.ts` | Reads `@Roles(...)` metadata and checks `user.role` is allowed |

`@Roles()` (`src/common/decorators/roles.decorator.ts`) sets metadata read by `RolesGuard` via `Reflector`. If no roles are declared, `RolesGuard` allows through (so use it together with `JwtAuthGuard`).

Typical controller pattern (from `AppointmentsController`):

```ts
@ApiTags('Appointments')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard)                 // class-level: every route requires auth
@Controller('appointments')
export class AppointmentsController {
  @Post()
  @UseGuards(RolesGuard)                  // route-level role restriction
  @Roles(Role.PATIENT)
  create(@CurrentUser('id') patientId: string, @Body() dto: CreateAppointmentDto) { … }
}
```

Roles are `PATIENT`, `DOCTOR`, `ADMIN` (from the Prisma `Role` enum). Beyond role checks, services enforce **ownership / IDOR protection** — e.g. `AppointmentsService.assertParticipant()` verifies the caller is a party to the appointment (or an admin) before returning it. Follow this pattern for any resource that belongs to a specific user.

> **Rate limiting** is enforced globally by a `ThrottlerGuard` registered as an `APP_GUARD` in `app.module.ts` (~120 req/min). Auth routes are stricter via a class-level `@Throttle({ default: { limit: AUTH_RATE_LIMIT_MAX, ttl: RATE_LIMIT_TTL_MS } })` (~10 req/min) on `AuthController`. The Stripe webhook uses `@SkipThrottle`.

### 4.9 Structured logging

Logging is JSON-per-line for easy ingestion by log shippers.

- `StructuredLogger` (`src/common/logging/structured-logger.service.ts`) is registered app-wide via `app.useLogger(...)` in `main.ts`, so every `new Logger(context)` call — including framework logs — is serialized as structured JSON. Verbosity is controlled by `LOG_LEVEL` (`error | warn | log | debug | verbose`).
- `LoggingInterceptor` (`src/common/interceptors/logging.interceptor.ts`) emits one access-log line per HTTP request with `method`, `path`, `statusCode`, `durationMs`, `requestId`, and (if authenticated) `userId`/`role`.
- `RequestContextMiddleware` (`src/common/middleware/request-context.middleware.ts`) assigns an `x-request-id` (honouring an inbound one), derives/echoes `x-correlation-id`, and echoes both back as response headers. `getRequestId(req)` reads it — it is included in every log line and every response envelope.

To log inside a service, use a scoped Nest logger and log JSON payloads:

```ts
private readonly logger = new Logger('Payments');
this.logger.log(JSON.stringify({ msg: 'payment confirmed', paymentId }));
```

### 4.10 Audit logging

`AuditService` (`src/common/audit/audit.service.ts`) writes an **append-only** trail to the `audit_logs` table for security- and PHI-relevant actions. `AuditModule` is `@Global()`, so any provider can inject `AuditService` without importing the module.

Writes are **best-effort** — an audit failure is logged loudly but never breaks the primary operation.

Usage (from `PaymentsService.confirm`):

```ts
constructor(/* … */ private audit: AuditService) {}

await this.audit.record({
  userId,
  action: 'PAYMENT_COMPLETED',
  entity: 'Payment',
  entityId: payment.id,
  metadata: { amount: payment.amount },
});
```

The `AuditEntry` fields are `userId?`, `action`, `entity`, `entityId?`, `metadata?` (JSON), `ip?`. Record an audit entry for any state change touching payments, PHI, or access-control decisions. Payments and admin flows already do this alongside a `Notification`.

---

## 5. Adding a new endpoint / module end-to-end

This walkthrough follows the exact conventions above. Suppose we add a `reviews` module (patients leave a review after an appointment).

### Step 1 — Scaffold the module

```bash
cd /home/ttpl-lnv14-017/Documents/Telemedicine/telemedicine-backend
npx nest g module reviews
npx nest g controller reviews --no-spec
npx nest g service reviews --no-spec
```

### Step 2 — Model the data (Prisma)

Add the model to `prisma/schema.prisma` following existing conventions: index FK columns, add `deletedAt` if the entity supports soft delete, and add audit columns (`createdBy`) where appropriate. Then generate a migration:

```bash
npm run db:migrate     # prisma migrate dev — creates + applies a migration locally
npm run db:generate    # regenerate the Prisma client (types)
```

### Step 3 — Define the DTO

`src/reviews/dto/create-review.dto.ts` — class-validator + swagger decorators, mirroring `CreateAppointmentDto`:

```ts
export class CreateReviewDto {
  @ApiProperty({ example: 'appointment-uuid' })
  @IsString() @IsNotEmpty()
  appointmentId: string;

  @ApiProperty({ minimum: 1, maximum: 5, example: 5 })
  @IsInt() @Min(1) @Max(5)
  rating: number;

  @ApiPropertyOptional()
  @IsOptional() @IsString()
  comment?: string;
}
```

### Step 4 — Service (business logic)

Inject `PrismaService` (and `AuditService`/`NotificationsService` if needed). Enforce ownership. Throw `DomainException` with an `ErrorCode` for rule violations. Return plain data or a `paginated(...)` result for lists.

```ts
@Injectable()
export class ReviewsService {
  constructor(private prisma: PrismaService, private audit: AuditService) {}

  async create(patientId: string, dto: CreateReviewDto) {
    const appt = await this.prisma.appointment.findFirst({
      where: { id: dto.appointmentId, patientId, deletedAt: null },
    });
    if (!appt) throw new NotFoundException('Appointment not found');
    if (appt.status !== 'COMPLETED') {
      throw new DomainException(ErrorCode.BAD_REQUEST, 'Can only review completed appointments');
    }
    const review = await this.prisma.review.create({ data: { ...dto, patientId } });
    await this.audit.record({ userId: patientId, action: 'REVIEW_CREATED', entity: 'Review', entityId: review.id });
    return review; // envelope added automatically
  }
}
```

### Step 5 — Controller (HTTP surface)

Apply guards/decorators, keep it thin, delegate to the service. Add Swagger decorators so it appears in `/api/docs`.

```ts
@ApiTags('Reviews')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard)
@Controller('reviews')
export class ReviewsController {
  constructor(private reviews: ReviewsService) {}

  @Post()
  @UseGuards(RolesGuard)
  @Roles(Role.PATIENT)
  @ApiOperation({ summary: 'Leave a review for a completed appointment' })
  create(@CurrentUser('id') patientId: string, @Body() dto: CreateReviewDto) {
    return this.reviews.create(patientId, dto);
  }
}
```

### Step 6 — Register the module

Add `ReviewsModule` to the `imports` array in `src/app.module.ts`.

### Step 7 — Test

Add a unit spec (`*.spec.ts`) next to the service and, if it touches the HTTP contract, extend the e2e suite. Run:

```bash
npm test          # unit
npm run test:e2e  # e2e
```

Because global prefix + versioning are applied in `app.setup.ts`, the route is automatically served at `POST /api/v1/reviews` — no extra routing config needed.

### End-to-end request flow

```mermaid
sequenceDiagram
    participant C as Client
    participant MW as RequestContextMiddleware
    participant TG as ThrottlerGuard
    participant JG as JwtAuthGuard
    participant RG as RolesGuard
    participant VP as ValidationPipe
    participant Ctl as Controller
    participant Svc as Service (Prisma)
    participant TI as TransformInterceptor
    participant EF as AllExceptionsFilter

    C->>MW: HTTP request (Bearer JWT)
    MW->>MW: assign x-request-id / x-correlation-id
    MW->>TG: check rate limit
    TG->>JG: validate JWT -> req.user (AuthenticatedUser)
    JG->>RG: check @Roles(...)
    RG->>VP: validate + transform DTO (whitelist)
    VP->>Ctl: typed args (@CurrentUser, @Body, @Query)
    Ctl->>Svc: business logic + ownership checks
    alt success
        Svc-->>TI: plain data / PaginatedResult
        TI-->>C: { success:true, data, meta?, timestamp, path, requestId }
    else thrown error
        Svc-->>EF: DomainException / HttpException
        EF-->>C: { success:false, statusCode, errorCode, message, ... }
    end
```

---

## 6. Frontend API layer: envelope unwrap + transparent refresh

Everything HTTP goes through `src/services/api.js`, a single axios instance with `baseURL = '/api/v1'`.

### 6.1 Request interceptor — attach the token

```js
API.interceptors.request.use((config) => {
  const token = localStorage.getItem('token');
  if (token) config.headers.Authorization = `Bearer ${token}`;
  return config;
});
```

### 6.2 Response interceptor — unwrap the envelope

On success, the interceptor unwraps the standard envelope so callers get the payload directly on `response.data`, and stashes pagination/meta on `response.meta`:

```js
if (body && body.success === true && 'data' in body) {
  response.meta = body.meta;   // -> pagination lives here for lists
  response.data = body.data;   // -> callers use response.data as the payload
}
```

So a component does `const doctors = (await getDoctors()).data;` and receives the array, not the envelope. For paginated lists, read `response.meta.pagination`.

### 6.3 Transparent refresh-on-401

When a non-auth request returns `401` and a `refreshToken` is present, the interceptor performs a **one-shot** refresh and retries the original request. Concurrent 401s share a single in-flight refresh via `refreshPromise`. On refresh failure (or a 401 with no refresh token) it clears the session and redirects to `/login`.

```mermaid
flowchart TD
    A[Request via API] --> B{Response OK?}
    B -- yes --> C[Unwrap envelope: data + meta] --> Z[Return to caller]
    B -- 401 --> D{refreshToken present & not /auth/* & not already retried?}
    D -- no --> E[clearSessionAndRedirect -> /login]
    D -- yes --> F[POST /auth/refresh - shared refreshPromise]
    F -- success --> G[Store new access+refresh tokens] --> H[Retry original request] --> Z
    F -- failure --> E
```

Auth persistence lives in `AuthContext` (`src/context/AuthContext.jsx`): `loginUser()` stores the access token, refresh token, and user in `localStorage`; on mount it calls `getProfile()` to hydrate `user`; `logout()` makes a best-effort `POST /auth/logout` to revoke the refresh token, then clears local state. `ProtectedRoute` (`src/components/common/ProtectedRoute.jsx`) waits for `loading`, redirects unauthenticated users to `/login`, and enforces `roles`.

### 6.4 Typed API functions

`api.js` exports one function per endpoint (grouped by feature: Auth, Users, Doctors, Appointments, Prescriptions, Payments, Notifications, Admin). **Always add new calls here** rather than calling axios ad hoc in components. Examples:

```js
export const login = (data) => API.post('/auth/login', data);
export const getDoctor = (id) => API.get(`/doctors/${id}`);
export const bookAppointment = (data) => API.post('/appointments', data);
export const downloadPrescriptionPdf = (id) =>
  API.get(`/prescriptions/${id}/pdf`, { responseType: 'blob' }); // PDF bypasses the envelope
```

---

## 7. Adding a React Query hook

Server state is managed with TanStack Query. The shared client (`src/lib/queryClient.js`) defaults to `staleTime: 30_000`, `refetchOnWindowFocus: false`, `retry: 1`, and is provided at the root in `main.jsx`.

Wrap an `api.js` function in a hook (see `src/hooks/useDoctors.js` for the reference):

```js
import { useQuery } from '@tanstack/react-query';
import { getDoctors } from '../services/api';

export function useDoctors(specialization) {
  return useQuery({
    queryKey: ['doctors', specialization || 'all'],  // stable, serializable key
    queryFn: async () => (await getDoctors(specialization || undefined)).data,
  });
}
```

Conventions:

- **Query keys** are arrays whose first element names the resource; append filters that should invalidate/segment the cache (`['doctors', specialization]`).
- The `queryFn` calls an exported `api.js` function and returns `.data` (already unwrapped by the response interceptor).
- For writes, use `useMutation` and call `queryClient.invalidateQueries({ queryKey: [...] })` in `onSuccess` to refresh affected lists.

---

## 8. Coding standards (ESLint / Prettier)

### 8.1 Backend

- **ESLint**: `eslint.config.mjs` — flat config using `@eslint/js` recommended + `typescript-eslint` `recommendedTypeChecked` + `eslint-plugin-prettier/recommended`. Notable rule tweaks: `@typescript-eslint/no-explicit-any` off, `no-floating-promises` and `no-unsafe-argument` as warnings, Prettier violations are errors (`endOfLine: 'auto'`). Type-safety rules are relaxed for test files (`**/*.spec.ts`, `test/**`, `src/test-support/**`).
- **Prettier**: `.prettierrc` — `singleQuote: true`, `trailingComma: 'all'`.
- Commands: `npm run lint` (ESLint with `--fix`), `npm run format` (Prettier write).

### 8.2 Frontend

- **ESLint**: `eslint.config.js` — flat config with `@eslint/js` recommended, `eslint-plugin-react-hooks` (flat recommended), and `eslint-plugin-react-refresh` (vite). Notable rule: `no-unused-vars` errors, but ignores variables matching `^[A-Z_]` (constants/components). `dist`, `e2e`, and `playwright.config.js` are ignored.
- Command: `npm run lint`.

> There is no Prettier config committed for the frontend; follow the existing file style (2-space indent, single quotes, JSX conventions already in `src/`).

---

## 9. npm scripts reference

### 9.1 Backend (`telemedicine-backend/package.json`)

| Script | Command | Purpose |
|--------|---------|---------|
| `build` | `nest build` | Compile to `dist/` |
| `start` | `nest start` | Run once |
| `start:dev` | `nest start --watch` | Dev server, hot reload |
| `start:debug` | `nest start --debug --watch` | Dev + inspector |
| `start:prod` | `node dist/main` | Run compiled build |
| `lint` | `eslint "{src,apps,libs,test}/**/*.ts" --fix` | Lint + auto-fix |
| `format` | `prettier --write "src/**/*.ts" "test/**/*.ts"` | Format |
| `test` | `jest` | Unit tests |
| `test:watch` | `jest --watch` | Unit tests, watch |
| `test:cov` | `jest --coverage` | Coverage report |
| `test:debug` | `node --inspect-brk … jest --runInBand` | Debug tests |
| `test:e2e` | `jest --config ./test/jest-e2e.json` | End-to-end tests |
| `db:migrate` | `npx prisma migrate dev` | Create + apply migration (dev) |
| `db:seed` | `npx prisma db seed` | Seed demo data (idempotent) |
| `db:studio` | `npx prisma studio` | Prisma Studio GUI |
| `db:generate` | `npx prisma generate` | Regenerate Prisma client |

> For production/CI apply of committed migrations, use `npx prisma migrate deploy` (also what the backend Dockerfile runs).

### 9.2 Frontend (`telemedicine-frontend/package.json`)

| Script | Command | Purpose |
|--------|---------|---------|
| `dev` | `vite` | Dev server (`:5173`, proxies `/api` + `/socket.io`) |
| `build` | `vite build` | Production build |
| `lint` | `eslint .` | Lint |
| `preview` | `vite preview` | Preview a production build |

---

## 10. Realtime (Socket.IO) note

Both gateways — `ChatGateway` (namespace `/chat`) and `NotificationsGateway` (namespace `/notifications`) — authenticate the socket handshake with the **same JWT** as the REST API, via `authenticateSocket()` in `src/common/ws/ws-auth.ts`. The token is read from `handshake.auth.token` (preferred) or `handshake.query.token`. Sender identity is derived **server-side** from the verified token — never trust a client-supplied `userId`. When adding realtime features, reuse `authenticateSocket()` and gate connections on a non-null `WsUser`.

---

## 11. Testing quick reference

- **Unit** (`*.spec.ts` alongside sources): `npm test`. Test data builders live in `src/test-support/factories.ts`.
- **E2E** (`test/app.e2e-spec.ts`): `npm run test:e2e`. Because e2e reuses `configureApp()` from `app.setup.ts`, it exercises the exact same prefix, versioning, validation, envelope, and error-handling as production. It hits `/api/v1/health`, readiness, and asserts the auth error envelopes.
- **API sandbox**: Swagger UI at `http://localhost:3000/api/docs`; a Postman collection is at `/home/ttpl-lnv14-017/Documents/Telemedicine/postman/telemedicine.postman_collection.json`.
- **Frontend E2E**: Playwright scaffold under `telemedicine-frontend/e2e` + `playwright.config.js`.

---

## 12. Where to look first (cheat sheet)

| I want to… | Read |
|------------|------|
| Understand the response shape | `src/common/interceptors/transform.interceptor.ts` |
| Understand error handling | `src/common/filters/all-exceptions.filter.ts`, `src/common/errors/error-codes.ts` |
| Throw a business error | `src/common/errors/domain.exception.ts` |
| Paginate a list | `src/common/dto/pagination-query.dto.ts`, `paginated-result.ts` |
| Read the current user | `src/common/decorators/current-user.decorator.ts`, `types/authenticated-user.ts` |
| Protect a route | `src/auth/guards/*.ts`, `src/common/decorators/roles.decorator.ts` |
| See a canonical module | `src/appointments/**` (controller + service + state machine) |
| Add audit logging | `src/common/audit/audit.service.ts` |
| Global app config | `src/app.setup.ts`, `src/main.ts`, `src/app.module.ts` |
| Call the API from React | `src/services/api.js` |
| Cache server state | `src/lib/queryClient.js`, `src/hooks/useDoctors.js` |
