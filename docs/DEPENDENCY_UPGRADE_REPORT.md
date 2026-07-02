# MediConnect — Dependency Upgrade Report

> **Goal:** Modernize the project to the **latest stable** ecosystem (no beta/alpha/RC), remove deprecated APIs/config, and keep everything building & passing.
> **Generated:** 2026-07-01
> **Runtime:** Node v22.21.1 · npm 10.9.4
> **Method:** Registry-verified latest-stable versions (`npm view … version`), upgraded incrementally with build/lint/test verification at each step.

## Result — all quality gates green

| Gate | Status |
|---|---|
| `npm install` (both projects) | ✅ resolves cleanly (peers satisfied) |
| `prisma generate` | ✅ Prisma Client v7.8.0 |
| `prisma migrate status` | ✅ up to date (no `package.json#prisma` deprecation) |
| `prisma db seed` | ✅ works (driver adapter) |
| Backend build (`nest build`) | ✅ `dist/main.js` |
| Backend lint (ESLint 10) | ✅ 0 errors |
| Backend unit tests | ✅ 17/17 |
| Backend e2e tests | ✅ 5/5 |
| Frontend build (Vite 8.1) | ✅ code-split |
| Frontend lint (ESLint 10) | ✅ 0 errors |
| Runtime boot | ✅ readiness "up", login works, **0 deprecation warnings** |

---

## 1. Detected versions & upgrade decision

Every package was checked against the npm registry's `latest` (stable) tag. **Decision: migrate to latest stable for all** (the project was ≤1 minor behind on most, and majors — Prisma 7, TypeScript 6, ESLint 10 — carried the deprecations called out in the task). No prereleases were used. No downgrades were needed.

### Backend

| Package | Old | New (latest stable) | Type |
|---|---|---|---|
| `prisma` / `@prisma/client` | 6.19.3 | **7.8.0** | major |
| `@prisma/adapter-pg` | — | **7.8.0** | new (driver adapter) |
| `pg` / `@types/pg` | — | **8.22.0** / 8.x | new |
| `typescript` | 5.9.3 | **6.0.3** | major |
| `eslint` / `@eslint/js` | 9.39.4 | **10.6.0** / 10.0.1 | major |
| `@nestjs/*` (core/common/platform/…) | 11.1.17 | **11.1.27** | minor |
| `@nestjs/config` | 4.0.3 | 4.0.4 | patch |
| `@nestjs/swagger` | 11.0.x | 11.4.5 | minor |
| `@nestjs/throttler` | 6.x | 6.5.0 | minor |
| `class-validator` | 0.14.4 | 0.15.1 | minor |
| `typescript-eslint` | 8.58 | 8.62.1 | minor |
| `prettier` | 3.8.1 | 3.9.4 | patch |
| `jest` / `ts-jest` | 30.0 / 29.2 | 30.4.2 / 29.4.11 | minor |
| `eslint-config-prettier` / `eslint-plugin-prettier` | 10.0 / 5.2 | 10.1.8 / 5.5.6 | minor |
| `dotenv` | (transitive) | **17.4.2** (explicit devDep) | new |

### Frontend

| Package | Old | New | Type |
|---|---|---|---|
| `eslint` / `@eslint/js` | 9.39.4 | **10.6.0** / 10.0.1 | major |
| `eslint-plugin-react-hooks` | 7.0.1 | 7.1.1 | minor (new React-Compiler rules) |
| `react` / `react-dom` | 19.2.4 | 19.2.7 | patch |
| `vite` | 8.0.1 | 8.1.2 | minor |
| `@vitejs/plugin-react` | 6.0.1 | 6.0.3 | patch |
| `tailwindcss` / `@tailwindcss/vite` | 4.2.2 | 4.3.2 | minor |
| `react-router-dom` | 7.13.2 | 7.18.1 | minor |
| `axios` | 1.14.0 | 1.18.1 | minor |
| `react-icons` | 5.6.0 | 5.7.0 | minor |
| `date-fns` | 4.1.0 | 4.4.0 | minor |
| `eslint-plugin-react-refresh` / `globals` / `@types/react` | — | 0.5.3 / 17.7.0 / 19.2.17 | patch/minor |

> **Not present / not applicable:** there is **no NestJS 12, React 20, or Vite 9** stable release — those stay at the latest 11/19/8. The frontend has no `typescript` dependency (Vite/esbuild transpiles JSX), so TypeScript 6 affects the **backend only**.

---

## 2. Deprecated APIs / config removed

| Deprecated thing | Replacement |
|---|---|
| `package.json#prisma` config block (`{ "prisma": { "seed" } }`) | **`prisma.config.ts`** (`defineConfig({ migrations: { seed } })`) |
| `datasource db { url = env("DATABASE_URL") }` in `schema.prisma` (removed in Prisma 7) | `datasource.url` in **`prisma.config.ts`** (CLI) + **driver adapter** at runtime |
| `new PrismaClient()` (no adapter — invalid in Prisma 7) | `new PrismaClient({ adapter: new PrismaPg({ connectionString }) })` |
| `tsconfig` `baseUrl` (TS5101 — deprecated, removed in TS 7) | Removed (all internal imports are relative; no path aliases needed) |
| Implicit `rootDir` (TS5011 — TS 6 requires it explicit) | Explicit `rootDir` (`.` in base, `./src` in build config) |
| `uuid` package | Node built-in `crypto.randomUUID()` (removed earlier in the enterprise pass) |

No TS compiler options from the removed-in-6 list (`importsNotUsedAsValues`, `preserveValueImports`, `keyofStringsOnly`, `noImplicitUseStrict`, `noStrictGenericChecks`, `out`, `charset`, `suppress*`) were present, so none needed removal.

---

## 3. Files changed

### Backend
| File | Change |
|---|---|
| `package.json` | Bumped all deps to latest stable; **removed `prisma` block**; added `@prisma/adapter-pg`, `pg`, `@types/pg`, `dotenv` |
| `prisma.config.ts` | **NEW** — Prisma 7 config (schema path, `migrations.seed`, `datasource.url` via `env()`, loads `.env`) |
| `prisma/schema.prisma` | Removed `url` from the `datasource` block |
| `src/prisma/prisma.service.ts` | Constructs `PrismaClient` with the `PrismaPg` driver adapter |
| `prisma/seed.ts` | Uses the `PrismaPg` adapter + `import 'dotenv/config'` |
| `tsconfig.json` | Removed `baseUrl`; added `rootDir: "."` and `strictPropertyInitialization: false` |
| `tsconfig.build.json` | Added `compilerOptions.rootDir: "./src"`; excluded `prisma.config.ts` from the build |
| `package-lock.json` | Regenerated |

### Frontend
| File | Change |
|---|---|
| `package.json` / `package-lock.json` | Bumped all deps to latest stable |
| `src/pages/patient/Appointments.jsx`, `doctor/Appointments.jsx`, `admin/DoctorApprovals.jsx`, `admin/Users.jsx` | Wrapped fetchers in `useCallback`, moved the effect after the declaration (fixes `react-hooks/immutability`), added a scoped `set-state-in-effect` disable for the intentional on-mount load |
| `src/pages/doctor/Profile.jsx` | Replaced a sync-`setState`-in-effect with a lazy `useState` initializer (fixes `react-hooks/set-state-in-effect`) |

ESLint flat configs (`eslint.config.mjs` / `eslint.config.js`) required **no changes** — they already used `typescript-eslint` / flat-config helpers that are ESLint-10 compatible.

---

## 4. Migration steps performed (in order)

1. **Prisma 6 → 7.** Installed `prisma@7`, `@prisma/client@7`, `@prisma/adapter-pg`, `pg`. Removed the schema `url`; created `prisma.config.ts` (with `datasource.url`, `migrations.seed`, `import 'dotenv/config'`); removed `package.json#prisma`. Updated `PrismaService` and `seed.ts` to construct the client with `PrismaPg`. Verified `generate`, `migrate status`, `db seed`, and a live readiness/login run through the adapter.
2. **TypeScript 5.9 → 6.** Installed `typescript@6`. Fixed the three TS 6 diagnostics: removed deprecated `baseUrl` (TS5101), set explicit `rootDir` (TS5011) in both the base and build tsconfigs, and set `strictPropertyInitialization: false` (TS 6 enables the strict family by default; decorator DTOs have no initializers). Verified build, `ts-jest` unit tests, and `typescript-eslint` lint (TS 6.0.3 is within typescript-eslint's supported `<6.1.0` range → no unsupported-version warning).
3. **NestJS 11.1.27 + backend tooling.** Bumped all `@nestjs/*`, `class-validator@0.15`, `prettier`, `typescript-eslint`, `jest`, `ts-jest`. Verified build/lint/tests.
4. **ESLint 9 → 10 (backend).** Confirmed peers (`typescript-eslint` supports `eslint@^10`; prettier plugins compatible), upgraded, verified clean lint.
5. **Frontend upgrades.** Bumped React/Vite/Tailwind/Router/Axios/plugins + ESLint 10. Addressed the new `eslint-plugin-react-hooks@7.1` React-Compiler rules (`immutability`, `set-state-in-effect`) with `useCallback` + lazy initializers.
6. **Full verification.** `npm install`, `prisma generate`, `prisma migrate`, builds, lint, unit + e2e, and a runtime boot confirming **0 deprecation warnings**.

---

## 5. Remaining technical debt

| Item | Notes |
|---|---|
| `typescript-eslint` officially supports TS `<6.1.0` | TS **6.0.3** is fine now; when TS 6.1 lands, bump `typescript-eslint` in lockstep before upgrading TS again. |
| `react-hooks/set-state-in-effect` disabled on 4 on-mount fetch effects | The React-Compiler rule discourages effect-based fetching; the long-term fix is migrating those 4 pages to **TanStack Query** (already adopted for `DoctorsList`). Tracked. |
| `npm audit` advisories (transitive, mostly dev tooling) | Triage in a dedicated pass (`npm audit fix`); none are runtime-critical. |
| `@eslint/eslintrc` (backend devDep) | No longer imported by the flat config; safe to remove in a future cleanup. |
| Prisma 7 `prisma-client-js` generator retained | Still supported in v7 (imports from `@prisma/client` unchanged — zero code churn). Migrating to the newer `prisma-client` generator (ESM, custom output) is optional and not required. |
| Prisma 7 `pg` pool tuning | `PrismaPg` opens a node-postgres pool; set pool size / timeouts for production load. |

---

## 6. Notes on how "latest stable" was determined

- Versions were read live from the npm registry (`npm view <pkg> version`, which resolves the `latest` dist-tag = newest stable, never a prerelease).
- Peer-dependency ranges were checked before each major (e.g., `typescript-eslint@8.62.1` declares `eslint: ^8.57 || ^9 || ^10` and `typescript: >=4.8.4 <6.1.0`, confirming both ESLint 10 and TypeScript 6.0.3 are officially supported — so no `--legacy-peer-deps` or overrides were needed).
- No alpha/beta/rc/preview versions were installed.
