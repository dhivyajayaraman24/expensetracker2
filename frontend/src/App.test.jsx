import { render, screen } from '@testing-library/react';
import { createElement } from 'react';

import App from './App.jsx';

test('TASK-001 AC-001 renders the preview shell entry content', () => {
  /**
   * run_id: a467711e701f4e4582ce66d6cb2bf158
   * task_id: TASK-001
   * acceptance_criterion: AC-001
   * Verifies the React entry has visible shell content for frontend delivery.
   */
  render(createElement(App));

  expect(screen.getByRole('heading', { name: /preview shell is ready/i })).toBeTruthy();
  expect(screen.getByText(/health checks are available at \/api\/health/i)).toBeTruthy();
});
