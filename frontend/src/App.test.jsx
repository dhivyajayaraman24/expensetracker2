import {
  fireEvent,
  render,
  screen,
  waitFor,
} from '@testing-library/react';

import App from './App.jsx';

const originalFetch = global.fetch;

afterEach(() => {
  global.fetch = originalFetch;
});

test('TASK-002 AC-002 renders signed-out branding and storage warning', () => {
  /**
   * run_id: a467711e701f4e4582ce66d6cb2bf158
   * task_id: TASK-002
   * acceptance_criterion: AC-002
   * Verifies the shell shows the brand, owner gate, and local-storage warning.
   */
  render(<App />);

  expect(screen.getByRole('link', { name: /simple expense tracker home/i })).toBeTruthy();
  expect(screen.getByRole('heading', { name: /sign in to your tracker/i })).toBeTruthy();
  expect(screen.getByText(/pre-approved/i)).toBeTruthy();
  expect(screen.getByRole('heading', { name: /your expenses stay here/i })).toBeTruthy();
  expect(screen.getByText(/aren't uploaded/i)).toBeTruthy();
  expect(screen.queryByRole('button', { name: /sign in/i })).toBeNull();
});

test('TASK-002 AC-002 toggles theme without revealing expense controls', () => {
  /**
   * run_id: a467711e701f4e4582ce66d6cb2bf158
   * task_id: TASK-002
   * acceptance_criterion: AC-002
   * Verifies the theme button changes shell palette state without adding
   * expense entry controls to the signed-out view.
   */
  render(<App />);

  const themeButton = screen.getByRole('button', { name: /switch to dark theme/i });
  const shell = themeButton.closest('.tracker-shell');

  expect(shell?.getAttribute('data-theme')).toBe('light');
  expect(screen.queryByRole('textbox')).toBeNull();

  fireEvent.click(themeButton);

  expect(shell?.getAttribute('data-theme')).toBe('dark');
  expect(screen.getByRole('button', { name: /switch to light theme/i })).toBeTruthy();
  expect(screen.queryByRole('textbox')).toBeNull();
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
