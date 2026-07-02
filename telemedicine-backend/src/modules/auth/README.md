# Auth Module

## Purpose
Handles authentication and session management for the platform: user registration, credential login, JWT issuance, refresh-token rotation, email verification, and password reset. Also exports the JWT strategy and guards that every other module relies on to protect endpoints.

## Responsibilities
- Register users (`PATIENT` / `DOCTOR` / `ADMIN`), hashing passwords with bcrypt (12 rounds).
- Authenticate credentials with constant-time comparison to resist user enumeration.
- Issue short-lived access JWTs (`15m`) plus long-lived opaque refresh tokens (`7d`), rotated on use.
- Verify email addresses and drive the forgot/reset-password flow via emailed one-time tokens.
- Expose the current user's profile and provide reusable auth guards/strategy to the rest of the app.
- Write audit records for security-relevant actions.

## Structure
| Path | Description |
|------|-------------|
| `auth.controller.ts` | Thin HTTP layer under `/api/v1/auth`; strictly rate-limited (10 req/60s). |
| `auth.service.ts` | Application logic for register/login/refresh/logout/verify/reset/profile. |
| `token.service.ts` | Signs access JWTs; creates, rotates, and revokes SHA-256-hashed refresh tokens. |
| `auth.module.ts` | Wires `JwtModule`/`PassportModule`; exports `AuthService`, `TokenService`, `JwtModule`. |
| `strategies/jwt.strategy.ts` | Passport JWT strategy; loads a non-deleted, active user into `req.user`. |
| `guards/jwt-auth.guard.ts` | `AuthGuard('jwt')` wrapper protecting authenticated routes. |
| `guards/roles.guard.ts` | RBAC guard reading `@Roles(...)` metadata; allows if no roles required. |
| `dto/register.dto.ts` | email, password (min 8), firstName, lastName, optional phone, role. |
| `dto/login.dto.ts` | email, password (min 6). |
| `dto/auth-tokens.dto.ts` | `RefreshTokenDto`, `VerifyEmailDto`, `RequestPasswordResetDto`, `ResetPasswordDto`. |

## HTTP Endpoints
All routes are under `/api/v1/auth` and rate-limited at `AUTH_RATE_LIMIT_MAX` (10 / 60s).

| Method | Path | Auth | Description |
|--------|------|------|-------------|
| POST | `/register` | Public | Create a user, send verification email, return token pair. |
| POST | `/login` | Public | Validate credentials, return user + token pair. |
| POST | `/refresh` | Public (refresh token) | Rotate refresh token, return a new pair. |
| POST | `/logout` | Public (refresh token) | Revoke a single refresh token. |
| POST | `/verify-email` | Public (token) | Mark email verified using a one-time token. |
| POST | `/request-password-reset` | Public | Always returns generic success (anti-enumeration). |
| POST | `/reset-password` | Public (token) | Set new password; revokes all sessions. |
| GET | `/profile` | JWT (`JwtAuthGuard`) | Return the current user's public profile. |

## Domain Events
This module does not emit or consume `@nestjs/event-emitter` domain events. Instead it writes audit entries via `AuditService`: `USER_REGISTERED`, `USER_LOGIN`, and `PASSWORD_RESET` (entity `User`).

## Key Dependencies
- **infrastructure/database** — `PrismaService` (`user`, `refreshToken`, `verificationToken`).
- **infrastructure/mail** — `MailService` for verification and password-reset emails.
- **shared/audit** — `AuditService` for security audit logging.
- **shared/errors** — `DomainException` + `ErrorCode` (`EMAIL_TAKEN`, `INVALID_CREDENTIALS`, `ACCOUNT_DEACTIVATED`, `TOKEN_INVALID`).
- **shared/constants** — TTLs, bcrypt rounds, rate-limit values.
- **shared/decorators / shared/types** — `@CurrentUser`, `@Roles`/`ROLES_KEY`, `AuthenticatedUser`.
- `@nestjs/jwt`, `@nestjs/passport`, `@nestjs/throttler`, `bcrypt`.

## Notes / Invariants
- **JWT payload**: `{ sub, email, role }`; `JWT_SECRET` is required at boot (fail-fast, no fallback).
- **Refresh tokens** are random 48-byte hex, persisted only as SHA-256 hashes and single-use — rotation revokes the old token; a reused/expired/revoked token is rejected.
- **Password change** (reset) calls `revokeAllForUser`, invalidating every active session.
- Password hashes are never returned; `publicUser()` strips them and `JwtStrategy` never selects them.
- Login/reset responses are intentionally generic and constant-time to prevent user enumeration; a soft-deleted (`deletedAt`) or inactive (`isActive: false`) user cannot authenticate.
- Verification-email failures are logged but never fail registration.
