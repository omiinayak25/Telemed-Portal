# Admin Module

## Purpose
Back-office operations for platform administrators: a stats dashboard, doctor-onboarding approvals, user management, and payment oversight. Every endpoint is restricted to the `ADMIN` role.

## Responsibilities
- Aggregate platform-wide statistics (patients, doctors, appointments, revenue, pending approvals).
- Approve or reject (soft-delete) doctor profiles awaiting onboarding.
- List, search, and activate/deactivate users.
- List all payments with related user and appointment context.
- Write an audit trail for every state-changing action and emit domain events for downstream notification.

## Structure
| Path | Description |
|------|-------------|
| `admin.module.ts` | Declares `AdminController` and `AdminService` (no exports). |
| `admin.controller.ts` | Thin HTTP layer; all routes guarded and `ADMIN`-only. |
| `admin.service.ts` | Application logic: Prisma queries, audit records, event emission. |
| `domain/events/doctor-approved.event.ts` | `DoctorApprovedEvent` (`doctor.approved`) payload. |
| `domain/events/doctor-rejected.event.ts` | `DoctorRejectedEvent` (`doctor.rejected`) payload. |

## HTTP Endpoints
Base path: `/api/v1/admin`. All require a valid JWT and the `ADMIN` role (`JwtAuthGuard` + `RolesGuard` + `@Roles(ADMIN)`).

| Method | Path | Description |
|--------|------|-------------|
| GET | `/dashboard` | Dashboard stats + 10 most recent appointments. |
| GET | `/doctors/pending` | Unapproved doctor profiles (with user summary). |
| PATCH | `/doctors/:id/approve` | Approve a doctor profile (`isApproved = true`). |
| DELETE | `/doctors/:id/reject` | Reject a doctor profile (soft delete + unapprove). |
| GET | `/users` | Paginated, searchable users; optional `?role=` filter. |
| PATCH | `/users/:id/toggle-status` | Flip a user's `isActive` flag. |
| GET | `/payments` | Paginated payments with user + appointment/doctor context. |

List endpoints accept `PaginationQueryDto` (`page`, `limit`, `search`, `sortOrder`). `:id` for doctor routes is the `DoctorProfile` id; the actor id is taken from the JWT via `@CurrentUser('id')`.

## Domain Events
Emitted via `EventEmitter2`; consumed by `NotificationsEventHandler` (notifications module) off the request path.

| Event | Constant | Emitted by | Payload | Consumer action |
|-------|----------|------------|---------|-----------------|
| `doctor.approved` | `DoctorApprovedEvent.EVENT` | `approveDoctor` | `profileId, userId, actorId` | Notifies doctor their profile was approved. |
| `doctor.rejected` | `DoctorRejectedEvent.EVENT` | `rejectDoctor` | `profileId, userId, actorId` | Notifies doctor their application was not approved. |

This module consumes no events.

## Key Dependencies
- `infrastructure/database/PrismaService` — all data access (`user`, `doctorProfile`, `appointment`, `payment`).
- `shared/audit/AuditService` — records `DOCTOR_APPROVED`, `DOCTOR_REJECTED`, `USER_ACTIVATED`, `USER_DEACTIVATED`.
- `shared/dto` — `PaginationQueryDto`, `paginated()` result helper.
- `shared/decorators` — `Roles`, `CurrentUser`.
- `auth` module — `JwtAuthGuard`, `RolesGuard`.
- `@nestjs/event-emitter` — `EventEmitter2` for domain events.

## Notes / Invariants
- Reject is a soft delete: sets `deletedAt` and `isApproved = false` rather than hard-deleting, preserving audit history. All reads filter on `deletedAt: null`.
- Approve/reject require an existing non-deleted `DoctorProfile`, else `NotFoundException`.
- `getDashboardStats` counts revenue only from payments with `status = COMPLETED`.
- User listing selects a safe field subset (no password/credentials) and searches `firstName`/`lastName`/`email` case-insensitively.
- Audit record and event emission happen after the DB write completes; they are not wrapped in the same transaction.
