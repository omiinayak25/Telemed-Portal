# Notifications Module

## Purpose
Delivers in-app notifications to users. It reacts to domain events emitted by other
modules, persists a notification record, and pushes it to the recipient in real time
over WebSocket. It also exposes REST endpoints for the recipient to read and manage
their own notifications.

## Responsibilities
- Translate domain events (appointments, payments, prescriptions, admin) into user notifications, off the request path.
- Persist notifications and push them live to the owning user's socket room.
- Serve a user's recent notifications, unread count, and mark-as-read operations.

## Structure
| File | Description |
|------|-------------|
| `notifications.module.ts` | Wires providers/controller; imports `AuthModule` for `JwtService` (socket auth); exports `NotificationsService`. |
| `notifications.controller.ts` | Thin HTTP layer under `/notifications`, JWT-guarded; operates only on the current user's notifications. |
| `notifications.service.ts` | Application logic: create (persist + push), list, unread count, mark read / read-all. |
| `notifications.gateway.ts` | Socket.IO gateway (`/notifications` namespace); authenticates each socket and joins room `user:<id>`. |
| `notifications.events.ts` | `NotificationsEventHandler` — `@OnEvent` subscribers that build notifications from domain events. |

## HTTP Endpoints
Base path: `/api/v1/notifications`. All require a valid JWT (`JwtAuthGuard`); the acting user is taken from the token, so a user can only touch their own notifications.

| Method | Path | Auth | Description |
|--------|------|------|-------------|
| GET | `/` | JWT | Current user's 50 most recent notifications (newest first). |
| GET | `/unread-count` | JWT | Count of the user's unread notifications. |
| PATCH | `/:id/read` | JWT | Mark one notification (scoped to the user) as read. |
| PATCH | `/read-all` | JWT | Mark all of the user's unread notifications as read. |

## WebSocket
- Namespace `/notifications`, CORS `origin: true`, credentials enabled.
- On connect, `authenticateSocket` verifies the JWT from `handshake.auth.token` (or `query.token`) using `JWT_SECRET`; invalid tokens are disconnected.
- Authenticated sockets join room `user:<sub>`; the service emits event `notification` with the `Notification` payload into that room.

## Domain Events Consumed
The handler subscribes to events from other modules and creates a notification per event. Producers emit and return; delivery is async and best-effort.

| Event (constant) | Recipient | Notification type |
|------------------|-----------|-------------------|
| `appointment.created` | doctor | `APPOINTMENT` |
| `appointment.status_changed` | the counterparty (non-actor of patient/doctor) | `APPOINTMENT` |
| `payment.completed` | user | `PAYMENT` |
| `payment.refunded` | user | `PAYMENT` |
| `prescription.issued` | patient | `PRESCRIPTION` |
| `doctor.approved` | user | `GENERAL` |
| `doctor.rejected` | user | `GENERAL` |

This module emits no domain events.

## Key Dependencies
- **Infrastructure:** `PrismaService` (`infrastructure/database`) — reads/writes the `Notification` model (`NotificationType`: `APPOINTMENT | PAYMENT | PRESCRIPTION | GENERAL`).
- **Shared:** `authenticateSocket` (`shared/ws/ws-auth`), `@CurrentUser` decorator.
- **Modules:** `AuthModule` (`JwtService`, `JwtAuthGuard`); consumes events from `appointments`, `payments`, `prescriptions`, and `admin`.
- **Exports:** `NotificationsService` for other modules to create notifications directly.

## Notes / Invariants
- `create()` is best-effort: failures are logged and swallowed (returns `null`) so a delivery problem never breaks the triggering action.
- All queries are scoped by `userId`; mark-as-read uses `updateMany` with the user filter, so a mismatched id/owner is a no-op rather than an error.
- Notification creation happens outside the HTTP request path via the event handler, keeping producing modules decoupled from delivery.
