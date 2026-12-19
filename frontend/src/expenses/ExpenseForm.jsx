import { useId, useRef } from 'react';

import { AMOUNT_INPUT_HINT, BUSINESS_CURRENCY } from './businessCurrency.js';
import { getLocalCalendarDate } from './expenseValidation.js';

const FIELD_ORDER = ['date', 'amount', 'description'];

function describedBy(ids) {
  return ids.filter(Boolean).join(' ') || undefined;
}

export default function ExpenseForm({
  announcement,
  draft,
  errors,
  onChange,
  onSubmit,
  pending,
}) {
  const formId = useId();
  const dateRef = useRef(null);
  const amountRef = useRef(null);
  const descriptionRef = useRef(null);
  const fieldRefs = {
    amount: amountRef,
    date: dateRef,
    description: descriptionRef,
  };

  function handleSubmit(event) {
    event.preventDefault();
    const today = getLocalCalendarDate();
    if (dateRef.current) {
      dateRef.current.max = today;
    }

    onSubmit({
      focusFirstInvalid(nextErrors) {
        const firstInvalid = FIELD_ORDER.find((field) => nextErrors[field]);
        if (firstInvalid) {
          fieldRefs[firstInvalid].current?.focus();
        }
      },
      today,
    });
  }

  function updateField(field, value) {
    onChange(field, value);
  }

  const today = getLocalCalendarDate();

  return (
    <div className="expense-view expense-record-view">
      <p className="expense-eyebrow">Manual expense log</p>
      <h2>Record an expense</h2>
      <form className="expense-card expense-form" onSubmit={handleSubmit} noValidate>
        <div>
          <h3>Expense details</h3>
          <p className="expense-card-note">All fields are required.</p>
        </div>
        <div className="expense-form-grid">
          <div className="expense-field">
            <label htmlFor={`${formId}-date`}>Expense date</label>
            <input
              aria-describedby={describedBy([
                errors.date ? `${formId}-date-error` : '',
              ])}
              aria-invalid={errors.date ? 'true' : undefined}
              id={`${formId}-date`}
              max={today}
              onChange={(event) => {
                updateField('date', event.target.value);
              }}
              onFocus={(event) => {
                event.currentTarget.max = getLocalCalendarDate();
              }}
              ref={dateRef}
              type="date"
              value={draft.date}
            />
            {errors.date ? (
              <p className="expense-field-error" id={`${formId}-date-error`}>
                {errors.date}
              </p>
            ) : null}
          </div>
          <div className="expense-field">
            <label htmlFor={`${formId}-amount`}>Amount ({BUSINESS_CURRENCY.code})</label>
            <input
              aria-describedby={describedBy([
                `${formId}-amount-hint`,
                errors.amount ? `${formId}-amount-error` : '',
              ])}
              aria-invalid={errors.amount ? 'true' : undefined}
              id={`${formId}-amount`}
              inputMode={AMOUNT_INPUT_HINT.inputMode}
              onChange={(event) => {
                updateField('amount', event.target.value);
              }}
              pattern={AMOUNT_INPUT_HINT.pattern}
              ref={amountRef}
              type="text"
              value={draft.amount}
            />
            <p className="expense-field-hint" id={`${formId}-amount-hint`}>
              Use decimals only, such as 12.50.
            </p>
            {errors.amount ? (
              <p className="expense-field-error" id={`${formId}-amount-error`}>
                {errors.amount}
              </p>
            ) : null}
          </div>
          <div className="expense-field expense-field-wide">
            <label htmlFor={`${formId}-description`}>Description</label>
            <input
              aria-describedby={describedBy([
                `${formId}-description-hint`,
                errors.description ? `${formId}-description-error` : '',
              ])}
              aria-invalid={errors.description ? 'true' : undefined}
              id={`${formId}-description`}
              maxLength="140"
              onChange={(event) => {
                updateField('description', event.target.value);
              }}
              ref={descriptionRef}
              type="text"
              value={draft.description}
            />
            <p className="expense-field-hint" id={`${formId}-description-hint`}>
              Keep it short and text-only.
            </p>
            {errors.description ? (
              <p className="expense-field-error" id={`${formId}-description-error`}>
                {errors.description}
              </p>
            ) : null}
          </div>
        </div>
        <p className="expense-immutability-note">Saved expenses can't be edited or deleted.</p>
        <div className="expense-form-actions">
          <button className="tracker-secondary-button" disabled={pending} type="submit">
            {pending ? 'Saving expense...' : 'Save expense'}
          </button>
          <p aria-live="polite" className="expense-status" role="status">
            {pending ? 'Saving expense.' : announcement}
          </p>
        </div>
      </form>
    </div>
  );
}
