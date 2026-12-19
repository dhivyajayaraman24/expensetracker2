export const EXPENSE_DATABASE_NAME = 'simple-expense-tracker';
export const EXPENSE_DATABASE_VERSION = 1;
export const EXPENSE_STORE_NAME = 'expenses';

export class ExpenseRepositoryError extends Error {
  constructor(code, message) {
    super(message);
    this.name = 'ExpenseRepositoryError';
    this.code = code;
  }
}

function createUnavailableError() {
  return new ExpenseRepositoryError(
    'indexeddb_unavailable',
    'Browser expense storage is unavailable.',
  );
}

function createOpenError() {
  return new ExpenseRepositoryError(
    'open_failed',
    'Browser expense storage could not be opened.',
  );
}

function createReadError() {
  return new ExpenseRepositoryError(
    'read_failed',
    'Saved expenses could not be read.',
  );
}

function createWriteError() {
  return new ExpenseRepositoryError(
    'write_failed',
    'Expense could not be saved.',
  );
}

function resolveIndexedDB(indexedDBFactory) {
  if (indexedDBFactory) {
    return indexedDBFactory;
  }

  if (typeof window !== 'undefined' && window.indexedDB) {
    return window.indexedDB;
  }

  return null;
}

function createStore(database) {
  if (!database.objectStoreNames.contains(EXPENSE_STORE_NAME)) {
    database.createObjectStore(EXPENSE_STORE_NAME, {
      autoIncrement: true,
      keyPath: 'id',
    });
  }
}

function isAbortLikeEvent(event) {
  return event.type === 'abort' || event.type === 'error';
}

function rejectTransaction(event, reject, createError) {
  if (isAbortLikeEvent(event)) {
    reject(createError());
  }
}

export function createExpenseRepository(options = {}) {
  const indexedDBFactory = resolveIndexedDB(options.indexedDB);

  function openDatabase() {
    if (!indexedDBFactory || typeof indexedDBFactory.open !== 'function') {
      return Promise.reject(createUnavailableError());
    }

    return new Promise((resolve, reject) => {
      let settled = false;
      const request = indexedDBFactory.open(
        EXPENSE_DATABASE_NAME,
        EXPENSE_DATABASE_VERSION,
      );

      function settleFailure(error) {
        if (!settled) {
          settled = true;
          reject(error);
        }
      }

      request.onblocked = () => {
        settleFailure(createOpenError());
      };
      request.onerror = () => {
        settleFailure(createOpenError());
      };
      request.onupgradeneeded = () => {
        createStore(request.result);
      };
      request.onsuccess = () => {
        if (settled) {
          request.result.close();
          return;
        }

        const database = request.result;
        database.onversionchange = () => {
          database.close();
        };
        settled = true;
        resolve(database);
      };
    });
  }

  function listExpenses(database) {
    return new Promise((resolve, reject) => {
      const records = [];
      const transaction = database.transaction(EXPENSE_STORE_NAME, 'readonly');
      const store = transaction.objectStore(EXPENSE_STORE_NAME);
      const request = store.openCursor(null, 'prev');

      transaction.onabort = (event) => {
        rejectTransaction(event, reject, createReadError);
      };
      transaction.onerror = (event) => {
        rejectTransaction(event, reject, createReadError);
      };
      transaction.oncomplete = () => {
        resolve(records);
      };

      request.onerror = () => {
        reject(createReadError());
      };
      request.onsuccess = () => {
        const cursor = request.result;
        if (!cursor) {
          return;
        }

        records.push({ ...cursor.value });
        cursor.continue();
      };
    });
  }

  function appendExpense(database, values) {
    return new Promise((resolve, reject) => {
      const record = {
        amount: values.amount,
        date: values.date,
        description: values.description,
      };
      let savedRecord = null;
      const transaction = database.transaction(EXPENSE_STORE_NAME, 'readwrite');
      const store = transaction.objectStore(EXPENSE_STORE_NAME);
      const request = store.add(record);

      transaction.onabort = (event) => {
        rejectTransaction(event, reject, createWriteError);
      };
      transaction.onerror = (event) => {
        rejectTransaction(event, reject, createWriteError);
      };
      transaction.oncomplete = () => {
        resolve(savedRecord);
      };

      request.onerror = () => {
        reject(createWriteError());
      };
      request.onsuccess = () => {
        savedRecord = {
          ...record,
          id: request.result,
        };
      };
    });
  }

  return {
    appendExpense,
    listExpenses,
    openDatabase,
  };
}

export const expenseRepository = createExpenseRepository();
