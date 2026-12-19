import { act } from '@testing-library/react';

const CLOCK_START_MS = 1800000000000;
const originalBroadcastChannel = window.BroadcastChannel;
const originalOpen = window.open;

function loadSessionGate() {
  return require('./sessionGate.js');
}

function createPopup() {
  return {
    closed: false,
    close: jest.fn(function closePopup() {
      this.closed = true;
    }),
  };
}

function latestFlowId() {
  const calls = window.open.mock.calls;
  const popupUrl = new URL(calls[calls.length - 1][0], window.location.origin);
  return popupUrl.searchParams.get('flow');
}

async function sendAuthResult({
  expiresAt,
  flowId,
  outcome = 'approved',
  origin = window.location.origin,
  popup,
}) {
  const { AUTH_RESULT_MESSAGE_TYPE } = loadSessionGate();

  await act(async () => {
    window.dispatchEvent(new MessageEvent('message', {
      data: {
        type: AUTH_RESULT_MESSAGE_TYPE,
        flowId,
        outcome,
        expiresAt,
      },
      origin,
      source: popup,
    }));
  });
}

function silenceConsole() {
  return [
    jest.spyOn(console, 'debug').mockImplementation(() => {}),
    jest.spyOn(console, 'error').mockImplementation(() => {}),
    jest.spyOn(console, 'info').mockImplementation(() => {}),
    jest.spyOn(console, 'log').mockImplementation(() => {}),
    jest.spyOn(console, 'warn').mockImplementation(() => {}),
  ];
}

afterEach(() => {
  const { sessionGate } = loadSessionGate();

  sessionGate.invalidate({ feedback: '', broadcast: false });
  window.BroadcastChannel = originalBroadcastChannel;
  window.open = originalOpen;
  window.localStorage.clear();
  window.sessionStorage.clear();
  jest.useRealTimers();
  jest.restoreAllMocks();
});

test('TASK-003 AC-004 accepts only valid same-flow callbacks without persisting secrets', async () => {
  /**
   * run_id: 9e7475a77d134094b2aa2e9ca46e4343
   * task_id: TASK-003
   * acceptance_criterion: AC-004
   * Verifies wrong-flow and late callbacks stay signed out, a valid callback
   * succeeds, and the frontend stores no auth tokens or sensitive log output.
   */
  jest.useFakeTimers();
  jest.setSystemTime(CLOCK_START_MS);
  const consoleSpies = silenceConsole();
  const storageGet = jest.spyOn(Storage.prototype, 'getItem');
  const storageSet = jest.spyOn(Storage.prototype, 'setItem');
  const firstPopup = createPopup();
  const secondPopup = createPopup();
  window.open = jest.fn()
    .mockReturnValueOnce(firstPopup)
    .mockReturnValueOnce(secondPopup);
  const { sessionGate } = loadSessionGate();

  sessionGate.startSignIn();
  expect(window.open.mock.calls[0][0]).toMatch(/^\/api\/auth\/google\/start\?flow=/u);
  expect(sessionGate.getSnapshot().pending).toBe(true);

  await sendAuthResult({
    expiresAt: CLOCK_START_MS + 60000,
    flowId: 'wrong-flow',
    popup: firstPopup,
  });

  expect(sessionGate.getSnapshot()).toEqual(expect.objectContaining({
    active: false,
    pending: true,
  }));

  await sendAuthResult({
    expiresAt: CLOCK_START_MS - 1,
    flowId: latestFlowId(),
    popup: firstPopup,
  });

  expect(sessionGate.getSnapshot()).toEqual(expect.objectContaining({
    active: false,
    feedback: 'Google sign-in expired before it could open the tracker.',
    pending: false,
  }));

  sessionGate.startSignIn();
  await sendAuthResult({
    expiresAt: CLOCK_START_MS + 60000,
    flowId: latestFlowId(),
    popup: secondPopup,
  });

  expect(sessionGate.getSnapshot()).toEqual(expect.objectContaining({
    active: true,
    expiresAt: CLOCK_START_MS + 60000,
    pending: false,
  }));
  expect(window.localStorage.length).toBe(0);
  expect(window.sessionStorage.length).toBe(0);
  expect(storageGet).not.toHaveBeenCalled();
  expect(storageSet).not.toHaveBeenCalled();
  consoleSpies.forEach((spy) => {
    expect(spy).not.toHaveBeenCalled();
  });
});

test('TASK-003 AC-004 handles blocked and closed popups before retry succeeds', async () => {
  /**
   * run_id: 9e7475a77d134094b2aa2e9ca46e4343
   * task_id: TASK-003
   * acceptance_criterion: AC-004
   * Verifies blocked popup denial, user-cancelled popup closure, and retry
   * success all return the session gate to the correct lifecycle state.
   */
  jest.useFakeTimers();
  jest.setSystemTime(CLOCK_START_MS);
  const closedPopup = createPopup();
  const retryPopup = createPopup();
  window.open = jest.fn()
    .mockReturnValueOnce(null)
    .mockReturnValueOnce(closedPopup)
    .mockReturnValueOnce(retryPopup);
  const { sessionGate } = loadSessionGate();

  sessionGate.startSignIn();

  expect(sessionGate.getSnapshot()).toEqual(expect.objectContaining({
    active: false,
    feedback: 'The sign-in popup was blocked. Allow popups and try again.',
    pending: false,
  }));

  sessionGate.startSignIn();
  closedPopup.closed = true;

  await act(async () => {
    jest.advanceTimersByTime(750);
  });

  expect(sessionGate.getSnapshot()).toEqual(expect.objectContaining({
    active: false,
    feedback: 'The sign-in popup closed before access was approved.',
    pending: false,
  }));

  sessionGate.startSignIn();
  await sendAuthResult({
    expiresAt: CLOCK_START_MS + 60000,
    flowId: latestFlowId(),
    popup: retryPopup,
  });

  expect(sessionGate.getSnapshot()).toEqual(expect.objectContaining({
    active: true,
    pending: false,
  }));
  expect(window.open).toHaveBeenCalledTimes(3);
});

test('TASK-003 AC-004 handles denied cancellation failure sign-out and resume expiry', async () => {
  /**
   * run_id: 9e7475a77d134094b2aa2e9ca46e4343
   * task_id: TASK-003
   * acceptance_criterion: AC-004
   * Verifies denied, cancelled, and failed outcomes remain signed out, explicit
   * sign-out broadcasts a notification, and focus resume expires stale sessions.
   */
  jest.useFakeTimers();
  jest.setSystemTime(CLOCK_START_MS);
  const postedMessages = [];
  const channels = [];

  class TestBroadcastChannel {
    constructor(name) {
      this.listeners = [];
      this.name = name;
      channels.push(this);
    }

    addEventListener(type, listener) {
      if (type === 'message') {
        this.listeners.push(listener);
      }
    }

    postMessage(message) {
      postedMessages.push({
        message,
        name: this.name,
      });
    }

    emit(message) {
      this.listeners.forEach((listener) => {
        listener({
          data: message,
          origin: window.location.origin,
        });
      });
    }
  }

  window.BroadcastChannel = TestBroadcastChannel;
  jest.resetModules();
  const { sessionGate } = loadSessionGate();
  const popupQueue = [
    createPopup(),
    createPopup(),
    createPopup(),
    createPopup(),
    createPopup(),
  ];
  window.open = jest.fn(() => popupQueue.shift());

  const outcomes = [
    {
      outcome: 'denied',
      feedback: 'This Google account is not approved for this tracker.',
    },
    {
      outcome: 'cancelled',
      feedback: 'Google sign-in was cancelled. You can try again.',
    },
    {
      outcome: 'failed',
      feedback: 'Google sign-in failed. Check with the owner or try again.',
    },
  ];

  for (const { feedback, outcome } of outcomes) {
    sessionGate.startSignIn();
    const popup = window.open.mock.results[window.open.mock.results.length - 1].value;
    await sendAuthResult({
      flowId: latestFlowId(),
      outcome,
      popup,
    });

    expect(sessionGate.getSnapshot()).toEqual(expect.objectContaining({
      active: false,
      feedback,
      pending: false,
    }));
  }

  sessionGate.startSignIn();
  await sendAuthResult({
    expiresAt: CLOCK_START_MS + 60000,
    flowId: latestFlowId(),
    popup: window.open.mock.results[3].value,
  });
  sessionGate.signOut();

  expect(sessionGate.getSnapshot()).toEqual(expect.objectContaining({
    active: false,
    feedback: 'You signed out. Sign in again to continue.',
  }));
  expect(postedMessages).toEqual([
    {
      message: { type: 'expense-tracker.sign-out' },
      name: 'expense-tracker.owner-session',
    },
  ]);

  sessionGate.startSignIn();
  await sendAuthResult({
    expiresAt: CLOCK_START_MS + 1000,
    flowId: latestFlowId(),
    popup: window.open.mock.results[4].value,
  });

  jest.setSystemTime(CLOCK_START_MS + 2000);
  await act(async () => {
    window.dispatchEvent(new Event('focus'));
  });

  expect(sessionGate.getSnapshot()).toEqual(expect.objectContaining({
    active: false,
    feedback: 'Your session expired while this page was away.',
  }));

  sessionGate.activateSession(CLOCK_START_MS + 120000);
  channels[0].emit(postedMessages[0].message);

  expect(sessionGate.getSnapshot()).toEqual(expect.objectContaining({
    active: false,
    feedback: 'Signed out in another tab.',
  }));
});
