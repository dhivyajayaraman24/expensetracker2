import { BUSINESS_CURRENCY } from './businessCurrency.js';
import { parseExpenseDateParts } from './expenseValidation.js';

const MONTH_LABELS = Object.freeze([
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
]);

const CURRENCY_CODE_PATTERN = /^[A-Z]{3}$/u;
const EXACT_DECIMAL_PATTERN = /^\d+(?:\.\d+)?$/u;

function groupedIntegerDigits(integerDigits) {
  return integerDigits.replace(/\B(?=(\d{3})+(?!\d))/gu, ',');
}

function visibleFractionDigits(fractionDigits, displayPrecision) {
  const paddedFraction = fractionDigits.padEnd(displayPrecision, '0');
  const lastMeaningfulIndex = paddedFraction.search(/0*$/u);
  const visibleLength = Math.max(displayPrecision, lastMeaningfulIndex);

  return paddedFraction.slice(0, visibleLength);
}

export function formatExactCurrencyAmount(
  exactAmount,
  currency = BUSINESS_CURRENCY,
) {
  const currencyCode = currency.code;
  const displayPrecision = currency.displayPrecision;

  if (
    !CURRENCY_CODE_PATTERN.test(currencyCode)
    || !Number.isInteger(displayPrecision)
    || displayPrecision < 0
    || displayPrecision > 20
    || typeof exactAmount !== 'string'
    || !EXACT_DECIMAL_PATTERN.test(exactAmount)
  ) {
    return `${exactAmount} ${currencyCode}`;
  }

  const [integerPart, fractionPart = ''] = exactAmount.split('.');
  const fraction = visibleFractionDigits(fractionPart, displayPrecision);
  const decimal = fraction === ''
    ? groupedIntegerDigits(integerPart)
    : `${groupedIntegerDigits(integerPart)}.${fraction}`;

  return `${currencyCode} ${decimal}`;
}

export function formatExpenseDateForDisplay(dateValue) {
  const parts = parseExpenseDateParts(dateValue);
  if (!parts) {
    return dateValue;
  }

  return `${MONTH_LABELS[parts.month - 1]} ${parts.day}, ${parts.year}`;
}
