import { defineConfig, devices } from '@playwright/test'

const offlineMode = process.env.E2E_OFFLINE === '1'

// SMIP e2e config. Reuses the running Vite dev server (port 5173) or starts one.
export default defineConfig({
  testDir: './e2e',
  // Один владелец на прогон: бэкенд ограничивает частоту регистраций/входов (F2.6).
  globalSetup: offlineMode ? undefined : './e2e/global-setup.ts',
  testMatch: offlineMode ? 'offline-phase*.spec.ts' : undefined,
  testIgnore: offlineMode ? undefined : 'offline-phase*.spec.ts',
  timeout: 30_000,
  expect: { timeout: 8_000 },
  fullyParallel: true,
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 1 : 0,
  reporter: [['list'], ['html', { open: 'never' }]],
  use: {
    baseURL: 'http://localhost:5173',
    storageState: offlineMode ? undefined : 'e2e/.auth/owner.json',
    viewport: { width: 1440, height: 900 },
    trace: 'on-first-retry',
    screenshot: 'only-on-failure',
    video: 'retain-on-failure',
  },
  projects: [{ name: 'chromium', use: { ...devices['Desktop Chrome'] } }],
  webServer: {
    command: 'npm run dev',
    url: 'http://localhost:5173',
    reuseExistingServer: !process.env.CI,
    timeout: 120_000,
  },
})
