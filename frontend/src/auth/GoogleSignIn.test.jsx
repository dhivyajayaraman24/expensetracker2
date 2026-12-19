import {
  cleanup,
  fireEvent,
  render,
  screen,
} from '@testing-library/react';

import GoogleSignIn from './GoogleSignIn.jsx';
import { sessionGate } from './sessionGate.js';

jest.mock('./sessionGate.js', () => ({
  sessionGate: {
    startSignIn: jest.fn(),
  },
}));

afterEach(() => {
  cleanup();
  jest.clearAllMocks();
});

test('TASK-003 AC-004 starts Google popup flow from the sign-in action', () => {
  /**
   * run_id: 9e7475a77d134094b2aa2e9ca46e4343
   * task_id: TASK-003
   * acceptance_criterion: AC-004
   * Verifies the signed-out Google gate starts the retryable popup flow from
   * the only primary sign-in control.
   */
  render(
    <GoogleSignIn
      feedback=""
      feedbackKind="info"
      focusKey={0}
      pending={false}
      shouldFocus={false}
    />,
  );

  fireEvent.click(screen.getByRole('button', { name: /sign in with google/i }));

  expect(sessionGate.startSignIn).toHaveBeenCalledTimes(1);
  expect(screen.getByRole('status').textContent).toMatch(/approved owner account/u);
});

test('TASK-003 AC-004 keeps the gate signed out while success is pending', () => {
  /**
   * run_id: 9e7475a77d134094b2aa2e9ca46e4343
   * task_id: TASK-003
   * acceptance_criterion: AC-004
   * Verifies the pending state disables duplicate popup starts while the
   * session is still signed out awaiting a valid backend callback.
   */
  render(
    <GoogleSignIn
      feedback="Waiting for Google sign-in to finish."
      feedbackKind="info"
      focusKey={1}
      pending
      shouldFocus={false}
    />,
  );

  const button = screen.getByRole('button', { name: /waiting for google/i });

  expect(button.disabled).toBe(true);
  expect(screen.getByRole('status').textContent).toBe('Waiting for Google sign-in to finish.');
});

test('TASK-003 AC-004 presents denial cancellation failure and retry feedback accessibly', () => {
  /**
   * run_id: 9e7475a77d134094b2aa2e9ca46e4343
   * task_id: TASK-003
   * acceptance_criterion: AC-004
   * Verifies denied, cancelled, and failed outcomes are rendered as signed-out
   * retry states without exposing tokens or other auth payload details.
   */
  const feedbackMessages = [
    'This Google account is not approved for this tracker.',
    'Google sign-in was cancelled. You can try again.',
    'Google sign-in failed. Check with the owner or try again.',
  ];

  feedbackMessages.forEach((feedback) => {
    const { unmount } = render(
      <GoogleSignIn
        feedback={feedback}
        feedbackKind="error"
        focusKey={2}
        pending={false}
        shouldFocus={false}
      />,
    );

    expect(screen.getByRole('alert').textContent).toBe(feedback);
    expect(screen.getByRole('button', { name: /sign in with google/i }).disabled).toBe(false);
    expect(screen.queryByText(/token/iu)).toBeNull();

    unmount();
  });
});
