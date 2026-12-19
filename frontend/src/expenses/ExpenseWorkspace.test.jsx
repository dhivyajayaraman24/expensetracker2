import {
  act,
  fireEvent,
  render,
  screen,
  waitFor,
} from '@testing-library/react';
import { useState } from 'react';

import { PROTECTED_VIEWS } from '../auth/ProtectedTracker.jsx';
import { EXPENSE_OUTCOMES } from './expenseController.js';
import ExpenseWorkspace from './ExpenseWorkspace.jsx';

function createDeferred() {
  let reject;
  let resolve;
  const promise = new Promise((promiseResolve, promiseReject) => {
    resolve = promiseResolve;
    reject = promiseReject;
  });

  return {
    promise,
    reject,
    resolve,
  };
}

function WorkspaceHarness({
  controller,
  generation = 1,
  initialView = PROTECTED_VIEWS.record,
}) {
  const [view, setView] = useState(initialView);
  const [refreshKey, setRefreshKey] = useState(0);

  function changeView(nextView, options = {}) {
    setView(nextView);
    if (options.refreshList) {
      setRefreshKey((current) => current + 1);
    }
  }

  return (
    <>
      <button
        onClick={() => {
          changeView(PROTECTED_VIEWS.record);
        }}
        type="button"
      >
        Record expense
      </button>
      <button
        onClick={() => {
          changeView(PROTECTED_VIEWS.list, { refreshList: true });
        }}
        type="button"
      >
        Expense list
      </button>
      <ExpenseWorkspace
        controller={controller}
        generation={generation}
        listRefreshKey={refreshKey}
        onViewChange={changeView}
        view={view}
      />
    </>
  );
}

function fillExpenseForm({
  amount = '12.50',
  date = '2026-12-18',
  description = 'Sample expense',
} = {}) {
  fireEvent.change(screen.getByLabelText(/expense date/i), {
    target: { value: date },
  });
  fireEvent.change(screen.getByLabelText(/amount \(cad\)/i), {
    target: { value: amount },
  });
  fireEvent.change(screen.getByLabelText(/description/i), {
    target: { value: description },
  });
}

async function settleWorkspaceRead() {
  await act(async () => {
    await Promise.resolve();
  });
}

test('TASK-004 AC-006 renders loading, empty, write, and literal read states', async () => {
  /**
   * feature_id: REQ-001/REQ-002/REQ-003
   * run_id: 998715d165e44547b0bacc41ee2cb7d8
   * task_id: TASK-004
   * acceptance_criterion: AC-006
   * Verifies loading, empty, successful write/read states and that sample
   * descriptions render literally instead of being interpreted as markup.
   */
  const records = [];
  const controller = {
    appendExpense: jest.fn(async (generation, draft) => {
      const record = {
        amount: draft.amount,
        date: draft.date,
        description: draft.description,
        id: records.length + 1,
      };
      records.unshift(record);
      return {
        ok: true,
        record,
        type: EXPENSE_OUTCOMES.saved,
      };
    }),
    listExpenses: jest.fn(async () => ({
      ok: true,
      records,
      type: 'list',
    })),
  };

  render(
    <WorkspaceHarness
      controller={controller}
      initialView={PROTECTED_VIEWS.list}
    />,
  );

  expect(screen.getByText(/loading saved expenses/i)).toBeTruthy();
  expect(await screen.findByText(/no expenses yet/i)).toBeTruthy();

  fireEvent.click(screen.getAllByRole('button', { name: /^record expense$/i })[0]);
  fillExpenseForm({
    amount: '42.9900',
    description: '<strong>Taxi</strong>',
  });
  fireEvent.click(screen.getByRole('button', { name: /^save expense$/i }));

  expect(await screen.findByText('Expense saved.')).toBeTruthy();
  expect(screen.getByText('<strong>Taxi</strong>')).toBeTruthy();
  expect(document.querySelector('strong')).toBeNull();
  expect(screen.getByText('CAD 42.99')).toBeTruthy();
});

test('TASK-004 AC-006 retains drafts only for the active mounted session', async () => {
  /**
   * feature_id: REQ-001/REQ-004
   * run_id: 998715d165e44547b0bacc41ee2cb7d8
   * task_id: TASK-004
   * acceptance_criterion: AC-006
   * Verifies unsaved form values survive active-session navigation but reset
   * when the workspace is unmounted for session end and mounted again.
   */
  const controller = {
    appendExpense: jest.fn(),
    listExpenses: jest.fn(async () => ({
      ok: true,
      records: [],
      type: 'list',
    })),
  };
  const { unmount } = render(<WorkspaceHarness controller={controller} />);
  await settleWorkspaceRead();

  fillExpenseForm({
    amount: '18.75',
    description: 'Session draft',
  });
  fireEvent.click(screen.getByRole('button', { name: /expense list/i }));
  await screen.findByText(/no expenses yet/i);
  fireEvent.click(screen.getAllByRole('button', { name: /^record expense$/i })[0]);

  expect(screen.getByLabelText(/amount \(cad\)/i).value).toBe('18.75');
  expect(screen.getByLabelText(/description/i).value).toBe('Session draft');

  unmount();
  render(<WorkspaceHarness controller={controller} generation={2} />);
  await settleWorkspaceRead();

  expect(screen.getByLabelText(/amount \(cad\)/i).value).toBe('');
  expect(screen.getByLabelText(/description/i).value).toBe('');
});

test('TASK-004 AC-006 blocks repeat submissions while save is pending', async () => {
  /**
   * feature_id: REQ-002/REQ-003
   * run_id: 998715d165e44547b0bacc41ee2cb7d8
   * task_id: TASK-004
   * acceptance_criterion: AC-006
   * Verifies a pending save disables repeat submission and only one append
   * operation is started for the sample expense.
   */
  const saveDeferred = createDeferred();
  const controller = {
    appendExpense: jest.fn(() => saveDeferred.promise),
    listExpenses: jest.fn(async () => ({
      ok: true,
      records: [],
      type: 'list',
    })),
  };

  render(<WorkspaceHarness controller={controller} />);
  await settleWorkspaceRead();

  fillExpenseForm();
  fireEvent.click(screen.getByRole('button', { name: /^save expense$/i }));

  const pendingButton = await screen.findByRole('button', {
    name: /saving expense/i,
  });
  fireEvent.click(pendingButton);

  expect(pendingButton.disabled).toBe(true);
  expect(controller.appendExpense).toHaveBeenCalledTimes(1);

  await act(async () => {
    saveDeferred.resolve({
      ok: true,
      record: {
        amount: '12.50',
        date: '2026-12-18',
        description: 'Sample expense',
        id: 1,
      },
      type: EXPENSE_OUTCOMES.saved,
    });
  });

  expect(await screen.findByText('Sample expense')).toBeTruthy();
});

test('TASK-004 AC-006 ignores late reads and stale saves across session changes', async () => {
  /**
   * feature_id: REQ-003/REQ-004
   * run_id: 998715d165e44547b0bacc41ee2cb7d8
   * task_id: TASK-004
   * acceptance_criterion: AC-006
   * Verifies late read and save results from a prior generation are ignored
   * after sign-out/new sign-in while current generation results still render.
   */
  const firstRead = createDeferred();
  const secondRead = createDeferred();
  const staleSave = createDeferred();
  const controller = {
    appendExpense: jest.fn(() => staleSave.promise),
    listExpenses: jest.fn()
      .mockReturnValueOnce(firstRead.promise)
      .mockReturnValueOnce(secondRead.promise),
  };
  const { rerender } = render(
    <ExpenseWorkspace
      controller={controller}
      generation={1}
      listRefreshKey={0}
      onViewChange={jest.fn()}
      view={PROTECTED_VIEWS.list}
    />,
  );

  rerender(
    <ExpenseWorkspace
      controller={controller}
      generation={2}
      listRefreshKey={0}
      onViewChange={jest.fn()}
      view={PROTECTED_VIEWS.list}
    />,
  );

  await act(async () => {
    firstRead.resolve({
      ok: true,
      records: [{
        amount: '99.00',
        date: '2026-12-18',
        description: 'Old signed-out result',
        id: 1,
      }],
      type: 'list',
    });
    secondRead.resolve({
      ok: true,
      records: [{
        amount: '6.25',
        date: '2026-12-17',
        description: 'Current signed-in result',
        id: 2,
      }],
      type: 'list',
    });
  });

  expect(await screen.findByText('Current signed-in result')).toBeTruthy();
  expect(screen.queryByText('Old signed-out result')).toBeNull();

  const saveController = {
    appendExpense: jest.fn(() => staleSave.promise),
    listExpenses: jest.fn(async () => ({
      ok: true,
      records: [],
      type: 'list',
    })),
  };
  const onViewChange = jest.fn();
  const saveRender = render(
    <ExpenseWorkspace
      controller={saveController}
      generation={3}
      listRefreshKey={0}
      onViewChange={onViewChange}
      view={PROTECTED_VIEWS.record}
    />,
  );
  await settleWorkspaceRead();

  fillExpenseForm({ description: 'Late save result' });
  fireEvent.click(screen.getByRole('button', { name: /^save expense$/i }));

  await act(async () => {
    staleSave.resolve({
      ok: false,
      type: EXPENSE_OUTCOMES.stale,
    });
  });

  await waitFor(() => {
    expect(screen.getByRole('button', { name: /^save expense$/i }).disabled)
      .toBe(false);
  });
  expect(onViewChange).not.toHaveBeenCalled();
  expect(screen.getByLabelText(/description/i).value).toBe('Late save result');

  saveRender.unmount();
});
