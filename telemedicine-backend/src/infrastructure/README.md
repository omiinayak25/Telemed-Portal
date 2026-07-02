# Infrastructure Layer

## Purpose

Owns the platform's outbound technical integrations — the PostgreSQL database (via Prisma) and transactional email (via SMTP/nodemailer). Modules depend on these providers rather than instantiating clients themselves, keeping I/O concerns out of domain and application code.

## Responsibilities

- Establish and tear down the Prisma database connection over the application lifecycle.
- Expose a single shared `PrismaClient` instance to every module.
- Send transactional emails (email verification, password reset), with a dev fallback when SMTP is not configured.

## Structure

| Path | Description |
|------|-------------|
| `database/prisma.module.ts` | `@Global` module providing/exporting `PrismaService`. |
| `database/prisma.service.ts` | `PrismaClient` subclass; connects on init, disconnects on destroy. |
| `mail/mail.module.ts` | `@Global` module providing/exporting `MailService`. |
| `mail/mail.service.ts` | Nodemailer SMTP sender with a dev logging fallback. |

## Providers

### `PrismaService`

- Extends `PrismaClient` and implements `OnModuleInit` / `OnModuleDestroy` (`$connect` / `$disconnect`).
- Prisma 7 needs a driver adapter (the schema `datasource url` was removed): uses `PrismaPg` (node-postgres adapter) built from `process.env.DATABASE_URL`.
- Injected directly by consumers (auth, appointments, etc.) — currently used across ~13 files.

### `MailService`

| Method | Purpose |
|--------|---------|
| `send(to, subject, html)` | Low-level send; delegates to SMTP or dev logger. |
| `sendVerificationEmail(to, link)` | Sends the "Verify your MediConnect email" message. |
| `sendPasswordResetEmail(to, link)` | Sends the "Reset your MediConnect password" message. |

- SMTP transport is created only when `MAIL_HOST`, `MAIL_USER`, and `MAIL_PASSWORD` are set and not placeholder values (strings containing `your`).
- When not configured, logs a startup warning and emits each email as a structured `email.dev` log line (HTML stripped, truncated to 200 chars) instead of sending.
- Sender defaults to `MediConnect <no-reply@telemedicine.local>` unless `MAIL_FROM` is set.

## Configuration

Read via `ConfigService`; declared/validated in `src/config/env.validation.ts`.

| Env var | Required | Used by |
|---------|----------|---------|
| `DATABASE_URL` | Yes | `PrismaService` connection string. |
| `MAIL_HOST` | No | SMTP host (enables real sending). |
| `MAIL_PORT` | No | SMTP port (defaults to `587`). |
| `MAIL_USER` / `MAIL_PASSWORD` | No | SMTP credentials. |
| `MAIL_FROM` | No | From address. |

## Dependencies

- **External**: `@prisma/client`, `@prisma/adapter-pg`, `nodemailer`, `@nestjs/config`.
- **Consumers**: both modules are registered as global in `src/app.module.ts`; `MailService` is consumed by `modules/auth`, `PrismaService` by the persistence-backed modules.

## Notes / Invariants

- Both modules are `@Global`, so no module needs to import them explicitly to inject their providers.
- HTTP-agnostic: no controllers, endpoints, or domain events originate here.
- Email failures are not swallowed by `MailService.send` — SMTP errors propagate to the caller (e.g. auth flows).
- The dev mail fallback keeps verification/reset flows working locally without a mail server; do not rely on it in production.
