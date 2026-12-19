import { expect, test, type BrowserContext, type Page } from '@playwright/test';

import {
  draftInput,
  expenseRecord,
  expectDraftEmpty,
  expectExpenseVisible,
  expectSignedOutExpenseControlsDenied,
  fillExpenseForm,
  manualExpenseCasesForScenario,
  openExpenseList,
  openSignedInExpenseTracker,
} from '../../support/manualExpenseLog';
import { completeGoogleSignIn } from '../../support/ownerLogin';

const signOutScenarioName = 'Sign-out hides expense controls until fresh sign-in restores the saved list';
const reopenScenarioName = 'Full close and reopen hides expense controls until fresh sign-in restores the saved list';
const expiredScenarioName = 'Expired session hides expense controls until fresh sign-in restores the saved list';

const savedExpense = expenseRecord('REC-FEAT-001-TODAY-PARKING');
const unsubmittedDraft = draftInput('DRAFT-FEAT-001-NOT-RESTORED');

async function expectRestoredListWithoutDraft(page: Page) {
  await openExpenseList(page);
  await expectExpenseVisible(page, savedExpense);
  await expectDraftEmpty(page);
}

async function reopenTrackerInSameContext(page: Page, context: BrowserContext) {
  await page.close();
  const reopenedPage = await context.newPage();
  await reopenedPage.goto('/');
  return reopenedPage;
}

test(signOutScenarioName, { tag: ['@FEAT-001', '@FAC-004'] }, async ({ page }) => {
  const cases = manualExpenseCasesForScenario('FAC-004', signOutScenarioName);

  await test.step('Given the owner is signed in on March 10, 2025 with "Downtown client parking" saved in this browser', async () => {
    expect(cases).toEqual(['CASE-FEAT-001-SIGN-OUT-RESTORE']);
    await openSignedInExpenseTracker(page, { records: [savedExpense] });
    await fillExpenseForm(page, unsubmittedDraft);
  });

  await test.step('When the owner signs out', async () => {
    await page.getByRole('button', { name: 'Sign out' }).click();
  });

  await test.step('Then the record and list controls are hidden', async () => {
    await expectSignedOutExpenseControlsDenied(page);
  });

  await test.step('And a new expense submission is denied', async () => {
    await expect(page.getByRole('button', { name: 'Save expense' })).toHaveCount(0);
  });

  await test.step('When the owner signs in again with the approved account in the same browser without clearing site data', async () => {
    await completeGoogleSignIn(page, 'approved');
  });

  await test.step('Then the saved list shows "Downtown client parking"', async () => {
    await openExpenseList(page);
    await expectExpenseVisible(page, savedExpense);
  });

  await test.step('And the previous unsaved draft is not restored', async () => {
    await expectDraftEmpty(page);
  });
});

test(reopenScenarioName, { tag: ['@FEAT-001', '@FAC-004'] }, async ({ page, context }) => {
  const cases = manualExpenseCasesForScenario('FAC-004', reopenScenarioName);
  let trackerPage = page;

  await test.step('Given the owner is signed in on March 10, 2025 with "Downtown client parking" saved in this browser', async () => {
    expect(cases).toEqual(['CASE-FEAT-001-FULL-REOPEN-RESTORE']);
    await openSignedInExpenseTracker(trackerPage, { records: [savedExpense] });
    await fillExpenseForm(trackerPage, unsubmittedDraft);
  });

  await test.step('When the browser fully closes and later reopens the tracker with site data intact', async () => {
    trackerPage = await reopenTrackerInSameContext(trackerPage, context);
  });

  await test.step('Then the record and list controls are hidden', async () => {
    await expectSignedOutExpenseControlsDenied(trackerPage);
  });

  await test.step('And a new expense submission is denied', async () => {
    await expect(trackerPage.getByRole('button', { name: 'Save expense' })).toHaveCount(0);
  });

  await test.step('When the owner signs in again with the approved account in the same browser', async () => {
    await completeGoogleSignIn(trackerPage, 'approved');
  });

  await test.step('Then the saved list shows "Downtown client parking"', async () => {
    await openExpenseList(trackerPage);
    await expectExpenseVisible(trackerPage, savedExpense);
  });

  await test.step('And the previous unsaved draft is not restored', async () => {
    await expectDraftEmpty(trackerPage);
  });
});

test(expiredScenarioName, { tag: ['@FEAT-001', '@FAC-004'] }, async ({ page }) => {
  const cases = manualExpenseCasesForScenario('FAC-004', expiredScenarioName);

  await test.step('Given the tracker resumes on March 10, 2025 with an expired owner session and "Downtown client parking" saved in this browser', async () => {
    expect(cases).toEqual(['CASE-FEAT-001-EXPIRED-SESSION-RESTORE']);
    await openSignedInExpenseTracker(page, {
      freezeToday: false,
      records: [savedExpense],
      expiresInMs: 1000,
    });
    await fillExpenseForm(page, unsubmittedDraft);
    await expect(page.getByRole('heading', { name: 'Sign in to your tracker', level: 1 })).toBeVisible();
  });

  await test.step('When the owner attempts to submit a new expense', async () => {
    await expect(page.getByRole('button', { name: 'Save expense' })).toHaveCount(0);
  });

  await test.step('Then the record and list controls are hidden', async () => {
    await expectSignedOutExpenseControlsDenied(page);
  });

  await test.step('And the submission is denied', async () => {
    await expect(page.getByRole('button', { name: 'Save expense' })).toHaveCount(0);
  });

  await test.step('When the owner signs in again with the approved account in the same browser without clearing site data', async () => {
    await completeGoogleSignIn(page, 'approved');
  });

  await test.step('Then the saved list shows "Downtown client parking"', async () => {
    await openExpenseList(page);
    await expectExpenseVisible(page, savedExpense);
  });

  await test.step('And the previous unsaved draft is not restored', async () => {
    await expectDraftEmpty(page);
  });
});
