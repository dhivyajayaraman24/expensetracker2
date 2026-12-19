import {
  act,
  fireEvent,
  render,
  screen,
  waitFor,
} from '@testing-library/react';

import App from './App.jsx';
import {
  AUTH_RESULT_MESSAGE_TYPE,
  sessionGate,
} from './auth/sessionGate.js';
import { EXPENSE_OUTCOMES } from './expenses/expenseController.js';

const originalFetch = global.fetch;
const originalOpen = window.open;

async function approveCurrentPopup(popup, expiresAt = Date.now() + 60000) {
  const popupUrl = new URL(window.open.mock.calls[0][0], window.location.origin);

  await act(async () => {
    window.dispatchEvent(new MessageEvent('message', {
      data: {
        type: AUTH_RESULT_MESSAGE_TYPE,
        flowId: popupUrl.searchParams.get('flow'),
        outcome: 'approved',
        expiresAt,
      },
      origin: window.location.origin,
      source: popup,
    }));
  });
}

afterEach(() => {
  global.fetch = originalFetch;
  window.open = originalOpen;
  sessionGate.invalidate({ feedback: '', broadcast: false });
  jest.useRealTimers();
  jest.restoreAllMocks();
});

test('TASK-002 AC-002 opens Google popup and approved result opens protected area', async () => {
  /**
   * run_id: 9e7475a77d134094b2aa2e9ca46e4343
   * task_id: TASK-002
   * acceptance_criterion: AC-002
   * Verifies Google sign-in uses the relative /api start route and an
   * approved same-origin popup message opens protected tracker navigation.
   */
  const popup = { closed: false, close: jest.fn() };
  window.open = jest.fn(() => popup);

  render(<App />);

  fireEvent.click(screen.getByRole('button', { name: /sign in with google/i }));

  expect(window.open).toHaveBeenCalledTimes(1);
  expect(window.open.mock.calls[0][0]).toMatch(/^\/api\/auth\/google\/start\?flow=/u);
  expect(screen.getByRole('button', { name: /waiting for google/i }).disabled).toBe(true);

  const popupUrl = new URL(window.open.mock.calls[0][0], window.location.origin);
  const flowId = popupUrl.searchParams.get('flow');
  await act(async () => {
    window.dispatchEvent(new MessageEvent('message', {
      data: {
        type: AUTH_RESULT_MESSAGE_TYPE,
        flowId,
        outcome: 'approved',
        expiresAt: Date.now() + 60000,
      },
      origin: window.location.origin,
      source: popup,
    }));
  });

  expect(await screen.findByRole('button', { name: /record expense/i })).toBeTruthy();
  expect(screen.getByRole('button', { name: /expense list/i })).toBeTruthy();
  expect(screen.getByRole('button', { name: /sign out/i })).toBeTruthy();
  expect(screen.getByRole('heading', { name: /record expense/i })).toBeTruthy();
});

test('TASK-002 AC-002 switches between protected tracker mounts after approval', async () => {
  /**
   * run_id: 9e7475a77d134094b2aa2e9ca46e4343
   * task_id: TASK-002
   * acceptance_criterion: AC-002
   * Verifies the approved session starts on Record expense and the protected
   * navigation can switch to the Expense list mount behind the active guard.
   */
  const popup = { closed: false, close: jest.fn() };
  window.open = jest.fn(() => popup);

  render(<App />);

  fireEvent.click(screen.getByRole('button', { name: /sign in with google/i }));
  await approveCurrentPopup(popup);

  const expenseListButton = await screen.findByRole('button', { name: /expense list/i });
  fireEvent.click(expenseListButton);

  expect(screen.getByRole('heading', { name: /expense list/i })).toBeTruthy();
  expect(expenseListButton.getAttribute('aria-current')).toBe('page');
  expect(screen.getByRole('heading', { name: /saved expenses/i })).toBeTruthy();
});

test('TASK-003 AC-004 valid saves open list and invalid saves focus first invalid field', async () => {
  /**
   * feature_id: REQ-001/REQ-002/REQ-003
   * run_id: 998715d165e44547b0bacc41ee2cb7d8
   * task_id: TASK-003
   * acceptance_criterion: AC-004
   * Verifies a committed save opens the list with confirmed values, while an
   * invalid save focuses the first invalid field and does not append a row.
   */
  const popup = { closed: false, close: jest.fn() };
  const records = [];
  const expenseController = {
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
  window.open = jest.fn(() => popup);

  render(<App expenseController={expenseController} />);

  fireEvent.click(screen.getByRole('button', { name: /sign in with google/i }));
  await approveCurrentPopup(popup);

  fireEvent.click(await screen.findByRole('button', { name: /^save expense$/i }));

  expect(screen.getByLabelText(/expense date/i)).toBe(document.activeElement);
  expect(expenseController.appendExpense).not.toHaveBeenCalled();
  expect(screen.getByRole('heading', { name: /record expense/i })).toBeTruthy();

  fireEvent.change(screen.getByLabelText(/expense date/i), {
    target: { value: '2026-12-18' },
  });
  fireEvent.change(screen.getByLabelText(/amount \(cad\)/i), {
    target: { value: '12.50' },
  });
  fireEvent.change(screen.getByLabelText(/description/i), {
    target: { value: 'Team lunch' },
  });
  fireEvent.click(screen.getByRole('button', { name: /^save expense$/i }));

  expect(await screen.findByText('Expense saved.')).toBeTruthy();
  expect(screen.getByRole('heading', { name: /expense list/i })).toBeTruthy();
  expect(screen.getByText('Team lunch')).toBeTruthy();
  expect(screen.getByText('CAD 12.50')).toBeTruthy();
  expect(screen.getByText('Dec 18, 2026')).toBeTruthy();
});

test('TASK-003 AC-005 separates read errors, preserves failed-write draft, and clears on sign-out', async () => {
  /**
   * feature_id: REQ-001/REQ-002/REQ-003/REQ-004
   * run_id: 998715d165e44547b0bacc41ee2cb7d8
   * task_id: TASK-003
   * acceptance_criterion: AC-005
   * Verifies read errors are not empty states, write failure keeps the draft
   * without a saved row, and ending the session removes workspace state.
   */
  const popup = { closed: false, close: jest.fn() };
  let readMode = 'error';
  const expenseController = {
    appendExpense: jest.fn(async () => ({
      ok: false,
      operation: 'append',
      type: EXPENSE_OUTCOMES.storageError,
    })),
    listExpenses: jest.fn(async () => {
      if (readMode === 'error') {
        return {
          ok: false,
          operation: 'list',
          type: EXPENSE_OUTCOMES.storageError,
        };
      }

      return {
        ok: true,
        records: [],
        type: 'list',
      };
    }),
  };
  window.open = jest.fn(() => popup);

  render(<App expenseController={expenseController} />);

  fireEvent.click(screen.getByRole('button', { name: /sign in with google/i }));
  await approveCurrentPopup(popup);
  fireEvent.click(await screen.findByRole('button', { name: /expense list/i }));

  expect(await screen.findByText(/saved expenses are unavailable/i)).toBeTruthy();
  expect(screen.queryByText(/no expenses yet/i)).toBeNull();

  readMode = 'empty';
  fireEvent.click(screen.getAllByRole('button', { name: /^record expense$/i })[0]);
  fireEvent.change(screen.getByLabelText(/expense date/i), {
    target: { value: '2026-12-18' },
  });
  fireEvent.change(screen.getByLabelText(/amount \(cad\)/i), {
    target: { value: '48.25' },
  });
  fireEvent.change(screen.getByLabelText(/description/i), {
    target: { value: 'Train fare' },
  });
  fireEvent.click(screen.getByRole('button', { name: /^save expense$/i }));

  expect(await screen.findByText(/expense was not saved/i)).toBeTruthy();
  expect(screen.getByLabelText(/amount \(cad\)/i).value).toBe('48.25');
  expect(screen.getByLabelText(/description/i).value).toBe('Train fare');

  fireEvent.click(screen.getByRole('button', { name: /expense list/i }));
  expect(await screen.findByText(/no expenses yet/i)).toBeTruthy();
  expect(screen.queryByText('Train fare')).toBeNull();

  fireEvent.click(screen.getByRole('button', { name: /sign out/i }));
  expect(screen.getByRole('heading', { name: /sign in to your tracker/i })).toBeTruthy();
  expect(screen.queryByText('Train fare')).toBeNull();
});

test('TASK-002 AC-002 non-approved results offer retry without opening tracker', async () => {
  /**
   * run_id: 9e7475a77d134094b2aa2e9ca46e4343
   * task_id: TASK-002
   * acceptance_criterion: AC-002
   * Verifies denied, cancelled, and failed Google outcomes keep the protected
   * area closed and return the primary sign-in action for retry.
   */
  const outcomes = [
    { outcome: 'denied', message: /not approved/i },
    { outcome: 'cancelled', message: /cancelled/i },
    { outcome: 'failed', message: /failed/i },
  ];

  for (const { outcome, message } of outcomes) {
    const popup = { closed: false, close: jest.fn() };
    window.open = jest.fn(() => popup);
    const { unmount } = render(<App />);

    fireEvent.click(screen.getByRole('button', { name: /sign in with google/i }));

    const popupUrl = new URL(window.open.mock.calls[0][0], window.location.origin);
    await act(async () => {
      window.dispatchEvent(new MessageEvent('message', {
        data: {
          type: AUTH_RESULT_MESSAGE_TYPE,
          flowId: popupUrl.searchParams.get('flow'),
          outcome,
        },
        origin: window.location.origin,
        source: popup,
      }));
    });

    expect(screen.getByRole('button', { name: /sign in with google/i }).disabled).toBe(false);
    expect(screen.getByText(message)).toBeTruthy();
    expect(screen.queryByRole('button', { name: /sign out/i })).toBeNull();

    unmount();
    sessionGate.invalidate({ feedback: '', broadcast: false });
  }
});

test('TASK-002 AC-002 blocked and stale popup results keep retry signed out', async () => {
  /**
   * run_id: 9e7475a77d134094b2aa2e9ca46e4343
   * task_id: TASK-002
   * acceptance_criterion: AC-002
   * Verifies blocked popups and stale or cross-origin popup messages do not
   * create a session and keep the retry action available.
   */
  window.open = jest.fn(() => null);
  const { unmount } = render(<App />);

  fireEvent.click(screen.getByRole('button', { name: /sign in with google/i }));

  expect(screen.getByText(/popup was blocked/i)).toBeTruthy();
  expect(screen.getByRole('button', { name: /sign in with google/i }).disabled).toBe(false);

  unmount();
  sessionGate.invalidate({ feedback: '', broadcast: false });

  const popup = { closed: false, close: jest.fn() };
  window.open = jest.fn(() => popup);
  render(<App />);

  fireEvent.click(screen.getByRole('button', { name: /sign in with google/i }));
  const popupUrl = new URL(window.open.mock.calls[0][0], window.location.origin);

  await act(async () => {
    window.dispatchEvent(new MessageEvent('message', {
      data: {
        type: AUTH_RESULT_MESSAGE_TYPE,
        flowId: popupUrl.searchParams.get('flow'),
        outcome: 'approved',
        expiresAt: Date.now() + 60000,
      },
      origin: 'https://example.test',
      source: popup,
    }));
  });

  expect(screen.getByRole('button', { name: /waiting for google/i }).disabled).toBe(true);

  await act(async () => {
    window.dispatchEvent(new MessageEvent('message', {
      data: {
        type: AUTH_RESULT_MESSAGE_TYPE,
        flowId: popupUrl.searchParams.get('flow'),
        outcome: 'approved',
        expiresAt: Date.now() - 1,
      },
      origin: window.location.origin,
      source: popup,
    }));
  });

  expect(screen.getByText(/expired before it could open/i)).toBeTruthy();
  expect(screen.getByRole('button', { name: /sign in with google/i }).disabled).toBe(false);
  expect(screen.queryByRole('button', { name: /sign out/i })).toBeNull();
});

test('TASK-002 AC-003 sign-out returns tabs to signed-out navigation', async () => {
  /**
   * run_id: 9e7475a77d134094b2aa2e9ca46e4343
   * task_id: TASK-002
   * acceptance_criterion: AC-003
   * Verifies local sign-out invalidates protected access, clears protected
   * navigation, and returns focusable Google sign-in feedback.
   */
  const popup = { closed: false, close: jest.fn() };
  window.open = jest.fn(() => popup);

  render(<App />);

  fireEvent.click(screen.getByRole('button', { name: /sign in with google/i }));
  const popupUrl = new URL(window.open.mock.calls[0][0], window.location.origin);
  await act(async () => {
    window.dispatchEvent(new MessageEvent('message', {
      data: {
        type: AUTH_RESULT_MESSAGE_TYPE,
        flowId: popupUrl.searchParams.get('flow'),
        outcome: 'approved',
        expiresAt: Date.now() + 60000,
      },
      origin: window.location.origin,
      source: popup,
    }));
  });

  fireEvent.click(await screen.findByRole('button', { name: /sign out/i }));

  expect(screen.getByRole('heading', { name: /sign in to your tracker/i })).toBeTruthy();
  expect(screen.getByText(/you signed out/i)).toBeTruthy();
  expect(screen.queryByRole('button', { name: /expense list/i })).toBeNull();
  expect(screen.queryByRole('button', { name: /sign out/i })).toBeNull();
});

test('TASK-002 AC-003 fixed expiry returns to signed-out navigation', async () => {
  /**
   * run_id: 9e7475a77d134094b2aa2e9ca46e4343
   * task_id: TASK-002
   * acceptance_criterion: AC-003
   * Verifies the fixed in-memory session expiry invalidates protected access
   * and restores the signed-out Google gate.
   */
  jest.useFakeTimers();
  const popup = { closed: false, close: jest.fn() };
  window.open = jest.fn(() => popup);

  render(<App />);

  fireEvent.click(screen.getByRole('button', { name: /sign in with google/i }));
  await approveCurrentPopup(popup, Date.now() + 1000);

  expect(await screen.findByRole('button', { name: /sign out/i })).toBeTruthy();

  await act(async () => {
    jest.advanceTimersByTime(1000);
  });

  expect(screen.getByRole('heading', { name: /sign in to your tracker/i })).toBeTruthy();
  expect(screen.getByText(/session expired/i)).toBeTruthy();
  expect(screen.queryByRole('button', { name: /sign out/i })).toBeNull();
});

test('TASK-004 AC-007 confirms preview credentials without signing in tracker', async () => {
  /**
   * run_id: a467711e701f4e4582ce66d6cb2bf158
   * task_id: TASK-004
   * acceptance_criterion: AC-007
   * Verifies the preview panel uses relative preview routes, confirms valid
   * seeded credentials, keeps the signed-out tracker shell, and suppresses
   * displayed credentials when the credentials endpoint is disabled.
   */
  const fetchMock = jest.fn()
    .mockResolvedValueOnce({
      ok: true,
      json: async () => ({ enabled: true }),
    })
    .mockResolvedValueOnce({
      ok: false,
      json: async () => ({ detail: 'Not found.' }),
    })
    .mockResolvedValueOnce({
      ok: true,
      json: async () => ({
        ok: true,
        preview_only: true,
        role: 'admin',
      }),
    });
  global.fetch = fetchMock;

  render(<App />);

  await screen.findByRole('heading', { name: /use the disposable preview login/i });
  expect(screen.queryByLabelText(/preview login credentials/i)).toBeNull();

  const emailField = screen.getByLabelText(/preview email/i);
  const passwordField = screen.getByLabelText(/preview password/i);

  fireEvent.change(emailField, {
    target: { value: 'owner@example.test' },
  });
  fireEvent.change(passwordField, {
    target: { value: 'seed-password' },
  });
  fireEvent.click(screen.getByRole('button', { name: /check preview login/i }));

  await screen.findByRole('status');

  expect(fetchMock).toHaveBeenNthCalledWith(1, '/api/preview/status', expect.any(Object));
  expect(fetchMock).toHaveBeenNthCalledWith(
    2,
    '/api/preview/login-credentials',
    expect.any(Object),
  );
  expect(fetchMock).toHaveBeenNthCalledWith(
    3,
    '/api/preview/login',
    expect.objectContaining({
      body: JSON.stringify({
        email: 'owner@example.test',
        password: 'seed-password',
      }),
      method: 'POST',
    }),
  );
  expect(passwordField.value).toBe('');
  expect(screen.getByRole('heading', { name: /sign in to your tracker/i })).toBeTruthy();

  await waitFor(() => {
    expect(screen.queryByText(/expense name/i)).toBeNull();
  });
});
