import { sessionGate } from '../auth/sessionGate.js';
import { validateExpenseInput } from './expenseValidation.js';
import { expenseRepository } from './expenseRepository.js';

export const EXPENSE_OUTCOMES = Object.freeze({
  busy: 'busy',
  saved: 'saved',
  sessionEnded: 'session_ended',
  stale: 'stale',
  storageError: 'storage_error',
  validationFailed: 'validation_failed',
});

function createSessionEndedOutcome() {
  return {
    ok: false,
    type: EXPENSE_OUTCOMES.sessionEnded,
  };
}

function createStaleOutcome() {
  return {
    ok: false,
    type: EXPENSE_OUTCOMES.stale,
  };
}

function createStorageErrorOutcome(operation) {
  return {
    ok: false,
    operation,
    type: EXPENSE_OUTCOMES.storageError,
  };
}

function closeDatabase(database) {
  if (database && typeof database.close === 'function') {
    database.close();
  }
}

function isCurrentSession(gate, generation) {
  return Boolean(gate?.isActive(generation));
}

export function createExpenseController(options = {}) {
  const gate = options.sessionGate ?? sessionGate;
  const repository = options.repository ?? expenseRepository;
  const validate = options.validateExpenseInput ?? validateExpenseInput;
  let writePending = false;

  async function listExpenses(generation) {
    if (!isCurrentSession(gate, generation)) {
      return createSessionEndedOutcome();
    }

    let database = null;
    try {
      database = await repository.openDatabase();
      if (!isCurrentSession(gate, generation)) {
        return createStaleOutcome();
      }

      const records = await repository.listExpenses(database);
      if (!isCurrentSession(gate, generation)) {
        return createStaleOutcome();
      }

      return {
        ok: true,
        records,
        type: 'list',
      };
    } catch {
      return createStorageErrorOutcome('list');
    } finally {
      closeDatabase(database);
    }
  }

  async function appendExpense(generation, draft) {
    if (!isCurrentSession(gate, generation)) {
      return createSessionEndedOutcome();
    }

    if (writePending) {
      return {
        ok: false,
        type: EXPENSE_OUTCOMES.busy,
      };
    }

    const validation = validate(draft);
    if (!validation.isValid) {
      return {
        errors: validation.errors,
        ok: false,
        type: EXPENSE_OUTCOMES.validationFailed,
      };
    }

    if (!isCurrentSession(gate, generation)) {
      return createSessionEndedOutcome();
    }

    let database = null;
    writePending = true;
    try {
      database = await repository.openDatabase();
      if (!isCurrentSession(gate, generation)) {
        return createStaleOutcome();
      }

      const record = await repository.appendExpense(database, validation.values);
      if (!isCurrentSession(gate, generation)) {
        return createStaleOutcome();
      }

      return {
        ok: true,
        record,
        type: EXPENSE_OUTCOMES.saved,
      };
    } catch {
      return createStorageErrorOutcome('append');
    } finally {
      writePending = false;
      closeDatabase(database);
    }
  }

  return {
    appendExpense,
    listExpenses,
  };
}

export const expenseController = createExpenseController();
