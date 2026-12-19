import { useCallback, useEffect, useRef, useState } from 'react';

import { PROTECTED_VIEWS } from '../auth/ProtectedTracker.jsx';
import { EXPENSE_OUTCOMES, expenseController } from './expenseController.js';
import ExpenseForm from './ExpenseForm.jsx';
import ExpenseList from './ExpenseList.jsx';
import { validateExpenseInput } from './expenseValidation.js';
import './expenses.css';

const EMPTY_DRAFT = Object.freeze({
  amount: '',
  date: '',
  description: '',
});

const EMPTY_ERRORS = Object.freeze({
  amount: '',
  date: '',
  description: '',
});

function isSessionClosed(result) {
  return (
    result.type === EXPENSE_OUTCOMES.sessionEnded
    || result.type === EXPENSE_OUTCOMES.stale
  );
}

export default function ExpenseWorkspace({
  controller = expenseController,
  generation,
  listRefreshKey,
  onViewChange,
  view,
}) {
  const listRequestIdRef = useRef(0);
  const [draft, setDraft] = useState(EMPTY_DRAFT);
  const [errors, setErrors] = useState(EMPTY_ERRORS);
  const [records, setRecords] = useState([]);
  const [listState, setListState] = useState({
    error: false,
    loaded: false,
    loading: true,
  });
  const [savePending, setSavePending] = useState(false);
  const [announcement, setAnnouncement] = useState('');

  const applyListResult = useCallback((requestId, result) => {
    if (requestId !== listRequestIdRef.current) {
      return;
    }

    if (!result.ok) {
      if (isSessionClosed(result)) {
        return;
      }

      setListState({
        error: true,
        loaded: true,
        loading: false,
      });
      return;
    }

    setRecords(result.records);
    setListState({
      error: false,
      loaded: true,
      loading: false,
    });
  }, []);

  const loadExpenses = useCallback(async () => {
    listRequestIdRef.current += 1;
    const requestId = listRequestIdRef.current;
    setListState((current) => ({
      ...current,
      error: false,
      loading: true,
    }));

    const result = await controller.listExpenses(generation);
    applyListResult(requestId, result);
  }, [applyListResult, controller, generation]);

  const refreshExpenses = useCallback(async () => {
    listRequestIdRef.current += 1;
    const requestId = listRequestIdRef.current;
    const result = await controller.listExpenses(generation);
    applyListResult(requestId, result);
  }, [applyListResult, controller, generation]);

  useEffect(() => {
    let ignore = false;
    listRequestIdRef.current += 1;
    const requestId = listRequestIdRef.current;

    async function readInitialExpenses() {
      const result = await controller.listExpenses(generation);
      if (ignore) {
        return;
      }

      applyListResult(requestId, result);
    }

    readInitialExpenses();

    return () => {
      ignore = true;
    };
  }, [applyListResult, controller, generation]);

  useEffect(() => {
    if (view === PROTECTED_VIEWS.list && listRefreshKey > 0) {
      refreshExpenses();
    }
  }, [listRefreshKey, refreshExpenses, view]);

  function updateDraft(field, value) {
    setDraft((current) => ({
      ...current,
      [field]: value,
    }));
    setErrors((current) => ({
      ...current,
      [field]: '',
    }));
    setAnnouncement('');
  }

  async function saveExpense({ focusFirstInvalid, today }) {
    const validation = validateExpenseInput(draft, { localToday: today });
    if (!validation.isValid) {
      setErrors(validation.errors);
      focusFirstInvalid(validation.errors);
      return;
    }

    setSavePending(true);
    setAnnouncement('Saving expense.');

    const result = await controller.appendExpense(generation, draft);
    setSavePending(false);

    if (!result.ok) {
      if (result.type === EXPENSE_OUTCOMES.validationFailed) {
        setErrors(result.errors);
        focusFirstInvalid(result.errors);
        setAnnouncement('');
        return;
      }

      if (isSessionClosed(result)) {
        return;
      }

      setAnnouncement(
        'Expense was not saved. Check that browser storage is available and try again.',
      );
      return;
    }

    setDraft(EMPTY_DRAFT);
    setErrors(EMPTY_ERRORS);
    listRequestIdRef.current += 1;
    setRecords((current) => [
      result.record,
      ...current.filter((record) => record.id !== result.record.id),
    ]);
    setListState({
      error: false,
      loaded: true,
      loading: false,
    });
    setAnnouncement('Expense saved.');
    onViewChange(PROTECTED_VIEWS.list, { refreshList: false });
  }

  if (view === PROTECTED_VIEWS.list) {
    return (
      <ExpenseList
        announcement={announcement}
        error={listState.error}
        loading={listState.loading}
        onRecordExpense={() => {
          onViewChange(PROTECTED_VIEWS.record);
        }}
        onRetry={loadExpenses}
        records={records}
      />
    );
  }

  return (
    <ExpenseForm
      announcement={announcement}
      draft={draft}
      errors={errors}
      onChange={updateDraft}
      onSubmit={saveExpense}
      pending={savePending}
    />
  );
}
