# Doctors Module

## Purpose
Manages doctor profiles and their weekly availability. Provides the public,
patient-facing catalogue of approved doctors and the doctor-facing endpoints for
maintaining one's own profile and time slots.

## Responsibilities
- Create/update (upsert) a `DoctorProfile` for a user with the `DOCTOR` role.
- Expose approved doctors as a paginated, searchable/filterable list.
- Serve a single doctor by profile ID and the distinct set of specializations.
- Let a doctor set (idempotent per weekday) and read their availability slots.
- Honor soft-delete: rejected profiles (`deletedAt` set) are hidden and are
  resurrected on resubmission.

## Structure
| File | Description |
|------|-------------|
| `doctors.module.ts` | Wires controller + service; exports `DoctorsService`. |
| `doctors.controller.ts` | Thin HTTP layer under `/doctors`; delegates to the service. |
| `doctors.service.ts` | Application logic; all persistence via `PrismaService`. |
| `dto/create-doctor-profile.dto.ts` | Validates specialization, experience, qualification, optional bio, fee. |
| `dto/set-availability.dto.ts` | Validates `day` (enum `WEEK_DAYS`) + `startTime`/`endTime` (`HH:MM` 24h). |

## HTTP Endpoints
Base path: `/api/v1/doctors`. Responses use the standard envelope.

| Method | Path | Auth / Role | Description |
|--------|------|-------------|-------------|
| GET | `/` | Public | Paginated list of approved doctors; optional `specialization` query + `search` (matches specialization, case-insensitive). |
| GET | `/specializations` | Public | Distinct specializations of approved doctors. |
| GET | `/:id` | Public | Single doctor by profile ID (includes user + availabilities); 404 if missing/soft-deleted. |
| POST | `/profile` | JWT, `DOCTOR` | Upsert the caller's doctor profile. |
| POST | `/availability` | JWT, `DOCTOR` | Upsert one weekday slot for the caller. |
| GET | `/my/availability` | JWT, `DOCTOR` | List the caller's availability slots. |

Protected routes use `JwtAuthGuard` + `RolesGuard` (`@Roles(Role.DOCTOR)`); the
user ID comes from `@CurrentUser('id')`, never from the request body.

## Domain Events
None emitted or consumed. This module holds no `domain/` folder and does not use
the event emitter.

## Data Models (Prisma)
- `DoctorProfile` — 1:1 with `User` (`userId` unique, cascade delete); fields
  `specialization`, `experience`, `qualification`, `bio?`, `fee`, `isApproved`
  (default `false`), soft-delete `deletedAt`.
- `Availability` — belongs to `DoctorProfile`; unique on `(doctorProfileId, day)`,
  which backs the idempotent slot upsert.

## Key Dependencies
| Dependency | Usage |
|------------|-------|
| `infrastructure/database` (`PrismaService`) | All data access. |
| `modules/auth` guards | `JwtAuthGuard`, `RolesGuard`. |
| `shared/decorators` | `Roles`, `CurrentUser`. |
| `shared/dto` | `PaginationQueryDto`, `paginated()` result helper. |
| `shared/constants/app.constants` | `WEEK_DAYS`, `TIME_HHMM`. |
| `@prisma/client` | `Role`, `Prisma` types. |

## Notes / Invariants
- New profiles start `isApproved: false`; list and specialization endpoints
  return **only** approved, non-soft-deleted profiles.
- `createProfile` re-checks the caller's `DOCTOR` role against the DB and throws
  `ForbiddenException` otherwise (defense in depth beyond the guard).
- `setAvailability`/`getAvailability` require an existing profile, else 404.
- `DoctorsService` is exported (module surface includes `findByUserId`) for reuse
  by other modules, though only `DoctorsModule` is currently registered (in
  `app.module.ts`).
</content>
</invoke>
