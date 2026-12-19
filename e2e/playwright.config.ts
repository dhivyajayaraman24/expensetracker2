import { defineConfig, devices } from '@playwright/test';

const frontendUnavailablePort = 5173;
const frontendDisplayOnPort = 5174;
const frontendDisplayOffPort = 5175;
const backendUnavailablePort = 8010;
const backendDisplayOnPort = 8011;
const backendDisplayOffPort = 8012;

const previewEmail = process.env.E2E_PREVIEW_EMAIL ?? 'preview-owner@example.test';
const previewPassword = process.env.E2E_PREVIEW_PASSWORD ?? 'preview-pass-000';
const previewRole = process.env.E2E_PREVIEW_ROLE ?? 'owner';

process.env.E2E_PREVIEW_EMAIL = previewEmail;
process.env.E2E_PREVIEW_PASSWORD = previewPassword;
process.env.E2E_PREVIEW_ROLE = previewRole;
process.env.E2E_BASE_URL = `http://127.0.0.1:${frontendUnavailablePort}`;
process.env.E2E_PREVIEW_DISPLAY_ON_URL = `http://127.0.0.1:${frontendDisplayOnPort}`;
process.env.E2E_PREVIEW_DISPLAY_OFF_URL = `http://127.0.0.1:${frontendDisplayOffPort}`;

function backendCommand({
  port,
  dbName,
  previewEnabled,
  showCredentials,
}: {
  port: number;
  dbName: string;
  previewEnabled: boolean;
  showCredentials: boolean;
}) {
  return [
    'python -m pip install -r ../backend/requirements.txt',
    [
      'APP_ENV=development',
      `PREVIEW_ACCESS_ENABLED=${previewEnabled ? 'true' : 'false'}`,
      `SHOW_LOGIN_CREDENTIALS=${showCredentials ? 'true' : 'false'}`,
      `SEED_INITIAL_LOGIN=${previewEnabled ? 'true' : 'false'}`,
      'SEED_ADMIN_FORCE_RESET=true',
      `SEED_ADMIN_EMAIL=${previewEmail}`,
      `SEED_ADMIN_PASSWORD=${previewPassword}`,
      `SEED_ADMIN_ROLE=${previewRole}`,
      `E2E_SQLITE_DB_PATH=.tmp/${dbName}`,
      `python -m uvicorn support.asgi_app:app --host 127.0.0.1 --port ${port}`,
    ].join(' '),
  ].join(' && ');
}

function frontendCommand({
  port,
  backendPort,
}: {
  port: number;
  backendPort: number;
}) {
  return [
    'npm --prefix ../frontend install',
    `VITE_API_PROXY_TARGET=http://127.0.0.1:${backendPort} npm --prefix ../frontend run dev -- --host 127.0.0.1 --port ${port} --strictPort`,
  ].join(' && ');
}

export default defineConfig({
  testDir: './tests',
  workers: 1,
  fullyParallel: false,
  retries: 0,
  use: {
    baseURL: process.env.E2E_BASE_URL,
    headless: true,
    trace: 'on',
    screenshot: 'on',
    video: 'on',
  },
  projects: [
    {
      name: 'chromium',
      use: { ...devices['Desktop Chrome'] },
    },
  ],
  webServer: [
    {
      command: backendCommand({
        port: backendUnavailablePort,
        dbName: 'preview-unavailable.sqlite3',
        previewEnabled: false,
        showCredentials: false,
      }),
      cwd: '.',
      url: `http://127.0.0.1:${backendUnavailablePort}/api/health`,
      reuseExistingServer: false,
      timeout: 180000,
    },
    {
      command: backendCommand({
        port: backendDisplayOnPort,
        dbName: 'preview-display-on.sqlite3',
        previewEnabled: true,
        showCredentials: true,
      }),
      cwd: '.',
      url: `http://127.0.0.1:${backendDisplayOnPort}/api/health`,
      reuseExistingServer: false,
      timeout: 180000,
    },
    {
      command: backendCommand({
        port: backendDisplayOffPort,
        dbName: 'preview-display-off.sqlite3',
        previewEnabled: true,
        showCredentials: false,
      }),
      cwd: '.',
      url: `http://127.0.0.1:${backendDisplayOffPort}/api/health`,
      reuseExistingServer: false,
      timeout: 180000,
    },
    {
      command: frontendCommand({
        port: frontendUnavailablePort,
        backendPort: backendUnavailablePort,
      }),
      cwd: '.',
      url: `http://127.0.0.1:${frontendUnavailablePort}/`,
      reuseExistingServer: false,
      timeout: 180000,
    },
    {
      command: frontendCommand({
        port: frontendDisplayOnPort,
        backendPort: backendDisplayOnPort,
      }),
      cwd: '.',
      url: `http://127.0.0.1:${frontendDisplayOnPort}/`,
      reuseExistingServer: false,
      timeout: 180000,
    },
    {
      command: frontendCommand({
        port: frontendDisplayOffPort,
        backendPort: backendDisplayOffPort,
      }),
      cwd: '.',
      url: `http://127.0.0.1:${frontendDisplayOffPort}/`,
      reuseExistingServer: false,
      timeout: 180000,
    },
  ],
});
