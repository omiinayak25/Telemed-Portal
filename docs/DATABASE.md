# MediConnect — Database

This document describes the MediConnect data layer: the Prisma schema, every model
and its fields, relations, enums, indexes, unique/partial-unique constraints, the
soft-delete and audit columns, the enterprise-upgrade migration, and the idempotent
seed script.

All claims below are grounded in the actual source:

| Artifact | Path |
|---|---|
| Prisma schema | `telemedicine-backend/prisma/schema.prisma` |
| Initial migration | `telemedicine-backend/prisma/migrations/20260402185145_init/migration.sql` |
| Enterprise upgrade migration | `telemedicine-backend/prisma/migrations/20260701000000_enterprise_upgrade/migration.sql` |
| Migration lock | `telemedicine-backend/prisma/migrations/migration_lock.toml` |
| Seed script | `telemedicine-backend/prisma/seed.ts` |
| Appointment state machine | `telemedicine-backend/src/appointments/appointment-status.ts` |

---

## 1. Overview

- **Database engine:** PostgreSQL (`datasource db { provider = "postgresql" }`), configured via the `DATABASE_URL` environment variable.
- **ORM / client:** Prisma 6 (`generator client { provider = "prisma-client-js" }`), `@prisma/client ^6.0.0`.
- **Primary keys:** every model uses a `String @id @default(uuid())` UUID primary key.
- **Table naming:** every model maps to a `snake_case` table name via `@@map(...)`; column names remain `camelCase` as declared in the schema.
- **Total tables:** 12.
  - **9 original tables:** `users`, `doctor_profiles`, `availabilities`, `appointments`, `prescriptions`, `payments`, `chat_messages`, `notifications`, `medical_records`.
  - **3 tables added in the enterprise upgrade:** `refresh_tokens`, `verification_tokens`, `audit_logs`.
- **Enums:** 5 — `Role`, `AppointmentStatus`, `PaymentStatus`, `NotificationType`, `TokenType` (`TokenType` was added in the enterprise upgrade).
- **Soft delete:** `deletedAt DateTime?` on `users`, `doctor_profiles`, `appointments`, `prescriptions`, `medical_records`.
- **Audit columns:** `createdBy` / `updatedBy` on `appointments`; `createdBy` on `prescriptions`. A dedicated `audit_logs` table records domain-level events.

---

## 2. Entity-Relationship Diagram

```mermaid
erDiagram
    users ||--o| doctor_profiles : "has (optional)"
    users ||--o{ appointments : "books (patient)"
    users ||--o{ appointments : "serves (doctor)"
    users ||--o{ chat_messages : "sends"
    users ||--o{ chat_messages : "receives"
    users ||--o{ notifications : "receives"
    users ||--o{ medical_records : "owns"
    users ||--o{ payments : "pays"
    users ||--o{ refresh_tokens : "holds"
    users ||--o{ verification_tokens : "holds"

    doctor_profiles ||--o{ availabilities : "defines"

    appointments ||--o| prescriptions : "produces (0..1)"
    appointments ||--o| payments : "billed by (0..1)"
    appointments ||--o{ chat_messages : "scopes (optional)"

    users {
        string id PK
        string email UK
        string password
        string firstName
        string lastName
        string phone
        string avatar
        Role role
        boolean isActive
        boolean emailVerified
        datetime createdAt
        datetime updatedAt
        datetime deletedAt
    }
    doctor_profiles {
        string id PK
        string userId UK,FK
        string specialization
        int experience
        string qualification
        string bio
        float fee
        boolean isApproved
        datetime deletedAt
    }
    availabilities {
        string id PK
        string doctorProfileId FK
        string day
        string startTime
        string endTime
    }
    appointments {
        string id PK
        string patientId FK
        string doctorId FK
        datetime date
        string time
        AppointmentStatus status
        string meetingLink
        string notes
        string createdBy
        string updatedBy
        datetime deletedAt
    }
    prescriptions {
        string id PK
        string appointmentId UK,FK
        string diagnosis
        json medicines
        string notes
        string pdfUrl
        string createdBy
        datetime deletedAt
    }
    payments {
        string id PK
        string appointmentId UK,FK
        string userId FK
        float amount
        PaymentStatus status
        string transactionId
        string idempotencyKey UK
        string method
        string refundId
        datetime refundedAt
    }
    chat_messages {
        string id PK
        string senderId FK
        string receiverId FK
        string appointmentId FK
        string message
        boolean isRead
    }
    notifications {
        string id PK
        string userId FK
        string title
        string message
        NotificationType type
        boolean isRead
    }
    medical_records {
        string id PK
        string patientId FK
        string type
        string fileUrl
        string description
        datetime deletedAt
    }
    refresh_tokens {
        string id PK
        string userId FK
        string tokenHash UK
        string userAgent
        string ip
        datetime expiresAt
        datetime revokedAt
    }
    verification_tokens {
        string id PK
        string userId FK
        string token UK
        TokenType type
        datetime expiresAt
        datetime usedAt
    }
    audit_logs {
        string id PK
        string userId
        string action
        string entity
        string entityId
        json metadata
        string ip
    }
```

> **Note on `audit_logs`:** although it has a `userId` column with an index, the schema deliberately does **not** declare a Prisma relation/foreign key to `users`. This keeps audit history intact and immutable even if the referenced user row is later removed.

---

## 3. Enums

Defined at the top of `schema.prisma`. `TokenType` is created by the enterprise-upgrade migration (`CREATE TYPE "TokenType" AS ENUM (...)`); the other four are created by the initial migration.

| Enum | Values | Used by |
|---|---|---|
| `Role` | `PATIENT`, `DOCTOR`, `ADMIN` | `users.role` (default `PATIENT`) |
| `AppointmentStatus` | `PENDING`, `CONFIRMED`, `IN_PROGRESS`, `COMPLETED`, `CANCELLED` | `appointments.status` (default `PENDING`) |
| `PaymentStatus` | `PENDING`, `COMPLETED`, `FAILED`, `REFUNDED` | `payments.status` (default `PENDING`) |
| `NotificationType` | `APPOINTMENT`, `PAYMENT`, `PRESCRIPTION`, `GENERAL` | `notifications.type` (default `GENERAL`) |
| `TokenType` | `EMAIL_VERIFICATION`, `PASSWORD_RESET` | `verification_tokens.type` |

### Appointment status lifecycle

`appointments.status` is not free-form: the application enforces a role-aware state
machine in `src/appointments/appointment-status.ts`. The enum stores the value; the
`canTransition(from, to, role)` function decides whether a move is legal.

```mermaid
stateDiagram-v2
    [*] --> PENDING
    PENDING --> CONFIRMED : DOCTOR / ADMIN
    PENDING --> CANCELLED : PATIENT / DOCTOR / ADMIN
    CONFIRMED --> IN_PROGRESS : DOCTOR / ADMIN
    CONFIRMED --> COMPLETED : DOCTOR / ADMIN
    CONFIRMED --> CANCELLED : PATIENT / DOCTOR / ADMIN
    IN_PROGRESS --> COMPLETED : DOCTOR / ADMIN
    COMPLETED --> [*]
    CANCELLED --> [*]
```

- `COMPLETED` and `CANCELLED` are terminal (empty transition maps).
- A **patient may only cancel**; a patient cannot `CONFIRM`, move to `IN_PROGRESS`, or `COMPLETE`.
- This state machine also underpins the partial unique index on active slots (see §6): a `CANCELLED` appointment frees its slot for rebooking.

---

## 4. Models (original 9 tables)

### 4.1 `User` → `users`

The identity/account root. Every other actor-owned record fans out from here.

| Field | Type | Notes |
|---|---|---|
| `id` | `String` | PK, UUID |
| `email` | `String` | **Unique** (`users_email_key`) |
| `password` | `String` | bcrypt hash (12 rounds) — never returned to clients |
| `firstName` | `String` | |
| `lastName` | `String` | |
| `phone` | `String?` | optional |
| `avatar` | `String?` | optional |
| `role` | `Role` | default `PATIENT` |
| `isActive` | `Boolean` | default `true` |
| `emailVerified` | `Boolean` | default `false` — **added in enterprise upgrade** |
| `createdAt` | `DateTime` | default `now()` |
| `updatedAt` | `DateTime` | `@updatedAt` |
| `deletedAt` | `DateTime?` | **soft delete** — added in enterprise upgrade |

**Relations:** `doctorProfile` (0..1), `patientAppointments` / `doctorAppointments` (named relations `PatientAppointments` / `DoctorAppointments`), `sentMessages` / `receivedMessages` (named `SentMessages` / `ReceivedMessages`), `notifications`, `medicalRecords`, `payments`, `refreshTokens`, `verificationTokens`.

**Indexes:** `@@index([role])`, `@@index([deletedAt])`, plus the unique index on `email`.

### 4.2 `DoctorProfile` → `doctor_profiles`

One-to-one extension of a `User` whose `role = DOCTOR`.

| Field | Type | Notes |
|---|---|---|
| `id` | `String` | PK, UUID |
| `userId` | `String` | **Unique** (`doctor_profiles_userId_key`), FK → `users.id` |
| `specialization` | `String` | |
| `experience` | `Int` | years |
| `qualification` | `String` | |
| `bio` | `String?` | optional |
| `fee` | `Float` | consult fee (Postgres `DOUBLE PRECISION`) |
| `isApproved` | `Boolean` | default `false` (admin approval gate) |
| `createdAt` | `DateTime` | default `now()` |
| `updatedAt` | `DateTime` | `@updatedAt` |
| `deletedAt` | `DateTime?` | **soft delete** (used for doctor rejection) — added in enterprise upgrade |

**Relations:** `user` (`onDelete: Cascade`), `availabilities`.
**Indexes:** `@@index([specialization])`, `@@index([isApproved])`, `@@index([deletedAt])`.

### 4.3 `Availability` → `availabilities`

Weekly availability windows for a doctor. No timestamps.

| Field | Type | Notes |
|---|---|---|
| `id` | `String` | PK, UUID |
| `doctorProfileId` | `String` | FK → `doctor_profiles.id` |
| `day` | `String` | e.g. `MONDAY`, `TUESDAY` |
| `startTime` | `String` | e.g. `"09:00"` |
| `endTime` | `String` | e.g. `"17:00"` |

**Relations:** `doctorProfile` (`onDelete: Cascade`).
**Constraints:** `@@unique([doctorProfileId, day])` (`availabilities_doctorProfileId_day_key`) — one window per doctor per day; this compound key is what makes the seed idempotent.

### 4.4 `Appointment` → `appointments`

The core clinical transaction linking a patient user and a doctor user.

| Field | Type | Notes |
|---|---|---|
| `id` | `String` | PK, UUID |
| `patientId` | `String` | FK → `users.id` (relation `PatientAppointments`) |
| `doctorId` | `String` | FK → `users.id` (relation `DoctorAppointments`) |
| `date` | `DateTime` | appointment date |
| `time` | `String` | slot time |
| `status` | `AppointmentStatus` | default `PENDING`; governed by state machine (§3) |
| `meetingLink` | `String?` | video link |
| `notes` | `String?` | |
| `createdBy` | `String?` | **audit** — added in enterprise upgrade |
| `updatedBy` | `String?` | **audit** — added in enterprise upgrade |
| `createdAt` | `DateTime` | default `now()` |
| `updatedAt` | `DateTime` | `@updatedAt` |
| `deletedAt` | `DateTime?` | **soft delete** — added in enterprise upgrade |

**Relations:** `patient`, `doctor`, `prescription` (0..1), `payment` (0..1), `messages`.
**Indexes:** `@@index([patientId])`, `@@index([doctorId])`, `@@index([status])`, `@@index([date])`.
**Special constraint:** partial unique index `appointments_active_slot_key` on `(doctorId, date, time)` `WHERE status <> 'CANCELLED'` (see §6).

### 4.5 `Prescription` → `prescriptions`

At most one prescription per appointment.

| Field | Type | Notes |
|---|---|---|
| `id` | `String` | PK, UUID |
| `appointmentId` | `String` | **Unique** (`prescriptions_appointmentId_key`), FK → `appointments.id` |
| `diagnosis` | `String` | |
| `medicines` | `Json` | array of `{ name, dosage, duration, instructions }` (Postgres `JSONB`) |
| `notes` | `String?` | |
| `pdfUrl` | `String?` | generated PDF location |
| `createdBy` | `String?` | **audit** (doctor id) — added in enterprise upgrade |
| `createdAt` | `DateTime` | default `now()` |
| `deletedAt` | `DateTime?` | **soft delete** — added in enterprise upgrade |

**Relations:** `appointment`. Note: this model has **no `updatedAt`** column.

### 4.6 `Payment` → `payments`

At most one payment per appointment. Records Stripe/demo payment state plus refund tracking.

| Field | Type | Notes |
|---|---|---|
| `id` | `String` | PK, UUID |
| `appointmentId` | `String` | **Unique** (`payments_appointmentId_key`), FK → `appointments.id` |
| `userId` | `String` | FK → `users.id` (payer) |
| `amount` | `Float` | `DOUBLE PRECISION` |
| `status` | `PaymentStatus` | default `PENDING` |
| `transactionId` | `String?` | provider transaction / intent id |
| `idempotencyKey` | `String?` | **Unique** (`payments_idempotencyKey_key`) — added in enterprise upgrade; prevents duplicate intent creation |
| `method` | `String?` | payment method |
| `refundId` | `String?` | **added in enterprise upgrade** |
| `refundedAt` | `DateTime?` | **added in enterprise upgrade** |
| `createdAt` | `DateTime` | default `now()` |
| `updatedAt` | `DateTime` | `@updatedAt` |

**Relations:** `appointment`, `user`.
**Indexes:** `@@index([userId])`, `@@index([status])`, plus the unique indexes above.

### 4.7 `ChatMessage` → `chat_messages`

Direct messages between two users, optionally scoped to an appointment.

| Field | Type | Notes |
|---|---|---|
| `id` | `String` | PK, UUID |
| `senderId` | `String` | FK → `users.id` (relation `SentMessages`) |
| `receiverId` | `String` | FK → `users.id` (relation `ReceivedMessages`) |
| `appointmentId` | `String?` | FK → `appointments.id` (nullable; `onDelete: SetNull`) |
| `message` | `String` | body |
| `isRead` | `Boolean` | default `false` |
| `createdAt` | `DateTime` | default `now()` |

**Indexes:** `@@index([senderId, receiverId])`, `@@index([appointmentId])`.

### 4.8 `Notification` → `notifications`

Persisted, real-time-pushed user notifications.

| Field | Type | Notes |
|---|---|---|
| `id` | `String` | PK, UUID |
| `userId` | `String` | FK → `users.id` (recipient) |
| `title` | `String` | |
| `message` | `String` | |
| `type` | `NotificationType` | default `GENERAL` |
| `isRead` | `Boolean` | default `false` |
| `createdAt` | `DateTime` | default `now()` |

**Indexes:** `@@index([userId, isRead])` — supports fast unread-count queries.

### 4.9 `MedicalRecord` → `medical_records`

Patient-owned uploaded documents (lab reports, imaging, etc.).

| Field | Type | Notes |
|---|---|---|
| `id` | `String` | PK, UUID |
| `patientId` | `String` | FK → `users.id` |
| `type` | `String` | e.g. `LAB_REPORT`, `X_RAY`, `PRESCRIPTION` |
| `fileUrl` | `String` | storage location |
| `description` | `String?` | |
| `createdAt` | `DateTime` | default `now()` |
| `deletedAt` | `DateTime?` | **soft delete** — added in enterprise upgrade |

**Indexes:** `@@index([patientId])`.

---

## 5. Models (new enterprise tables)

These three tables were introduced by the `20260701000000_enterprise_upgrade` migration to support rotating refresh tokens, email verification / password reset, and an audit trail.

### 5.1 `RefreshToken` → `refresh_tokens`

Backs the rotating opaque refresh-token scheme. The raw token is never stored — only its SHA-256 hash.

| Field | Type | Notes |
|---|---|---|
| `id` | `String` | PK, UUID |
| `userId` | `String` | FK → `users.id` (`onDelete: Cascade`) |
| `tokenHash` | `String` | **Unique** (`refresh_tokens_tokenHash_key`) — SHA-256 of the opaque token |
| `userAgent` | `String?` | client UA captured at issue time |
| `ip` | `String?` | client IP |
| `expiresAt` | `DateTime` | 7-day lifetime |
| `revokedAt` | `DateTime?` | set on rotation/logout |
| `createdAt` | `DateTime` | default `now()` |

**Relations:** `user` (`onDelete: Cascade`).
**Indexes:** `@@index([userId])`, unique on `tokenHash`.

### 5.2 `VerificationToken` → `verification_tokens`

One table for both email verification and password reset, discriminated by `type`.

| Field | Type | Notes |
|---|---|---|
| `id` | `String` | PK, UUID |
| `userId` | `String` | FK → `users.id` (`onDelete: Cascade`) |
| `token` | `String` | **Unique** (`verification_tokens_token_key`) |
| `type` | `TokenType` | `EMAIL_VERIFICATION` or `PASSWORD_RESET` |
| `expiresAt` | `DateTime` | expiry |
| `usedAt` | `DateTime?` | single-use marker |
| `createdAt` | `DateTime` | default `now()` |

**Relations:** `user` (`onDelete: Cascade`).
**Indexes:** `@@index([userId, type])`, unique on `token`.

### 5.3 `AuditLog` → `audit_logs`

Append-only domain audit trail. Written on payment state changes, doctor approval/rejection, and other sensitive operations.

| Field | Type | Notes |
|---|---|---|
| `id` | `String` | PK, UUID |
| `userId` | `String?` | actor id — **no FK relation** (immutable history) |
| `action` | `String` | e.g. `PAYMENT_REFUNDED` |
| `entity` | `String` | affected entity type |
| `entityId` | `String?` | affected entity id |
| `metadata` | `Json?` | arbitrary context (`JSONB`) |
| `ip` | `String?` | request IP |
| `createdAt` | `DateTime` | default `now()` |

**Indexes:** `@@index([userId])`, `@@index([entity, entityId])`.

---

## 6. Indexes, unique and partial-unique constraints

### Unique constraints

| Constraint (DB name) | Table | Columns | Purpose |
|---|---|---|---|
| `users_email_key` | `users` | `email` | one account per email |
| `doctor_profiles_userId_key` | `doctor_profiles` | `userId` | one profile per user (1:1) |
| `availabilities_doctorProfileId_day_key` | `availabilities` | `doctorProfileId`, `day` | one window per doctor per day |
| `prescriptions_appointmentId_key` | `prescriptions` | `appointmentId` | ≤ 1 prescription per appointment |
| `payments_appointmentId_key` | `payments` | `appointmentId` | ≤ 1 payment per appointment |
| `payments_idempotencyKey_key` | `payments` | `idempotencyKey` | idempotent payment-intent creation |
| `refresh_tokens_tokenHash_key` | `refresh_tokens` | `tokenHash` | tokens are unique + hashed |
| `verification_tokens_token_key` | `verification_tokens` | `token` | unique verification/reset token |

### Partial unique index (double-booking prevention)

The enterprise-upgrade migration adds a **partial** unique index that is not expressible directly in the Prisma schema (it is raw SQL at the end of `migration.sql`):

```sql
CREATE UNIQUE INDEX "appointments_active_slot_key"
  ON "appointments"("doctorId", "date", "time")
  WHERE "status" <> 'CANCELLED';
```

- Guarantees at most one **active** appointment for a given `(doctorId, date, time)`, closing the race-condition window on concurrent bookings at the database level.
- The `WHERE status <> 'CANCELLED'` predicate means a cancelled slot no longer participates in the uniqueness check, so the slot can be re-booked after cancellation.

### Secondary (non-unique) indexes

| Table | Index columns |
|---|---|
| `users` | `role`; `deletedAt` |
| `doctor_profiles` | `specialization`; `isApproved`; `deletedAt` |
| `appointments` | `patientId`; `doctorId`; `status`; `date` |
| `payments` | `userId`; `status` |
| `chat_messages` | `(senderId, receiverId)`; `appointmentId` |
| `notifications` | `(userId, isRead)` |
| `medical_records` | `patientId` |
| `refresh_tokens` | `userId` |
| `verification_tokens` | `(userId, type)` |
| `audit_logs` | `userId`; `(entity, entityId)` |

> All foreign-key columns are indexed, either explicitly (as above) or implicitly via the unique constraints.

---

## 7. Referential integrity (foreign keys)

Foreign-key delete behaviours are defined in the initial and upgrade migrations.

| Table | Column | References | On delete |
|---|---|---|---|
| `doctor_profiles` | `userId` | `users.id` | `CASCADE` |
| `availabilities` | `doctorProfileId` | `doctor_profiles.id` | `CASCADE` |
| `appointments` | `patientId` | `users.id` | `RESTRICT` |
| `appointments` | `doctorId` | `users.id` | `RESTRICT` |
| `prescriptions` | `appointmentId` | `appointments.id` | `RESTRICT` |
| `payments` | `appointmentId` | `appointments.id` | `RESTRICT` |
| `payments` | `userId` | `users.id` | `RESTRICT` |
| `chat_messages` | `senderId` | `users.id` | `RESTRICT` |
| `chat_messages` | `receiverId` | `users.id` | `RESTRICT` |
| `chat_messages` | `appointmentId` | `appointments.id` | `SET NULL` |
| `notifications` | `userId` | `users.id` | `RESTRICT` |
| `medical_records` | `patientId` | `users.id` | `RESTRICT` |
| `refresh_tokens` | `userId` | `users.id` | `CASCADE` |
| `verification_tokens` | `userId` | `users.id` | `CASCADE` |

- **`RESTRICT`** on clinical/financial links means a user with appointments, payments, messages, notifications, or records cannot be hard-deleted — which is precisely why the application uses **soft delete** (`deletedAt`) for those actors.
- **`CASCADE`** applies to derived/session data (`doctor_profiles`, `availabilities`, `refresh_tokens`, `verification_tokens`), which are safe to remove with their owner.
- `chat_messages.appointmentId` uses **`SET NULL`** so messages survive appointment removal, becoming unscoped.
- `audit_logs` has **no** foreign key by design, preserving the trail independently of user lifecycle.

---

## 8. Soft delete and audit columns

### Soft delete (`deletedAt DateTime?`)

Present on the five tables that hold clinical or account state that must not be physically destroyed:

| Table | Semantics |
|---|---|
| `users` | deactivated/removed account, retained for referential and audit integrity |
| `doctor_profiles` | doctor rejection / removal |
| `appointments` | cancelled/removed appointment retained for history |
| `prescriptions` | retained clinical record |
| `medical_records` | retained document reference |

`users` and `doctor_profiles` additionally index `deletedAt` to make "active only" filters efficient.

### Audit columns

| Table | Columns | Meaning |
|---|---|---|
| `appointments` | `createdBy`, `updatedBy` | user id that created / last mutated the appointment |
| `prescriptions` | `createdBy` | issuing doctor's user id |

For event-level auditing beyond row provenance, the `audit_logs` table (§5.3) captures action, entity, entity id, metadata, and IP.

---

## 9. Migrations

Migration provider is PostgreSQL (`migration_lock.toml`). There are two migrations, applied in timestamp order.

```mermaid
timeline
    title Prisma migration history
    20260402185145_init : 9 base tables : 4 enums : base unique keys + FKs
    20260701000000_enterprise_upgrade : +3 tables : +TokenType enum : soft-delete & audit cols : idempotency & refund cols : new indexes : partial-unique active-slot index
```

### 9.1 `20260402185145_init`

Creates the original schema:

- Enums: `Role`, `AppointmentStatus`, `PaymentStatus`, `NotificationType`.
- Tables: the 9 base tables.
- Unique indexes: `users_email_key`, `doctor_profiles_userId_key`, `prescriptions_appointmentId_key`, `payments_appointmentId_key`.
- All foreign keys listed in §7 (except the two token tables, which do not exist yet).

### 9.2 `20260701000000_enterprise_upgrade`

The enterprise modernization migration. Contents (verbatim from `migration.sql`):

1. **New enum** — `CREATE TYPE "TokenType" AS ENUM ('EMAIL_VERIFICATION', 'PASSWORD_RESET')`.
2. **Column additions (ALTER TABLE):**
   - `appointments` → `createdBy`, `updatedBy`, `deletedAt`
   - `doctor_profiles` → `deletedAt`
   - `medical_records` → `deletedAt`
   - `payments` → `idempotencyKey`, `refundId`, `refundedAt`
   - `prescriptions` → `createdBy`, `deletedAt`
   - `users` → `deletedAt`, `emailVerified` (`BOOLEAN NOT NULL DEFAULT false`)
3. **New tables:** `refresh_tokens`, `verification_tokens`, `audit_logs`.
4. **New indexes / constraints:** the unique `tokenHash` and `token` indexes; secondary indexes on the new tables; the full set of secondary indexes listed in §6 (added retroactively to the base tables — `appointments`, `availabilities` compound unique, `chat_messages`, `doctor_profiles`, `medical_records`, `notifications`, `payments` idempotency + status/user, `users` role/deletedAt).
5. **New foreign keys:** `refresh_tokens.userId` and `verification_tokens.userId` → `users.id`, both `ON DELETE CASCADE ON UPDATE CASCADE`.
6. **Partial unique index:** `appointments_active_slot_key` on `(doctorId, date, time) WHERE status <> 'CANCELLED'` (§6).

> Because `emailVerified` is added with a `DEFAULT false`, existing users become "unverified" on upgrade; the seed then flips demo accounts to verified (see §10).

### 9.3 Applying migrations

- Local development: `npx prisma migrate deploy` (invoked in the documented local-run flow) or `npm run db:migrate` (`prisma migrate dev`).
- Container/production: the backend `Dockerfile` runs `prisma migrate deploy` before starting `node dist/main`, so the database schema is brought current on every deploy.

---

## 10. Seed (`prisma/seed.ts`)

Registered via the `prisma.seed` script in `package.json` (`"seed": "ts-node prisma/seed.ts"`), run with `npx prisma db seed` (or `npm run db:seed`).

### Design properties

- **Idempotent:** every write uses `upsert` keyed on a unique/compound-unique field — `user.email`, `doctorProfile.userId`, and `availability (doctorProfileId, day)`. Re-running never creates duplicates.
- **Resets demo credentials:** on each run the `update` branch re-hashes the documented passwords, sets `emailVerified: true`, `isActive: true`, and clears `deletedAt: null` — so the documented logins always work even after a prior soft-delete or password change.
- **Password hashing:** bcrypt with `SALT_ROUNDS = 12`, matching the application's `BCRYPT_SALT_ROUNDS`.

### Data created

| Group | Records | Notes |
|---|---|---|
| Admin | 1 | `admin@telemedicine.com`, role `ADMIN`, `emailVerified` |
| Doctors | 4 | Smith (Cardiology, fee 500), Patel (Dermatology, 400), Kumar (General Medicine, 300), Wilson (Pediatrics, 450) — each with `DoctorProfile` (`isApproved: true`) and Mon–Fri 09:00–17:00 availability |
| Patients | 2 | `patient1@test.com` (Alice Johnson), `patient2@test.com` (Bob Williams), role `PATIENT`, `emailVerified` |

Each doctor's availability loop upserts five rows keyed on `doctorProfileId_day` (`MONDAY`–`FRIDAY`), start `09:00`, end `17:00`.

### Demo credentials (printed by the seed)

| Role | Email | Password |
|---|---|---|
| Admin | `admin@telemedicine.com` | `admin123` |
| Doctor | `dr.smith@telemedicine.com` | `doctor123` |
| Patient | `patient1@test.com` | `patient123` |

> The seed also creates `dr.patel`, `dr.kumar`, `dr.wilson` (all `doctor123`) and `patient2@test.com` (`patient123`). It does **not** seed appointments, payments, prescriptions, chat messages, notifications, tokens, or audit logs.

---

## 11. Local database workflow

```bash
# from telemedicine-backend/
npm install
npx prisma migrate deploy   # apply init + enterprise_upgrade
npx prisma db seed          # idempotent demo data
npm run start:dev

# helper scripts
npm run db:generate         # prisma generate
npm run db:studio           # prisma studio
```

Health of the database at runtime is checked by `GET /api/v1/health/ready`, which issues a `SELECT 1` against PostgreSQL.
