import { createExpenseRepository } from './expenseRepository.js';

function schedule(callback) {
  window.setTimeout(callback, 0);
}

function createMockCursor(values, request) {
  let index = values.length - 1;

  function setCurrentResult() {
    request.result = index >= 0
      ? {
        value: values[index],
        continue() {
          index -= 1;
          schedule(() => {
            setCurrentResult();
            request.onsuccess?.();
          });
        },
      }
      : null;
  }

  setCurrentResult();
}

function createMockIndexedDB(options = {}) {
  const records = [];
  let nextId = 1;

  function createTransaction(mode) {
    const transaction = {
      mode,
      onabort: null,
      oncomplete: null,
      onerror: null,
      objectStore() {
        return {
          add(value) {
            const request = {
              onerror: null,
              onsuccess: null,
              result: undefined,
            };

            schedule(() => {
              if (options.abortWrite) {
                transaction.onabort?.({ type: 'abort' });
                return;
              }

              const savedRecord = {
                ...value,
                id: nextId,
              };
              nextId += 1;
              records.push(savedRecord);
              request.result = savedRecord.id;
              request.onsuccess?.();
              schedule(() => {
                transaction.oncomplete?.();
              });
            });

            return request;
          },
          openCursor() {
            const request = {
              onerror: null,
              onsuccess: null,
              result: null,
            };

            schedule(() => {
              if (options.failRead) {
                transaction.onerror?.({ type: 'error' });
                return;
              }

              createMockCursor(records, request);
              request.onsuccess?.();
              if (records.length === 0) {
                schedule(() => {
                  transaction.oncomplete?.();
                });
              } else {
                const completeWhenDone = request.onsuccess;
                request.onsuccess = () => {
                  completeWhenDone();
                  if (!request.result) {
                    schedule(() => {
                      transaction.oncomplete?.();
                    });
                  }
                };
              }
            });

            return request;
          },
        };
      },
    };

    return transaction;
  }

  const database = {
    close: jest.fn(),
    createObjectStore: jest.fn(),
    objectStoreNames: {
      contains: jest.fn(() => true),
    },
    onversionchange: null,
    transaction: jest.fn((storeName, mode) => createTransaction(mode)),
  };

  const indexedDB = {
    open: jest.fn(() => {
      const request = {
        onblocked: null,
        onerror: null,
        onsuccess: null,
        onupgradeneeded: null,
        result: database,
      };

      schedule(() => {
        if (options.blockOpen) {
          request.onblocked?.();
          return;
        }

        if (options.failOpen) {
          request.onerror?.();
          return;
        }

        request.onsuccess?.();
      });

      return request;
    }),
  };

  return {
    database,
    indexedDB,
    records,
  };
}

test('TASK-002 AC-002 appends then lists records newest generated key first', async () => {
  /**
   * feature_id: REQ-002/REQ-003
   * run_id: 998715d165e44547b0bacc41ee2cb7d8
   * task_id: TASK-002
   * acceptance_criterion: AC-002
   * Verifies a completed append resolves with the saved record and a later
   * list read returns committed records by descending generated key.
   */
  const { database, indexedDB } = createMockIndexedDB();
  const repository = createExpenseRepository({ indexedDB });
  const first = { amount: '12.00', date: '2026-12-18', description: 'Train' };
  const second = { amount: '2.50', date: '2026-12-17', description: 'Coffee' };

  await expect(repository.appendExpense(database, first)).resolves.toEqual({
    ...first,
    id: 1,
  });
  await expect(repository.appendExpense(database, second)).resolves.toEqual({
    ...second,
    id: 2,
  });

  await expect(repository.listExpenses(database)).resolves.toEqual([
    { ...second, id: 2 },
    { ...first, id: 1 },
  ]);
});

test('TASK-002 AC-002 rejects aborted writes and open or read failures', async () => {
  /**
   * feature_id: REQ-002/REQ-003
   * run_id: 998715d165e44547b0bacc41ee2cb7d8
   * task_id: TASK-002
   * acceptance_criterion: AC-002
   * Verifies aborted writes add no record and blocked opens or read errors
   * reject as storage failures instead of returning an empty list.
   */
  const abortedStore = createMockIndexedDB({ abortWrite: true });
  const abortingRepository = createExpenseRepository({
    indexedDB: abortedStore.indexedDB,
  });

  await expect(abortingRepository.appendExpense(abortedStore.database, {
    amount: '4',
    date: '2026-12-18',
    description: 'Taxi',
  })).rejects.toMatchObject({ code: 'write_failed' });
  expect(abortedStore.records).toEqual([]);

  const blockedStore = createMockIndexedDB({ blockOpen: true });
  const blockedRepository = createExpenseRepository({
    indexedDB: blockedStore.indexedDB,
  });

  await expect(blockedRepository.openDatabase())
    .rejects.toMatchObject({ code: 'open_failed' });

  const failingReadStore = createMockIndexedDB({ failRead: true });
  const failingReadRepository = createExpenseRepository({
    indexedDB: failingReadStore.indexedDB,
  });

  await expect(failingReadRepository.listExpenses(failingReadStore.database))
    .rejects.toMatchObject({ code: 'read_failed' });
});
