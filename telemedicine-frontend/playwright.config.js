import { defineConfig, devices } from '@playwright/test';

/**
 * Playwright E2E config. Assumes the frontend dev server is on :5173 and the
 * backend API + seed are running.
 *
 * Setup (one-time):
 *   npm i -D @playwright/test && npx playwright install
 * Run:
 *   npx playwright test
 */
export default defineConfig({
  testDir: './e2e',
  timeout: 30_000,
  use: {
    baseURL: process.env.E2E_BASE_URL || 'http://localhost:5173',
    trace: 'on-first-retry',
  },
  projects: [
    { name: 'chromium', use: { ...devices['Desktop Chrome'] } },
  ],
});
