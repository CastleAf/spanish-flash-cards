import { defineConfig, devices } from '@playwright/test';

const baseURL = process.env.E2E_BASE_URL ?? 'http://localhost:4173';

export default defineConfig({
  testDir: 'e2e',
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 1 : 0,
  reporter: process.env.CI ? [['list'], ['html', { open: 'never' }]] : 'list',
  use: { baseURL, trace: 'on-first-retry' },
  projects: [
    {
      name: 'iphone',
      use: { ...devices['iPhone 15'] },
      testIgnore: /offline\.spec|touch\.spec/,
    },
    {
      name: 'chromium-offline',
      use: { ...devices['Pixel 7'] },
      testMatch: /offline\.spec/,
    },
    {
      name: 'chromium-touch',
      use: { ...devices['Pixel 7'] },
      testMatch: /touch\.spec/,
    },
  ],
  webServer: process.env.E2E_BASE_URL
    ? undefined
    : {
        command: 'npm run build && npm run preview -- --port 4173 --strictPort',
        url: baseURL,
        reuseExistingServer: !process.env.CI,
      },
});
