import { expect, test } from '@playwright/test';

import {
  expectNoExpenseControls,
  expectSignedOutShell,
} from '../../support/foundation';
import { foundationCasesForScenario, previewCredentials } from '../../support/seed';

const enabledScenarioName = 'Preview login confirms configured credentials when display is enabled';
const disabledScenarioName = 'Preview login confirms configured credentials when display is disabled';

test(enabledScenarioName, { tag: ['@FEAT-000', '@FAC-002'] }, async ({ page }) => {
  const cases = foundationCasesForScenario('FAC-002', enabledScenarioName);
  const credentials = previewCredentials();

  await test.step('Given preview access is enabled', async () => {
    expect(cases[0].settings.preview_access_enabled).toBe(true);
    await page.goto(process.env.E2E_PREVIEW_DISPLAY_ON_URL ?? '/');
    await expect(page.getByRole('heading', { name: 'Use the disposable preview login' })).toBeVisible();
  });

  await test.step('And credential display is enabled', async () => {
    expect(cases[0].settings.show_login_credentials).toBe(true);
    await expect(page.getByLabel('Preview login credentials')).toBeVisible();
  });

  await test.step('And the disposable preview account has been seeded from runtime configuration', async () => {
    expect(cases[0].settings.seed_initial_login).toBe(true);
    await expect(page.getByText(credentials.email)).toBeVisible();
  });

  await test.step('When a visitor checks the preview login with the configured credentials', async () => {
    await page.getByLabel('Preview email').fill(credentials.email);
    await page.getByLabel('Preview password').fill(credentials.password);
    await page.getByRole('button', { name: 'Check preview login' }).click();
  });

  await test.step('Then the credentials are accepted as preview-only', async () => {
    await expect(page.getByRole('status')).toHaveText('Preview credentials confirmed. The tracker remains signed out.');
  });

  await test.step('And the configured email, role, and password are displayed', async () => {
    const credentialList = page.getByLabel('Preview login credentials');
    await expect(credentialList).toContainText(credentials.email);
    await expect(credentialList).toContainText(credentials.role);
    await expect(credentialList).toContainText(credentials.password);
  });

  await test.step('And the tracker remains signed out', async () => {
    await expectSignedOutShell(page);
  });

  await test.step('And the visitor does not see controls for adding, editing, importing, exporting, or deleting expenses', async () => {
    await expectNoExpenseControls(page);
  });
});

test(disabledScenarioName, { tag: ['@FEAT-000', '@FAC-002'] }, async ({ page }) => {
  const cases = foundationCasesForScenario('FAC-002', disabledScenarioName);
  const credentials = previewCredentials();

  await test.step('Given preview access is enabled', async () => {
    expect(cases[0].settings.preview_access_enabled).toBe(true);
    await page.goto(process.env.E2E_PREVIEW_DISPLAY_OFF_URL ?? '/');
    await expect(page.getByRole('heading', { name: 'Use the disposable preview login' })).toBeVisible();
  });

  await test.step('And credential display is disabled', async () => {
    expect(cases[0].settings.show_login_credentials).toBe(false);
    await expect(page.getByLabel('Preview login credentials')).toHaveCount(0);
  });

  await test.step('And the disposable preview account has been seeded from runtime configuration', async () => {
    expect(cases[0].settings.seed_initial_login).toBe(true);
    const response = await page.request.post(`${process.env.E2E_PREVIEW_DISPLAY_OFF_URL}/api/preview/login`, {
      data: {
        email: credentials.email,
        password: credentials.password,
      },
    });
    expect(response.ok()).toBe(true);
    await expect(page.getByLabel('Preview login credentials')).toHaveCount(0);
  });

  await test.step('When a visitor checks the preview login with the configured credentials', async () => {
    await page.getByLabel('Preview email').fill(credentials.email);
    await page.getByLabel('Preview password').fill(credentials.password);
    await page.getByRole('button', { name: 'Check preview login' }).click();
  });

  await test.step('Then the credentials are accepted as preview-only', async () => {
    await expect(page.getByRole('status')).toHaveText('Preview credentials confirmed. The tracker remains signed out.');
  });

  await test.step('And the configured email, role, and password are not displayed', async () => {
    await expect(page.getByLabel('Preview login credentials')).toHaveCount(0);
    await expect(page.getByText(credentials.email)).toHaveCount(0);
    await expect(page.getByText(credentials.role, { exact: true })).toHaveCount(0);
    await expect(page.getByText(credentials.password)).toHaveCount(0);
  });

  await test.step('And the tracker remains signed out', async () => {
    await expectSignedOutShell(page);
  });

  await test.step('And the visitor does not see controls for adding, editing, importing, exporting, or deleting expenses', async () => {
    await expectNoExpenseControls(page);
  });
});
