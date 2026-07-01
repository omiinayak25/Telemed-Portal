# MediConnect — Backend (API)

NestJS 11 + Prisma 6 + PostgreSQL. Provides the versioned REST API (`/api/v1`),
Socket.IO gateways (`/chat`, `/notifications`), and Swagger docs (`/api/docs`).

> Full documentation lives at the repo root: [`../README.md`](../README.md) and
> [`../docs/`](../docs/) — see especially `ARCHITECTURE.md`, `API.md`,
> `DATABASE.md`, `SECURITY.md`, `DEPLOYMENT.md`, and `DEVELOPER_GUIDE.md`.

## Quickstart

```bash
cp .env.example .env          # then edit values (JWT_SECRET must be >= 16 chars)
npm install
npx prisma migrate deploy     # apply migrations
npx prisma db seed            # seed demo data (idempotent; resets demo creds)
npm run start:dev             # http://localhost:3000  · Swagger: /api/docs
```

## Scripts

| Script | Purpose |
|---|---|
| `npm run start:dev` | Dev server (watch) |
| `npm run build` / `npm run start:prod` | Compile to `dist/` / run production |
| `npm run lint` | ESLint (type-checked) |
| `npm test` / `npm run test:e2e` / `npm run test:cov` | Unit / e2e / coverage |
| `npm run db:migrate` / `db:seed` / `db:studio` / `db:generate` | Prisma helpers |

## Demo credentials

`admin@telemedicine.com / admin123` · `dr.smith@telemedicine.com / doctor123` · `patient1@test.com / patient123`
