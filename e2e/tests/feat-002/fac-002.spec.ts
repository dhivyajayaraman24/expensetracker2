import { expect, test } from '@playwright/test';

import {
  blockGooglePopup,
  closeGooglePopupBeforeApproval,
  completeGoogleSignIn,
  expectGoogleSignInAvailable,
  expectProtectedNavigationUnavailable,
  openSignedOutTracker,
  ownerLoginCasesForScenario,
} from '../../support/ownerLogin';

const unapprovedScenarioName = 'Unapproved Google account remains signed out';
const cancelledScenarioName = 'Cancelled or closed Google sign-in remains retryable';
const blockedScenarioName = 'Blocked popup or failed Google sign-in remains retryable';

test(unapprovedScenarioName, { tag: ['@FEAT-002', '@FAC-002'] }, async ({ page }) => {
  const cases = ownerLoginCasesForScenario('FAC-002', unapprovedScenarioName);

  await test.step('Given the tracker opens with no active owner session', async () => {
    expect(cases[0].lifecycle_start.session).toBe('none');
    await openSignedOutTracker(page);
  });

  await test.step('When sign-in finishes with a Google account that is not approved', async () => {
    expect(cases[0].scripted_outcome.google_result).toBe('denied');
    await completeGoogleSignIn(page, 'denied');
  });

  await test.step('Then the tracker shows that the account is not allowed', async () => {
    await expect(page.getByRole('alert')).toHaveText('This Google account is not approved for this tracker.');
  });

  await test.step('And the protected record and list navigation remain unavailable', async () => {
    await expectProtectedNavigationUnavailable(page);
  });

  await test.step('And Google sign-in is available again for retry', async () => {
    await expectGoogleSignInAvailable(page);
  });
});

test(cancelledScenarioName, { tag: ['@FEAT-002', '@FAC-002'] }, async ({ page }) => {
  const cases = ownerLoginCasesForScenario('FAC-002', cancelledScenarioName);

  await test.step('Given the tracker opens with no active owner session', async () => {
    expect(cases.map((seedCase) => seedCase.scripted_outcome.google_result)).toEqual([
      'cancelled',
      'popup_closed',
    ]);
    await openSignedOutTracker(page);
  });

  await test.step('When the Google sign-in popup is cancelled or closed before approval', async () => {
    await completeGoogleSignIn(page, 'cancelled');
    await expect(page.getByRole('alert')).toHaveText('Google sign-in was cancelled. You can try again.');
    await page.reload();
    await closeGooglePopupBeforeApproval(page);
  });

  await test.step('Then the tracker remains signed out', async () => {
    await expect(page.getByRole('alert')).toHaveText('The sign-in popup closed before access was approved.');
    await expectGoogleSignInAvailable(page);
  });

  await test.step('And the protected record and list navigation remain unavailable', async () => {
    await expectProtectedNavigationUnavailable(page);
  });

  await test.step('And Google sign-in is available again for retry', async () => {
    await expectGoogleSignInAvailable(page);
  });
});

test(blockedScenarioName, { tag: ['@FEAT-002', '@FAC-002'] }, async ({ page }) => {
  const cases = ownerLoginCasesForScenario('FAC-002', blockedScenarioName);

  await test.step('Given the tracker opens with no active owner session', async () => {
    expect(cases.map((seedCase) => seedCase.scripted_outcome.google_result)).toEqual([
      'popup_blocked',
      'failed',
    ]);
    await openSignedOutTracker(page);
  });

  await test.step('When the Google sign-in popup is blocked or Google sign-in fails', async () => {
    await blockGooglePopup(page);
    await expect(page.getByRole('alert')).toHaveText('The sign-in popup was blocked. Allow popups and try again.');
    await page.reload();
    await completeGoogleSignIn(page, 'failed');
  });

  await test.step('Then the tracker remains signed out', async () => {
    await expect(page.getByRole('alert')).toHaveText('Google sign-in failed. Check with the owner or try again.');
    await expectGoogleSignInAvailable(page);
  });

  await test.step('And the protected record and list navigation remain unavailable', async () => {
    await expectProtectedNavigationUnavailable(page);
  });

  await test.step('And Google sign-in is available again for retry', async () => {
    await expectGoogleSignInAvailable(page);
  });
});
