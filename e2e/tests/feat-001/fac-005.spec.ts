import { expect, test } from '@playwright/test';

import {
  clearSiteData,
  expenseRecord,
  expectExpenseNotVisible,
  expectExpenseVisible,
  manualExpenseCasesForScenario,
  openExpenseList,
  openSignedInExpenseTracker,
} from '../../support/manualExpenseLog';
import { completeGoogleSignIn } from '../../support/ownerLogin';

const warningScenarioName = 'Browser-only storage warning explains loss, recovery, sync, and profile inspection';
const otherBrowserScenarioName = 'Another clean browser does not show a saved expense';
const clearedDataScenarioName = 'Cleared site data does not show a previously saved expense';

const savedExpense = expenseRecord('REC-FEAT-001-TODAY-PARKING');

test(warningScenarioName, { tag: ['@FEAT-001', '@FAC-005'] }, async ({ page }) => {
  const cases = manualExpenseCasesForScenario('FAC-005', warningScenarioName);

  await test.step('Given the tracker is opened on March 10, 2025', async () => {
    expect(cases).toEqual(['CASE-FEAT-001-STORAGE-WARNING']);
    await page.clock.setFixedTime(new Date('2025-03-10T12:00:00'));
    await page.goto('/');
  });

  await test.step('When the owner reviews the public tracker shell', async () => {
    await expect(page.getByRole('heading', { name: 'Your expenses stay here', level: 2 })).toBeVisible();
  });

  await test.step('Then the browser-only storage warning explains that clearing browser data can remove the expense list', async () => {
    await expect(page.getByText(/Clearing saved data can remove the list/i)).toBeVisible();
  });

  await test.step('And the warning explains that the tracker cannot recover removed expenses', async () => {
    await expect(page.getByText(/without recovery/i)).toBeVisible();
  });

  await test.step('And the warning explains that expenses do not sync to another browser', async () => {
    await expect(page.getByText(/does not sync your tracker/i)).toBeVisible();
  });

  await test.step('And the warning explains that someone with direct profile access may inspect saved browser data', async () => {
    await expect(page.getByText(/direct browser-profile inspection/i)).toBeVisible();
  });
});

test(otherBrowserScenarioName, { tag: ['@FEAT-001', '@FAC-005'] }, async ({ baseURL, browser, page }) => {
  const cases = manualExpenseCasesForScenario('FAC-005', otherBrowserScenarioName);
  const cleanContext = await browser.newContext({ baseURL });
  const cleanPage = await cleanContext.newPage();

  try {
    await test.step('Given "Downtown client parking" is saved in the owner\'s usual browser', async () => {
      expect(cases).toEqual(['CASE-FEAT-001-SEPARATE-BROWSER-NO-SAVED-ENTRY']);
      await openSignedInExpenseTracker(page, { records: [savedExpense] });
      await openExpenseList(page);
      await expectExpenseVisible(page, savedExpense);
    });

    await test.step('When the owner signs in with the approved account in another clean browser', async () => {
      await openSignedInExpenseTracker(cleanPage, { records: [] });
      await openExpenseList(cleanPage);
    });

    await test.step('Then the saved list does not show "Downtown client parking"', async () => {
      await expectExpenseNotVisible(cleanPage, savedExpense.description);
    });

    await test.step('And the clean browser offers a way to record an expense', async () => {
      await expect(cleanPage.getByText('No expenses yet.')).toBeVisible();
      await expect(cleanPage.getByRole('button', { name: 'Record an expense' })).toBeEnabled();
    });
  } finally {
    await cleanContext.close();
  }
});

test(clearedDataScenarioName, { tag: ['@FEAT-001', '@FAC-005'] }, async ({ page }) => {
  const cases = manualExpenseCasesForScenario('FAC-005', clearedDataScenarioName);

  await test.step('Given "Downtown client parking" is saved in this browser', async () => {
    expect(cases).toEqual(['CASE-FEAT-001-CLEARED-SITE-DATA-NO-SAVED-ENTRY']);
    await openSignedInExpenseTracker(page, { records: [savedExpense] });
    await openExpenseList(page);
    await expectExpenseVisible(page, savedExpense);
  });

  await test.step('When the owner clears site data and signs in again with the approved account', async () => {
    await page.getByRole('button', { name: 'Sign out' }).click();
    await clearSiteData(page);
    await completeGoogleSignIn(page, 'approved');
    await openExpenseList(page);
  });

  await test.step('Then the saved list does not show "Downtown client parking"', async () => {
    await expectExpenseNotVisible(page, savedExpense.description);
  });

  await test.step('And the browser offers a way to record an expense', async () => {
    await expect(page.getByText('No expenses yet.')).toBeVisible();
    await expect(page.getByRole('button', { name: 'Record an expense' })).toBeEnabled();
  });
});
