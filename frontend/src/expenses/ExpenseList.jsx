import { BUSINESS_CURRENCY } from './businessCurrency.js';
import {
  formatExactCurrencyAmount,
  formatExpenseDateForDisplay,
} from './expenseFormat.js';

export default function ExpenseList({
  announcement,
  error,
  loading,
  onRecordExpense,
  onRetry,
  records,
}) {
  const hasRecords = records.length > 0;

  return (
    <div className="expense-view expense-list-view">
      <div className="expense-view-header">
        <p className="expense-view-title">Expense list</p>
        <button className="tracker-secondary-button" onClick={onRecordExpense} type="button">
          Record expense
        </button>
      </div>
      <section className="expense-card expense-list-card" aria-labelledby="expense-list-card-title">
        <div>
          <h3 id="expense-list-card-title">Saved expenses</h3>
          <p className="expense-card-note">Saved expenses can't be edited or deleted.</p>
        </div>
        {announcement ? (
          <p aria-live="polite" className="expense-status" role="status">
            {announcement}
          </p>
        ) : null}
        {loading ? (
          <p aria-live="polite" className="expense-status" role="status">
            Loading saved expenses.
          </p>
        ) : null}
        {!loading && error ? (
          <div className="expense-list-message" role="alert">
            <p>Saved expenses are unavailable.</p>
            <p>Check that browser storage is available and try again.</p>
            <button className="tracker-secondary-button" onClick={onRetry} type="button">
              Retry
            </button>
          </div>
        ) : null}
        {!loading && !error && !hasRecords ? (
          <div className="expense-list-message">
            <p>No expenses yet.</p>
            <button className="tracker-secondary-button" onClick={onRecordExpense} type="button">
              Record an expense
            </button>
          </div>
        ) : null}
        {!loading && !error && hasRecords ? (
          <div className="expense-table-wrap">
            <table className="expense-table">
              <thead>
                <tr>
                  <th scope="col">Date</th>
                  <th scope="col">Description</th>
                  <th className="expense-amount-cell" scope="col">
                    Amount ({BUSINESS_CURRENCY.code})
                  </th>
                </tr>
              </thead>
              <tbody>
                {records.map((record) => (
                  <tr key={record.id}>
                    <td>{formatExpenseDateForDisplay(record.date)}</td>
                    <td>{record.description}</td>
                    <td className="expense-amount-cell">
                      {formatExactCurrencyAmount(record.amount)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : null}
      </section>
    </div>
  );
}
