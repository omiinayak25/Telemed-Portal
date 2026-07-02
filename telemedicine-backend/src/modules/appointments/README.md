# Appointments Module

## Purpose
Manages the appointment lifecycle between patients and doctors: booking, retrieval, and status transitions. Enforces availability-aware booking and a role-gated status state machine.

## Responsibilities
- Book appointments for patients against approved doctors, validating the requested slot falls within the doctor's declared weekly availability.
- List a patient's or doctor's own appointments (paginated).
- Fetch a single appointment, restricted to its participants or an admin.
- Transition appointment status through validated, role-aware moves.
- Emit domain events so notifications are created off the request path.

## Structure
| Path | Description |
|------|-------------|
| `appointments.module.ts` | NestJS module; declares controller + service, exports `AppointmentsService`. |
| `appointments.controller.ts` | Thin HTTP layer (`/appointments`), JWT-guarded, role checks per route. |
| `appointments.service.ts` | Application logic: booking, queries, status updates, event emission. |
| `domain/appointment-status.ts` | `canTransition(from, to, role)` — single source of truth for the status state machine. |
| `domain/availability.policy.ts` | Pure helpers: `weekdayOf(date)`, `isWithinWindow(time, start, end)` (end-exclusive). |
| `domain/events/appointment-created.event.ts` | `AppointmentCreatedEvent` (`appointment.created`). |
| `domain/events/appointment-status-changed.event.ts` | `AppointmentStatusChangedEvent` (`appointment.status_changed`). |
| `dto/create-appointment.dto.ts` | Booking payload: `doctorId`, `date`, `time` (HH:MM 24h), optional `notes`. |
| `dto/update-appointment-status.dto.ts` | `status` (validated `AppointmentStatus` enum). |
| `domain/*.spec.ts` | Unit tests for the state machine and availability policy. |

## HTTP Endpoints
All routes are under `/api/v1/appointments` and require a valid JWT (`JwtAuthGuard`).

| Method | Path | Auth / Role | Description |
|--------|------|-------------|-------------|
| POST | `/` | `PATIENT` | Book an appointment (current user is the patient). |
| GET | `/my/patient` | `PATIENT` | Current patient's appointments, paginated. |
| GET | `/my/doctor` | `DOCTOR` | Current doctor's appointments, paginated. |
| GET | `/:id` | Any authenticated (participant or `ADMIN` enforced in service) | Appointment details. |
| PATCH | `/:id/status` | Any authenticated (participant/admin + transition rules enforced in service) | Update status. |

## Domain Events
| Event | Constant | Emitted when | Payload |
|-------|----------|--------------|---------|
| `appointment.created` | `AppointmentCreatedEvent.EVENT` | Patient books an appointment | `appointmentId`, `doctorId`, `patientId`, `patientName`, `date`, `time` |
| `appointment.status_changed` | `AppointmentStatusChangedEvent.EVENT` | Status transition persists | `appointmentId`, `status`, `actorId`, `patientId`, `doctorId` |

Both are consumed by `NotificationsEventHandler` (`modules/notifications/notifications.events.ts`) via `@OnEvent` — decoupled through the global in-process event bus; no direct module dependency.

## Status State Machine (`canTransition`)
| From | To (allowed roles) |
|------|--------------------|
| `PENDING` | `CONFIRMED` (DOCTOR, ADMIN); `CANCELLED` (DOCTOR, PATIENT, ADMIN) |
| `CONFIRMED` | `IN_PROGRESS` (DOCTOR, ADMIN); `COMPLETED` (DOCTOR, ADMIN); `CANCELLED` (DOCTOR, PATIENT, ADMIN) |
| `IN_PROGRESS` | `COMPLETED` (DOCTOR, ADMIN) |
| `COMPLETED` / `CANCELLED` | terminal — no transitions |

## Key Dependencies
- **Infrastructure**: `infrastructure/database/prisma.service` (models `Appointment`, `User`, `DoctorProfile`, `Availability`).
- **Shared**: `errors/domain.exception` + `error-codes`, `dto/pagination-query.dto` + `paginated-result`, `decorators/roles` + `current-user`, `types/authenticated-user`, `constants/app.constants` (`WEEK_DAYS`, `TIME_HHMM`).
- **Auth module**: `JwtAuthGuard`, `RolesGuard`, `Role` (Prisma).
- **@nestjs/event-emitter**: `EventEmitter2` for domain events.

## Notes / Invariants
- Booking requires the doctor to exist, have `role = DOCTOR`, an approved profile (`isApproved`, not soft-deleted) — otherwise `DOCTOR_NOT_APPROVED`.
- Slot must fall inside the doctor's `Availability` window for that weekday, else `SLOT_UNAVAILABLE`; window is end-exclusive.
- Double-booking is prevented by a unique partial index on `(doctorId, date, time)`; a Prisma `P2002` maps to `SLOT_UNAVAILABLE`.
- Invalid transitions raise `INVALID_STATUS_TRANSITION`; non-participants (non-admin) raise `ForbiddenException`.
- Queries filter `deletedAt: null` (soft delete); `createdBy` / `updatedBy` are stamped for audit.
- A placeholder `meetingLink` (`meeting-<uuid8>`) is generated at creation time.
