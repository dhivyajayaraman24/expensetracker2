import { expect, test, type Page } from '@playwright/test';

import {
  completeGoogleSignIn,
  expectGoogleSignInAvailable,
  expectProtectedActionsDenied,
  expectProtectedRecordAndList,
  expectSavedExpenseVisible,
  openSignedOutTracker,
  ownerLoginCasesForScenario,
} from '../../support/ownerLogin';

const signOutScenarioName = 'Signing out ends access until fresh approval';
const otherTabScenarioName = 'Sign-out in another tracker tab ends access here';
const reloadScenarioName = 'Reload requires fresh approval before protected access';
const reopenScenarioName = 'Full browser reopen with restoration requires fresh approval';
const expiredScenarioName = 'Already-expired session state requires fresh approval';

async function openApprovedTracker(page: Page) {
  await openSignedOutTracker(page);
  await completeGoogleSignIn(page, 'approved');
  await expectProtectedRecordAndList(page);
}

test(signOutScenarioName, { tag: ['@FEAT-002', '@FAC-003'] }, async ({ page }) => {
  const cases = ownerLoginCasesForScenario('FAC-003', signOutScenarioName);

  await test.step('Given the owner has an active approved tracker session', async () => {
    expect(cases[0].lifecycle_start.session).toBe('active-approved');
    await openApprovedTracker(page);
  });

  await test.step('And a saved expense is visible in the protected list', async () => {
    expect(cases[0].lifecycle_start.saved_expense_fixture).toBe('browser-local-saved-expense');
    await expectSavedExpenseVisible(page);
  });

  await test.step('When the owner signs out', async () => {
    await page.getByRole('button', { name: 'Sign out' }).click();
  });

  await test.step('Then the tracker returns to Google sign-in', async () => {
    await expect(page.getByRole('status')).toHaveText('You signed out. Sign in again to continue.');
    await expectGoogleSignInAvailable(page);
  });

  await test.step('And protected actions are denied', async () => {
    await expectProtectedActionsDenied(page);
  });

  await test.step('When the owner completes Google sign-in with the pre-approved account', async () => {
    await completeGoogleSignIn(page, 'approved');
  });

  await test.step('Then the saved expense is visible again', async () => {
    await expectSavedExpenseVisible(page);
  });
});

test(otherTabScenarioName, { tag: ['@FEAT-002', '@FAC-003'] }, async ({ page }) => {
  const cases = ownerLoginCasesForScenario('FAC-003', otherTabScenarioName);
  let otherPage: Page;

  await test.step('Given the owner has the tracker open in two tabs with an active approved session in this tab', async () => {
    expect(cases[0].lifecycle_start.other_tracker_tab).toBe(true);
    await openApprovedTracker(page);
    otherPage = await page.context().newPage();
    await openApprovedTracker(otherPage);
  });

  await test.step('And a saved expense is visible in the protected list', async () => {
    await expectSavedExpenseVisible(page);
  });

  await test.step('When the owner signs out from the other tracker tab', async () => {
    await otherPage.getByRole('button', { name: 'Sign out' }).click();
  });

  await test.step('Then this tab returns to Google sign-in', async () => {
    await expect(page.getByRole('status')).toHaveText('Signed out in another tab.');
    await expectGoogleSignInAvailable(page);
  });

  await test.step('And protected actions are denied', async () => {
    await expectProtectedActionsDenied(page);
  });

  await test.step('When the owner completes Google sign-in with the pre-approved account', async () => {
    await completeGoogleSignIn(page, 'approved');
  });

  await test.step('Then the saved expense is visible again', async () => {
    await expectSavedExpenseVisible(page);
  });
});

test(reloadScenarioName, { tag: ['@FEAT-002', '@FAC-003'] }, async ({ page }) => {
  const cases = ownerLoginCasesForScenario('FAC-003', reloadScenarioName);

  await test.step('Given the owner has an active approved tracker session', async () => {
    expect(cases[0].lifecycle_start.session).toBe('active-approved');
    await openApprovedTracker(page);
  });

  await test.step('And a saved expense is visible in the protected list', async () => {
    await expectSavedExpenseVisible(page);
  });

  await test.step('When the owner reloads the tracker', async () => {
    await page.reload();
  });

  await test.step('Then the tracker returns to Google sign-in', async () => {
    await expectGoogleSignInAvailable(page);
  });

  await test.step('And protected actions are denied', async () => {
    await expectProtectedActionsDenied(page);
  });

  await test.step('When the owner completes Google sign-in with the pre-approved account', async () => {
    await completeGoogleSignIn(page, 'approved');
  });

  await test.step('Then the saved expense is visible again', async () => {
    await expectSavedExpenseVisible(page);
  });
});

test(reopenScenarioName, { tag: ['@FEAT-002', '@FAC-003'] }, async ({ page }) => {
  const cases = ownerLoginCasesForScenario('FAC-003', reopenScenarioName);
  let restoredPage = page;

  await test.step('Given the owner has an active approved tracker session', async () => {
    expect(cases[0].lifecycle_start.restored_browser_page).toBe(true);
    await openApprovedTracker(restoredPage);
  });

  await test.step('And a saved expense is visible in the protected list', async () => {
    await expectSavedExpenseVisible(restoredPage);
  });

  await test.step('When the browser fully closes and reopens with the tracker restored', async () => {
    const context = restoredPage.context();
    await restoredPage.close();
    restoredPage = await context.newPage();
    await restoredPage.goto('/');
  });

  await test.step('Then the tracker returns to Google sign-in', async () => {
    await expectGoogleSignInAvailable(restoredPage);
  });

  await test.step('And protected actions are denied', async () => {
    await expectProtectedActionsDenied(restoredPage);
  });

  await test.step('When the owner completes Google sign-in with the pre-approved account', async () => {
    await completeGoogleSignIn(restoredPage, 'approved');
  });

  await test.step('Then the saved expense is visible again', async () => {
    await expectSavedExpenseVisible(restoredPage);
  });
});

test(expiredScenarioName, { tag: ['@FEAT-002', '@FAC-003'] }, async ({ page }) => {
  const cases = ownerLoginCasesForScenario('FAC-003', expiredScenarioName);

  await test.step('Given the tracker resumes with an owner session that is already expired', async () => {
    expect(cases[0].lifecycle_start.session).toBe('already-expired');
    const clockStart = Date.now();
    await page.clock.install({ time: new Date(clockStart) });
    await openSignedOutTracker(page);
    await completeGoogleSignIn(page, 'approved', { expiresInMs: 1000 });
    await expectProtectedRecordAndList(page);
    await page.clock.setFixedTime(new Date(clockStart + 2000));
  });

  await test.step('When the owner attempts a protected tracker action', async () => {
    await page.getByRole('button', { name: 'Expense list' }).click();
  });

  await test.step('Then the tracker returns to Google sign-in', async () => {
    await expect(page.getByRole('status')).toHaveText('Your session ended. Sign in again to continue.');
    await expectGoogleSignInAvailable(page);
  });

  await test.step('And protected actions are denied', async () => {
    await expectProtectedActionsDenied(page);
  });

  await test.step('When the owner completes Google sign-in with the pre-approved account', async () => {
    await completeGoogleSignIn(page, 'approved');
  });

  await test.step('Then the protected record and list navigation are available', async () => {
    await expectProtectedRecordAndList(page);
  });
});
