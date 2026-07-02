# Shared (cross-cutting)

## Purpose
Framework-level building blocks shared by every business module: the standard response/error envelope, structured logging and request tracing, pagination, RBAC/auth helpers, the audit trail, and test factories. This layer has no controllers and emits no domain events.

## Responsibilities
- Enforce the standard success/error response envelope across all REST endpoints.
- Provide request correlation (request/correlation ids) and structured JSON logging.
- Centralize error taxonomy (`ErrorCode`) and the `DomainException` type.
- Standardize pagination query parsing and paginated result shaping.
- Supply auth glue: `AuthenticatedUser` type, `@CurrentUser` / `@Roles` decorators, WebSocket JWT auth.
- Persist a best-effort, append-only audit trail for security/PHI-relevant actions.
- Hold app-wide constants and lightweight test data builders.

## Structure

| Path | Description |
|------|-------------|
| `audit/audit.service.ts` | `AuditService.record()` writes append-only `auditLog` rows; failures are logged, never thrown. |
| `audit/audit.module.ts` | `@Global()` module exporting `AuditService`. |
| `constants/app.constants.ts` | Header/req keys, pagination defaults, token TTLs, bcrypt rounds, rate limits, `WEEK_DAYS`, `TIME_HHMM` regex. |
| `decorators/current-user.decorator.ts` | `@CurrentUser()` param decorator; injects `req.user` (or one field). |
| `decorators/roles.decorator.ts` | `@Roles(...Role)` metadata setter (`ROLES_KEY`) consumed by the RBAC guard. |
| `dto/pagination-query.dto.ts` | `PaginationQueryDto` (page/limit/search/sortBy/sortOrder) with `skip`/`take` getters. |
| `dto/paginated-result.ts` | `PaginatedResult<T>`, `paginated()` builder, `isPaginatedResult()` guard. |
| `dto/paginated-result.spec.ts` | Unit tests for the pagination helpers. |
| `errors/error-codes.ts` | `ErrorCode` enum — stable machine-readable codes for the error envelope. |
| `errors/domain.exception.ts` | `DomainException` — `HttpException` carrying an `errorCode` + status. |
| `filters/all-exceptions.filter.ts` | `AllExceptionsFilter` — maps any error to the error envelope; logs stack for 5xx only. |
| `interceptors/transform.interceptor.ts` | `TransformInterceptor` — wraps success responses in the envelope; lifts paginated `items` to `data` and pagination to `meta.pagination`. |
| `interceptors/logging.interceptor.ts` | `LoggingInterceptor` — one structured access-log line per request (method/path/status/duration/requestId/user). |
| `logging/structured-logger.service.ts` | `StructuredLogger` — JSON-per-line `LoggerService`; registered via `app.useLogger`. |
| `middleware/request-context.middleware.ts` | `RequestContextMiddleware` — assigns request/correlation ids, echoes headers; `getRequestId()` helper. |
| `types/authenticated-user.ts` | `AuthenticatedUser` — shape of `req.user` (no password/sensitive fields). |
| `ws/ws-auth.ts` | `authenticateSocket()` — verifies the REST JWT from a Socket.IO handshake. |
| `testing/factories.ts` | `buildUser` / `buildDoctor` / `buildAppointment` test fixtures. |

## Response envelopes
- Success (`TransformInterceptor`): `{ success: true, data, meta?, timestamp, path, requestId }`. Paginated payloads become `data: items[]` with `meta.pagination`. `@Res()` streaming routes bypass it.
- Error (`AllExceptionsFilter`): `{ success: false, statusCode, errorCode, message, errors?, timestamp, path, requestId }`. class-validator arrays collapse to `message: "Validation failed"` + `errors[]`.

## Key dependencies
- `infrastructure/database` — `AuditService` depends on `PrismaService`; `AuditEntry` uses `Prisma.InputJsonValue` and writes the `auditLog` model.
- `@prisma/client` — `Role`, `AppointmentStatus` enums used by decorators, types, and factories.
- `@nestjs/jwt` + `socket.io` — WebSocket auth.
- `class-validator` / `class-transformer` / `@nestjs/swagger` — pagination DTO validation and docs.
- Consumed globally: all modules apply these interceptors/filter/middleware (wired in the root/app module) and use `@CurrentUser`, `@Roles`, `PaginationQueryDto`, `paginated()`, `DomainException`, and `ErrorCode`.

## Notes / invariants
- Audit writes are best-effort and must never break the primary operation.
- `getRequestId()` is the single source of the id used in logs and both envelopes; ids round-trip via `x-request-id` / `x-correlation-id`.
- Clients should branch on `errorCode`, never on `message`; the filter never leaks stacks or internals for unknown errors (defaults to `INTERNAL_ERROR` / generic message).
- `TIME_HHMM` enforces zero-padded 24h times so slot comparisons stay lexicographically safe.
- `AuthenticatedUser` deliberately omits the password hash and other sensitive columns.
