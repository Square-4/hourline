import { defineConfig, devices } from '@playwright/test';

// Locally this uses the Edge that is already installed (no browser download).
// In CI it uses Playwright's own Chromium.
const browser = process.env.CI ? {} : { channel: 'msedge' };

export default defineConfig({
  testDir: 'e2e',
  timeout: 30_000,
  workers: 1,
  reporter: 'list',
  use: { baseURL: 'http://localhost:4173', ...browser },
  webServer: {
    command: 'npm run build && npm run preview',
    url: 'http://localhost:4173',
    reuseExistingServer: !process.env.CI,
    timeout: 120_000,
  },
  projects: [
    { name: 'desktop', testMatch: /(desktop|editing|views|interaction|monkey|storage|a11y)\.spec\.ts/, use: { ...devices['Desktop Chrome'], ...browser, viewport: { width: 1440, height: 900 } } },
    { name: 'phone', testMatch: 'phone.spec.ts', use: { ...browser, viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true } },
  ],
});
