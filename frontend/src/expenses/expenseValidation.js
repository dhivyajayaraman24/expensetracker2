const DATE_PATTERN = /^(\d{4})-(\d{2})-(\d{2})$/u;
const DECIMAL_PATTERN = /^\d+(?:\.\d+)?$/u;

export const EXPENSE_FIELD_MESSAGES = Object.freeze({
  dateRequired: 'Enter an expense date.',
  dateInvalid: 'Enter a valid date in YYYY-MM-DD format.',
  dateFuture: 'Expense date cannot be in the future.',
  amountRequired: 'Enter an amount.',
  amountMalformed: 'Enter a decimal amount without currency symbols or grouping.',
  amountNonpositive: 'Enter an amount greater than zero.',
  descriptionRequired: 'Enter a short description.',
});

function padCalendarPart(value) {
  return String(value).padStart(2, '0');
}

export function getLocalCalendarDate(now = new Date()) {
  return [
    String(now.getFullYear()).padStart(4, '0'),
    padCalendarPart(now.getMonth() + 1),
    padCalendarPart(now.getDate()),
  ].join('-');
}

function isLeapYear(year) {
  return year % 4 === 0 && (year % 100 !== 0 || year % 400 === 0);
}

function daysInMonth(year, month) {
  if (month === 2) {
    return isLeapYear(year) ? 29 : 28;
  }

  return [4, 6, 9, 11].includes(month) ? 30 : 31;
}

export function parseExpenseDateParts(dateValue) {
  if (typeof dateValue !== 'string') {
    return null;
  }

  const match = DATE_PATTERN.exec(dateValue);
  if (!match) {
    return null;
  }

  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);

  if (
    year < 1
    || month < 1
    || month > 12
    || day < 1
    || day > daysInMonth(year, month)
  ) {
    return null;
  }

  return {
    day,
    month,
    year,
  };
}

function resolveLocalToday(localToday) {
  if (typeof localToday === 'function') {
    return localToday();
  }

  return localToday ?? getLocalCalendarDate();
}

export function validateExpenseDate(dateValue, options = {}) {
  const rawDate = typeof dateValue === 'string' ? dateValue : '';
  if (rawDate === '') {
    return {
      error: EXPENSE_FIELD_MESSAGES.dateRequired,
      value: '',
    };
  }

  if (!parseExpenseDateParts(rawDate)) {
    return {
      error: EXPENSE_FIELD_MESSAGES.dateInvalid,
      value: '',
    };
  }

  const localToday = resolveLocalToday(options.localToday);
  if (!parseExpenseDateParts(localToday)) {
    throw new Error('localToday must be a valid YYYY-MM-DD calendar date.');
  }

  if (rawDate > localToday) {
    return {
      error: EXPENSE_FIELD_MESSAGES.dateFuture,
      value: '',
    };
  }

  return {
    error: '',
    value: rawDate,
  };
}

export function normalizeExpenseAmount(amountValue) {
  const rawAmount = typeof amountValue === 'string' ? amountValue.trim() : '';
  if (rawAmount === '') {
    return {
      error: EXPENSE_FIELD_MESSAGES.amountRequired,
      value: '',
    };
  }

  if (!DECIMAL_PATTERN.test(rawAmount)) {
    return {
      error: EXPENSE_FIELD_MESSAGES.amountMalformed,
      value: '',
    };
  }

  const [integerPart, fractionalPart = ''] = rawAmount.split('.');
  const normalizedInteger = integerPart.replace(/^0+(?=\d)/u, '') || '0';
  const hasPositiveInteger = /[1-9]/u.test(normalizedInteger);
  const hasPositiveFraction = /[1-9]/u.test(fractionalPart);

  if (!hasPositiveInteger && !hasPositiveFraction) {
    return {
      error: EXPENSE_FIELD_MESSAGES.amountNonpositive,
      value: '',
    };
  }

  return {
    error: '',
    value: fractionalPart === ''
      ? normalizedInteger
      : `${normalizedInteger}.${fractionalPart}`,
  };
}

export function validateExpenseDescription(descriptionValue) {
  const description = typeof descriptionValue === 'string'
    ? descriptionValue.trim()
    : '';

  if (description === '') {
    return {
      error: EXPENSE_FIELD_MESSAGES.descriptionRequired,
      value: '',
    };
  }

  return {
    error: '',
    value: description,
  };
}

export function validateExpenseInput(input, options = {}) {
  const source = input ?? {};
  const date = validateExpenseDate(source.date, options);
  const amount = normalizeExpenseAmount(source.amount);
  const description = validateExpenseDescription(source.description);
  const errors = {
    amount: amount.error,
    date: date.error,
    description: description.error,
  };

  return {
    errors,
    isValid: Object.values(errors).every((message) => message === ''),
    values: {
      amount: amount.value,
      date: date.value,
      description: description.value,
    },
  };
}
