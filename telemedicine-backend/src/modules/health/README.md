# Health Module

## Purpose
Exposes liveness and readiness probes for orchestrators (Docker/Kubernetes) and load balancers. These endpoints let external systems decide whether the process is alive and whether it is ready to serve traffic (i.e. can reach its database).

## Responsibilities
- Report process liveness and uptime without touching any dependency.
- Report readiness by verifying database connectivity.
- Stay public and dependency-light so probes work even when auth or downstream services are degraded.

## Structure
| File | Description |
|------|-------------|
| `health.controller.ts` | Thin HTTP controller with the two probe endpoints; tracks `startedAt` at instantiation for uptime. |
| `health.module.ts` | Declares `HealthController`; no providers (relies on the global `PrismaModule`). |

This module has no `*.service.ts`, `domain/`, or `dto/` — the logic is trivial enough to live inline in the controller.

## HTTP Endpoints
All routes are versioned under `/api/v1/health` (global `api` prefix + URI versioning, default `1`).

| Method | Path | Auth | Description | Success response |
|--------|------|------|-------------|------------------|
| GET | `/api/v1/health` | Public | Liveness probe; never touches the DB. | `{ status: 'ok', uptimeSeconds }` |
| GET | `/api/v1/health/ready` | Public | Readiness probe; runs `SELECT 1` against PostgreSQL. | `{ status: 'ready', checks: { database: 'up' } }` |

- On readiness failure, throws `ServiceUnavailableException` (HTTP 503) with body `{ errorCode: 'DB_UNAVAILABLE', message: 'Database is not reachable' }`.
- No `@ApiBearerAuth`/guard decorators are applied; there is no global JWT guard, so both endpoints are unauthenticated. The global `ThrottlerGuard` (rate limiting) still applies.
- Responses are wrapped by the global `TransformInterceptor` into the standard envelope `{ success, data, meta?, timestamp, path, requestId }`; the payloads above are the `data` field.

## Domain Events
None emitted or consumed.

## Key Dependencies
| Dependency | Source | Usage |
|------------|--------|-------|
| `PrismaService` | `src/infrastructure/database` (`@Global` `PrismaModule`) | Runs `$queryRaw\`SELECT 1\`` for the readiness DB check. |
| `@nestjs/swagger` | shared/tooling | `@ApiTags('Health')` + `@ApiOperation` for OpenAPI docs. |
| `TransformInterceptor` / `AllExceptionsFilter` | `src/shared` (registered in `app.setup.ts`) | Standard response envelope and error shaping. |

## Notes / Invariants
- Liveness must remain dependency-free: it only reports `status: 'ok'` and `uptimeSeconds` derived from `startedAt`, so it stays green as long as the Node process runs.
- Readiness is the DB-gated signal; use it (not liveness) for load-balancer traffic gating so a DB outage sheds traffic without killing the pod.
- `uptimeSeconds` counts from controller construction (app boot), not from OS process start.
- No PII or authenticated data is returned, which is why the endpoints are intentionally public.
