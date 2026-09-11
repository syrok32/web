import { defineConfig, devices } from '@playwright/test'

// SMIP e2e config. Reuses the running Vite dev server (port 5173) or starts one.
export default defineConfig({
  testDir: './e2e',
  // Один владелец на прогон: бэкенд ограничивает частоту регистраций/входов (F2.6).
  globalSetup: './e2e/global-setup.ts',
  timeout: 30_000,
  expect: { timeout: 8_000 },
  fullyParallel: true,
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 1 : 0,
  reporter: [['list'], ['html', { open: 'never' }]],
  use: {
    baseURL: 'http://localhost:5173',
    storageState: 'e2e/.auth/owner.json',
    viewport: { width: 1440, height: 900 },
    trace: 'on-first-retry',
  },
  projects: [{ name: 'chromium', use: { ...devices['Desktop Chrome'] } }],
  webServer: {
    command: 'npm run dev',
    url: 'http://localhost:5173',
    reuseExistingServer: true,
    timeout: 120_000,
  },
})
