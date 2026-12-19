import { expect, test } from '@playwright/test';

import {
  expenseRecord,
  expectListUnchanged,
  manualExpenseCasesForScenario,
  openSignedInExpenseTracker,
  rawExpenseInput,
  saveExpense,
} from '../../support/manualExpenseLog';

const missingScenarioName = 'Missing required fields do not add an expense';
const invalidScenarioName = 'Blank descriptions and invalid dates do not add an expense';
const amountScenarioName = 'Zero, negative, and nonnumeric amounts do not add an expense';

const existingExpense = expenseRecord('REC-FEAT-001-EXISTING-SUPPLIES');

test(missingScenarioName, { tag: ['@FEAT-001', '@FAC-002'] }, async ({ page }) => {
  const cases = manualExpenseCasesForScenario('FAC-002', missingScenarioName);
  const missingInput = rawExpenseInput('RAW-FEAT-001-MISSING-REQUIRED');

  await test.step('Given the owner is signed in on March 10, 2025 with one saved expense in the list', async () => {
    expect(cases).toEqual(['CASE-FEAT-001-MISSING-REQUIRED']);
    await openSignedInExpenseTracker(page, { records: [existingExpense] });
  });

  await test.step('When the owner tries to save an expense with no date, no amount, and no description', async () => {
    await saveExpense(page, missingInput);
  });

  await test.step('Then the form explains that the date is required', async () => {
    await expect(page.getByText('Enter an expense date.')).toBeVisible();
  });

  await test.step('And the form explains that the amount is required', async () => {
    await expect(page.getByText('Enter an amount.')).toBeVisible();
  });

  await test.step('And the form explains that the description is required', async () => {
    await expect(page.getByText('Enter a short description.')).toBeVisible();
  });

  await test.step('And the expense list is unchanged', async () => {
    await expectListUnchanged(page, [existingExpense]);
  });
});

test(invalidScenarioName, { tag: ['@FEAT-001', '@FAC-002'] }, async ({ page }) => {
  const cases = manualExpenseCasesForScenario('FAC-002', invalidScenarioName);
  const blankDescription = rawExpenseInput('RAW-FEAT-001-BLANK-DESCRIPTION');
  const invalidDate = rawExpenseInput('RAW-FEAT-001-INVALID-DATE');
  const futureDate = rawExpenseInput('RAW-FEAT-001-FUTURE-DATE');

  await test.step('Given the owner is signed in on March 10, 2025 with one saved expense in the list', async () => {
    expect(cases).toEqual([
      'CASE-FEAT-001-BLANK-DESCRIPTION',
      'CASE-FEAT-001-INVALID-DATE',
      'CASE-FEAT-001-FUTURE-DATE',
    ]);
    await openSignedInExpenseTracker(page, { records: [existingExpense] });
  });

  await test.step('When the owner tries to save an expense dated February 28, 2025 for 22.10 with a description made only of spaces', async () => {
    await saveExpense(page, blankDescription);
  });

  await test.step('Then the form explains that the description is required', async () => {
    await expect(page.getByText('Enter a short description.')).toBeVisible();
  });

  await test.step('And the expense list is unchanged', async () => {
    await expectListUnchanged(page, [existingExpense]);
  });

  await test.step('When the owner tries to save an expense dated February 30, 2025 for 22.10 described as "Invalid calendar date"', async () => {
    await saveExpense(page, invalidDate);
  });

  await test.step('Then the form explains that the date must be a real calendar date', async () => {
    await expect(page.getByText('Enter a valid date in YYYY-MM-DD format.')).toBeVisible();
  });

  await test.step('And the expense list is unchanged', async () => {
    await expectListUnchanged(page, [existingExpense]);
  });

  await test.step('When the owner tries to save an expense dated March 11, 2025 for 22.10 described as "Future supplier invoice"', async () => {
    await saveExpense(page, futureDate);
  });

  await test.step('Then the form explains that the date cannot be in the future', async () => {
    await expect(page.getByText('Expense date cannot be in the future.')).toBeVisible();
  });

  await test.step('And the expense list is unchanged', async () => {
    await expectListUnchanged(page, [existingExpense]);
  });
});

test(amountScenarioName, { tag: ['@FEAT-001', '@FAC-002'] }, async ({ page }) => {
  const cases = manualExpenseCasesForScenario('FAC-002', amountScenarioName);
  const zeroAmount = rawExpenseInput('RAW-FEAT-001-ZERO-AMOUNT');
  const negativeAmount = rawExpenseInput('RAW-FEAT-001-NEGATIVE-AMOUNT');
  const nonnumericAmount = rawExpenseInput('RAW-FEAT-001-NONNUMERIC-AMOUNT');

  await test.step('Given the owner is signed in on March 10, 2025 with one saved expense in the list', async () => {
    expect(cases).toEqual([
      'CASE-FEAT-001-ZERO-AMOUNT',
      'CASE-FEAT-001-NEGATIVE-AMOUNT',
      'CASE-FEAT-001-NONNUMERIC-AMOUNT',
    ]);
    await openSignedInExpenseTracker(page, { records: [existingExpense] });
  });

  await test.step('When the owner tries to save an expense dated March 9, 2025 for 0.00 described as "Zero amount check"', async () => {
    await saveExpense(page, zeroAmount);
  });

  await test.step('Then the form explains that the amount must be greater than zero', async () => {
    await expect(page.getByText('Enter an amount greater than zero.')).toBeVisible();
  });

  await test.step('And the expense list is unchanged', async () => {
    await expectListUnchanged(page, [existingExpense]);
  });

  await test.step('When the owner tries to save an expense dated March 9, 2025 for -4.50 described as "Negative amount check"', async () => {
    await saveExpense(page, negativeAmount);
  });

  await test.step('Then the form explains that the amount must be greater than zero', async () => {
    await expect(page.getByText('Enter an amount greater than zero.')).toBeVisible();
  });

  await test.step('And the expense list is unchanged', async () => {
    await expectListUnchanged(page, [existingExpense]);
  });

  await test.step('When the owner tries to save an expense dated March 9, 2025 for twelve dollars described as "Nonnumeric amount check"', async () => {
    await saveExpense(page, nonnumericAmount);
  });

  await test.step('Then the form explains that the amount must be a decimal number', async () => {
    await expect(page.getByText('Enter a decimal amount without currency symbols or grouping.')).toBeVisible();
  });

  await test.step('And the expense list is unchanged', async () => {
    await expectListUnchanged(page, [existingExpense]);
  });
});
