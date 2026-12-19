import { expect, test } from '@playwright/test';

import {
  draftInput,
  expenseRecord,
  expectListUnchanged,
  fillExpenseForm,
  expectManualExpenseWorkspaceReady,
  makeExpenseReadsUnavailable,
  makeExpenseWritesReject,
  manualExpenseCasesForScenario,
  openExpenseList,
  openSignedInExpenseTracker,
} from '../../support/manualExpenseLog';
import { completeGoogleSignIn } from '../../support/ownerLogin';

const emptyScenarioName = 'Empty saved list offers a way to record an expense';
const readFailureScenarioName = 'Read failure is shown as unavailable instead of empty';
const failedSaveScenarioName = 'Failed save keeps the draft and adds no row';

test(emptyScenarioName, { tag: ['@FEAT-001', '@FAC-003'] }, async ({ page }) => {
  const cases = manualExpenseCasesForScenario('FAC-003', emptyScenarioName);

  await test.step('Given the owner is signed in on March 10, 2025 with a clean browser profile', async () => {
    expect(cases).toEqual(['CASE-FEAT-001-EMPTY-LIST']);
    await openSignedInExpenseTracker(page, { records: [] });
  });

  await test.step('When the saved expense list is read successfully', async () => {
    await openExpenseList(page);
  });

  await test.step('Then the list says there are no expenses yet', async () => {
    await expect(page.getByText('No expenses yet.')).toBeVisible();
  });

  await test.step('And the owner can choose to record an expense', async () => {
    await expect(page.getByRole('button', { name: 'Record an expense' })).toBeEnabled();
  });
});

test(readFailureScenarioName, { tag: ['@FEAT-001', '@FAC-003'] }, async ({ page }) => {
  const cases = manualExpenseCasesForScenario('FAC-003', readFailureScenarioName);

  await test.step('Given the owner is signed in on March 10, 2025 and browser expense storage cannot be read', async () => {
    expect(cases).toEqual(['CASE-FEAT-001-READ-FAILURE']);
    await makeExpenseReadsUnavailable(page);
    await page.clock.setFixedTime(new Date('2025-03-10T12:00:00'));
    await page.goto('/');
    await completeGoogleSignIn(page, 'approved');
    await expectManualExpenseWorkspaceReady(page);
  });

  await test.step('When the owner opens the expense list', async () => {
    await openExpenseList(page);
  });

  await test.step('Then the list says saved expenses are unavailable', async () => {
    await expect(page.getByRole('alert')).toContainText('Saved expenses are unavailable.');
  });

  await test.step('And the list does not say there are no expenses yet', async () => {
    await expect(page.getByText('No expenses yet.')).toHaveCount(0);
  });
});

test(failedSaveScenarioName, { tag: ['@FEAT-001', '@FAC-003'] }, async ({ page }) => {
  const cases = manualExpenseCasesForScenario('FAC-003', failedSaveScenarioName);
  const existingExpense = expenseRecord('REC-FEAT-001-EXISTING-SUPPLIES');
  const draft = draftInput('DRAFT-FEAT-001-WRITE-FAILURE');

  await test.step('Given the owner is signed in on March 10, 2025 with one saved expense in the list', async () => {
    expect(cases).toEqual(['CASE-FEAT-001-WRITE-FAILURE-RETAINED-DRAFT']);
    await openSignedInExpenseTracker(page, { records: [existingExpense] });
  });

  await test.step('When the owner tries to save March 9, 2025 for 64.05 described as "Courier delivery" and browser storage rejects the save', async () => {
    await makeExpenseWritesReject(page);
    await fillExpenseForm(page, draft);
    await page.getByRole('button', { name: 'Save expense' }).click();
  });

  await test.step('Then the form says the expense was not saved', async () => {
    await expect(page.getByRole('status')).toHaveText(
      'Expense was not saved. Check that browser storage is available and try again.',
    );
  });

  await test.step('And the draft still shows March 9, 2025, 64.05, and "Courier delivery"', async () => {
    await expect(page.getByLabel('Expense date')).toHaveValue(draft.date);
    await expect(page.getByLabel(/Amount \(CAD\)/)).toHaveValue(draft.amount);
    await expect(page.getByLabel('Description')).toHaveValue(draft.description);
  });

  await test.step('And the expense list is unchanged', async () => {
    await expectListUnchanged(page, [existingExpense]);
  });
});
