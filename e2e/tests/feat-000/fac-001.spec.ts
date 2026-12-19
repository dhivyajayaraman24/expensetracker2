import { expect, test } from '@playwright/test';

import {
  expectNoExpenseControls,
  expectSignedOutShell,
  expectStorageWarning,
} from '../../support/foundation';
import { foundationCasesForScenario } from '../../support/seed';

const scenarioName = 'Signed-out foundation shell protects expense controls';

test(scenarioName, { tag: ['@FEAT-000', '@FAC-001'] }, async ({ page }) => {
  const cases = foundationCasesForScenario('FAC-001', scenarioName);

  await test.step('Given a visitor opens the tracker with preview access unavailable', async () => {
    expect(cases.some((seedCase) => seedCase.settings.preview_access_enabled === false)).toBe(true);
    await page.goto('/');
  });

  await test.step('When the application foundation is shown', async () => {
    await expect(page.getByRole('banner')).toBeVisible();
    await expect(page.getByRole('main')).toBeVisible();
    await expect(page.getByRole('contentinfo')).toBeVisible();
  });

  await test.step('Then the visitor sees the signed-out tracker shell', async () => {
    await expectSignedOutShell(page);
    await expect(page.getByRole('heading', { name: 'Use the disposable preview login' })).toHaveCount(0);
  });

  await test.step('And the visitor sees the browser storage warning', async () => {
    await expectStorageWarning(page);
  });

  await test.step('And the visitor can switch between light and dark themes', async () => {
    const shell = page.locator('.tracker-shell');
    await expect(shell).toHaveAttribute('data-theme', 'light');
    await page.getByRole('button', { name: 'Switch to dark theme' }).click();
    await expect(shell).toHaveAttribute('data-theme', 'dark');
    await page.getByRole('button', { name: 'Switch to light theme' }).click();
    await expect(shell).toHaveAttribute('data-theme', 'light');
  });

  await test.step('And the visitor does not see controls for adding, editing, importing, exporting, or deleting expenses', async () => {
    await expectNoExpenseControls(page);
  });
});
