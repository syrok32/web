import { defineConfig, devices } from '@playwright/test'
import { join } from 'node:path'
import { tmpdir } from 'node:os'

const baseURL = process.env.FULL_STACK_BASE_URL ?? 'http://127.0.0.1:5173'
const storageState = process.env.FULL_STACK_STORAGE_STATE ?? join(tmpdir(), 'smip-full-stack-owner.json')

/**
 * Opt-in test configuration for a coordinated web + client + parser stack.
 * Unlike the default hermetic suite, this project never installs API routes.
 */
export default defineConfig({
  testDir: './e2e/full-stack',
  globalSetup: './e2e/full-stack/global-setup.ts',
  globalTeardown: './e2e/full-stack/global-teardown.ts',
  timeout: Number(process.env.FULL_STACK_TIMEOUT_MS ?? 300_000),
  expect: { timeout: 30_000 },
  fullyParallel: false,
  workers: 1,
  forbidOnly: true,
  retries: process.env.CI ? 1 : 0,
  reporter: 'list',
  preserveOutput: 'never',
  use: {
    baseURL,
    storageState,
    viewport: { width: 1440, height: 900 },
    // Authenticated runs must never persist cookies, headers, screenshots, or
    // trace/video archives. CI publishes only a separately generated summary.
    trace: 'off',
    screenshot: 'off',
    video: 'off',
  },
  projects: [{ name: 'full-stack-chromium', use: { ...devices['Desktop Chrome'] } }],
})
