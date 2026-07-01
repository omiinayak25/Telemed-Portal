# Smart Telemedicine
## Repository Audit Report

> **Product / codebase name (as found in the code):** *MediConnect — Telemedicine Platform*
> **Report title (as requested):** Smart Telemedicine — Repository Audit Report
> **Generated:** 2026-07-01
> **Auditor role:** Principal Software Architect · Senior Technical Writer · Product Manager · QA Architect · DevOps Engineer · Repository Auditor
> **Audit method:** Full manual read of every source, config, schema, migration, and documentation file (excluding `node_modules/`, `dist/`, and lockfiles). No source was skipped. Nothing in this report is inferred without a file reference; every "Not Implemented" statement was verified by search.

---

## Repository Statistics

| Metric | Value |
|---|---|
| Repository root | `/home/ttpl-lnv14-017/Documents/Telemedicine` |
| Version control | **None** — this is *not* a Git repository (`git status` → `fatal: not a git repository`). No commit history exists. |
| Sub-projects | 2 — `telemedicine-backend/`, `telemedicine-frontend/` |
| Backend framework | NestJS 11 (Node.js + TypeScript) |
| Frontend framework | React 19 + Vite 8 |
| Database | PostgreSQL (via Prisma ORM 6) |
| Backend source files (`.ts` in `src/`) | 44 |
| Backend source LOC (`src/`, excl. lockfile) | ~1,987 |
| Backend controllers / services / DTOs | 8 / 9 / 9 |
| Frontend source files (`.jsx`/`.js` in `src/`) | 31 |
| Frontend source LOC (`src/`, incl. CSS) | ~3,155 |
| Frontend pages | 20 |
| Total hand-written application LOC | ~5,140 (excludes `package-lock.json`, generated code) |
| Database tables | 9 |
| Database enums | 4 |
| Database migrations | 1 (`20260402185145_init`) |
| REST endpoints | ~40 |
| WebSocket message handlers | 3 (`sendMessage`, `getMessages`, `joinRoom`) |
| Automated tests | 1 stub (default NestJS e2e; **currently broken**) |
| Docker / K8s / CI files | **0** (none present) |
| AI / ML modules | **0** (none present) |
| FHIR / HL7 / clinical-coding modules | **0** (none present) |
| `node_modules` on disk | 556 MB (backend) + 280 MB (frontend) — dependencies installed |
| `dist/` build output | Present in both projects |

**File-type note:** the repository ships `.env` (with placeholder secrets) inside `telemedicine-backend/`, but there is **no** `.env.example`, no frontend `.env`, no Dockerfile, no `docker-compose.yml`, no `.github/` workflows, and no Kubernetes manifests anywhere.

---

## Table of Contents

1. [Executive Summary](#1-executive-summary)
2. [Project Vision](#2-project-vision)
3. [Functional Modules](#3-functional-modules)
4. [Current Progress](#4-current-progress)
5. [Repository Structure](#5-repository-structure)
6. [Technology Stack](#6-technology-stack)
7. [Architecture](#7-architecture)
8. [Database Analysis](#8-database-analysis)
9. [API Documentation](#9-api-documentation)
10. [Authentication](#10-authentication)
11. [User Roles](#11-user-roles)
12. [Healthcare Features](#12-healthcare-features)
13. [AI Features](#13-ai-features)
14. [Video Consultation](#14-video-consultation)
15. [Frontend Analysis](#15-frontend-analysis)
16. [Backend Analysis](#16-backend-analysis)
17. [Security Review](#17-security-review)
18. [Testing Analysis](#18-testing-analysis)
19. [DevOps Analysis](#19-devops-analysis)
20. [Documentation Audit](#20-documentation-audit)
21. [Code Quality Review](#21-code-quality-review)
22. [Dependencies](#22-dependencies)
23. [Known Issues](#23-known-issues)
24. [Missing Features](#24-missing-features)
25. [Roadmap](#25-roadmap)
26. [QA Readiness](#26-qa-readiness)
27. [Repository Health Score](#27-repository-health-score)
28. [Continue Development Guide](#28-continue-development-guide)
29. [Developer Notes](#29-developer-notes)
30. [Final Summary](#30-final-summary)
- [If I Return To This Project Tomorrow](#if-i-return-to-this-project-tomorrow)

---

# 1. Executive Summary

### What this project is

**MediConnect** (documented internally as the *Telemedicine Platform*, requested here as *Smart Telemedicine*) is a full-stack **telemedicine web application**. It is a two-tier system:

- A **NestJS + Prisma + PostgreSQL** REST/WebSocket API backend (`telemedicine-backend/`).
- A **React 19 + Vite + Tailwind CSS** single-page-application frontend (`telemedicine-frontend/`).

The application lets **patients** find doctors, book appointments, pay a consultation fee, chat in real time, and receive downloadable PDF prescriptions; lets **doctors** manage their profile, availability, appointments, and write prescriptions; and lets **admins** approve doctors, manage users, and view revenue. It is explicitly described in [telemedicine-backend/PROJECT_DOCUMENTATION.md](telemedicine-backend/PROJECT_DOCUMENTATION.md) as an **"MCA Final Year Project."**

### What problem it solves

It digitises the **remote outpatient consultation workflow**: discovery of a clinician → appointment scheduling → payment → consultation (intended to be video, currently chat only) → digital prescription → record of payment. It removes the need for physical presence for low-acuity consultations.

### Intended users

| User | Uses the platform to… |
|---|---|
| **Patient** | Browse doctors, book & pay for appointments, chat, view/download prescriptions, view payment history. |
| **Doctor** | Set profile & weekly availability, accept/complete/cancel appointments, write prescriptions, chat with patients. |
| **Admin** | Approve/reject doctor applications, activate/deactivate users, view all payments and platform KPIs. |

### Overall architecture

A classic **client–server SPA** architecture: a stateless JWT-secured NestJS API talking to a single PostgreSQL database through Prisma, with a Socket.IO gateway for chat, Stripe for payments (with a built-in demo fallback), and PDFKit for prescription documents. The React SPA consumes the API through an Axios service layer and a Vite dev-server proxy. See [Section 7](#7-architecture).

### Current maturity

**Advanced prototype / early MVP.** The core "book → pay → consult(chat) → prescribe" loop is implemented end-to-end and demo-seeded, but the product is **not production ready**: it has no real video calling, no working notification generation, no automated tests (the only test is broken), no CI/CD, no containerisation, several **IDOR / broken-access-control security defects**, unauthenticated WebSockets, and committed placeholder secrets.

### Verdict

| Question | Answer |
|---|---|
| Is it an MVP? | **Approaching MVP** for the core booking + prescription flow. |
| Is it a prototype? | Yes — a functional, seed-driven demonstrator suitable for a portfolio / academic submission. |
| Is it production ready? | **No.** See [Section 17 (Security)](#17-security-review), [Section 18 (Testing)](#18-testing-analysis), [Section 19 (DevOps)](#19-devops-analysis). |
| Estimated overall completion vs. its own stated feature list | **~65%** of the *documented* MVP scope; far lower against a production healthcare bar. |

---

# 2. Project Vision

### Why was this project created?

The evidence points to an **academic capstone** built to demonstrate full-stack competency across a realistic healthcare domain:

- [telemedicine-backend/PROJECT_DOCUMENTATION.md](telemedicine-backend/PROJECT_DOCUMENTATION.md) header: *"MediConnect - Telemedicine Platform / Full Stack Project Documentation (MCA Final Year)."*
- [telemedicine-frontend/src/pages/Landing.jsx](telemedicine-frontend/src/pages/Landing.jsx) footer: *"Telemedicine Platform - MCA Final Year Project."*
- Seed data ([telemedicine-backend/prisma/seed.ts](telemedicine-backend/prisma/seed.ts)) creates a canned demo world (1 admin, 4 doctors, 2 patients) with hard-coded demo credentials, and those credentials are printed directly on the login screen ([telemedicine-frontend/src/pages/auth/Login.jsx](telemedicine-frontend/src/pages/auth/Login.jsx)).

The vision, reverse-engineered, is: **"Your Health, Just a Click Away"** (the literal hero headline) — a single platform for online doctor consultations covering discovery, scheduling, payment, communication, and e-prescriptions.

### What healthcare workflow is being solved?

The **remote outpatient consultation lifecycle**:

```mermaid
flowchart LR
    A[Patient registers] --> B[Browse doctors by specialization]
    B --> C[View doctor profile & availability]
    C --> D[Book appointment: date + time slot]
    D --> E[Pay consultation fee]
    E --> F[Doctor confirms appointment]
    F --> G[Consultation<br/>chat now / video planned]
    G --> H[Doctor marks COMPLETED]
    H --> I[Doctor writes prescription]
    I --> J[Patient downloads PDF prescription]
```

### Who uses it?

Directly answering the audit's questions:

| Actor | Present in the system? | Notes |
|---|---|---|
| **Patients** | ✅ Yes | First-class role; full patient dashboard, booking, payments, prescriptions, chat. |
| **Doctors** | ✅ Yes | First-class role; profile, availability, appointment management, prescribing. |
| **Admin** | ✅ Yes | Single admin role; approvals, user management, payments oversight. |
| **Hospital / Clinic (as an entity)** | ❌ No | No organisation/tenant model. Doctors are independent individuals. |
| **Receptionist / Nurse / Pharmacist** | ❌ No | Not modelled (the `Role` enum has only `PATIENT`, `DOCTOR`, `ADMIN`). |
| **AI agent** | ❌ No | No AI anywhere in the codebase. |

**Care coordination** (multi-provider, referrals, care teams): **Not Implemented.**
**Remote consultation:** partially — scheduling, payment, and text chat exist; **video is Not Implemented** (see [Section 14](#14-video-consultation)).

### Vision in detail

The product aspires (per the "Future Enhancements" list in [PROJECT_DOCUMENTATION.md](telemedicine-backend/PROJECT_DOCUMENTATION.md)) to be a complete telehealth product with video, OAuth, email reminders, medical-record uploads, ratings, rescheduling, and cloud deployment. As built, it is a **credible demonstration of the scheduling/payment/prescription slice** of that vision, with the communication slice reduced to text chat and the clinical-records slice reduced to a single unused table.

---

# 3. Functional Modules

The backend is organised into NestJS feature modules under [telemedicine-backend/src/](telemedicine-backend/src/). The table below is the module inventory; detailed sub-sections follow.

| # | Module | Backend dir | Frontend surface | Status | Impl. % |
|---|---|---|---|---|---|
| 1 | Authentication | `src/auth/` | `pages/auth/` | Working | 75% |
| 2 | Users | `src/users/` | (profile via auth) | Working | 80% |
| 3 | Doctors & Availability | `src/doctors/` | `pages/doctor/`, `DoctorsList`, `DoctorDetail` | Working | 85% |
| 4 | Appointments | `src/appointments/` | `pages/*/Appointments`, `DoctorDetail` | Working w/ gaps | 70% |
| 5 | Prescriptions (+ PDF) | `src/prescriptions/` | `pages/patient/Prescriptions`, doctor `Appointments` | Working w/ gaps | 85% |
| 6 | Payments (Stripe + demo) | `src/payments/` | `components/payment/PaymentModal`, `pages/*/Payments` | Working (demo) | 70% |
| 7 | Chat (real-time) | `src/chat/` | `components/chat/ChatRoom`, `pages/*/Chat` | Working, insecure | 65% |
| 8 | Notifications | `src/notifications/` | `pages/Notifications` | **Read-only shell** | 40% |
| 9 | Admin | `src/admin/` | `pages/admin/` | Working | 90% |
| 10 | Video Consultation | — | "Join Call" button | **Not Implemented** | 0% |
| 11 | Medical Records | (table only) | — | **Not Implemented** | 5% |
| 12 | FHIR / Interoperability | — | — | **Not Implemented** | 0% |
| 13 | AI | — | — | **Not Implemented** | 0% |
| 14 | Email / Reminders | (`nodemailer` dep only) | — | **Not Implemented** | 0% |

Supporting (non-feature) modules: `src/prisma/` (global DB service) and `src/common/` (decorators). There is no billing-beyond-Stripe, insurance, analytics, reports, or settings module.

---

## 3.1 Authentication

- **Purpose:** register/login users, issue JWTs, expose current profile, enforce role-based access.
- **Files:** [auth.controller.ts](telemedicine-backend/src/auth/auth.controller.ts), [auth.service.ts](telemedicine-backend/src/auth/auth.service.ts), [auth.module.ts](telemedicine-backend/src/auth/auth.module.ts), [strategies/jwt.strategy.ts](telemedicine-backend/src/auth/strategies/jwt.strategy.ts), [guards/jwt-auth.guard.ts](telemedicine-backend/src/auth/guards/jwt-auth.guard.ts), [guards/roles.guard.ts](telemedicine-backend/src/auth/guards/roles.guard.ts), [dto/register.dto.ts](telemedicine-backend/src/auth/dto/register.dto.ts), [dto/login.dto.ts](telemedicine-backend/src/auth/dto/login.dto.ts).
- **Features implemented:** email+password registration (bcrypt, 10 rounds), login, `GET /auth/profile`, JWT sign (7-day expiry), `JwtStrategy` re-validates the user + active flag on every request, role guard via `@Roles()` metadata.
- **Status:** Working.
- **Missing:** refresh tokens (claimed in docs, **not built**), password reset, email verification, OAuth/Google login, account lockout, MFA, logout/token revocation (stateless only).

## 3.2 Users

- **Purpose:** user profile read/update and admin listing.
- **Files:** [users.controller.ts](telemedicine-backend/src/users/users.controller.ts), [users.service.ts](telemedicine-backend/src/users/users.service.ts), [dto/update-user.dto.ts](telemedicine-backend/src/users/dto/update-user.dto.ts).
- **Features:** `GET /users` (admin), `GET /users/me`, `GET /users/:id`, `PATCH /users/me`. Service also has `deactivate()` (used indirectly via admin toggle logic elsewhere).
- **Status:** Working.
- **Missing / gaps:** `GET /users/:id` has **no ownership check** — any authenticated user can read any other user (IDOR, [Section 17](#17-security-review)). `deactivate()` in the service is **dead code** (never routed; admin uses its own `toggleUserStatus`).

## 3.3 Doctors & Availability

- **Purpose:** doctor profile CRUD, public doctor discovery, weekly availability.
- **Files:** [doctors.controller.ts](telemedicine-backend/src/doctors/doctors.controller.ts), [doctors.service.ts](telemedicine-backend/src/doctors/doctors.service.ts), [dto/create-doctor-profile.dto.ts](telemedicine-backend/src/doctors/dto/create-doctor-profile.dto.ts), [dto/set-availability.dto.ts](telemedicine-backend/src/doctors/dto/set-availability.dto.ts).
- **Features:** upsert profile (`POST /doctors/profile`), list **approved** doctors with optional case-insensitive `specialization` filter, distinct specialization list, doctor detail by profile id, set availability per-day, get my availability.
- **Status:** Working.
- **Gaps:** `setAvailability` **deletes all slots for that day then inserts one** — so only a *single* time-range per weekday is possible, contradicting the "weekly schedule with slots" mental model in the UI. No slot-granularity or overlap validation. Booking does **not** validate the chosen time against the doctor's availability.

## 3.4 Appointments

- **Purpose:** book and manage appointments.
- **Files:** [appointments.controller.ts](telemedicine-backend/src/appointments/appointments.controller.ts), [appointments.service.ts](telemedicine-backend/src/appointments/appointments.service.ts), [dto/create-appointment.dto.ts](telemedicine-backend/src/appointments/dto/create-appointment.dto.ts), [dto/update-appointment-status.dto.ts](telemedicine-backend/src/appointments/dto/update-appointment-status.dto.ts).
- **Features:** patient books (verifies doctor exists & approved; blocks double-booking of same doctor/date/time unless cancelled; generates a random `meetingLink` string); list-by-patient; list-by-doctor; detail; status update.
- **Status:** Working with correctness/authorization gaps.
- **Gaps:** status transitions are unvalidated — any party to the appointment can set **any** status (a patient could set `COMPLETED` or `CONFIRMED`; no state machine). `GET /appointments/:id` has **no ownership check** (IDOR). Booking ignores availability. There is a `getAllAppointments()` service method that is **not exposed by any route** (dead code; admin dashboard uses its own query).

## 3.5 Prescriptions (+ PDF)

- **Purpose:** doctors write prescriptions; patients read/download them as PDF.
- **Files:** [prescriptions.controller.ts](telemedicine-backend/src/prescriptions/prescriptions.controller.ts), [prescriptions.service.ts](telemedicine-backend/src/prescriptions/prescriptions.service.ts), [dto/create-prescription.dto.ts](telemedicine-backend/src/prescriptions/dto/create-prescription.dto.ts).
- **Features:** create (validates the appointment belongs to the doctor and has no existing prescription); get-by-appointment; my-prescriptions (patient); **PDF generation via PDFKit** rendering a clinical-style Rx sheet (`GET /prescriptions/:id/pdf`). Medicines stored as JSON array.
- **Status:** Working — the most polished module (nice PDF layout).
- **Gaps:** **critical PHI exposure** — `GET /prescriptions/appointment/:appointmentId`, `GET /prescriptions/:id/pdf`, and the internal `findById` do **no authorization check** that the caller owns the prescription. Any authenticated user can enumerate and download **any** patient's prescription PDF ([Section 17](#17-security-review)). Medicines array is not deeply validated (only `@IsArray()`).

## 3.6 Payments (Stripe + demo fallback)

- **Purpose:** collect the consultation fee.
- **Files:** [payments.controller.ts](telemedicine-backend/src/payments/payments.controller.ts), [payments.service.ts](telemedicine-backend/src/payments/payments.service.ts), [dto/create-payment.dto.ts](telemedicine-backend/src/payments/dto/create-payment.dto.ts).
- **Features:** create payment intent (real Stripe when a genuine `sk_test_`/`sk_live_` key is configured, else a **demo intent** so the flow works offline); confirm payment (marks `COMPLETED`); my payment history. Frontend [PaymentModal.jsx](telemedicine-frontend/src/components/payment/PaymentModal.jsx) collects card fields and runs create→confirm.
- **Status:** Working in demo mode; real Stripe path present but never exercised with a real key.
- **Gaps:** **no Stripe webhooks** — confirmation is client-driven and trust-based. `POST /payments/confirm/:transactionId` performs **no check that the caller owns the payment** — any authenticated user can mark any transaction `COMPLETED` (broken access control). No refund flow despite a `REFUNDED` enum value. `@stripe/react-stripe-js`/`@stripe/stripe-js` are dependencies but the frontend uses a **hand-rolled** card form, not Stripe Elements — the Stripe React libs are effectively unused.

## 3.7 Chat (real-time)

- **Purpose:** real-time patient↔doctor messaging.
- **Files:** [chat.gateway.ts](telemedicine-backend/src/chat/chat.gateway.ts), [chat.module.ts](telemedicine-backend/src/chat/chat.module.ts); frontend [ChatRoom.jsx](telemedicine-frontend/src/components/chat/ChatRoom.jsx), [patient/Chat.jsx](telemedicine-frontend/src/pages/patient/Chat.jsx), [doctor/Chat.jsx](telemedicine-frontend/src/pages/doctor/Chat.jsx).
- **Features:** Socket.IO gateway on namespace `/chat`; `sendMessage` persists + relays to receiver if online + echoes to sender; `getMessages` returns thread & marks read; `joinRoom`; online/offline broadcast; messages persisted to `chat_messages`.
- **Status:** Working for the happy path.
- **Gaps:** **no authentication on the socket** — `userId` is taken verbatim from the handshake query, so a client can impersonate anyone and read/send messages as any user (major security hole, [Section 17](#17-security-review)). `userOnline`/`userOffline` events are emitted but **not consumed** by the UI. Unread-count is not surfaced. Contacts are derived only from appointments.

## 3.8 Notifications

- **Purpose:** in-app notifications.
- **Files:** [notifications.controller.ts](telemedicine-backend/src/notifications/notifications.controller.ts), [notifications.service.ts](telemedicine-backend/src/notifications/notifications.service.ts); frontend [Notifications.jsx](telemedicine-frontend/src/pages/Notifications.jsx).
- **Features (read side):** list (latest 50), unread count, mark-as-read, mark-all-read.
- **Status:** **Read-only shell — effectively non-functional.** `NotificationsService.create()` exists but is **never called anywhere** in the codebase (verified by search: no controller endpoint, and no other service imports `NotificationsService`). No domain event (appointment booked, payment made, doctor approved, prescription issued) generates a notification. Therefore **the notification list is always empty** in practice.
- **Missing:** any producer of notifications; websocket push; notification preferences.

## 3.9 Admin

- **Purpose:** platform administration.
- **Files:** [admin.controller.ts](telemedicine-backend/src/admin/admin.controller.ts), [admin.service.ts](telemedicine-backend/src/admin/admin.service.ts); frontend `pages/admin/*`.
- **Features:** dashboard KPIs (patient/doctor/appointment counts, completed-payment revenue sum, pending-doctor count, 10 recent appointments); pending-doctor list; approve doctor (`isApproved=true`); reject doctor (**hard delete** of the profile); list users with role filter; toggle user active status; list all payments.
- **Status:** Working; the most complete role experience.
- **Gaps:** reject = destructive delete (no soft-delete/audit). No pagination on user/payment lists. No admin creation flow (admin only exists via seed).

## 3.10–3.14 Not-Implemented modules

| Module | Evidence of absence |
|---|---|
| **Video Consultation** | No SDK dependency (no WebRTC/Twilio/Agora/ZegoCloud/Jitsi). `meetingLink` is a random 8-char string ([appointments.service.ts](telemedicine-backend/src/appointments/appointments.service.ts) L44). "Join Call" button in [patient/Appointments.jsx](telemedicine-frontend/src/pages/patient/Appointments.jsx) has **no `onClick`**. |
| **Medical Records** | `MedicalRecord` table exists in [schema.prisma](telemedicine-backend/prisma/schema.prisma) but **no module/service/controller/route** references it (verified by search). No upload endpoint, no storage integration. |
| **FHIR / HL7 / ICD / CPT / LOINC / SNOMED** | Zero occurrences anywhere. No interoperability layer. |
| **AI** | Zero occurrences. No LLM/ML/recommendation/chatbot code. |
| **Email** | `nodemailer` + `@types/nodemailer` are dependencies and `MAIL_*` env vars exist, but **no mail code exists** in `src/` (verified by search). |

---

# 4. Current Progress

### 4.1 What is completed (working end-to-end)

- ✅ Registration/login/JWT auth with role guards.
- ✅ Doctor profile creation + admin approval gate.
- ✅ Public doctor discovery (list, filter by specialization, detail page).
- ✅ Appointment booking with double-booking prevention.
- ✅ Consultation fee payment (demo mode; real Stripe path coded).
- ✅ Doctor appointment lifecycle (confirm/complete/cancel) and prescription authoring.
- ✅ PDF prescription generation & download.
- ✅ Real-time text chat (happy path).
- ✅ Admin dashboard, approvals, user management, payment oversight.
- ✅ Seed data + demo credentials.

### 4.2 Partially completed

- 🟡 **Chat** — works but unauthenticated; online-status UI unwired.
- 🟡 **Availability** — only one range per weekday; not enforced at booking.
- 🟡 **Payments** — no webhooks, confirmation is trust-based, ownership not enforced.
- 🟡 **Appointments** — status transitions unvalidated; booking ignores availability.
- 🟡 **Users** — read endpoints lack ownership checks.

### 4.3 Unfinished / shell only

- 🔴 **Notifications** — read UI exists, but nothing ever creates a notification → always empty.
- 🔴 **Medical records** — table only.

### 4.4 Completely missing

- ❌ Video calling, email/reminders, OAuth, refresh tokens, password reset, ratings/reviews, rescheduling, insurance, analytics/reports, file uploads, FHIR/AI, tests, CI/CD, Docker/K8s.

### 4.5 Completion estimate

```mermaid
pie title Feature completion vs documented MVP scope
    "Done" : 55
    "Partial" : 20
    "Shell/Not started" : 25
```

| Dimension | Completion |
|---|---|
| Documented MVP feature scope | ~65% |
| Production-grade healthcare product | ~25–30% |
| Non-functional readiness (tests, security, ops) | ~15% |

---

# 5. Repository Structure

```mermaid
flowchart TD
    ROOT[Telemedicine/]
    ROOT --> BE[telemedicine-backend/ · NestJS API]
    ROOT --> FE[telemedicine-frontend/ · React SPA]
    ROOT --> VS[.vscode/ · editor recommendations]

    BE --> BEsrc[src/ · feature modules]
    BE --> BEprisma[prisma/ · schema, migration, seed]
    BE --> BEtest[test/ · e2e stub]
    BE --> BEcfg[configs: package.json, tsconfig, eslint, .env]

    FE --> FEsrc[src/ · pages, components, context, services]
    FE --> FEpub[public/ · favicon, icons]
    FE --> FEcfg[configs: vite.config.js, eslint, package.json]
```

### Explained tree (application files only; `node_modules/` & `dist/` omitted)

```
Telemedicine/
├── .vscode/
│   └── extensions.json            # Recommends the "antigravity-copilot" extension
│
├── telemedicine-backend/          # NestJS 11 + Prisma 6 API
│   ├── .env                       # ⚠ committed; placeholder secrets (should be .env.example)
│   ├── .gitignore                 # ignores node_modules, dist, .env, maps, coverage
│   ├── .prettierrc                # singleQuote, trailingComma: all
│   ├── eslint.config.mjs          # typescript-eslint (type-checked) + prettier
│   ├── nest-cli.json              # Nest build config (deleteOutDir)
│   ├── tsconfig.json              # nodenext, ES2023, strictNullChecks
│   ├── tsconfig.build.json        # build excludes
│   ├── package.json               # deps + db:* / test scripts
│   ├── README.md                  # ⚠ default NestJS boilerplate readme (not project-specific)
│   ├── PROJECT_DOCUMENTATION.md   # the real project doc (modules, endpoints, credentials, run steps)
│   ├── prisma/
│   │   ├── schema.prisma          # 9 models, 4 enums
│   │   ├── seed.ts                # admin + 4 doctors + 2 patients + availabilities
│   │   └── migrations/
│   │       ├── migration_lock.toml
│   │       └── 20260402185145_init/migration.sql
│   └── src/
│       ├── main.ts                # bootstrap: CORS *, global ValidationPipe, /api prefix, Swagger /api/docs
│       ├── app.module.ts          # imports all feature modules + ConfigModule (global)
│       ├── prisma/                # PrismaModule (global) + PrismaService
│       ├── common/decorators/     # @CurrentUser(), @Roles()
│       ├── auth/                  # controller, service, module, JWT strategy, guards, DTOs
│       ├── users/                 # controller, service, module, DTO
│       ├── doctors/               # controller, service, module, 2 DTOs
│       ├── appointments/          # controller, service, module, 2 DTOs
│       ├── prescriptions/         # controller, service (+PDFKit), module, DTO
│       ├── payments/              # controller, service (Stripe+demo), module, DTO
│       ├── chat/                  # Socket.IO gateway + module (no controller/DTO)
│       ├── notifications/         # controller, service, module (no producer)
│       └── admin/                 # controller, service, module (no DTO)
│
└── telemedicine-frontend/         # React 19 + Vite 8 + Tailwind 4 SPA
    ├── .gitignore
    ├── index.html                 # title: "MediConnect - Telemedicine Platform"
    ├── vite.config.js             # port 5173; proxies /api and /socket.io → :3000
    ├── eslint.config.js           # flat config, react-hooks + react-refresh
    ├── package.json
    ├── README.md                  # ⚠ default Vite React template readme
    ├── public/                    # favicon.svg, icons.svg
    └── src/
        ├── main.jsx               # React root
        ├── App.jsx                # all routes + role-based redirect
        ├── index.css              # Tailwind import + base body font
        ├── assets/                # hero.png, react.svg, vite.svg
        ├── context/AuthContext.jsx# auth state + localStorage token
        ├── services/api.js        # Axios instance + every endpoint wrapper
        ├── hooks/                 # ⚠ empty directory (no files)
        ├── utils/                 # ⚠ empty directory (no files)
        ├── components/
        │   ├── common/            # LoadingSpinner, ProtectedRoute
        │   ├── layout/            # Navbar, Sidebar, DashboardLayout
        │   ├── chat/              # ChatRoom
        │   └── payment/           # PaymentModal
        └── pages/
            ├── Landing.jsx, DoctorsList.jsx, DoctorDetail.jsx, Notifications.jsx
            ├── auth/              # Login, Register
            ├── patient/          # Dashboard, Appointments, Prescriptions, Payments, Chat
            ├── doctor/           # Dashboard, Appointments, Profile, Availability, Chat
            └── admin/            # Dashboard, DoctorApprovals, Users, Payments
```

**Folder-purpose summary:**

| Folder | Purpose |
|---|---|
| `telemedicine-backend/src/<feature>/` | One NestJS module per bounded context (controller = HTTP, service = business logic, dto = validated input). |
| `telemedicine-backend/src/prisma/` | Global Prisma client wrapper with connect/disconnect lifecycle. |
| `telemedicine-backend/src/common/` | Cross-cutting decorators (`@CurrentUser`, `@Roles`). Note: a `common/interceptors/` folder exists but contains **no files**. |
| `telemedicine-backend/prisma/` | Schema, migrations, seed. |
| `telemedicine-frontend/src/pages/` | Route-level screens grouped by role. |
| `telemedicine-frontend/src/components/` | Reusable UI (layout, common, chat, payment). |
| `telemedicine-frontend/src/context/` | React context for auth. |
| `telemedicine-frontend/src/services/` | Single Axios API layer. |
| `telemedicine-frontend/src/hooks`, `.../utils` | **Empty** — scaffolding placeholders. |

---

# 6. Technology Stack

### 6.1 Backend

| Technology | Version (pkg) | Why it's used |
|---|---|---|
| **Node.js + TypeScript** | TS ^5.7 | Typed server runtime. |
| **NestJS** | ^11 (`@nestjs/*`) | Opinionated modular framework: DI, decorators, guards, pipes, Swagger, WebSockets. |
| **Prisma ORM** | ^6 (`@prisma/client`, `prisma`) | Type-safe DB access, migrations, seeding. |
| **PostgreSQL** | (external) | Relational store; declared in `datasource db` ([schema.prisma](telemedicine-backend/prisma/schema.prisma)). |
| **Passport + passport-jwt** | ^0.7 / ^4 | JWT auth strategy. |
| **@nestjs/jwt** | ^11 | Sign/verify JWTs (HS256, 7-day expiry). |
| **bcrypt** | ^5.1 | Password hashing (10 salt rounds). |
| **class-validator / class-transformer** | ^0.14 / ^0.5 | DTO validation via global `ValidationPipe`. |
| **socket.io + @nestjs/platform-socket.io + @nestjs/websockets** | ^4.8 / ^11 | Real-time chat gateway. |
| **stripe** | ^17 | Payment intents (real key optional; demo fallback). |
| **pdfkit + @types/pdfkit** | ^0.15 | Server-side prescription PDF rendering. |
| **@nestjs/swagger + swagger-ui-express** | ^11 / ^5 | Auto-generated API docs at `/api/docs`. |
| **@nestjs/config** | ^4 | Env var loading (global). |
| **uuid** | ^11 | Random `meetingLink` token generation. |
| **nodemailer + @types/nodemailer** | ^6.9 | **Declared but unused** — intended for email; no code. |
| **rxjs / reflect-metadata** | ^7.8 / ^0.2 | Nest runtime deps. |

Dev/test: `jest` ^30, `ts-jest`, `supertest`, `@nestjs/testing`, `eslint` ^9 + `typescript-eslint` ^8, `prettier` ^3.

### 6.2 Frontend

| Technology | Version (pkg) | Why it's used |
|---|---|---|
| **React** | ^19.2 | SPA UI library. |
| **Vite** | ^8 | Dev server + bundler (+ dev proxy to backend). |
| **Tailwind CSS** | ^4.2 (`@tailwindcss/vite`) | Utility-first styling (v4, imported via `@import "tailwindcss"` in `index.css`). |
| **react-router-dom** | ^7.13 | Client routing + nested/protected routes. |
| **axios** | ^1.14 | HTTP client with JWT interceptor. |
| **socket.io-client** | ^4.8 | Chat client. |
| **react-hot-toast** | ^2.6 | Toast notifications. |
| **react-icons** | ^5.6 | Feather (`Fi*`) icon set. |
| **date-fns** | ^4.1 | Date formatting. |
| **@stripe/react-stripe-js + @stripe/stripe-js** | ^6.1 / ^9 | Present but **not actually used** (custom card form instead). |

Dev: `eslint` ^9 (flat) + `eslint-plugin-react-hooks` + `eslint-plugin-react-refresh`, `@vitejs/plugin-react` ^6.

### 6.3 Technologies NOT present (despite being typical for the domain / claimed in docs)

| Area | Status |
|---|---|
| Video SDK (WebRTC/Twilio/Agora/Zego/Jitsi) | **Not Implemented** |
| Redis / caching / queues | **Not Implemented** |
| Docker / Compose / Kubernetes | **Not Implemented** |
| CI/CD (GitHub Actions, etc.) | **Not Implemented** |
| Cloud/object storage (S3) | **Not Implemented** |
| FHIR/HL7 libraries | **Not Implemented** |
| AI/LLM SDKs | **Not Implemented** |
| Email transport (nodemailer wired) | **Dependency only, no code** |

---

# 7. Architecture

### 7.1 System architecture (as-built)

```mermaid
flowchart TB
    subgraph Client [Browser · React 19 SPA @ :5173]
        UI[Pages & Components]
        CTX[AuthContext<br/>localStorage token]
        API[services/api.js<br/>Axios + JWT interceptor]
        WS[socket.io-client]
        UI --> CTX --> API
        UI --> WS
    end

    subgraph ViteProxy [Vite Dev Proxy]
        P1[/api → :3000/]
        P2[/socket.io → :3000 ws/]
    end

    subgraph Server [NestJS API @ :3000  prefix /api]
        MAIN[main.ts<br/>CORS * · ValidationPipe · Swagger]
        subgraph Modules
            AUTH[AuthModule]
            USERS[UsersModule]
            DOCS[DoctorsModule]
            APPT[AppointmentsModule]
            RX[PrescriptionsModule]
            PAY[PaymentsModule]
            CHAT[ChatGateway /chat]
            NOTIF[NotificationsModule]
            ADMIN[AdminModule]
        end
        GUARDS[JwtAuthGuard + RolesGuard]
        PRISMA[PrismaService global]
    end

    DB[(PostgreSQL<br/>9 tables)]
    STRIPE[[Stripe API<br/>optional]]
    PDF[[PDFKit<br/>in-process]]

    API -->|HTTP/JSON + Bearer JWT| P1 --> MAIN
    WS -->|WebSocket| P2 --> CHAT
    MAIN --> Modules
    Modules --> GUARDS
    Modules --> PRISMA --> DB
    PAY -.->|if real key| STRIPE
    RX --> PDF
```

### 7.2 Backend module dependency graph

```mermaid
flowchart LR
    APP[AppModule] --> CONF[ConfigModule global]
    APP --> PRIS[PrismaModule global]
    APP --> AUTH & USERS & DOCS & APPT & RX & PAY & CHAT & NOTIF & ADMIN
    AUTH --> JWT[JwtModule] & PASS[PassportModule]
    AUTH -->|exports| USERS
    USERS & DOCS & APPT & RX & PAY & NOTIF & ADMIN & CHAT --> PRIS
    APPT -. guards .-> AUTH
    RX -. guards .-> AUTH
```

*(All feature modules consume the global `PrismaService`. Guards/strategies live in `AuthModule` and are referenced directly by other controllers via `@UseGuards`.)*

### 7.3 Request lifecycle (protected endpoint)

```mermaid
sequenceDiagram
    participant C as React SPA
    participant AX as Axios interceptor
    participant N as Nest (main.ts)
    participant G as JwtAuthGuard→JwtStrategy
    participant RG as RolesGuard
    participant S as Service
    participant DB as PostgreSQL

    C->>AX: call e.g. getMyPrescriptions()
    AX->>AX: attach Authorization: Bearer <token>
    AX->>N: GET /api/prescriptions/my
    N->>N: ValidationPipe (whitelist/transform)
    N->>G: verify JWT + load user + isActive
    G-->>N: req.user = User
    N->>RG: check @Roles metadata vs user.role
    RG-->>N: allow
    N->>S: findPatientPrescriptions(userId)
    S->>DB: Prisma query
    DB-->>S: rows
    S-->>C: JSON
```

### 7.4 Authentication flow

```mermaid
sequenceDiagram
    participant U as User
    participant FE as React (Login.jsx)
    participant API as AuthController/Service
    participant DB as PostgreSQL
    U->>FE: email + password
    FE->>API: POST /api/auth/login
    API->>DB: findUnique(email) + include doctorProfile
    API->>API: bcrypt.compare, check isActive
    API->>API: jwt.sign({sub,email,role}, 7d)
    API-->>FE: { user, accessToken }
    FE->>FE: localStorage.setItem(token/user); setUser
    FE->>U: redirect by role
```

### 7.5 Video flow (intended vs actual)

```mermaid
flowchart LR
    A[Appointment created] --> B[meetingLink = 'meeting-xxxxxxxx']
    B --> C{Join Call button}
    C -->|actual| D[No handler — does nothing]
    C -.->|intended| E[WebRTC/3rd-party room — NOT IMPLEMENTED]
```

### 7.6 FHIR flow

**Not Implemented.** There is no FHIR resource model, mapping, or endpoint. The domain uses a bespoke relational schema, not FHIR resources (`Patient`, `Practitioner`, `Appointment`, `Encounter`, `MedicationRequest`, etc.). See [Section 12](#12-healthcare-features).

---

# 8. Database Analysis

Source of truth: [telemedicine-backend/prisma/schema.prisma](telemedicine-backend/prisma/schema.prisma) and the single migration [20260402185145_init/migration.sql](telemedicine-backend/prisma/migrations/20260402185145_init/migration.sql). Provider: **PostgreSQL**.

### 8.1 Enums

| Enum | Values |
|---|---|
| `Role` | `PATIENT`, `DOCTOR`, `ADMIN` |
| `AppointmentStatus` | `PENDING`, `CONFIRMED`, `IN_PROGRESS`, `COMPLETED`, `CANCELLED` |
| `PaymentStatus` | `PENDING`, `COMPLETED`, `FAILED`, `REFUNDED` |
| `NotificationType` | `APPOINTMENT`, `PAYMENT`, `PRESCRIPTION`, `GENERAL` |

### 8.2 ER Diagram

```mermaid
erDiagram
    User ||--o| DoctorProfile : "has (if DOCTOR)"
    DoctorProfile ||--o{ Availability : "sets"
    User ||--o{ Appointment : "as patient"
    User ||--o{ Appointment : "as doctor"
    Appointment ||--o| Prescription : "yields"
    Appointment ||--o| Payment : "paid by"
    Appointment ||--o{ ChatMessage : "thread"
    User ||--o{ ChatMessage : "sends"
    User ||--o{ ChatMessage : "receives"
    User ||--o{ Notification : "receives"
    User ||--o{ MedicalRecord : "owns"
    User ||--o{ Payment : "makes"

    User {
        string id PK
        string email UK
        string password
        string firstName
        string lastName
        string phone
        string avatar
        Role role
        boolean isActive
        datetime createdAt
        datetime updatedAt
    }
    DoctorProfile {
        string id PK
        string userId UK,FK
        string specialization
        int experience
        string qualification
        string bio
        float fee
        boolean isApproved
    }
    Availability {
        string id PK
        string doctorProfileId FK
        string day
        string startTime
        string endTime
    }
    Appointment {
        string id PK
        string patientId FK
        string doctorId FK
        datetime date
        string time
        AppointmentStatus status
        string meetingLink
        string notes
    }
    Prescription {
        string id PK
        string appointmentId UK,FK
        string diagnosis
        json medicines
        string notes
        string pdfUrl
    }
    Payment {
        string id PK
        string appointmentId UK,FK
        string userId FK
        float amount
        PaymentStatus status
        string transactionId
        string method
    }
    ChatMessage {
        string id PK
        string senderId FK
        string receiverId FK
        string appointmentId FK
        string message
        boolean isRead
    }
    Notification {
        string id PK
        string userId FK
        string title
        string message
        NotificationType type
        boolean isRead
    }
    MedicalRecord {
        string id PK
        string patientId FK
        string type
        string fileUrl
        string description
    }
```

### 8.3 Table-by-table

| Table (`@@map`) | Purpose | Key fields | Relationships | Notes / gaps |
|---|---|---|---|---|
| **users** | All humans (patient/doctor/admin). | `email` (unique), `password` (bcrypt), `role`, `isActive`. | 1–1 `DoctorProfile`; 1–N appointments (as patient & doctor), messages (sent/received), notifications, medical records, payments. | Password stored on the row that the JWT strategy returns as `req.user` — handle with care ([Section 17](#17-security-review)). |
| **doctor_profiles** | Clinician profile & approval gate. | `userId` (unique), `specialization`, `experience`, `qualification`, `fee`, `isApproved`. | 1–1 `User` (cascade delete); 1–N `Availability`. | `isApproved` defaults `false`; gate for discovery/booking. |
| **availabilities** | Doctor weekly slot. | `day` (string), `startTime`, `endTime` (strings). | N–1 `DoctorProfile` (cascade). | Times are **plain strings**, not typed; one row per (profile, day) enforced by service logic, **not** by a DB unique constraint. |
| **appointments** | Patient↔doctor booking. | `date` (datetime), `time` (string), `status`, `meetingLink`, `notes`. | N–1 patient, N–1 doctor (both `RESTRICT` delete); 1–1 prescription, 1–1 payment; 1–N messages. | No FK to `Availability`; `date`+`time` split across a datetime and a string. No unique constraint preventing duplicate slots (enforced only in service). |
| **prescriptions** | Digital Rx. | `appointmentId` (unique), `diagnosis`, `medicines` (JSONB), `notes`, `pdfUrl`. | 1–1 `Appointment` (RESTRICT). | `pdfUrl` column exists but is **never populated** (PDFs are generated on demand, not stored). `medicines` is schemaless JSON. |
| **payments** | Consultation fee record. | `appointmentId` (unique), `userId`, `amount`, `status`, `transactionId`, `method`. | 1–1 `Appointment`; N–1 `User`. | `transactionId` nullable; demo mode uses `demo_pi_*`. |
| **chat_messages** | Chat persistence. | `senderId`, `receiverId`, `appointmentId?`, `message`, `isRead`. | N–1 sender, receiver, optional appointment (`SET NULL`). | No indexes on sender/receiver/appointment → will scan as volume grows. |
| **notifications** | In-app notifications. | `userId`, `title`, `message`, `type`, `isRead`. | N–1 `User`. | **No producer** ever writes here (see [3.8](#38-notifications)). |
| **medical_records** | Patient files. | `patientId`, `type`, `fileUrl`, `description`. | N–1 `User`. | **Orphan table** — no code references it. |

### 8.4 Indexes present

Only the unique indexes from the migration: `users.email`, `doctor_profiles.userId`, `prescriptions.appointmentId`, `payments.appointmentId`. Primary keys are UUID `TEXT`.

### 8.5 Missing tables / schema improvements

| Missing / weak | Why it matters |
|---|---|
| No `refresh_tokens` / session table | Stateless-only; no revocation. |
| No `ratings`/`reviews` table | "4.9 rating" on landing is hard-coded marketing. |
| No `organizations`/`clinics` table | No multi-tenant / hospital concept. |
| No `audit_log` table | HIPAA-style access logging impossible. |
| No indexes on FK columns (`appointments.patientId/doctorId`, `chat_messages.*`, `payments.userId`, `notifications.userId`) | Query performance at scale. |
| `availabilities` lacks a `(doctorProfileId, day)` unique constraint | Integrity enforced only in app code. |
| `Appointment` has no unique `(doctorId, date, time)` constraint | Race-condition double-booking possible (service check is not atomic). |
| `medicines` JSON is unmodeled | No referential integrity for drugs. |

---

# 9. API Documentation

Global prefix: **`/api`** ([main.ts](telemedicine-backend/src/main.ts)). Auth: **Bearer JWT** unless noted. Interactive docs: **`/api/docs`** (Swagger). Validation: global `ValidationPipe` with `whitelist`, `transform`, `forbidNonWhitelisted` (unknown body fields → 400).

### 9.1 Auth — [auth.controller.ts](telemedicine-backend/src/auth/auth.controller.ts)

| Method | URL | Description | Auth | Request body | Success response | Validation | Status codes |
|---|---|---|---|---|---|---|---|
| POST | `/api/auth/register` | Register patient/doctor | none | `RegisterDto` {email, password≥6, firstName, lastName, phone?, role} | `{message, user{...}, accessToken}` | class-validator | 201 / 400 / 409 (email taken) |
| POST | `/api/auth/login` | Login | none | `LoginDto` {email, password≥6} | `{message, user{…,doctorProfile}, accessToken}` | class-validator | 201 / 401 (bad creds / inactive) |
| GET | `/api/auth/profile` | Current user | JWT | — | user minus password | — | 200 / 401 |

### 9.2 Users — [users.controller.ts](telemedicine-backend/src/users/users.controller.ts) *(class-guarded: JWT + RolesGuard)*

| Method | URL | Description | Auth | Notes |
|---|---|---|---|---|
| GET | `/api/users` | All users | **ADMIN** | Select excludes password. |
| GET | `/api/users/me` | My details | JWT | Includes `doctorProfile`. |
| GET | `/api/users/:id` | User by id | JWT | ⚠ **No ownership check (IDOR).** |
| PATCH | `/api/users/me` | Update my profile | JWT | `UpdateUserDto` {firstName?, lastName?, phone?, avatar?}. |

### 9.3 Doctors — [doctors.controller.ts](telemedicine-backend/src/doctors/doctors.controller.ts)

| Method | URL | Description | Auth | Request | Notes |
|---|---|---|---|---|---|
| GET | `/api/doctors` | List **approved** doctors | none | `?specialization=` | Includes user + availabilities. |
| GET | `/api/doctors/specializations` | Distinct specializations | none | — | Approved only. |
| GET | `/api/doctors/:id` | Doctor by **profile id** | none | — | Includes user + availabilities. |
| POST | `/api/doctors/profile` | Create/update profile | **DOCTOR** | `CreateDoctorProfileDto` | Upsert by userId. |
| POST | `/api/doctors/availability` | Set a day's slot | **DOCTOR** | `SetAvailabilityDto` {day, startTime, endTime} | Replaces that day's slot. |
| GET | `/api/doctors/my/availability` | My slots | **DOCTOR** | — | — |

### 9.4 Appointments — [appointments.controller.ts](telemedicine-backend/src/appointments/appointments.controller.ts) *(class-guarded: JWT)*

| Method | URL | Description | Auth | Request | Notes |
|---|---|---|---|---|---|
| POST | `/api/appointments` | Book | **PATIENT** | `CreateAppointmentDto` {doctorId, date(ISO), time, notes?} | Checks approved doctor + no time clash. |
| GET | `/api/appointments/my/patient` | My appts (patient) | **PATIENT** | — | Includes doctor, prescription, payment. |
| GET | `/api/appointments/my/doctor` | My appts (doctor) | **DOCTOR** | — | Includes patient, prescription, payment. |
| GET | `/api/appointments/:id` | Detail | JWT | — | ⚠ **No ownership check (IDOR).** |
| PATCH | `/api/appointments/:id/status` | Update status | JWT (party only) | `UpdateAppointmentStatusDto` {status} | ⚠ **No transition validation.** |

### 9.5 Prescriptions — [prescriptions.controller.ts](telemedicine-backend/src/prescriptions/prescriptions.controller.ts) *(class-guarded: JWT)*

| Method | URL | Description | Auth | Notes |
|---|---|---|---|---|
| POST | `/api/prescriptions` | Create | **DOCTOR** | Must own appointment; one per appointment. |
| GET | `/api/prescriptions/appointment/:appointmentId` | By appointment | JWT | ⚠ **No ownership check (PHI).** |
| GET | `/api/prescriptions/my` | My prescriptions | **PATIENT** | — |
| GET | `/api/prescriptions/:id/pdf` | Download PDF | JWT | ⚠ **No ownership check (PHI leak).** |

### 9.6 Payments — [payments.controller.ts](telemedicine-backend/src/payments/payments.controller.ts) *(class-guarded: JWT)*

| Method | URL | Description | Auth | Notes |
|---|---|---|---|---|
| POST | `/api/payments/create-intent` | Create intent | JWT (patient owner) | `CreatePaymentDto` {appointmentId, amount≥1}. Real Stripe or demo. |
| POST | `/api/payments/confirm/:transactionId` | Confirm → COMPLETED | JWT | ⚠ **No owner check** — any user can confirm any txn. |
| GET | `/api/payments/my` | My payments | JWT | — |

### 9.7 Notifications — [notifications.controller.ts](telemedicine-backend/src/notifications/notifications.controller.ts) *(class-guarded: JWT)*

| Method | URL | Description | Auth |
|---|---|---|---|
| GET | `/api/notifications` | My notifications (≤50) | JWT |
| GET | `/api/notifications/unread-count` | Unread count | JWT |
| PATCH | `/api/notifications/:id/read` | Mark read | JWT |
| PATCH | `/api/notifications/read-all` | Mark all read | JWT |

*(All read-side only — no create endpoint; list is always empty in practice.)*

### 9.8 Admin — [admin.controller.ts](telemedicine-backend/src/admin/admin.controller.ts) *(class-guarded: JWT + Roles(ADMIN))*

| Method | URL | Description |
|---|---|---|
| GET | `/api/admin/dashboard` | KPI stats + recent appointments |
| GET | `/api/admin/doctors/pending` | Pending approvals |
| PATCH | `/api/admin/doctors/:id/approve` | Approve doctor |
| DELETE | `/api/admin/doctors/:id/reject` | Reject (hard delete) |
| GET | `/api/admin/users` | All users (`?role=`) |
| PATCH | `/api/admin/users/:id/toggle-status` | Activate/deactivate |
| GET | `/api/admin/payments` | All payments |

### 9.9 WebSocket (Socket.IO namespace `/chat`) — [chat.gateway.ts](telemedicine-backend/src/chat/chat.gateway.ts)

| Event (client→server) | Payload | Behaviour |
|---|---|---|
| connection | `?userId=` (handshake query) | Registers online user; broadcasts `userOnline`. ⚠ unauthenticated. |
| `sendMessage` | {senderId, receiverId, appointmentId?, message} | Persists; emits `newMessage` to receiver, `messageSent` to sender. |
| `getMessages` | {userId, otherUserId, appointmentId?} | Returns thread; marks received msgs read. |
| `joinRoom` | {appointmentId} | Joins a room (rooms are otherwise unused). |
| disconnect | — | Broadcasts `userOffline`. |

Server→client events: `newMessage`, `messageSent`, `userOnline`, `userOffline`.

### 9.10 Missing endpoints (notable)

- No `POST /auth/refresh`, `POST /auth/logout`, `POST /auth/forgot-password`, `POST /auth/reset-password`, `POST /auth/verify-email`.
- No notification **create**/producer, no push.
- No medical-records endpoints (upload/list/download).
- No appointment reschedule, no cancel-by-admin, no availability delete.
- No ratings/reviews endpoints.
- No Stripe **webhook** receiver.
- No health/readiness endpoint (and the default `GET /` returns **404**, breaking the only test — see [Section 18](#18-testing-analysis)).

---

# 10. Authentication

### 10.1 Mechanism

- **JWT (HS256)** signed by `@nestjs/jwt`, secret from `JWT_SECRET` env (**fallback literal `'fallback-secret'`** if missing — [auth.module.ts](telemedicine-backend/src/auth/auth.module.ts), [jwt.strategy.ts](telemedicine-backend/src/auth/strategies/jwt.strategy.ts)).
- **Expiry:** hard-coded `'7d'` in `AuthModule` (the `JWT_EXPIRATION` env var exists but is **ignored**).
- **Payload:** `{ sub: userId, email, role }` ([auth.service.ts](telemedicine-backend/src/auth/auth.service.ts) `generateToken`).
- **Passwords:** bcrypt, 10 rounds.
- **Validation on each request:** `JwtStrategy.validate()` loads the user (incl. `doctorProfile`) and rejects if missing or `!isActive`. The **full user row (including the password hash)** becomes `req.user`.

### 10.2 Token handling (frontend)

- Stored in `localStorage` under `token` (and a `user` copy) — [AuthContext.jsx](telemedicine-frontend/src/context/AuthContext.jsx).
- Attached via Axios request interceptor as `Authorization: Bearer <token>` — [services/api.js](telemedicine-frontend/src/services/api.js).
- On any `401`, the response interceptor clears storage and redirects to `/login`.
- On app load, `AuthContext` calls `GET /auth/profile` to rehydrate the user.

### 10.3 Authorization

```mermaid
flowchart LR
    REQ[Request + Bearer] --> JAG[JwtAuthGuard]
    JAG -->|valid| RG[RolesGuard]
    RG -->|reads @Roles metadata| DEC{role in required?}
    DEC -->|yes / no metadata| OK[Handler]
    DEC -->|no| DENY[403 Forbidden]
    JAG -->|invalid| U401[401 Unauthorized]
```

- `@Roles(Role...)` sets metadata; `RolesGuard` allows if no metadata is present (i.e., JWT-only routes) or if `user.role` ∈ required.
- `@CurrentUser('id')` extracts a field from `req.user`.

### 10.4 OAuth / Refresh

- **OAuth:** Not Implemented (listed as a future enhancement).
- **Refresh tokens:** **Not Implemented** — [PROJECT_DOCUMENTATION.md](telemedicine-backend/PROJECT_DOCUMENTATION.md) claims "token refresh support," but no refresh token is issued, stored, or accepted. This is an **inaccurate documentation claim**.

### 10.5 Security posture of auth

See [Section 17](#17-security-review). Highlights: fallback secret, 7-day non-refreshable token, weak password policy (≥6, no complexity), no lockout/rate-limit, password hash present on `req.user`.

---

# 11. User Roles

The `Role` enum has exactly three values. Roles such as Receptionist, Nurse, Pharmacist, Lab Tech, and Hospital/Org are **Not Implemented**.

### 11.1 Role → capability matrix

| Capability | PATIENT | DOCTOR | ADMIN |
|---|:--:|:--:|:--:|
| Register / login | ✅ | ✅ | (seed only) |
| Browse doctors (public) | ✅ | ✅ | ✅ |
| Book appointment | ✅ | ❌ | ❌ |
| Pay for appointment | ✅ (owner) | ❌ | ❌ |
| View own appointments | ✅ | ✅ | via admin |
| Update appointment status | ✅* | ✅* | ❌ |
| Create/update doctor profile | ❌ | ✅ | ❌ |
| Set availability | ❌ | ✅ | ❌ |
| Write prescription | ❌ | ✅ (own appt) | ❌ |
| View own prescriptions | ✅ | via appt | ❌ |
| Download prescription PDF | ⚠ any | ⚠ any | ⚠ any |
| Chat | ✅ | ✅ | (no UI) |
| View notifications | ✅ | ✅ | ✅ |
| Approve/reject doctors | ❌ | ❌ | ✅ |
| Manage users | ❌ | ❌ | ✅ |
| View all payments / revenue | ❌ | ❌ | ✅ |

\* Party-to-appointment only, but **no transition rules** — a patient can set any status incl. `COMPLETED`. ⚠ = broken access control (see [Section 17](#17-security-review)).

### 11.2 Frontend enforcement

`ProtectedRoute` ([components/common/ProtectedRoute.jsx](telemedicine-frontend/src/components/common/ProtectedRoute.jsx)) gates route groups by role; `App.jsx` wires patient/doctor/admin route trees; `Sidebar`/`Navbar` render role-specific menus. This is **UI-level** gating and must not be relied on for security (the API is the real boundary, and it has the gaps noted above).

---

# 12. Healthcare Features

This is a telemedicine app **by workflow**, not by clinical-standards conformance.

| Concept | Status | Evidence |
|---|---|---|
| **Appointments** | ✅ Implemented | `Appointment` model + module. |
| **Prescriptions** | ✅ Implemented | `Prescription` model + PDFKit sheet; medicines {name,dosage,duration,instructions}. |
| **Consultations** | 🟡 Partial | Scheduling/payment + **text chat** only; **no video**. |
| **Medical history / records** | 🔴 Table only | `MedicalRecord` unused. |
| **Lab reports** | ❌ Not Implemented | `MedicalRecord.type` mentions `LAB_REPORT` in a comment, but nothing uses it. |
| **Vitals** | ❌ Not Implemented | No vitals model. |
| **FHIR** | ❌ Not Implemented | No FHIR resources or mapping. |
| **HL7 (v2/CDA)** | ❌ Not Implemented | — |
| **EHR/EMR** | ❌ Not Implemented (as a concept) | Bespoke tables ≠ EHR. |
| **ICD (diagnosis codes)** | ❌ Not Implemented | `diagnosis` is free text. |
| **CPT (procedures)** | ❌ Not Implemented | — |
| **LOINC (labs)** | ❌ Not Implemented | — |
| **SNOMED CT** | ❌ Not Implemented | — |
| **Consent management** | ❌ Not Implemented | — |
| **Audit logging (HIPAA)** | ❌ Not Implemented | No audit trail of PHI access. |

**Clinical-safety note:** free-text diagnosis and unstructured medicines mean no drug–drug interaction checking, no allergy checks, and no coded interoperability. For an academic project this is acceptable; for a real product it is a fundamental gap.

---

# 13. AI Features

**Not Implemented — none whatsoever.**

Verified by search across the whole repo: there is no LLM/ML SDK, no prompt, no embedding, no recommendation engine, no chatbot, no medical summarisation, no triage/prediction model, and no AI-related dependency. The word "AI" does not appear in application code.

| Requested AI capability | Status |
|---|---|
| AI modules | Not Implemented |
| Prompt engineering | Not Implemented |
| LLM integration | Not Implemented |
| Prediction / risk scoring | Not Implemented |
| Chatbot / symptom checker | Not Implemented |
| Recommendation engine (doctor match) | Not Implemented (simple string filter only) |
| Medical summarisation | Not Implemented |

*(This is a strong candidate area for future differentiation — see [Section 25 Roadmap](#25-roadmap).)*

---

# 14. Video Consultation

**Status: Not Implemented (marketing/UI stub only).**

| Aspect | Finding |
|---|---|
| Architecture | None. No signaling server, no TURN/STUN, no room service. |
| SDK / provider | None (no WebRTC/Twilio/Agora/ZegoCloud/Jitsi dependency). |
| Call flow | `Appointment.meetingLink` = `"meeting-" + uuidv4().slice(0,8)` ([appointments.service.ts](telemedicine-backend/src/appointments/appointments.service.ts) L44) — a random label, not a real room URL. |
| "Join Call" button | Present in [patient/Appointments.jsx](telemedicine-frontend/src/pages/patient/Appointments.jsx) for `CONFIRMED`/`IN_PROGRESS`, but has **no `onClick` handler** — clicking does nothing. |
| Recording / screen share / in-call chat | Not Implemented. |
| Marketing | Landing page advertises "Video Consultations … secure video calls" — **aspirational only**. |

The only real-time communication is the Socket.IO **text chat** ([Section 3.7](#37-chat-real-time)).

---

# 15. Frontend Analysis

Stack: React 19 + Vite 8 + Tailwind 4 + react-router-dom 7 + axios + socket.io-client + react-hot-toast + react-icons + date-fns.

### 15.1 Routing ([App.jsx](telemedicine-frontend/src/App.jsx))

```mermaid
flowchart TD
    ROOT["/"] --> HR{HomeRedirect}
    HR -->|no user| LAND[Landing]
    HR -->|ADMIN| AD[/admin/dashboard/]
    HR -->|DOCTOR| DD[/doctor/dashboard/]
    HR -->|PATIENT| PD[/patient/dashboard/]

    subgraph Public
      L[/login/] --- R[/register/] --- DL[/doctors/] --- DDET[/doctors/:id/]
    end

    subgraph Patient [ProtectedRoute PATIENT + DashboardLayout]
      PD --- PA[/patient/appointments/] --- PP[/patient/prescriptions/] --- PPay[/patient/payments/] --- PC[/patient/chat/]
    end
    subgraph Doctor [ProtectedRoute DOCTOR + DashboardLayout]
      DD --- DA[/doctor/appointments/] --- DPr[/doctor/profile/] --- DAv[/doctor/availability/] --- DC[/doctor/chat/]
    end
    subgraph Admin [ProtectedRoute ADMIN + DashboardLayout]
      AD --- ADoc[/admin/doctors/] --- AU[/admin/users/] --- APay[/admin/payments/]
    end
    NOTIF[/notifications/ · all roles]
    STAR["* → redirect /"]
```

### 15.2 Pages (20)

| Page | File | Role | Purpose |
|---|---|---|---|
| Landing | `pages/Landing.jsx` | public | Hero, stats, features, CTA. |
| Login / Register | `pages/auth/*` | public | Auth forms (Register toggles Patient/Doctor). |
| DoctorsList | `pages/DoctorsList.jsx` | public | Doctor grid + specialization filter. |
| DoctorDetail | `pages/DoctorDetail.jsx` | public | Profile + booking form (date + time-slot buttons). |
| Notifications | `pages/Notifications.jsx` | all | Notification list (always empty in practice). |
| Patient Dashboard | `pages/patient/Dashboard.jsx` | patient | Stats + recent appts + quick actions. |
| Patient Appointments | `pages/patient/Appointments.jsx` | patient | Filter, cancel, pay (PaymentModal), "Join Call" stub. |
| Patient Prescriptions | `pages/patient/Prescriptions.jsx` | patient | Expandable list + PDF download. |
| Patient Payments | `pages/patient/Payments.jsx` | patient | Payment history table. |
| Patient/Doctor Chat | `pages/*/Chat.jsx` | patient/doctor | Build contacts from appts → `ChatRoom`. |
| Doctor Dashboard | `pages/doctor/Dashboard.jsx` | doctor | Today/pending/completed/patients + today's list. |
| Doctor Appointments | `pages/doctor/Appointments.jsx` | doctor | Confirm/complete/cancel + inline prescription form. |
| Doctor Profile | `pages/doctor/Profile.jsx` | doctor | Upsert profile; pending-approval banner. |
| Doctor Availability | `pages/doctor/Availability.jsx` | doctor | Add day slot; view weekly schedule. |
| Admin Dashboard | `pages/admin/Dashboard.jsx` | admin | KPIs + pending alert + recent appts. |
| Admin DoctorApprovals | `pages/admin/DoctorApprovals.jsx` | admin | Approve/reject cards. |
| Admin Users | `pages/admin/Users.jsx` | admin | User table + role filter + activate/deactivate. |
| Admin Payments | `pages/admin/Payments.jsx` | admin | Payment table + revenue sum. |

### 15.3 Components

| Component | File | Notes |
|---|---|---|
| `ProtectedRoute` | `components/common/ProtectedRoute.jsx` | Role-gated route wrapper; shows spinner while auth loads. |
| `LoadingSpinner` | `components/common/LoadingSpinner.jsx` | 3 sizes. |
| `Navbar` | `components/layout/Navbar.jsx` | Role-aware links + mobile menu. |
| `Sidebar` | `components/layout/Sidebar.jsx` | Role-specific nav; desktop only (`hidden lg:block`). |
| `DashboardLayout` | `components/layout/DashboardLayout.jsx` | Navbar + Sidebar + `<Outlet/>`. |
| `ChatRoom` | `components/chat/ChatRoom.jsx` | Socket.IO client; contacts list + thread + optimistic echo. |
| `PaymentModal` | `components/payment/PaymentModal.jsx` | Card form (formatting/validation) → create-intent → confirm. |

### 15.4 State management

- **Auth:** React Context (`AuthContext`) + `localStorage`. No Redux/Zustand/React-Query.
- **Server state:** ad-hoc `useState` + `useEffect` per page; **no caching layer** (duplicate fetches, e.g., appointments fetched in dashboard, chat, appointments pages independently).
- **Forms:** controlled components with local `useState`; **no form library** (no Formik/RHF) and **no client-side validation library** (browser `required`/`minLength` + a bespoke card validator).

### 15.5 UI / styling

- Tailwind CSS v4 utility classes throughout; blue/indigo theme; card + rounded aesthetic; toasts for feedback.
- ⚠ **Dynamic Tailwind class bug:** several files build class names by string interpolation, e.g. ``bg-${s.color}-100`` / ``text-${s.color}-600`` in [patient/Dashboard.jsx](telemedicine-frontend/src/pages/patient/Dashboard.jsx). Tailwind cannot see these at build time, so those colors will **not render** unless separately safelisted — the stat icons likely appear unstyled.

### 15.6 Charts / forms / validation

- **Charts:** None (KPIs are plain number cards; no chart library).
- **Forms:** hand-built.
- **Validation:** minimal client-side; server-side via class-validator DTOs is the real gate.

---

# 16. Backend Analysis

NestJS layered architecture: **Controller → Service → PrismaService → PostgreSQL**, with DTOs for input and guards/decorators for cross-cutting concerns.

### 16.1 Controllers (8)

`auth`, `users`, `doctors`, `appointments`, `prescriptions`, `payments`, `notifications`, `admin`. All decorated with `@ApiTags` for Swagger; most apply `@UseGuards(JwtAuthGuard[, RolesGuard])`. `ChatGateway` replaces a controller for the chat module.

### 16.2 Services (9)

Business logic + Prisma access lives here: `auth`, `users`, `doctors`, `appointments`, `prescriptions` (+ PDF), `payments` (+ Stripe), `notifications`, `admin`, `prisma`. Services are thin and readable; error handling uses Nest HTTP exceptions (`ConflictException`, `NotFoundException`, `BadRequestException`, `ForbiddenException`, `UnauthorizedException`).

### 16.3 Repositories / ORM

No repository pattern — Prisma is used directly in services (idiomatic for small Nest apps). `PrismaService` extends `PrismaClient` and manages connect/disconnect via lifecycle hooks; `PrismaModule` is `@Global()`.

### 16.4 Entities / DTOs / Mappers

- **Entities:** Prisma models (no separate ORM entity classes).
- **DTOs (9):** all use `class-validator` + `@nestjs/swagger` `@ApiProperty`. Full list in [Section 9](#9-api-documentation).
- **Mappers:** none — services hand-pick fields via Prisma `select`/`include` and manual destructuring (e.g., stripping `password`).

### 16.5 Interceptors / filters / middleware

- **Interceptors:** **none** (empty `common/interceptors/` folder). No logging/transform/timeout interceptor.
- **Exception filters:** none custom (Nest defaults).
- **Middleware:** none custom.
- **Pipes:** one global `ValidationPipe` in `main.ts`.

### 16.6 Configuration

- `@nestjs/config` global; env read via `ConfigService` (payments, JWT) or `process.env` (`PORT` in `main.ts`).
- CORS: `origin: '*'` (both HTTP and the chat gateway).
- Swagger: Bearer auth enabled; served at `/api/docs`.

### 16.7 Backend correctness observations

| Area | Observation |
|---|---|
| Double-booking | Service-level check is **not atomic**; concurrent requests can both pass (no DB unique constraint). |
| Status machine | No enforced transitions on `PATCH /appointments/:id/status`. |
| Availability | Booking never checks the doctor's `availabilities`. |
| Notifications | Producer missing (dead read-only module). |
| `getAllAppointments()` / `users.deactivate()` | Dead code (unrouted). |
| `pdfUrl` | Never written. |
| Error typing | `getAllUsers(role as any)` casts around the enum. |

---

# 17. Security Review

> **Severity legend:** 🔴 Critical · 🟠 High · 🟡 Medium · 🔵 Low. This is an **adversarial** review — it lists what is missing/wrong, not what is fine.

| # | Sev | Area | File:Line (approx) | Issue | Fix |
|---|---|---|---|---|---|
| 1 | 🔴 | Broken access control (PHI) | [prescriptions.controller.ts](telemedicine-backend/src/prescriptions/prescriptions.controller.ts):30,44 | `GET /prescriptions/appointment/:id` and `/:id/pdf` do **no ownership check** → any logged-in user can enumerate/download **any** patient's prescription PDF. | Verify the requester is the appointment's patient or doctor before returning/generating. |
| 2 | 🔴 | Unauthenticated WebSocket | [chat.gateway.ts](telemedicine-backend/src/chat/chat.gateway.ts):26,45 | `userId` taken from handshake query and message body with no JWT verification → impersonation, read/send as anyone. | Authenticate the socket handshake (JWT), derive `senderId` from the verified identity, ignore client-supplied ids. |
| 3 | 🔴 | Broken access control (payments) | [payments.controller.ts](telemedicine-backend/src/payments/payments.controller.ts):24 & [payments.service.ts](telemedicine-backend/src/payments/payments.service.ts):92 | `POST /payments/confirm/:transactionId` marks a payment `COMPLETED` with **no owner check** and no Stripe verification → anyone can mark any txn paid. | Confirm via Stripe webhook/PaymentIntent status; scope to owner. |
| 4 | 🟠 | IDOR | [appointments.controller.ts](telemedicine-backend/src/appointments/appointments.controller.ts):46, [users.controller.ts](telemedicine-backend/src/users/users.controller.ts):31 | `GET /appointments/:id` and `GET /users/:id` return records for any id without ownership/role checks. | Enforce ownership or admin role. |
| 5 | 🟠 | Missing state machine | [appointments.service.ts](telemedicine-backend/src/appointments/appointments.service.ts):112 | Any party can set any status (patient → `COMPLETED`/`CONFIRMED`). | Enforce role-specific, valid transitions. |
| 6 | 🟠 | Secrets committed | [telemedicine-backend/.env](telemedicine-backend/.env) | `.env` (placeholder secrets, JWT secret, Stripe/mail placeholders) is committed instead of `.env.example`. | Remove `.env`, ship `.env.example`, load real secrets from the environment/secret manager. |
| 7 | 🟠 | JWT fallback secret | [auth.module.ts](telemedicine-backend/src/auth/auth.module.ts):16, [jwt.strategy.ts](telemedicine-backend/src/auth/strategies/jwt.strategy.ts):16 | Falls back to literal `'fallback-secret'` if env missing → forgeable tokens in misconfig. | Fail fast if `JWT_SECRET` is unset. |
| 8 | 🟠 | Password hash on `req.user` | [jwt.strategy.ts](telemedicine-backend/src/auth/strategies/jwt.strategy.ts):20-30 | `validate()` returns the full user incl. `password`; `@CurrentUser()` (no arg) would expose it. | Strip `password` in `validate()`. |
| 9 | 🟠 | Permissive CORS | [main.ts](telemedicine-backend/src/main.ts):10 & gateway | `origin: '*'` on API and Socket.IO. | Whitelist known origins; enable credentials appropriately. |
| 10 | 🟡 | No rate limiting / lockout | (global) | No `@nestjs/throttler`; login/brute-force unthrottled. | Add throttling, especially on `/auth/*`. |
| 11 | 🟡 | Weak password policy | [register.dto.ts](telemedicine-backend/src/auth/dto/register.dto.ts):12 | Min length 6, no complexity. | Strengthen policy; add breach check. |
| 12 | 🟡 | No security headers | [main.ts](telemedicine-backend/src/main.ts) | No `helmet`, HSTS, CSP. | Add `helmet()` and headers. |
| 13 | 🟡 | Long-lived, non-revocable token | [auth.module.ts](telemedicine-backend/src/auth/auth.module.ts):16 | 7-day JWT, no refresh/blacklist; localStorage storage is XSS-exposed. | Short access token + refresh; consider httpOnly cookies. |
| 14 | 🟡 | No audit logging | (global) | No PHI access/audit trail (HIPAA expectation). | Add audit log of sensitive reads/writes. |
| 15 | 🔵 | Verbose demo creds | [Login.jsx](telemedicine-frontend/src/pages/auth/Login.jsx):95-99 | Demo credentials printed on the login screen. | Gate behind a dev flag. |

**Positives:** bcrypt hashing; global input validation with `forbidNonWhitelisted`; Prisma parameterises queries (**SQL-injection resistant**); role guards on admin/doctor/patient-only routes; `isActive` re-checked per request.

**SQL Injection / XSS / CSRF:**
- **SQLi:** Low risk — Prisma parameterises everything; no raw SQL.
- **XSS:** React escapes by default; no `dangerouslySetInnerHTML`. Main exposure is token-in-localStorage if any XSS were introduced.
- **CSRF:** Bearer-token-in-header model is not cookie-based, so classic CSRF is low — but if you move to cookies, add CSRF protection.

---

# 18. Testing Analysis

**Overall: effectively zero test coverage, and the one existing test is broken.**

| Test type | Status | Detail |
|---|---|---|
| Unit tests | ❌ None | No `*.spec.ts` files exist (Jest `testRegex` would find them; there are none). |
| Integration tests | ❌ None | — |
| E2E tests | 🔴 1, broken | [test/app.e2e-spec.ts](telemedicine-backend/test/app.e2e-spec.ts) asserts `GET /` returns 200 `"Hello World!"`. But `main.ts` sets a global `/api` prefix and there is **no** `AppController`/root route, so `GET /` → **404**. The test will **fail** if run. |
| API/contract tests | ❌ None | Swagger exists but no contract tests. |
| Frontend tests | ❌ None | No Jest/Vitest/RTL/Playwright/Cypress; no test script in [frontend package.json](telemedicine-frontend/package.json). |
| Automation framework | ❌ None | No Playwright/Selenium anywhere. |
| Coverage | 0% | `test:cov` configured but nothing to cover. |

**Testing quality:** The Jest infra is wired (backend `package.json` `jest` block, `ts-jest`, `supertest`, `@nestjs/testing`), so adding tests is low-friction — but as-is, this project is **untested**. See [Section 26 QA Readiness](#26-qa-readiness).

---

# 19. DevOps Analysis

**Overall: no DevOps/deployment tooling exists. This is a local-dev-only project.**

| Concern | Status | Detail |
|---|---|---|
| Docker | ❌ None | No Dockerfile in either project. |
| docker-compose | ❌ None | DB must be provided manually. |
| Kubernetes | ❌ None | — |
| CI/CD | ❌ None | No `.github/workflows`, no CircleCI/GitLab/Jenkins. (Backend README shows a CircleCI *badge* — it's the **default NestJS template readme**, not real CI.) |
| Cloud config | ❌ None | No Terraform/CloudFormation/serverless. |
| Env management | 🟡 Weak | Backend `.env` committed with placeholders; no `.env.example`; frontend has none (relies on Vite proxy). |
| Build | ✅ Basic | Backend `nest build`; frontend `vite build`; both `dist/` present. |
| Process mgmt | ❌ None | No PM2/systemd; `start:prod` = `node dist/main`. |
| Observability | ❌ None | No logging framework, metrics, tracing, health checks. |

**Run scripts available:**
- Backend: `start`, `start:dev`, `start:prod`, `build`, `lint`, `format`, `test*`, `db:migrate`, `db:seed`, `db:studio`, `db:generate`.
- Frontend: `dev`, `build`, `preview`, `lint`.

**Local runtime topology:** frontend `:5173` → Vite proxy → backend `:3000` → PostgreSQL `:5432`. (Note the doc's "5174/localhost" URLs are stale; `vite.config.js` uses **5173**.)

---

# 20. Documentation Audit

| Doc file | Contents | Assessment |
|---|---|---|
| [telemedicine-backend/PROJECT_DOCUMENTATION.md](telemedicine-backend/PROJECT_DOCUMENTATION.md) | The real project doc: overview, tech stack, demo credentials, URLs, modules & features, API tables, DB table list, structure, run steps, design decisions, future enhancements. | **Good & mostly accurate**, but has **overclaims**: "token refresh support" (not built), "PDF prescription download" listed under *future* (actually **is** built), video listed as future (correct). URLs stale (5174). |
| [telemedicine-backend/README.md](telemedicine-backend/README.md) | **Default NestJS starter README** (badges, generic instructions). | **Not project-specific** — misleading; should be replaced. |
| [telemedicine-frontend/README.md](telemedicine-frontend/README.md) | **Default Vite React template README.** | **Not project-specific** — should be replaced. |
| This report (`docs/PROJECT_AUDIT_REPORT.md`) | Full audit. | New. |

**Missing documentation:**
- No root-level README tying the two projects together.
- No architecture doc, no ADRs, no API reference beyond Swagger, no data-dictionary, no deployment guide, no contributing guide, no security/compliance doc, no changelog/license (backend is `UNLICENSED`).
- No `.env.example` documenting required variables.
- Empty `docs/knowledge-base/` structure referenced by tooling does not exist here (this `docs/` was created for this report).

---

# 21. Code Quality Review

### 21.1 Strengths

- Consistent NestJS module structure; clear controller/service separation; DTO validation everywhere; readable, commented services (esp. PDF and payments); idiomatic React with small components; sensible naming.

### 21.2 Dead / unused code

| Item | File | Note |
|---|---|---|
| `AppointmentsService.getAllAppointments()` | [appointments.service.ts](telemedicine-backend/src/appointments/appointments.service.ts):126 | No route. |
| `UsersService.deactivate()` | [users.service.ts](telemedicine-backend/src/users/users.service.ts):51 | No route (admin uses `toggleUserStatus`). |
| `NotificationsService.create()` | [notifications.service.ts](telemedicine-backend/src/notifications/notifications.service.ts):9 | Never called → whole notify feature inert. |
| `Prescription.pdfUrl` | schema | Never written. |
| `MedicalRecord` model | schema | No code uses it. |
| `@stripe/react-stripe-js`, `@stripe/stripe-js` | frontend deps | Not imported anywhere. |
| `nodemailer`, `@types/nodemailer` | backend deps | Not imported anywhere. |
| Empty dirs: `src/common/interceptors/`, `frontend/src/hooks/`, `frontend/src/utils/` | — | Scaffolding. |
| `favicon`/`react.svg`/`vite.svg`/`hero.png` | assets | `hero.png` imported? No — Landing uses CSS gradient; `hero.png` appears **unused**. |

### 21.3 Duplication

- Status-color maps duplicated across ~6 pages (patient/doctor/admin appointment & payment views).
- Server-fetch boilerplate (`useState`+`useEffect`+`toast`) repeated in nearly every page (a `useApi`/React-Query hook would DRY this — hence the empty `hooks/` dir).
- Contact-building logic duplicated in patient/doctor `Chat.jsx`.

### 21.4 Code smells / risks

| Smell | Where |
|---|---|
| Dynamic Tailwind classes that won't compile | [patient/Dashboard.jsx](telemedicine-frontend/src/pages/patient/Dashboard.jsx) (`bg-${color}-100`). |
| Type escape hatches | `getAllUsers(role as any)`; `noImplicitAny:false` in tsconfig. |
| Non-atomic uniqueness checks | appointment double-booking. |
| Trust-based payment confirmation | payments. |
| Client-supplied identity | chat gateway. |
| Largest method | `PrescriptionsService.generatePdf` (~180 lines) — cohesive but long; extract layout helpers. |

### 21.5 Architecture violations

- Frontend security relies partly on UI route guards while API endpoints under-enforce ownership (defense-in-depth broken).
- Notifications module advertises a capability the system never fulfils.
- No shared HTTP layer for cross-cutting concerns (logging/audit) → each service re-implements checks inconsistently.

---

# 22. Dependencies

### 22.1 Backend (runtime)

| Package | Version | Purpose | Notes |
|---|---|---|---|
| `@nestjs/*` (common/core/config/jwt/passport/platform-express/platform-socket.io/swagger/websockets) | ^11 (config ^4, jwt ^11) | Framework | Current major. |
| `@prisma/client` / `prisma` | ^6 | ORM | Current. |
| `bcrypt` | ^5.1 | Hashing | OK. |
| `passport`, `passport-jwt`, `passport-local` | ^0.7 / ^4 / ^1 | Auth | `passport-local` **unused** (no local strategy). |
| `class-validator` / `class-transformer` | ^0.14 / ^0.5 | Validation | OK. |
| `socket.io` | ^4.8 | WS | OK. |
| `stripe` | ^17 | Payments | OK; demo fallback. |
| `pdfkit` | ^0.15 | PDF | OK. |
| `swagger-ui-express` | ^5 | Docs UI | OK. |
| `nodemailer` | ^6.9 | Email | **Unused.** |
| `uuid` | ^11 | IDs/tokens | OK. |
| `rxjs`, `reflect-metadata` | ^7.8 / ^0.2 | Runtime | OK. |

### 22.2 Frontend (runtime)

| Package | Version | Purpose | Notes |
|---|---|---|---|
| `react`, `react-dom` | ^19.2 | UI | Latest major. |
| `react-router-dom` | ^7.13 | Routing | Latest major. |
| `axios` | ^1.14 | HTTP | OK. |
| `socket.io-client` | ^4.8 | Chat | OK. |
| `@stripe/react-stripe-js`, `@stripe/stripe-js` | ^6.1 / ^9 | Stripe UI | **Unused.** |
| `react-hot-toast` | ^2.6 | Toasts | OK. |
| `react-icons` | ^5.6 | Icons | OK. |
| `date-fns` | ^4.1 | Dates | OK. |

### 22.3 Outdated / attention

- Dependencies are **modern** (Nest 11, React 19, Vite 8, Prisma 6, Tailwind 4, RR7) — nothing materially outdated at time of audit.
- **Cleanup candidates:** remove `nodemailer`, `passport-local`, and the two Stripe React libs (or start using them).
- No lockfile audit was run here; recommend `npm audit` in both projects.

---

# 23. Known Issues

*(No `TODO`/`FIXME`/`HACK` comments exist in the codebase — verified by search. The issues below are behavioural, found by reading.)*

### 23.1 Broken / incorrect

| Issue | Location |
|---|---|
| E2E test fails (`GET /` 404 vs "Hello World!") | [test/app.e2e-spec.ts](telemedicine-backend/test/app.e2e-spec.ts) |
| Notifications never generated (list always empty) | [notifications.service.ts](telemedicine-backend/src/notifications/notifications.service.ts) (no caller) |
| "Join Call" button does nothing | [patient/Appointments.jsx](telemedicine-frontend/src/pages/patient/Appointments.jsx) |
| Dynamic Tailwind stat colors don't render | [patient/Dashboard.jsx](telemedicine-frontend/src/pages/patient/Dashboard.jsx) |
| Doc URL says `5174`; actual dev port `5173` | [PROJECT_DOCUMENTATION.md](telemedicine-backend/PROJECT_DOCUMENTATION.md) vs [vite.config.js](telemedicine-frontend/vite.config.js) |

### 23.2 Security defects

See [Section 17](#17-security-review): PHI IDOR on prescriptions, unauthenticated chat, trust-based payment confirmation, appointment/user IDOR, committed secrets, JWT fallback secret.

### 23.3 Logic gaps

- Booking ignores availability; status transitions unvalidated; double-booking non-atomic; only one availability slot per weekday.

### 23.4 Commented / placeholder code

- No large blocks of commented-out code. Placeholders: empty `hooks/`, `utils/`, `common/interceptors/` dirs; unused `pdfUrl`; unused deps.

---

# 24. Missing Features

| Priority | Feature | Rationale |
|---|---|---|
| 🔴 Critical | Fix broken access control (prescriptions/payments/appointments/users) + authenticate chat socket | PHI leakage & fraud; blocks any real use. |
| 🔴 Critical | Remove committed secrets; add `.env.example`; fail-fast on missing `JWT_SECRET` | Basic secret hygiene. |
| 🔴 Critical | Automated tests (unit + e2e) and fix the broken e2e | Zero coverage today. |
| 🟠 High | Real **video consultation** (WebRTC/Twilio/Agora/Daily) | Core promised feature. |
| 🟠 High | Notification **producer** (on booking/payment/approval/prescription) + optional push | Feature is inert. |
| 🟠 High | Payment **webhooks** + refund flow | Trustworthy payments. |
| 🟠 High | Appointment **state machine** + availability-aware booking | Correctness. |
| 🟠 High | Password reset + email verification (wire `nodemailer`) | Table-stakes auth. |
| 🟠 High | Refresh tokens / token revocation | Session security. |
| 🟡 Medium | Medical records upload/list/download (use the orphan table + S3) | Advertised. |
| 🟡 Medium | Ratings & reviews | Landing advertises "4.9". |
| 🟡 Medium | Appointment rescheduling; availability slot granularity | UX. |
| 🟡 Medium | Server-side pagination (users/payments/appointments) | Scale. |
| 🟡 Medium | Docker + Compose + CI/CD | Repeatable deploys. |
| 🟡 Medium | Security headers (helmet), rate limiting, audit log | Hardening/compliance. |
| 🔵 Low | AI features (symptom triage, doctor recommendation, note summarisation) | Differentiation. |
| 🔵 Low | FHIR mapping / coded clinical data (ICD/SNOMED/LOINC) | Interoperability. |
| 🔵 Low | Root README + architecture docs; replace template READMEs | Onboarding. |
| 🔵 Low | i18n, accessibility pass, charts on dashboards | Polish. |

---

# 25. Roadmap

```mermaid
flowchart LR
    subgraph P1[Phase 1 · Stabilize & Secure]
      A1[Fix access control + chat auth]
      A2[Remove secrets / .env.example]
      A3[Fix e2e + add core unit/e2e tests]
      A4[helmet + throttler + CORS whitelist]
    end
    subgraph P2[Phase 2 · Complete the MVP]
      B1[Video calling]
      B2[Notification producers + push]
      B3[Payment webhooks + refunds]
      B4[Appointment state machine + availability-aware booking]
      B5[Password reset + email verify]
    end
    subgraph P3[Phase 3 · Productionize]
      C1[Docker + Compose + CI/CD]
      C2[Pagination + indexes + caching]
      C3[Audit logging + observability]
      C4[Medical records + S3 uploads]
      C5[Ratings/reviews, rescheduling]
    end
    subgraph P4[Phase 4 · Differentiate]
      D1[AI triage / doctor match / note summaries]
      D2[FHIR + coded clinical data]
      D3[Multi-tenant / hospital orgs]
      D4[Mobile app / i18n / analytics]
    end
    P1 --> P2 --> P3 --> P4
```

| Phase | Theme | Exit criteria |
|---|---|---|
| **1** | Stabilize & Secure | No IDOR; authenticated sockets; secrets externalized; green test suite; basic hardening. |
| **2** | Complete MVP | Video works; notifications fire; payments verified server-side; correct scheduling; self-service auth recovery. |
| **3** | Productionize | One-command deploy via CI/CD; observable; performant; records + reviews live. |
| **4** | Differentiate | AI assist + interoperability + org model + reach. |

---

# 26. QA Readiness

### Can testing start?

**Partially — manual/exploratory yes; automated no.** The app runs locally with seed data and demo credentials, so a QA engineer can exercise the flows today. But there is **no automated test scaffold to build on for the frontend**, and the backend's only e2e test is broken.

### What QA should test first (risk-ranked)

1. **Access control / IDOR** — try to read/download another user's prescription/appointment/user by id; confirm the security defects.
2. **Payment flow** — demo intent → confirm; attempt to confirm someone else's transaction.
3. **Auth** — register/login/role redirects; inactive-account login; token expiry behaviour.
4. **Booking** — double-booking, past dates, booking unapproved doctors, status transitions.
5. **Prescriptions** — create (doctor-owned only), PDF rendering fidelity.
6. **Chat** — real-time delivery, impersonation via query param.
7. **Admin** — approve/reject, toggle status, revenue math.
8. **Notifications** — confirm the list is always empty (known defect).

### Missing for QA

| Need | Status |
|---|---|
| Seed data | ✅ Present ([seed.ts](telemedicine-backend/prisma/seed.ts)) — 1 admin, 4 doctors, 2 patients. |
| Demo credentials | ✅ Documented + on login screen. |
| Test env / staging | ❌ None (local only). |
| `.env.example` / setup doc | 🟡 Partial (steps in PROJECT_DOCUMENTATION; no example env). |
| Automated test harness | ❌ Backend broken/none; frontend none. |
| API collection (Postman/Swagger export) | 🟡 Swagger UI at `/api/docs`; no exported collection. |
| Test data reset script | 🟡 `db:seed` (upsert-based, safe to re-run). |
| Defined acceptance criteria | ❌ None documented. |

---

# 27. Repository Health Score

Scores are out of 10 (10 = excellent). Rationale reflects an **early-stage academic full-stack** project.

| Dimension | Score | Rationale |
|---|---:|---|
| **Architecture** | 7.0 | Clean, idiomatic NestJS + React separation; missing cross-cutting layers (interceptors/audit) and a couple of design gaps. |
| **Security** | 2.5 | Multiple critical IDOR/PHI issues, unauthenticated sockets, committed secrets, trust-based payments. |
| **Scalability** | 4.0 | Stateless API is fine, but no indexes on FKs, no pagination, no caching, single-process WS state (in-memory `onlineUsers`). |
| **Maintainability** | 6.5 | Readable, consistent, small; some duplication and dead code; empty scaffolding dirs. |
| **Documentation** | 5.0 | One good project doc; but template READMEs, stale URLs, overclaims, no `.env.example`/architecture docs. |
| **Testing** | 1.0 | Effectively zero coverage; only test is broken. |
| **Performance** | 5.5 | Fine at demo scale; unindexed queries and duplicate client fetches will hurt at scale. |
| **Code Quality** | 6.5 | Good style/naming; validation everywhere; dead code, dynamic-Tailwind bug, type escape hatches. |
| **DevOps** | 1.5 | No Docker/CI/CD/observability; local-only. |
| **Overall** | **4.2 / 10** | A promising, coherent prototype that is **not** production ready; security and testing are the dominant liabilities. |

```mermaid
%%{init: {'theme':'default'}}%%
pie title Health contribution (illustrative)
    "Architecture/Quality (good)" : 40
    "Docs/Perf (fair)" : 25
    "Security/Tests/DevOps (weak)" : 35
```

---

# 28. Continue Development Guide

*Written for the original developer returning after ~1 year.*

### "What should I do first?"

1. **Put it under Git** — this is not a repo yet. `git init`, add a root `.gitignore`, commit the current state as a baseline *before* touching anything.
2. **Get it running** (see the run guide in the final section) and log in with the seeded demo accounts to refresh your memory of the flows.
3. **Read this report's [Section 17](#17-security-review) and [Section 23](#23-known-issues)** — those are the landmines.

### "What should I understand first?"

- **Data model** — [prisma/schema.prisma](telemedicine-backend/prisma/schema.prisma) is the spine of the whole app.
- **Auth** — [auth.service.ts](telemedicine-backend/src/auth/auth.service.ts), [jwt.strategy.ts](telemedicine-backend/src/auth/strategies/jwt.strategy.ts), [roles.guard.ts](telemedicine-backend/src/auth/guards/roles.guard.ts).
- **Routing/roles on the client** — [App.jsx](telemedicine-frontend/src/App.jsx), [AuthContext.jsx](telemedicine-frontend/src/context/AuthContext.jsx), [services/api.js](telemedicine-frontend/src/services/api.js).

### "What should I build next?"

Follow [Roadmap Phase 1 → 2](#25-roadmap): fix access control and chat auth, externalize secrets, repair/expand tests — **then** video calling and notification producers.

### "What files should I read?" (in order)

1. [telemedicine-backend/PROJECT_DOCUMENTATION.md](telemedicine-backend/PROJECT_DOCUMENTATION.md)
2. [prisma/schema.prisma](telemedicine-backend/prisma/schema.prisma) + [prisma/seed.ts](telemedicine-backend/prisma/seed.ts)
3. [src/main.ts](telemedicine-backend/src/main.ts) + [src/app.module.ts](telemedicine-backend/src/app.module.ts)
4. [src/auth/*](telemedicine-backend/src/auth/)
5. One full feature slice end-to-end: [appointments](telemedicine-backend/src/appointments/) ↔ [DoctorDetail.jsx](telemedicine-frontend/src/pages/DoctorDetail.jsx)/[patient/Appointments.jsx](telemedicine-frontend/src/pages/patient/Appointments.jsx)
6. [prescriptions.service.ts](telemedicine-backend/src/prescriptions/prescriptions.service.ts) (PDF), [payments.service.ts](telemedicine-backend/src/payments/payments.service.ts) (Stripe/demo), [chat.gateway.ts](telemedicine-backend/src/chat/chat.gateway.ts)
7. [services/api.js](telemedicine-frontend/src/services/api.js) (the entire client/server contract on one page)

### "What are the priorities?"

Security → Tests → Complete-the-MVP → Productionize. Do not add features on top of the current access-control model without fixing it first.

---

# 29. Developer Notes (inferred conventions)

| Convention | Observed pattern |
|---|---|
| **Backend module layout** | `feature/feature.controller.ts`, `feature.service.ts`, `feature.module.ts`, `dto/*.dto.ts`. |
| **Naming** | PascalCase classes; camelCase methods/vars; DTOs suffixed `Dto`; Prisma models PascalCase mapped to snake_case tables via `@@map`. |
| **Validation** | Every write DTO uses `class-validator` + `@ApiProperty`; global `ValidationPipe` with whitelist. |
| **Auth pattern** | `@UseGuards(JwtAuthGuard[, RolesGuard])` + `@Roles(Role.X)` + `@CurrentUser('id')`. |
| **DB access** | Direct Prisma in services; `select`/`include` to shape responses; manual `password` stripping. |
| **Errors** | Nest HTTP exceptions with human messages. |
| **Frontend structure** | Pages by role under `pages/<role>/`; shared UI in `components/<area>/`; one Axios service module; Context for auth. |
| **Data fetching** | `useEffect` + `useState` + `react-hot-toast` for feedback; `finally` to clear loading. |
| **Styling** | Tailwind utility classes inline; blue/indigo theme; rounded cards; `Fi*` icons. |
| **Async** | `async/await`; `Promise.all` for parallel fetches. |
| **IDs** | UUID (`@default(uuid())`) everywhere. |
| **Money** | Stored as `Float`/`DOUBLE PRECISION` (⚠ avoid floats for money long-term). |
| **Folder placeholders** | Empty `hooks/`, `utils/`, `interceptors/` signal intended-but-unbuilt structure. |

---

# 30. Final Summary

### Current project status

A **coherent, demo-ready full-stack telemedicine prototype (MediConnect)** implementing the core patient↔doctor↔admin workflow: discovery, booking, payment (demo), text chat, PDF prescriptions, and admin oversight. It is **not** production ready and carries **critical security defects** and **no meaningful test coverage**.

### Completion percentage

- **~65%** of its own documented MVP scope.
- **~25–30%** against a production-grade healthcare product bar.

### Biggest strengths

1. Clean, idiomatic NestJS architecture with consistent module/DTO/guard patterns.
2. End-to-end core loop actually works (book → pay → prescribe → download PDF).
3. Polished PDF prescription generation.
4. Thoughtful Stripe **demo fallback** so the flow runs without keys.
5. Modern, up-to-date dependency stack (Nest 11 / React 19 / Prisma 6 / Vite 8 / Tailwind 4).
6. Cohesive, role-aware React UI with good UX affordances.
7. Seed data + demo credentials make evaluation trivial.

### Biggest weaknesses

1. **Broken access control / PHI exposure** (prescriptions, payments, appointments, users).
2. **Unauthenticated WebSocket** chat (impersonation).
3. **No tests** (and the one e2e is broken).
4. **No video** despite being the headline feature.
5. **Notifications never fire** (inert module).
6. **Committed secrets**, JWT fallback secret, permissive CORS, no rate limiting/headers.
7. **No DevOps** (no Docker/CI/CD), **not even under Git**.
8. Correctness gaps (status machine, availability-aware booking, non-atomic double-booking).

### Top 20 recommendations

1. Initialize Git and commit a baseline.
2. Fix prescription/appointment/user **IDOR**; scope every read to owner/role.
3. Authenticate the Socket.IO handshake; derive identity server-side.
4. Verify payments server-side via **Stripe webhooks**; scope confirm to owner.
5. Remove committed `.env`; add `.env.example`; fail-fast on missing `JWT_SECRET`.
6. Strip `password` from `JwtStrategy.validate()` output.
7. Add `helmet`, `@nestjs/throttler`, and a CORS allowlist.
8. Introduce access **audit logging**.
9. Repair the e2e test (add a health route) and write unit/e2e tests for auth, booking, prescriptions, payments.
10. Add a frontend test harness (Vitest + RTL) and a couple of Playwright smoke tests.
11. Implement an **appointment state machine** with role-aware transitions.
12. Make booking **availability-aware** and add a DB unique constraint on `(doctorId, date, time)`.
13. Wire **notification producers** (booking/payment/approval/prescription).
14. Implement **video** (Daily/Twilio/Agora/WebRTC) behind the existing "Join Call" button.
15. Add password reset + email verification (wire `nodemailer`) and refresh tokens.
16. Add DB indexes on all FK columns; add pagination to list endpoints.
17. Fix the dynamic-Tailwind color bug; extract shared status-color/util hooks.
18. Remove dead code/deps (`getAllAppointments`, `deactivate`, `passport-local`, Stripe React libs, `nodemailer` if not wired).
19. Add Docker + docker-compose + a CI pipeline (lint/test/build).
20. Replace template READMEs; add a root README + architecture doc; store money as integer minor units.

### Estimated remaining effort

| Milestone | Rough effort (1–2 devs) |
|---|---|
| Phase 1 (secure & stabilize + tests) | ~2–3 weeks |
| Phase 2 (complete MVP: video, notifications, payments, scheduling, auth recovery) | ~4–6 weeks |
| Phase 3 (productionize: Docker/CI/CD, perf, records, reviews) | ~4–6 weeks |
| Phase 4 (AI/FHIR/multi-tenant) | ~8–12+ weeks |
| **To a defensible production launch (Phases 1–3)** | **~10–15 weeks** |

### Estimated production readiness

**~30%.** The functional skeleton is present and the code is clean, but security, testing, video, and operational maturity must all be built before this could responsibly handle real patients or PHI.

---

# If I Return To This Project Tomorrow

A practical onboarding guide.

### 1. What this project currently does
MediConnect lets patients register, find/approve-gated doctors, book & (demo-)pay for appointments, chat in real time, and download PDF prescriptions; doctors manage profile/availability/appointments and prescribe; admins approve doctors, manage users, and view revenue.

### 2. What is fully working
- Auth (register/login/JWT/roles), doctor discovery & profiles, appointment booking (with clash check), demo payments, prescription authoring + PDF download, real-time text chat (happy path), admin dashboard/approvals/users/payments, seed data + demo logins.

### 3. What is partially working
- Chat (works but unauthenticated), availability (one slot/day, not enforced at booking), payments (no webhooks/ownership check), appointment status (no transition rules), user read endpoints (no ownership checks).

### 4. What is broken
- The only e2e test (expects `GET /` "Hello World!" → 404). Notifications never generate (list always empty). "Join Call" button is inert. Dynamic Tailwind stat colors don't render. Doc dev-port (5174 vs actual 5173).

### 5. What should be fixed first
- Access control / IDOR (prescriptions, payments, appointments, users) and chat authentication; remove committed secrets; repair + expand tests. (See [Section 17](#17-security-review).)

### 6. What should be built next
- Real video calling, notification producers, Stripe webhooks + refunds, appointment state machine + availability-aware booking, password reset/email verify, refresh tokens. (See [Roadmap Phase 2](#25-roadmap).)

### 7. What documentation already exists
- [telemedicine-backend/PROJECT_DOCUMENTATION.md](telemedicine-backend/PROJECT_DOCUMENTATION.md) (the useful one), Swagger at `/api/docs`, and this audit (`docs/PROJECT_AUDIT_REPORT.md`). The two `README.md` files are unmodified framework templates.

### 8. What documentation is missing
- Root README, architecture doc/ADRs, `.env.example`, data dictionary, deployment guide, security/compliance doc, API export, license.

### 9. How to run the project locally

**Prerequisites:** Node 18+, PostgreSQL 14+, npm.

```bash
# ---- Backend ----
cd telemedicine-backend
npm install
# Ensure PostgreSQL is running and DATABASE_URL in .env points to it
# (default: postgresql://postgres:test@localhost:5432/telemedicine_db)
createdb telemedicine_db                 # or: psql -U postgres -c "CREATE DATABASE telemedicine_db;"
npx prisma migrate dev                    # apply the init migration + generate client
npx prisma db seed                        # or: npx ts-node prisma/seed.ts
npm run start:dev                         # API on http://localhost:3000, Swagger at /api/docs

# ---- Frontend (new terminal) ----
cd telemedicine-frontend
npm install
npm run dev                               # SPA on http://localhost:5173 (proxies /api & /socket.io → :3000)
```

**Demo logins** (from [seed.ts](telemedicine-backend/prisma/seed.ts) / login screen):
- Admin — `admin@telemedicine.com` / `admin123`
- Doctor — `dr.smith@telemedicine.com` / `doctor123`
- Patient — `patient1@test.com` / `patient123`

**Notes:** Payments run in **demo mode** unless a real `STRIPE_SECRET_KEY` is set. There is no frontend `.env` (Vite proxy handles the API base). `npm test` (backend) currently **fails** by design of the stale stub.

### 10. How to continue development without reading the entire codebase
- Treat **[services/api.js](telemedicine-frontend/src/services/api.js)** as the contract map (every endpoint the UI calls) and **[schema.prisma](telemedicine-backend/prisma/schema.prisma)** as the data map.
- Each backend feature is self-contained in `src/<feature>/` — open just the module you're changing (controller + service + dto).
- Use **Swagger `/api/docs`** to explore/try endpoints without reading controllers.
- Use `npx prisma studio` to browse/edit data live.
- To trace any feature: find its function in `api.js` → the matching controller route → the service method → the Prisma model. That four-hop path covers 90% of changes.

---

*End of report — `docs/PROJECT_AUDIT_REPORT.md`. All findings are grounded in the files cited; every "Not Implemented" was verified by search. No behaviour was assumed without evidence.*
