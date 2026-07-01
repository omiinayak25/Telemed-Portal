import { test, expect } from '@playwright/test';

/**
 * Smoke tests covering the critical login flow and role routing.
 * Requires backend + seed running (see repo README).
 */
test.describe('MediConnect smoke', () => {
  test('landing page renders', async ({ page }) => {
    await page.goto('/');
    await expect(page.getByText(/MediConnect|Your Health/i).first()).toBeVisible();
  });

  test('patient can log in and reach their dashboard', async ({ page }) => {
    await page.goto('/login');
    await page.getByPlaceholder('Enter your email').fill('patient1@test.com');
    await page.getByPlaceholder('Enter your password').fill('patient123');
    await page.getByRole('button', { name: /login/i }).click();
    await expect(page).toHaveURL(/\/patient\/dashboard/);
  });

  test('admin can log in and reach the admin dashboard', async ({ page }) => {
    await page.goto('/login');
    await page.getByPlaceholder('Enter your email').fill('admin@telemedicine.com');
    await page.getByPlaceholder('Enter your password').fill('admin123');
    await page.getByRole('button', { name: /login/i }).click();
    await expect(page).toHaveURL(/\/admin\/dashboard/);
  });

  test('doctors list is publicly browsable', async ({ page }) => {
    await page.goto('/doctors');
    await expect(page.getByText(/Find a Doctor/i)).toBeVisible();
  });
});
