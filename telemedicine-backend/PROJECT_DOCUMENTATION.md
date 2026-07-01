# MediConnect - Telemedicine Platform
## Full Stack Project Documentation (MCA Final Year)

---

## 1. Project Overview

**MediConnect** is a full-stack telemedicine platform that enables patients to consult doctors online via video calls, book appointments, receive digital prescriptions, and make payments — all from one platform.

### Tech Stack

| Layer        | Technology                          |
|-------------|-------------------------------------|
| Frontend    | React.js + Vite + Tailwind CSS      |
| Backend     | Node.js + NestJS                     |
| Database    | PostgreSQL + Prisma ORM              |
| Auth        | JWT + Passport.js                    |
| Real-time   | Socket.io (Chat)                     |
| Payments    | Stripe Integration                   |
| API Docs    | Swagger (auto-generated)             |
| PDF         | PDFKit (Prescriptions)               |
| Email       | Nodemailer                           |

---

## 2. Login Credentials (Demo Users)

| Role      | Email                          | Password    | Access                                      |
|-----------|-------------------------------|-------------|---------------------------------------------|
| **Admin**   | admin@telemedicine.com         | admin123    | Dashboard, Approve Doctors, Manage Users, Payments |
| **Doctor**  | dr.smith@telemedicine.com      | doctor123   | Appointments, Write Prescriptions, Availability  |
| **Doctor**  | dr.patel@telemedicine.com      | doctor123   | Dermatology Specialist                       |
| **Doctor**  | dr.kumar@telemedicine.com      | doctor123   | General Medicine Specialist                  |
| **Doctor**  | dr.wilson@telemedicine.com     | doctor123   | Pediatrics Specialist                        |
| **Patient** | patient1@test.com              | patient123  | Book Appointments, View Prescriptions, Chat  |
| **Patient** | patient2@test.com              | patient123  | Book Appointments, View Prescriptions, Chat  |

---

## 3. URLs

| Service         | URL                              |
|----------------|----------------------------------|
| Frontend       | http://localhost:5174             |
| Backend API    | http://localhost:3000             |
| Swagger Docs   | http://localhost:3000/api/docs    |

---

## 4. Modules & Features

### 4.1 Authentication Module
- User Registration (Patient / Doctor)
- Login with Email & Password
- JWT Token-based Authentication
- Role-based Access Control (RBAC)
- Profile Management

### 4.2 Patient Module
- **Dashboard** — Health overview, stats, quick actions
- **Find Doctors** — Browse by specialization, view profiles
- **Book Appointment** — Select date, time slot, add notes
- **My Appointments** — View, filter by status, cancel
- **Prescriptions** — View digital prescriptions with medicine details
- **Payments** — Payment history with transaction details
- **Chat** — Real-time messaging with doctors (Socket.io)

### 4.3 Doctor Module
- **Dashboard** — Today's appointments, patient count, stats
- **Appointments** — View, confirm, complete, cancel appointments
- **Write Prescriptions** — Diagnosis, medicines, dosage, instructions
- **Profile Management** — Specialization, experience, fee, bio
- **Availability** — Set weekly schedule (day + time slots)

### 4.4 Admin Module
- **Dashboard** — Total patients, doctors, appointments, revenue
- **Doctor Approvals** — Review, approve, or reject new doctors
- **User Management** — View all users, activate/deactivate accounts
- **Payment Reports** — View all transactions, total revenue

### 4.5 Real-time Chat
- Socket.io WebSocket integration
- Online/offline user status
- Message read/unread tracking
- Per-appointment conversation threads

### 4.6 Notifications
- In-app notification system
- Mark as read / Mark all as read
- Notification types: Appointment, Payment, Prescription, General

---

## 5. API Endpoints

### Auth
| Method | Endpoint              | Description              | Auth |
|--------|-----------------------|--------------------------|------|
| POST   | /api/auth/register    | Register new user        | No   |
| POST   | /api/auth/login       | Login                    | No   |
| GET    | /api/auth/profile     | Get logged-in user       | Yes  |

### Users
| Method | Endpoint              | Description              | Auth  |
|--------|-----------------------|--------------------------|-------|
| GET    | /api/users            | Get all users            | Admin |
| GET    | /api/users/me         | Get my profile           | Yes   |
| PATCH  | /api/users/me         | Update my profile        | Yes   |

### Doctors
| Method | Endpoint                  | Description              | Auth    |
|--------|---------------------------|--------------------------|---------|
| GET    | /api/doctors              | List approved doctors    | No      |
| GET    | /api/doctors/specializations | Get specializations   | No      |
| GET    | /api/doctors/:id          | Get doctor detail        | No      |
| POST   | /api/doctors/profile      | Create/update profile    | Doctor  |
| POST   | /api/doctors/availability | Set availability         | Doctor  |
| GET    | /api/doctors/my/availability | Get my availability   | Doctor  |

### Appointments
| Method | Endpoint                      | Description              | Auth    |
|--------|-------------------------------|--------------------------|---------|
| POST   | /api/appointments             | Book appointment         | Patient |
| GET    | /api/appointments/my/patient  | My appointments (patient)| Patient |
| GET    | /api/appointments/my/doctor   | My appointments (doctor) | Doctor  |
| GET    | /api/appointments/:id         | Get appointment detail   | Yes     |
| PATCH  | /api/appointments/:id/status  | Update status            | Yes     |

### Prescriptions
| Method | Endpoint                              | Description              | Auth    |
|--------|---------------------------------------|--------------------------|---------|
| POST   | /api/prescriptions                    | Create prescription      | Doctor  |
| GET    | /api/prescriptions/appointment/:id    | Get by appointment       | Yes     |
| GET    | /api/prescriptions/my                 | My prescriptions         | Patient |

### Payments
| Method | Endpoint                          | Description              | Auth    |
|--------|-----------------------------------|--------------------------|---------|
| POST   | /api/payments/create-intent       | Create payment intent    | Yes     |
| POST   | /api/payments/confirm/:txnId      | Confirm payment          | Yes     |
| GET    | /api/payments/my                  | My payment history       | Yes     |

### Notifications
| Method | Endpoint                     | Description              | Auth |
|--------|------------------------------|--------------------------|------|
| GET    | /api/notifications           | Get my notifications     | Yes  |
| GET    | /api/notifications/unread-count | Unread count          | Yes  |
| PATCH  | /api/notifications/:id/read  | Mark as read             | Yes  |
| PATCH  | /api/notifications/read-all  | Mark all as read         | Yes  |

### Admin
| Method | Endpoint                          | Description              | Auth  |
|--------|-----------------------------------|--------------------------|-------|
| GET    | /api/admin/dashboard              | Dashboard stats          | Admin |
| GET    | /api/admin/doctors/pending        | Pending doctor approvals | Admin |
| PATCH  | /api/admin/doctors/:id/approve    | Approve doctor           | Admin |
| DELETE | /api/admin/doctors/:id/reject     | Reject doctor            | Admin |
| GET    | /api/admin/users                  | Get all users            | Admin |
| PATCH  | /api/admin/users/:id/toggle-status| Activate/Deactivate user | Admin |
| GET    | /api/admin/payments               | All payments             | Admin |

---

## 6. Database Schema (9 Tables)

| Table            | Description                                |
|------------------|--------------------------------------------|
| users            | All users (patients, doctors, admins)      |
| doctor_profiles  | Doctor specialization, fee, experience     |
| availabilities   | Doctor weekly schedule                     |
| appointments     | Patient-Doctor appointments                |
| prescriptions    | Digital prescriptions with medicines (JSON)|
| payments         | Stripe payment records                     |
| chat_messages    | Real-time chat messages                    |
| notifications    | In-app notifications                       |
| medical_records  | Patient uploaded medical files             |

---

## 7. Project Structure

```
telemedicine-backend/           # NestJS Backend
├── prisma/
│   ├── schema.prisma           # Database schema
│   ├── seed.ts                 # Seed data
│   └── migrations/             # DB migrations
├── src/
│   ├── auth/                   # Authentication (JWT, Guards, Strategies)
│   ├── users/                  # User CRUD
│   ├── doctors/                # Doctor profiles & availability
│   ├── appointments/           # Appointment booking & management
│   ├── prescriptions/          # Digital prescriptions
│   ├── payments/               # Stripe payment integration
│   ├── chat/                   # WebSocket chat gateway
│   ├── notifications/          # Notification system
│   ├── admin/                  # Admin dashboard & management
│   ├── prisma/                 # Database service
│   ├── common/                 # Decorators (CurrentUser, Roles)
│   ├── app.module.ts           # Root module
│   └── main.ts                 # Entry point + Swagger setup
├── .env                        # Environment variables
└── package.json

telemedicine-frontend/          # React Frontend
├── src/
│   ├── components/
│   │   ├── common/             # ProtectedRoute, LoadingSpinner
│   │   └── layout/             # Navbar, Sidebar, DashboardLayout
│   ├── context/
│   │   └── AuthContext.jsx     # Authentication state management
│   ├── pages/
│   │   ├── auth/               # Login, Register
│   │   ├── patient/            # Dashboard, Appointments, Prescriptions, Payments, Chat
│   │   ├── doctor/             # Dashboard, Appointments, Profile, Availability
│   │   ├── admin/              # Dashboard, DoctorApprovals, Users, Payments
│   │   ├── Landing.jsx         # Public landing page
│   │   ├── DoctorsList.jsx     # Browse doctors
│   │   ├── DoctorDetail.jsx    # Doctor profile + booking
│   │   └── Notifications.jsx   # Notification center
│   ├── services/
│   │   └── api.js              # Axios API service (all endpoints)
│   ├── App.jsx                 # Routes configuration
│   ├── main.jsx                # Entry point
│   └── index.css               # Tailwind CSS
├── .env
└── package.json
```

---

## 8. How to Run

### Prerequisites
- Node.js v18+
- PostgreSQL 14+
- npm

### Backend Setup
```bash
cd telemedicine-backend

# Install dependencies
npm install

# Create database
createdb telemedicine_db
# OR: psql -U postgres -c "CREATE DATABASE telemedicine_db;"

# Run migrations
npx prisma migrate dev --name init

# Seed sample data
npx ts-node prisma/seed.ts

# Start development server
npm run start:dev
# Server runs on http://localhost:3000
# Swagger docs at http://localhost:3000/api/docs
```

### Frontend Setup
```bash
cd telemedicine-frontend

# Install dependencies
npm install

# Start development server
npm run dev
# App runs on http://localhost:5173
```

---

## 9. Key Design Decisions

1. **NestJS Framework** — Modular architecture, built-in dependency injection, TypeScript support
2. **Prisma ORM** — Type-safe database queries, auto-generated migrations, seeding support
3. **JWT Authentication** — Stateless auth, role-based guards, token refresh support
4. **Socket.io** — Real-time bidirectional chat between patients and doctors
5. **Stripe Integration** — Secure payment processing with payment intents
6. **Swagger** — Auto-generated API documentation for testing
7. **Tailwind CSS** — Utility-first CSS for rapid, responsive UI development
8. **Role-based Access** — Separate dashboards and routes per role (Patient/Doctor/Admin)

---

## 10. Future Enhancements

- Video calling integration (WebRTC / ZegoCloud)
- Google OAuth login
- PDF prescription download
- Email notifications (appointment reminders)
- Medical record file uploads (AWS S3)
- Doctor ratings & reviews
- Appointment rescheduling
- Mobile responsive improvements
- Deployment (Docker + Vercel + Railway)

---

**Developed as MCA Final Year Project**
**Tech Stack: React + NestJS + PostgreSQL + Prisma + Tailwind CSS**
