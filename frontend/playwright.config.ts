import { fileURLToPath } from 'node:url'
import { defineConfig, devices } from '@playwright/test'

const dirFrontend = fileURLToPath(new URL('.', import.meta.url))

export default defineConfig({
  testDir: `${dirFrontend}/e2e`,
  outputDir: `${dirFrontend}/test-results`,
  fullyParallel: false,
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 1 : 0,
  workers: 1,
  timeout: 45_000,
  expect: {
    timeout: 10_000,
  },
  reporter: [['list'], ['html', { open: 'never', outputFolder: `${dirFrontend}/playwright-report` }]],
  use: {
    baseURL: 'http://localhost:5173',
    locale: 'es-CO',
    timezoneId: 'America/Bogota',
    trace: 'on-first-retry',
    screenshot: 'only-on-failure',
    video: 'retain-on-failure',
  },
  projects: [
    {
      name: 'chromium',
      use: { ...devices['Desktop Chrome'] },
    },
  ],
  webServer: {
    command: 'npm run dev',
    cwd: dirFrontend,
    url: 'http://localhost:5173',
    reuseExistingServer: true,
    timeout: 60_000,
  },
})
