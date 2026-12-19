import { expect, test } from '@playwright/test';

import {
  chooseRecordAndListViews,
  completeGoogleSignIn,
  expectProtectedNavigationUnavailable,
  expectProtectedRecordAndList,
  expectPublicChromeOnly,
  openSignedOutTracker,
  ownerLoginCasesForScenario,
} from '../../support/ownerLogin';

const scenarioName = 'Approved Google sign-in opens the protected tracker';

test(scenarioName, { tag: ['@FEAT-002', '@FAC-001'] }, async ({ page }) => {
  const cases = ownerLoginCasesForScenario('FAC-001', scenarioName);

  await test.step('Given the tracker opens with no active owner session', async () => {
    expect(cases.some((seedCase) => seedCase.lifecycle_start.session === 'none')).toBe(true);
    await openSignedOutTracker(page);
  });

  await test.step('When the owner views the signed-out tracker', async () => {
    await expect(page.getByRole('main')).toBeVisible();
  });

  await test.step('Then only the public tracker chrome and Google sign-in are available', async () => {
    await expectPublicChromeOnly(page);
  });

  await test.step('And the expense record and list navigation are unavailable', async () => {
    await expectProtectedNavigationUnavailable(page);
  });

  await test.step('When the owner completes Google sign-in with the pre-approved account', async () => {
    expect(cases.some((seedCase) => seedCase.scripted_outcome.google_result === 'approved')).toBe(true);
    await completeGoogleSignIn(page, 'approved');
  });

  await test.step('Then the protected record and list navigation are available', async () => {
    await expectProtectedRecordAndList(page);
  });

  await test.step('And the owner can choose the record view and the list view', async () => {
    await chooseRecordAndListViews(page);
  });
});
