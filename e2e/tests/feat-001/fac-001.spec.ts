import { expect, test } from '@playwright/test';

import {
  expenseRecord,
  expectExpenseVisible,
  expectNoMutationControls,
  manualExpenseCasesForScenario,
  openRecordExpense,
  openSignedInExpenseTracker,
  saveExpense,
} from '../../support/manualExpenseLog';

const scenarioName = "Saving today's expense and a past expense opens the read-only list";

test(scenarioName, { tag: ['@FEAT-001', '@FAC-001'] }, async ({ page }) => {
  const cases = manualExpenseCasesForScenario('FAC-001', scenarioName);
  const todayExpense = expenseRecord('REC-FEAT-001-TODAY-PARKING');
  const pastExpense = expenseRecord('REC-FEAT-001-PAST-PAPER');

  await test.step('Given the owner is signed in on March 10, 2025 with an empty expense list', async () => {
    expect(cases).toEqual(['CASE-FEAT-001-VALID-TODAY', 'CASE-FEAT-001-VALID-PAST']);
    await openSignedInExpenseTracker(page, { records: [] });
  });

  await test.step('When the owner saves an expense dated March 10, 2025 for 18.40 described as "Downtown client parking"', async () => {
    await saveExpense(page, todayExpense);
  });

  await test.step('Then the expense list opens with a saved confirmation', async () => {
    await expect(page.getByRole('heading', { name: 'Expense list', level: 1 })).toBeVisible();
    await expect(page.getByRole('status')).toHaveText('Expense saved.');
  });

  await test.step('And the list shows March 10, 2025, 18.40, and "Downtown client parking"', async () => {
    await expectExpenseVisible(page, todayExpense);
  });

  await test.step('And the list has no edit, delete, or currency-picker controls', async () => {
    await expectNoMutationControls(page);
  });

  await test.step('When the owner records another expense dated February 14, 2025 for 143.25 described as "Printer paper restock"', async () => {
    await openRecordExpense(page);
    await saveExpense(page, pastExpense);
  });

  await test.step('Then the expense list opens with a saved confirmation', async () => {
    await expect(page.getByRole('heading', { name: 'Expense list', level: 1 })).toBeVisible();
    await expect(page.getByRole('status')).toHaveText('Expense saved.');
  });

  await test.step('And the list shows February 14, 2025, 143.25, and "Printer paper restock"', async () => {
    await expectExpenseVisible(page, pastExpense);
  });

  await test.step('And the list still has no edit, delete, or currency-picker controls', async () => {
    await expectNoMutationControls(page);
  });
});
