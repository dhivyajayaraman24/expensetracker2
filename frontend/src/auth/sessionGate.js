import { useSyncExternalStore } from 'react';

export const AUTH_RESULT_MESSAGE_TYPE = 'expense-tracker.google-auth.result';

const BROADCAST_CHANNEL_NAME = 'expense-tracker.owner-session';
const SIGN_OUT_MESSAGE_TYPE = 'expense-tracker.sign-out';
const SESSION_POLL_INTERVAL_MS = 250;
const POPUP_CLOSED_GRACE_MS = 350;
const SIGN_IN_TIMEOUT_MS = 120000;
const FLOW_BYTE_LENGTH = 24;

function createEmptySnapshot() {
  return {
    active: false,
    generation: 0,
    pending: false,
    feedback: '',
    feedbackKind: 'info',
    expiresAt: 0,
  };
}

function safeClosePopup(popupWindow) {
  if (popupWindow && !popupWindow.closed) {
    popupWindow.close();
  }
}

function createFlowId() {
  const bytes = new Uint8Array(FLOW_BYTE_LENGTH);
  window.crypto.getRandomValues(bytes);
  return btoa(String.fromCharCode(...bytes))
    .replace(/\+/g, '-')
    .replace(/\//g, '_')
    .replace(/=+$/u, '');
}

function isValidAuthMessage(data) {
  return Boolean(
    data
      && typeof data === 'object'
      && data.type === AUTH_RESULT_MESSAGE_TYPE
      && typeof data.flowId === 'string'
      && ['approved', 'cancelled', 'denied', 'failed'].includes(data.outcome),
  );
}

function createBroadcastChannel() {
  if (typeof window.BroadcastChannel !== 'function') {
    return null;
  }

  return new window.BroadcastChannel(BROADCAST_CHANNEL_NAME);
}

class SessionGateStore {
  constructor() {
    this.snapshot = createEmptySnapshot();
    this.listeners = new Set();
    this.activeAttempt = null;
    this.expiryTimer = 0;
    this.broadcastChannel = createBroadcastChannel();

    if (this.broadcastChannel) {
      this.broadcastChannel.addEventListener('message', (event) => {
        if (event.origin && event.origin !== window.location.origin) {
          return;
        }

        if (event.data?.type === SIGN_OUT_MESSAGE_TYPE) {
          this.invalidate({
            feedback: 'Signed out in another tab.',
            feedbackKind: 'info',
            broadcast: false,
          });
        }
      });
    }

    window.addEventListener('visibilitychange', () => {
      if (document.visibilityState === 'visible') {
        this.recheckSession('Your session expired while this page was away.');
      }
    });
    window.addEventListener('focus', () => {
      this.recheckSession('Your session expired while this page was away.');
    });
    window.addEventListener('pageshow', () => {
      this.recheckSession('Your session expired while this page was restored.');
    });
    window.addEventListener('pagehide', () => {
      this.invalidate({
        feedback: 'This page was closed or restored. Sign in again to continue.',
        feedbackKind: 'info',
        broadcast: false,
      });
    });
  }

  subscribe = (listener) => {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  };

  getSnapshot = () => this.snapshot;

  emit(nextSnapshot) {
    this.snapshot = nextSnapshot;
    this.listeners.forEach((listener) => {
      listener();
    });
  }

  update(partialSnapshot) {
    this.emit({
      ...this.snapshot,
      ...partialSnapshot,
    });
  }

  startSignIn() {
    if (this.snapshot.pending) {
      return;
    }

    const flowId = createFlowId();
    const url = `/api/auth/google/start?flow=${encodeURIComponent(flowId)}`;
    const popupWindow = window.open(url, 'expenseTrackerGoogleSignIn', 'popup,width=520,height=680');

    if (!popupWindow) {
      this.update({
        pending: false,
        feedback: 'The sign-in popup was blocked. Allow popups and try again.',
        feedbackKind: 'error',
      });
      return;
    }

    this.retireAttempt();
    const attempt = {
      closedAt: 0,
      flowId,
      popupWindow,
      retired: false,
      timeoutId: window.setTimeout(() => {
        this.failAttempt(attempt, 'Google sign-in timed out. Try again.');
      }, SIGN_IN_TIMEOUT_MS),
      closePollId: 0,
      messageHandler: (event) => {
        this.handleAuthMessage(event, attempt);
      },
    };

    attempt.closePollId = window.setInterval(() => {
      this.handlePopupClose(attempt);
    }, SESSION_POLL_INTERVAL_MS);

    window.addEventListener('message', attempt.messageHandler);
    this.activeAttempt = attempt;
    this.update({
      pending: true,
      feedback: 'Waiting for Google sign-in to finish.',
      feedbackKind: 'info',
    });
  }

  handleAuthMessage(event, attempt) {
    if (
      attempt.retired
      || this.activeAttempt !== attempt
      || event.origin !== window.location.origin
      || event.source !== attempt.popupWindow
      || !isValidAuthMessage(event.data)
      || event.data.flowId !== attempt.flowId
    ) {
      return;
    }

    const { outcome } = event.data;
    if (outcome === 'approved') {
      const expiresAt = Number(event.data.expiresAt);
      if (Number.isFinite(expiresAt) && expiresAt > Date.now()) {
        this.activateSession(expiresAt);
        return;
      }
      this.failAttempt(attempt, 'Google sign-in expired before it could open the tracker.');
      return;
    }

    const feedbackByOutcome = {
      cancelled: 'Google sign-in was cancelled. You can try again.',
      denied: 'This Google account is not approved for this tracker.',
      failed: 'Google sign-in failed. Check with the owner or try again.',
    };
    this.failAttempt(attempt, feedbackByOutcome[outcome]);
  }

  handlePopupClose(attempt) {
    if (attempt.retired || this.activeAttempt !== attempt || !attempt.popupWindow.closed) {
      return;
    }

    const now = Date.now();
    if (!attempt.closedAt) {
      attempt.closedAt = now;
      return;
    }

    if (now - attempt.closedAt >= POPUP_CLOSED_GRACE_MS) {
      this.failAttempt(attempt, 'The sign-in popup closed before access was approved.');
    }
  }

  activateSession(expiresAt) {
    const nextGeneration = this.snapshot.generation + 1;
    this.retireAttempt();
    this.clearExpiryTimer();
    this.expiryTimer = window.setTimeout(() => {
      this.invalidate({
        feedback: 'Your session expired. Sign in again to continue.',
        feedbackKind: 'info',
        broadcast: false,
      });
    }, Math.max(0, expiresAt - Date.now()));

    this.emit({
      active: true,
      generation: nextGeneration,
      pending: false,
      feedback: '',
      feedbackKind: 'info',
      expiresAt,
    });
  }

  failAttempt(attempt, feedback) {
    if (this.activeAttempt !== attempt || attempt.retired) {
      return;
    }

    this.retireAttempt();
    this.update({
      pending: false,
      feedback,
      feedbackKind: 'error',
    });
  }

  retireAttempt() {
    if (!this.activeAttempt) {
      return;
    }

    const attempt = this.activeAttempt;
    attempt.retired = true;
    window.removeEventListener('message', attempt.messageHandler);
    window.clearTimeout(attempt.timeoutId);
    window.clearInterval(attempt.closePollId);
    safeClosePopup(attempt.popupWindow);
    this.activeAttempt = null;
  }

  clearExpiryTimer() {
    window.clearTimeout(this.expiryTimer);
    this.expiryTimer = 0;
  }

  invalidate({
    feedback = 'Signed out. Sign in again to continue.',
    feedbackKind = 'info',
    broadcast = false,
  } = {}) {
    const wasActive = this.snapshot.active || this.snapshot.pending;
    this.retireAttempt();
    this.clearExpiryTimer();

    this.emit({
      active: false,
      generation: this.snapshot.generation + 1,
      pending: false,
      feedback,
      feedbackKind,
      expiresAt: 0,
    });

    if (broadcast && wasActive && this.broadcastChannel) {
      this.broadcastChannel.postMessage({ type: SIGN_OUT_MESSAGE_TYPE });
    }
  }

  signOut() {
    this.invalidate({
      feedback: 'You signed out. Sign in again to continue.',
      feedbackKind: 'info',
      broadcast: true,
    });
  }

  recheckSession(feedback) {
    if (this.snapshot.active && !this.isActive(this.snapshot.generation)) {
      this.invalidate({
        feedback,
        feedbackKind: 'info',
        broadcast: false,
      });
    }
  }

  isActive(generation = this.snapshot.generation) {
    return (
      this.snapshot.active
      && this.snapshot.generation === generation
      && this.snapshot.expiresAt > Date.now()
    );
  }

  guard(generation, onExpired) {
    if (this.isActive(generation)) {
      return true;
    }

    if (onExpired) {
      onExpired();
    }
    this.invalidate({
      feedback: 'Your session ended. Sign in again to continue.',
      feedbackKind: 'info',
      broadcast: false,
    });
    return false;
  }
}

export const sessionGate = new SessionGateStore();

export function useSessionGate() {
  return useSyncExternalStore(
    sessionGate.subscribe,
    sessionGate.getSnapshot,
    sessionGate.getSnapshot,
  );
}
