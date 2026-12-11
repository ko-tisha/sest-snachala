import { defineConfig, devices } from '@playwright/test';

export default defineConfig({
  testDir: './playwright-tests',
  testMatch: '**/*.pw.ts',
  fullyParallel: false,
  workers: 1,
  retries: 2,
  timeout: 60_000,
  expect: { timeout: 10_000 },
  reporter: 'list',
  use: {
    ...devices['Desktop Chrome'],
    baseURL: 'https://ko-tisha.github.io/sest-snachala/',
    browserName: 'chromium',
    headless: true,
    navigationTimeout: 30_000,
    trace: 'retain-on-failure',
  },
});
