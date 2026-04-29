import { defineConfig, devices } from '@playwright/test'

/** Isolated port so dev runs elsewhere without hanging webServer. */
const port = 3333
const baseURL = `http://127.0.0.1:${port}`

/**
 * E2E runs a real browser with a fake getUserMedia stream so you can test delay / buffer
 * without hardware. See `e2e/live-buffer.spec.ts` and the README.
 */
export default defineConfig({
  testDir: 'e2e',
  fullyParallel: true,
  forbidOnly: Boolean(process.env.CI),
  retries: process.env.CI ? 2 : 0,
  use: { ...devices['Desktop Chrome'], baseURL, trace: 'on-first-retry' },
  webServer: {
    command: `npm run dev -- --host 127.0.0.1 --port ${port} --strictPort`,
    url: baseURL,
    reuseExistingServer: !process.env.CI,
    timeout: 60_000,
  },
  timeout: 60_000,
  expect: { timeout: 15_000 },
})
