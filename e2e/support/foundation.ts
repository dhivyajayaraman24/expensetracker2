import { expect, type Page } from '@playwright/test';

export async function expectSignedOutShell(page: Page) {
  await expect(page.getByRole('heading', { name: 'Sign in to your tracker', level: 1 })).toBeVisible();
  await expect(page.getByText(/opens only for Google accounts that the owner has pre-approved/i)).toBeVisible();
}

export async function expectStorageWarning(page: Page) {
  await expect(page.getByRole('heading', { name: 'Your expenses stay here', level: 2 })).toBeVisible();
  await expect(page.getByText(/Expenses stay in this browser on this device/i)).toBeVisible();
  await expect(page.getByText(/Clearing saved data can remove the list without recovery/i)).toBeVisible();
}

export async function expectNoExpenseControls(page: Page) {
  const controlNames = [
    /add expense/i,
    /edit expense/i,
    /import expenses/i,
    /export expenses/i,
    /delete expense/i,
  ];

  for (const name of controlNames) {
    await expect(page.getByRole('button', { name })).toHaveCount(0);
    await expect(page.getByRole('link', { name })).toHaveCount(0);
  }
}
