import { defineConfig, devices } from '@playwright/test';

export default defineConfig({
  testDir: './tests/e2e',
  timeout: 90_000,
  expect: { timeout: 15_000 },
  fullyParallel: false,
  workers: 1,
  reporter: [['list']],
  outputDir: './tests/.artifacts',
  use: {
    baseURL: 'http://localhost:12000',
    viewport: { width: 1280, height: 720 },
    hasTouch: true,
    screenshot: 'only-on-failure',
    trace: 'off'
  },
  projects: [
    { name: 'desktop-chromium', use: { ...devices['Desktop Chrome'], viewport: { width: 1280, height: 720 } } },
    {
      name: 'android-landscape',
      use: {
        ...devices['Pixel 7'],
        viewport: { width: 915, height: 412 },
        isMobile: true,
        hasTouch: true
      }
    }
  ],
  webServer: {
    command: 'npm run dev',
    url: 'http://localhost:12000',
    reuseExistingServer: true,
    timeout: 120_000
  }
});
