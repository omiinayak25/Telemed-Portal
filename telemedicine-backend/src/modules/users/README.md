# Users Module

## Purpose
Read and self-service management of user accounts. Exposes the authenticated user's own profile, admin-only user listing, and profile updates. This module does **not** own account creation, credentials, or authentication — those live in the `auth` module. It reads the shared Prisma `User` record and returns only non-sensitive fields.

## Responsibilities
- Return the current user's profile (`GET /users/me`).
- Fetch a single user by id, restricted to the owner or an `ADMIN`.
- List/search/paginate all users (`ADMIN` only).
- Update the current user's editable profile fields.
- Guarantee the password hash is never serialized (fixed `PUBLIC_USER_SELECT`).
- Respect soft deletion (`deletedAt: null` on every read).

## Structure
| File | Description |
|------|-------------|
| `users.module.ts` | NestJS module; declares `UsersController`, provides and **exports** `UsersService`. |
| `users.controller.ts` | Thin HTTP layer under `/users`, guarded by `JwtAuthGuard` + `RolesGuard`. |
| `users.service.ts` | Application logic: `findAll`, `findOne`, `update` against Prisma. |
| `dto/update-user.dto.ts` | `UpdateUserDto` — optional `firstName`, `lastName`, `phone`, `avatar` (all `@IsString`). |

## HTTP Endpoints
All routes are mounted at `/api/v1/users`, require a Bearer JWT (`JwtAuthGuard`), and pass through `RolesGuard`.

| Method | Path | Auth / Role | Description |
|--------|------|-------------|-------------|
| `GET` | `/users` | `ADMIN` | Paginated + searchable list of active users. |
| `GET` | `/users/me` | Any authenticated user | Current user's profile (resolves `@CurrentUser('id')`). |
| `GET` | `/users/:id` | Self or `ADMIN` | Single user; throws `ForbiddenException` if id ≠ caller and caller is not `ADMIN`. |
| `PATCH` | `/users/me` | Any authenticated user | Update caller's own profile via `UpdateUserDto`. |

Notes:
- `GET /users/:id` returns the extended select (adds `updatedAt` and the related `doctorProfile`); list and update return `PUBLIC_USER_SELECT` only.
- `findAll` accepts the shared `PaginationQueryDto` (`page`, `limit`, `search`, `sortOrder`); search is case-insensitive across `firstName`, `lastName`, `email`.

## Domain Events
None. This module neither emits nor consumes `@nestjs/event-emitter` events.

## Key Dependencies
| Dependency | Usage |
|------------|-------|
| `infrastructure/database/prisma.service` | All data access (`user.count`, `findMany`, `findFirst`, `update`, `$transaction`). |
| `modules/auth/guards/jwt-auth.guard` · `roles.guard` | Authentication + RBAC on the controller. |
| `shared/decorators/roles.decorator` · `current-user.decorator` | `@Roles(...)` metadata and injecting the authenticated user. |
| `shared/dto/pagination-query.dto` · `paginated-result` | List query params and the `PaginatedResult` marker (lifted into the response envelope by `TransformInterceptor`). |
| `shared/types/authenticated-user` | `AuthenticatedUser` shape for ownership checks. |
| `@prisma/client` (`Role`) | RBAC role enum and Prisma types. |

`UsersService` is exported from the module for reuse but currently has no external consumers; `UsersModule` is registered in `app.module.ts`.

## Notes / Invariants
- **No password exposure:** every query uses `PUBLIC_USER_SELECT`, which omits the password hash by construction.
- **Soft-delete aware:** reads filter `deletedAt: null`; soft-deleted users are invisible here.
- **Ownership enforced in the controller** for `GET /users/:id`; `me` routes derive the id from the JWT, so a user cannot read or mutate another account.
- **Update path pre-checks existence** (`findOne`) so a missing user yields `NotFoundException` rather than a Prisma error.
- Responses are wrapped in the standard `{ success, data, meta?, timestamp, path, requestId }` envelope by the global interceptor; list endpoints move pagination into `meta.pagination`.
