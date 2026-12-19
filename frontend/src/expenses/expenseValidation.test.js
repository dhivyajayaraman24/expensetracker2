import { BUSINESS_CURRENCY, AMOUNT_INPUT_HINT } from './businessCurrency.js';
import {
  EXPENSE_FIELD_MESSAGES,
  getLocalCalendarDate,
  normalizeExpenseAmount,
  validateExpenseInput,
} from './expenseValidation.js';
import {
  formatExactCurrencyAmount,
  formatExpenseDateForDisplay,
} from './expenseFormat.js';

test('TASK-001 AC-001 validates exact expenses and reports field-specific failures', () => {
  /**
   * feature_id: REQ-001/REQ-002
   * run_id: 998715d165e44547b0bacc41ee2cb7d8
   * task_id: TASK-001
   * acceptance_criterion: AC-001
   * Verifies valid past/today expenses normalize safely, invalid entries return
   * per-field messages, and original date/amount input strings are not mutated.
   */
  const draft = {
    amount: '00012.3450',
    date: '2026-02-28',
    description: '  Train fare  ',
  };
  const todayDraft = {
    amount: '0.01',
    date: '2026-12-19',
    description: 'Coffee',
  };

  expect(validateExpenseInput(draft, { localToday: '2026-12-19' })).toEqual({
    errors: {
      amount: '',
      date: '',
      description: '',
    },
    isValid: true,
    values: {
      amount: '12.3450',
      date: '2026-02-28',
      description: 'Train fare',
    },
  });
  expect(validateExpenseInput(todayDraft, { localToday: '2026-12-19' }).isValid)
    .toBe(true);
  expect(draft).toEqual({
    amount: '00012.3450',
    date: '2026-02-28',
    description: '  Train fare  ',
  });

  expect(validateExpenseInput({
    amount: '$12.00',
    date: '2026-02-29',
    description: '  ',
  }, { localToday: '2026-12-19' })).toEqual({
    errors: {
      amount: EXPENSE_FIELD_MESSAGES.amountMalformed,
      date: EXPENSE_FIELD_MESSAGES.dateInvalid,
      description: EXPENSE_FIELD_MESSAGES.descriptionRequired,
    },
    isValid: false,
    values: {
      amount: '',
      date: '',
      description: '',
    },
  });

  expect(validateExpenseInput({
    amount: '0.00',
    date: '2026-12-20',
    description: 'Tomorrow',
  }, { localToday: '2026-12-19' }).errors).toEqual({
    amount: EXPENSE_FIELD_MESSAGES.amountNonpositive,
    date: EXPENSE_FIELD_MESSAGES.dateFuture,
    description: '',
  });
});

test('TASK-001 AC-001 uses local calendar dates and exact display formatting', () => {
  /**
   * feature_id: REQ-001/REQ-002
   * run_id: 998715d165e44547b0bacc41ee2cb7d8
   * task_id: TASK-001
   * acceptance_criterion: AC-001
   * Verifies leap-day handling, local date extraction, date-only display, decimal
   * input hints, and currency display that pads without rounding exact values.
   */
  const localLateNight = new Date(2024, 1, 29, 23, 45, 0);

  expect(getLocalCalendarDate(localLateNight)).toBe('2024-02-29');
  expect(validateExpenseInput({
    amount: '1',
    date: '2024-02-29',
    description: 'Leap day',
  }, { localToday: () => '2024-02-29' }).isValid).toBe(true);
  expect(validateExpenseInput({
    amount: '1',
    date: '2023-02-29',
    description: 'Bad leap day',
  }, { localToday: '2024-02-29' }).errors.date)
    .toBe(EXPENSE_FIELD_MESSAGES.dateInvalid);

  expect(normalizeExpenseAmount('12,345.67').error)
    .toBe(EXPENSE_FIELD_MESSAGES.amountMalformed);
  expect(AMOUNT_INPUT_HINT).toEqual({
    inputMode: 'decimal',
    pattern: '[0-9]+(\\.[0-9]+)?',
  });
  expect(BUSINESS_CURRENCY).toEqual({
    code: 'CAD',
    displayPrecision: 2,
  });
  expect(formatExactCurrencyAmount('1234.5')).toBe('CAD 1,234.50');
  expect(formatExactCurrencyAmount('1234.567')).toBe('CAD 1,234.567');
  expect(formatExpenseDateForDisplay('2026-01-02')).toBe('Jan 2, 2026');
});

test('TASK-004 AC-006 covers calendar, whitespace, missing fields, and precision boundaries', () => {
  /**
   * feature_id: REQ-001/REQ-002/REQ-005
   * run_id: 998715d165e44547b0bacc41ee2cb7d8
   * task_id: TASK-004
   * acceptance_criterion: AC-006
   * Verifies date edge cases, whitespace handling, missing and invalid fields,
   * decimal validity, and preserved exact decimal precision with sample data.
   */
  expect(validateExpenseInput({
    amount: '000001.2300',
    date: '2024-02-29',
    description: '\tGroceries\n',
  }, { localToday: '2024-02-29' })).toEqual({
    errors: {
      amount: '',
      date: '',
      description: '',
    },
    isValid: true,
    values: {
      amount: '1.2300',
      date: '2024-02-29',
      description: 'Groceries',
    },
  });

  expect(validateExpenseInput({}, { localToday: '2026-12-19' })).toEqual({
    errors: {
      amount: EXPENSE_FIELD_MESSAGES.amountRequired,
      date: EXPENSE_FIELD_MESSAGES.dateRequired,
      description: EXPENSE_FIELD_MESSAGES.descriptionRequired,
    },
    isValid: false,
    values: {
      amount: '',
      date: '',
      description: '',
    },
  });

  expect(validateExpenseInput({
    amount: '12.',
    date: '2026-04-31',
    description: 'Invalid month day',
  }, { localToday: '2026-12-19' }).errors).toEqual({
    amount: EXPENSE_FIELD_MESSAGES.amountMalformed,
    date: EXPENSE_FIELD_MESSAGES.dateInvalid,
    description: '',
  });
  expect(normalizeExpenseAmount('0.0001')).toEqual({
    error: '',
    value: '0.0001',
  });
  expect(formatExactCurrencyAmount('1.234567890123456789')).toBe(
    'CAD 1.234567890123456789',
  );
  expect(formatExactCurrencyAmount('1.2')).toBe('CAD 1.20');
});
