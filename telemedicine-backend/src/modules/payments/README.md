# Payments Module

## Purpose
Handles appointment payments via Stripe: creating payment intents, confirming charges, issuing refunds, and processing Stripe webhooks. Operates in a Stripe-backed mode when a real `STRIPE_SECRET_KEY` is configured, and a self-contained **demo mode** otherwise.

## Responsibilities
- Create idempotent payment intents charged at the doctor's server-side consultation fee.
- Confirm payments (owner-only), verifying with Stripe before marking `COMPLETED`.
- Receive and verify Stripe webhooks as the server-authoritative source of payment status.
- Issue admin-only refunds on completed payments.
- Return a user's payment history.
- Write audit records and emit domain events for downstream notifications.

## Structure
| File | Description |
|------|-------------|
| `payments.controller.ts` | JWT-guarded REST endpoints for intent creation, confirmation, refund, and history. |
| `payments-webhook.controller.ts` | Public, unauthenticated Stripe webhook receiver (signature-verified, throttle-skipped, Swagger-excluded). |
| `payments.service.ts` | Application logic: Stripe/demo intent creation, confirmation, webhook handling, refunds, history. |
| `payments.module.ts` | Wires controllers + `PaymentsService`; exports the service. |
| `dto/create-payment.dto.ts` | `CreatePaymentDto` — `appointmentId`, `amount`, optional `idempotencyKey`. |
| `domain/events/payment-completed.event.ts` | `PaymentCompletedEvent` (`payment.completed`). |
| `domain/events/payment-refunded.event.ts` | `PaymentRefundedEvent` (`payment.refunded`). |

## HTTP Endpoints
All paths are under `/api/v1`. All require JWT (`JwtAuthGuard`) except the webhook.

| Method | Path | Auth / Role | Description |
|--------|------|-------------|-------------|
| POST | `/payments/create-intent` | JWT (patient owns appointment) | Create an idempotent payment intent; returns `{ payment, clientSecret, demo }`. |
| POST | `/payments/confirm/:transactionId` | JWT (payment owner) | Confirm payment; Stripe intent status is verified server-side when enabled. |
| POST | `/payments/:id/refund` | JWT + `RolesGuard` — `ADMIN` | Refund a `COMPLETED` payment. |
| GET | `/payments/my` | JWT | Current user's payment history (newest first). |
| POST | `/payments/webhook` | None (Stripe `stripe-signature` header) | Handle `payment_intent.succeeded` / `payment_intent.payment_failed`. |

## Domain Events
| Event | Constant | Emitted when | Payload |
|-------|----------|--------------|---------|
| Emitted | `payment.completed` | `confirmPayment` succeeds | `paymentId`, `userId`, `amount` |
| Emitted | `payment.refunded` | `refund` succeeds | `paymentId`, `userId`, `amount` |

Both are consumed by `NotificationsEventHandler` (`modules/notifications/notifications.events.ts`) to create user notifications off the request path.

## Key Dependencies
- **infrastructure/database** — `PrismaService` (`payment` and `appointment` models).
- **shared/audit** — `AuditService` records `PAYMENT_COMPLETED`, `PAYMENT_WEBHOOK_SUCCEEDED`, `PAYMENT_REFUNDED`.
- **shared/errors** — `DomainException` + `ErrorCode` (`PAYMENT_ALREADY_COMPLETED`, `PAYMENT_NOT_FOUND`, `BAD_REQUEST`).
- **shared/decorators / types** — `@CurrentUser`, `@Roles`, `AuthenticatedUser`.
- **modules/auth** — `JwtAuthGuard`, `RolesGuard`.
- `@nestjs/event-emitter`, `@nestjs/config`, `stripe`.

## Notes / Invariants
- The charge amount is **always** the doctor's server-side `doctorProfile.fee`, never the client-supplied `amount` (prevents price tampering / underpayment). Intent creation fails if the fee is unconfigured.
- Idempotency: intent uses a client key or falls back to `appt_<appointmentId>`; `Payment` is upserted on unique `appointmentId`, so retries never create duplicate charges.
- Payment status is server-authoritative: confirmation verifies the Stripe intent is `succeeded`, and webhooks are signature-verified via the raw request body.
- Re-paying a `COMPLETED` appointment is rejected; only `COMPLETED` payments may be refunded.
- **Demo mode** (no valid `sk_test_`/`sk_live_` key): synthesizes `demo_pi_*` / `demo_secret_*` / `demo_re_*` identifiers and short-circuits webhook verification (`{ received: true, demo: true }`).
</content>
</invoke>
