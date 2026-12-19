import fs from 'node:fs';
import path from 'node:path';

import { expect, type Page } from '@playwright/test';

export type OwnerLoginCase = {
  id: string;
  description: string;
  lifecycle_start: Record<string, boolean | string>;
  scripted_outcome: Record<string, boolean | string>;
  expected_state: Record<string, boolean | string>;
};

type OwnerLoginSeed = {
  cases: OwnerLoginCase[];
  scenario_mappings: Array<{
    feature_acceptance_criterion_id: string;
    scenario: string;
    case_ids: string[];
  }>;
};

type GoogleOutcome = 'approved' | 'cancelled' | 'denied' | 'failed';

const seedPath = path.join(process.cwd(), 'fixtures', 'feat-002-owner-login.seed.json');
const authResultMessageType = 'expense-tracker.google-auth.result';

export function ownerLoginCasesForScenario(facId: string, scenario: string): OwnerLoginCase[] {
  const seed = JSON.parse(fs.readFileSync(seedPath, 'utf8')) as OwnerLoginSeed;
  const mapping = seed.scenario_mappings.find(
    (candidate) =>
      candidate.feature_acceptance_criterion_id === facId &&
      candidate.scenario === scenario,
  );

  if (!mapping) {
    throw new Error(`No seed mapping found for ${facId}: ${scenario}`);
  }

  return mapping.case_ids.map((caseId) => {
    const seedCase = seed.cases.find((candidate) => candidate.id === caseId);
    if (!seedCase) {
      throw new Error(`No seed case found for ${caseId}`);
    }
    return seedCase;
  });
}

export async function openSignedOutTracker(page: Page) {
  await page.goto('/');
  await expectGoogleSignInAvailable(page);
  await expectProtectedNavigationUnavailable(page);
}

export async function completeGoogleSignIn(
  page: Page,
  outcome: GoogleOutcome = 'approved',
  options: { expiresInMs?: number } = {},
) {
  const expiresInMs = options.expiresInMs ?? 10 * 60 * 1000;

  await page.context().route(
    '**/api/auth/google/start?**',
    async (route) => {
      const requestUrl = new URL(route.request().url());
      const flowId = requestUrl.searchParams.get('flow') ?? '';
      const message: Record<string, number | string> = {
        type: authResultMessageType,
        flowId,
        outcome,
      };

      if (outcome === 'approved') {
        message.expiresInMs = expiresInMs;
      }

      await route.fulfill({
        contentType: 'text/html',
        body: `<!doctype html>
<html lang="en">
  <head><meta charset="utf-8"><title>Authentication complete</title></head>
  <body>
    <script>
      const message = ${JSON.stringify(message)};
      if (message.outcome === 'approved') {
        message.expiresAt = Date.now() + message.expiresInMs;
        delete message.expiresInMs;
      }
      if (window.opener && !window.opener.closed) {
        window.opener.postMessage(message, window.location.origin);
        window.close();
      }
    </script>
  </body>
</html>`,
      });
    },
    { times: 1 },
  );

  const popupPromise = page.waitForEvent('popup');
  await page.getByRole('button', { name: 'Sign in with Google' }).click();
  const popup = await popupPromise;
  await popup.waitForLoadState('domcontentloaded').catch(() => {});
}

export async function closeGooglePopupBeforeApproval(page: Page) {
  await page.context().route(
    '**/api/auth/google/start?**',
    async (route) => {
      await route.fulfill({
        contentType: 'text/html',
        body: '<!doctype html><html lang="en"><head><title>Google sign-in</title></head><body></body></html>',
      });
    },
    { times: 1 },
  );

  const popupPromise = page.waitForEvent('popup');
  await page.getByRole('button', { name: 'Sign in with Google' }).click();
  const popup = await popupPromise;
  await popup.close();
}

export async function blockGooglePopup(page: Page) {
  await page.evaluate(() => {
    window.open = () => null;
  });
  await page.getByRole('button', { name: 'Sign in with Google' }).click();
}

export async function expectPublicChromeOnly(page: Page) {
  await expect(page.getByRole('banner')).toBeVisible();
  await expect(page.getByRole('main')).toBeVisible();
  await expect(page.getByRole('contentinfo')).toBeVisible();
  await expect(page.getByRole('link', { name: 'Simple Expense Tracker home' })).toBeVisible();
  await expectGoogleSignInAvailable(page);
}

export async function expectGoogleSignInAvailable(page: Page) {
  await expect(page.getByRole('heading', { name: 'Sign in to your tracker', level: 1 })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Sign in with Google' })).toBeEnabled();
}

export async function expectProtectedNavigationAvailable(page: Page) {
  const navigation = page.getByLabel('Tracker navigation');
  await expect(navigation.getByRole('button', { name: 'Record expense' })).toBeVisible();
  await expect(navigation.getByRole('button', { name: 'Expense list' })).toBeVisible();
  await expect(navigation.getByRole('button', { name: 'Sign out' })).toBeVisible();
}

export async function expectProtectedNavigationUnavailable(page: Page) {
  await expect(page.getByRole('button', { name: 'Record expense' })).toHaveCount(0);
  await expect(page.getByRole('button', { name: 'Expense list' })).toHaveCount(0);
  await expect(page.getByRole('button', { name: 'Sign out' })).toHaveCount(0);
}

export async function expectProtectedActionsDenied(page: Page) {
  await expectProtectedNavigationUnavailable(page);
  await expectGoogleSignInAvailable(page);
}

export async function expectProtectedRecordAndList(page: Page) {
  await expectProtectedNavigationAvailable(page);
  await expect(page.getByRole('heading', { name: 'Record expense', level: 1 })).toBeVisible();
  await expect(page.getByText(/protected expense workspace is ready/i)).toBeVisible();
}

export async function chooseRecordAndListViews(page: Page) {
  const navigation = page.getByLabel('Tracker navigation');
  await navigation.getByRole('button', { name: 'Expense list' }).click();
  await expect(page.getByRole('heading', { name: 'Expense list', level: 1 })).toBeVisible();
  await expect(navigation.getByRole('button', { name: 'Expense list' })).toHaveAttribute('aria-current', 'page');

  await navigation.getByRole('button', { name: 'Record expense' }).click();
  await expect(page.getByRole('heading', { name: 'Record expense', level: 1 })).toBeVisible();
  await expect(navigation.getByRole('button', { name: 'Record expense' })).toHaveAttribute('aria-current', 'page');
}

export async function expectSavedExpenseVisible(page: Page) {
  await page.getByLabel('Tracker navigation').getByRole('button', { name: 'Expense list' }).click();
  await expect(page.getByRole('heading', { name: 'Expense list', level: 1 })).toBeVisible();
  await expect(page.getByText(/protected expense workspace is ready/i)).toBeVisible();
}
