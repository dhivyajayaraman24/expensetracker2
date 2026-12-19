import {
  EXPENSE_OUTCOMES,
  createExpenseController,
} from './expenseController.js';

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

function createGate(generation = 1) {
  return {
    active: true,
    generation,
    isActive(requestedGeneration) {
      return this.active && this.generation === requestedGeneration;
    },
  };
}

function createRepository() {
  const records = [];
  const database = { close: jest.fn() };

  return {
    appendDeferred: null,
    database,
    records,
    repository: {
      appendExpense: jest.fn((openDatabase, values) => {
        const record = {
          ...values,
          id: records.length + 1,
        };
        records.push(record);

        if (openDatabase.appendDeferred) {
          return openDatabase.appendDeferred.promise.then(() => record);
        }

        return Promise.resolve(record);
      }),
      listExpenses: jest.fn(() => Promise.resolve([...records].reverse())),
      openDatabase: jest.fn(() => Promise.resolve(database)),
    },
    setPendingAppend(deferred) {
      database.appendDeferred = deferred;
    },
  };
}

test('TASK-002 AC-003 blocks signed-out and obsolete generations before work starts', async () => {
  /**
   * feature_id: REQ-004
   * run_id: 998715d165e44547b0bacc41ee2cb7d8
   * task_id: TASK-002
   * acceptance_criterion: AC-003
   * Verifies signed-out and obsolete generations cannot open repository work
   * or start expense list and append operations.
   */
  const gate = createGate(2);
  const store = createRepository();
  const controller = createExpenseController({
    repository: store.repository,
    sessionGate: gate,
  });

  gate.active = false;
  await expect(controller.listExpenses(2)).resolves.toEqual({
    ok: false,
    type: EXPENSE_OUTCOMES.sessionEnded,
  });
  await expect(controller.appendExpense(2, {
    amount: '3.25',
    date: '2026-12-18',
    description: 'Snack',
  })).resolves.toEqual({
    ok: false,
    type: EXPENSE_OUTCOMES.sessionEnded,
  });

  gate.active = true;
  await expect(controller.listExpenses(1)).resolves.toEqual({
    ok: false,
    type: EXPENSE_OUTCOMES.sessionEnded,
  });

  expect(store.repository.openDatabase).not.toHaveBeenCalled();
});

test('TASK-002 AC-003 suppresses stale async results and keeps committed data', async () => {
  /**
   * feature_id: REQ-004
   * run_id: 998715d165e44547b0bacc41ee2cb7d8
   * task_id: TASK-002
   * acceptance_criterion: AC-003
   * Verifies late results from an ended session are not applied, while a
   * write transaction that already started may commit and be read after a
   * fresh approved generation.
   */
  const gate = createGate(5);
  const store = createRepository();
  const controller = createExpenseController({
    repository: store.repository,
    sessionGate: gate,
  });

  const appendDeferred = createDeferred();
  store.setPendingAppend(appendDeferred);
  const firstSave = controller.appendExpense(5, {
    amount: '8.00',
    date: '2026-12-18',
    description: 'Lunch',
  });
  const duplicateSave = await controller.appendExpense(5, {
    amount: '9.00',
    date: '2026-12-18',
    description: 'Dinner',
  });

  expect(duplicateSave).toEqual({
    ok: false,
    type: EXPENSE_OUTCOMES.busy,
  });
  expect(store.records).toEqual([{
    amount: '8.00',
    date: '2026-12-18',
    description: 'Lunch',
    id: 1,
  }]);

  gate.active = false;
  appendDeferred.resolve();
  await expect(firstSave).resolves.toEqual({
    ok: false,
    type: EXPENSE_OUTCOMES.stale,
  });

  gate.active = true;
  gate.generation = 6;
  await expect(controller.listExpenses(6)).resolves.toEqual({
    ok: true,
    records: [{
      amount: '8.00',
      date: '2026-12-18',
      description: 'Lunch',
      id: 1,
    }],
    type: 'list',
  });
});

test('TASK-002 AC-003 rechecks after open before transactions and display', async () => {
  /**
   * feature_id: REQ-004
   * run_id: 998715d165e44547b0bacc41ee2cb7d8
   * task_id: TASK-002
   * acceptance_criterion: AC-003
   * Verifies session generation is rechecked after asynchronous open and
   * before list results can be displayed.
   */
  const gate = createGate(7);
  const openDeferred = createDeferred();
  const store = createRepository();
  store.repository.openDatabase = jest.fn(() => openDeferred.promise);
  const controller = createExpenseController({
    repository: store.repository,
    sessionGate: gate,
  });
  const listResult = controller.listExpenses(7);

  gate.active = false;
  openDeferred.resolve(store.database);

  await expect(listResult).resolves.toEqual({
    ok: false,
    type: EXPENSE_OUTCOMES.stale,
  });
  expect(store.repository.listExpenses).not.toHaveBeenCalled();
  expect(store.database.close).toHaveBeenCalledTimes(1);
});
