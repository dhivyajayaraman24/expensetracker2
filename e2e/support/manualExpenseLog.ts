import fs from 'node:fs';
import path from 'node:path';

import { expect, type Page } from '@playwright/test';

import {
  completeGoogleSignIn,
  expectGoogleSignInAvailable,
  expectProtectedNavigationUnavailable,
  openSignedOutTracker,
} from './ownerLogin';

export type ExpenseRecord = {
  id?: number | string;
  amount: string;
  date: string;
  description: string;
};

type SeedRecord = {
  id: string;
  record: ExpenseRecord;
};

type RawInput = {
  id: string;
  amount: string;
  date: string;
  description: string;
};

type DraftInput = RawInput;

type ManualExpenseSeed = {
  draft_inputs: DraftInput[];
  raw_invalid_form_inputs: RawInput[];
  scenario_mappings: Array<{
    feature_acceptance_criterion_id: string;
    scenario: string;
    case_ids: string[];
  }>;
  valid_expense_records: SeedRecord[];
};

const seedPath = path.join(process.cwd(), 'fixtures', 'feat-001-manual-expense-log.seed.json');
const databaseName = 'simple-expense-tracker';
const databaseVersion = 1;
const storeName = 'expenses';

function readSeed() {
  return JSON.parse(fs.readFileSync(seedPath, 'utf8')) as ManualExpenseSeed;
}

export function manualExpenseCasesForScenario(facId: string, scenario: string) {
  const seed = readSeed();
  const mapping = seed.scenario_mappings.find(
    (candidate) =>
      candidate.feature_acceptance_criterion_id === facId &&
      candidate.scenario === scenario,
  );

  if (!mapping) {
    throw new Error(`No seed mapping found for ${facId}: ${scenario}`);
  }

  return mapping.case_ids;
}

export function expenseRecord(recordId: string) {
  const seed = readSeed();
  const record = seed.valid_expense_records.find((candidate) => candidate.id === recordId);
  if (!record) {
    throw new Error(`No expense record found for ${recordId}`);
  }

  return record.record;
}

export function rawExpenseInput(inputId: string) {
  const seed = readSeed();
  const input = seed.raw_invalid_form_inputs.find((candidate) => candidate.id === inputId);
  if (!input) {
    throw new Error(`No raw expense input found for ${inputId}`);
  }

  return input;
}

export function draftInput(draftId: string) {
  const seed = readSeed();
  const input = seed.draft_inputs.find((candidate) => candidate.id === draftId);
  if (!input) {
    throw new Error(`No draft input found for ${draftId}`);
  }

  return input;
}

export async function freezeExpenseToday(page: Page) {
  await page.clock.setFixedTime(new Date('2025-03-10T12:00:00'));
}

async function mutateExpenseStore(page: Page, records: ExpenseRecord[]) {
  await page.evaluate(
    async ({ databaseName, databaseVersion, records, storeName }) => {
      await new Promise<void>((resolve, reject) => {
        const deleteRequest = indexedDB.deleteDatabase(databaseName);
        deleteRequest.onerror = () => {
          reject(deleteRequest.error ?? new Error('Expense database could not be cleared.'));
        };
        deleteRequest.onsuccess = () => {
          resolve();
        };
        deleteRequest.onblocked = () => {
          reject(new Error('Expense database delete was blocked.'));
        };
      });

      await new Promise<void>((resolve, reject) => {
        const openRequest = indexedDB.open(databaseName, databaseVersion);

        openRequest.onerror = () => {
          reject(openRequest.error ?? new Error('Expense database could not be opened.'));
        };
        openRequest.onupgradeneeded = () => {
          const database = openRequest.result;
          if (!database.objectStoreNames.contains(storeName)) {
            database.createObjectStore(storeName, {
              autoIncrement: true,
              keyPath: 'id',
            });
          }
        };
        openRequest.onsuccess = () => {
          const database = openRequest.result;
          const transaction = database.transaction(storeName, 'readwrite');
          const store = transaction.objectStore(storeName);

          records.forEach((record) => {
            store.add({
              amount: record.amount,
              date: record.date,
              description: record.description,
            });
          });

          transaction.onerror = () => {
            const error = transaction.error ?? new Error('Expense seed transaction failed.');
            database.close();
            reject(error);
          };
          transaction.oncomplete = () => {
            database.close();
            resolve();
          };
        };
      });
    },
    { databaseName, databaseVersion, records, storeName },
  );
}

export async function openSignedInExpenseTracker(
  page: Page,
  options: {
    records?: ExpenseRecord[];
    freezeToday?: boolean;
    expiresInMs?: number;
  } = {},
) {
  if (options.freezeToday ?? true) {
    await freezeExpenseToday(page);
  }

  await openSignedOutTracker(page);
  await mutateExpenseStore(page, options.records ?? []);
  await completeGoogleSignIn(page, 'approved', {
    expiresInMs: options.expiresInMs,
  });
  await expectManualExpenseWorkspaceReady(page);
}

export async function expectManualExpenseWorkspaceReady(page: Page) {
  const navigation = page.getByLabel('Tracker navigation');
  await expect(navigation.getByRole('button', { name: 'Record expense' })).toBeVisible();
  await expect(navigation.getByRole('button', { name: 'Expense list' })).toBeVisible();
  await expect(navigation.getByRole('button', { name: 'Sign out' })).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Record expense', level: 1 })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Save expense' })).toBeEnabled();
}

export async function fillExpenseForm(page: Page, input: RawInput | ExpenseRecord) {
  if (await page.getByLabel('Expense date').count() === 0) {
    await openRecordExpense(page);
  }

  await page.getByLabel('Expense date').fill(input.date);
  await page.getByLabel(/Amount \(CAD\)/).fill(input.amount);
  await page.getByLabel('Description').fill(input.description);
}

export async function saveExpense(page: Page, input: RawInput | ExpenseRecord) {
  await fillExpenseForm(page, input);
  await page.getByRole('button', { name: 'Save expense' }).click();
}

export async function openExpenseList(page: Page) {
  await page.getByLabel('Tracker navigation').getByRole('button', { name: 'Expense list' }).click();
  await expect(page.getByRole('heading', { name: 'Expense list', level: 1 })).toBeVisible();
}

export async function openRecordExpense(page: Page) {
  await page.getByLabel('Tracker navigation').getByRole('button', { name: 'Record expense' }).click();
  await expect(page.getByRole('heading', { name: 'Record expense', level: 1 })).toBeVisible();
}

export async function expectExpenseVisible(page: Page, record: ExpenseRecord) {
  await expect(page.getByText(formatDisplayDate(record.date))).toBeVisible();
  await expect(page.getByText(formatDisplayAmount(record.amount))).toBeVisible();
  await expect(page.getByText(record.description)).toBeVisible();
}

export async function expectExpenseNotVisible(page: Page, description: string) {
  await expect(page.getByText(description)).toHaveCount(0);
}

export async function expectListUnchanged(page: Page, records: ExpenseRecord[]) {
  await openExpenseList(page);
  for (const record of records) {
    await expectExpenseVisible(page, record);
  }
  await expect(page.locator('tbody tr')).toHaveCount(records.length);
}

export async function expectNoMutationControls(page: Page) {
  await expect(page.getByRole('button', { name: /edit/i })).toHaveCount(0);
  await expect(page.getByRole('button', { name: /delete/i })).toHaveCount(0);
  await expect(page.getByRole('combobox', { name: /currency/i })).toHaveCount(0);
  await expect(page.getByRole('button', { name: /currency/i })).toHaveCount(0);
}

export async function expectDraftEmpty(page: Page) {
  await openRecordExpense(page);
  await expect(page.getByLabel('Expense date')).toHaveValue('');
  await expect(page.getByLabel(/Amount \(CAD\)/)).toHaveValue('');
  await expect(page.getByLabel('Description')).toHaveValue('');
}

export async function expectSignedOutExpenseControlsDenied(page: Page) {
  await expectProtectedNavigationUnavailable(page);
  await expectGoogleSignInAvailable(page);
  await expect(page.getByRole('button', { name: 'Save expense' })).toHaveCount(0);
}

export async function makeExpenseReadsUnavailable(page: Page) {
  await page.addInitScript(() => {
    Object.defineProperty(window, 'indexedDB', {
      configurable: true,
      get() {
        return undefined;
      },
    });
  });
}

export async function makeExpenseWritesReject(page: Page) {
  await page.evaluate(() => {
    const originalAdd = IDBObjectStore.prototype.add;
    Object.defineProperty(IDBObjectStore.prototype, 'add', {
      configurable: true,
      value(...args: Parameters<IDBObjectStore['add']>) {
        if (this.transaction.mode === 'readwrite') {
          throw new DOMException('Simulated expense write failure.', 'AbortError');
        }

        return originalAdd.apply(this, args);
      },
    });
  });
}

export async function clearSiteData(page: Page) {
  await page.evaluate(async (databaseName) => {
    await new Promise<void>((resolve, reject) => {
      const request = indexedDB.deleteDatabase(databaseName);
      request.onerror = () => {
        reject(request.error ?? new Error('Could not clear expense database.'));
      };
      request.onsuccess = () => {
        resolve();
      };
      request.onblocked = () => {
        reject(new Error('Expense database clear was blocked.'));
      };
    });
  }, databaseName);
}

export function formatDisplayDate(dateValue: string) {
  const [year, month, day] = dateValue.split('-').map(Number);
  const monthLabels = [
    'Jan',
    'Feb',
    'Mar',
    'Apr',
    'May',
    'Jun',
    'Jul',
    'Aug',
    'Sep',
    'Oct',
    'Nov',
    'Dec',
  ];

  return `${monthLabels[month - 1]} ${day}, ${year}`;
}

export function formatDisplayAmount(amountValue: string) {
  const [integerPart, fractionPart = ''] = amountValue.split('.');
  const paddedFraction = fractionPart.padEnd(2, '0');
  const lastMeaningfulIndex = paddedFraction.search(/0*$/u);
  const visibleLength = Math.max(2, lastMeaningfulIndex);
  const visibleFraction = paddedFraction.slice(0, visibleLength);
  const amount = `${integerPart}.${visibleFraction}`;

  return `CAD ${amount}`;
}
