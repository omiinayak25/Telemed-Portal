# MediConnect — Frontend (SPA)

React 19 + Vite 8 + Tailwind CSS 4 + React Router 7 + TanStack Query. Talks to the
backend at `/api/v1` (Vite dev-proxies `/api` and `/socket.io` to `:3000`).

> Full documentation lives at the repo root: [`../README.md`](../README.md) and
> [`../docs/`](../docs/).

## Quickstart

```bash
npm install
npm run dev        # http://localhost:5173  (proxies API + WebSocket to :3000)
```

## Scripts

| Script | Purpose |
|---|---|
| `npm run dev` | Vite dev server |
| `npm run build` / `npm run preview` | Production build / preview |
| `npm run lint` | ESLint |
| `npx playwright test` | E2E smoke (after `npm i -D @playwright/test && npx playwright install`) |

## Highlights

- Lazy-loaded routes (code splitting), `ErrorBoundary`, light/dark `ThemeContext`.
- `services/api.js` unwraps the API response envelope and transparently refreshes the access token on 401.
- Auth flows: login/register, forgot/reset password, email verification.
- Role-based dashboards for Patient / Doctor / Admin; real-time chat over an authenticated socket.
