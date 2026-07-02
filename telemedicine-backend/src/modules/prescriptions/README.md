# Prescriptions Module

## Purpose
Lets doctors issue digital prescriptions against a completed appointment and lets authorized parties retrieve them, including a rendered PDF. One prescription per appointment.

## Responsibilities
- Create a prescription for an appointment (diagnosis, medicines, notes), enforcing doctor ownership and single-prescription-per-appointment.
- Retrieve prescriptions by appointment, by owning patient, or by id — with row-level authorization.
- Render a clinical-style PDF (PDFKit) for download.
- Emit a `prescription.issued` domain event for downstream notifications.

## Structure
| Path | Description |
|------|-------------|
| `prescriptions.module.ts` | Nest module; declares controller + service, exports `PrescriptionsService`. |
| `prescriptions.controller.ts` | Thin HTTP layer under `/api/v1/prescriptions`, JWT-guarded. |
| `prescriptions.service.ts` | Application logic: create, lookups, access checks, PDF generation, event emit. |
| `prescriptions.service.spec.ts` | Unit tests for `findById` authorization (IDOR protection). |
| `dto/create-prescription.dto.ts` | `CreatePrescriptionDto` — `appointmentId`, `diagnosis`, `medicines[]`, optional `notes`. |
| `domain/events/prescription-issued.event.ts` | `PrescriptionIssuedEvent` (`prescription.issued`). |

## HTTP Endpoints
All routes require a valid JWT (`JwtAuthGuard`). Base path: `/api/v1/prescriptions`.

| Method | Path | Auth / Role | Description |
|--------|------|-------------|-------------|
| POST | `/` | DOCTOR (`RolesGuard`) | Create a prescription for the doctor's own appointment. |
| GET | `/appointment/:appointmentId` | Authenticated + party check | Get the prescription for an appointment. |
| GET | `/my` | PATIENT (`RolesGuard`) | List the current patient's prescriptions (newest first). |
| GET | `/:id/pdf` | Authenticated + party check | Download the prescription as a PDF. |

Party check (`assertCanAccess`): only the appointment's patient, its doctor, or an `ADMIN` may read a prescription; others get `403`.

JSON responses use the standard envelope `{ success, data, meta?, timestamp, path, requestId }`. The PDF route writes directly via `@Res()` (`application/pdf`, `Content-Disposition: attachment`) and bypasses the envelope.

## Domain Events
| Event | Direction | Payload | Notes |
|-------|-----------|---------|-------|
| `prescription.issued` | Emitted on create | `prescriptionId`, `appointmentId`, `patientId`, `diagnosis` | Consumed by `NotificationsEventHandler.onPrescriptionIssued`, which creates a `PRESCRIPTION` notification for the patient off the request path. |

## Key Dependencies
- `infrastructure/database` — `PrismaService` (`appointment`, `prescription` models; joins patient/doctor + `doctorProfile`).
- `@nestjs/event-emitter` — `EventEmitter2` for emitting `prescription.issued`.
- `pdfkit` — PDF rendering in `generatePdf`.
- `modules/auth` — `JwtAuthGuard`, `RolesGuard`.
- `shared/decorators` — `@Roles`, `@CurrentUser`; `shared/types` — `AuthenticatedUser`.
- `shared/errors` — `DomainException` + `ErrorCode.PRESCRIPTION_EXISTS`.
- `modules/notifications` — consumer of the emitted event (no compile-time dependency here).

## Notes / Invariants
- One prescription per appointment: duplicate create throws `DomainException(PRESCRIPTION_EXISTS)`.
- A doctor can only prescribe for their own appointment (`403` otherwise); missing appointment → `404`.
- `medicines` is stored as JSON (`{ name, dosage, duration, instructions }[]`) and cast for PDF rendering; missing fields render as `-`.
- Read queries filter `deletedAt: null` (soft delete); `createdBy` records the issuing doctor.
