import { defineConfig, devices } from '@playwright/test';

// Drives a real browser against the built docs site, which has no dev-server dependency pre-bundling delay.
export default defineConfig({
  testDir: './e2e',
  timeout: 30000,
  webServer: {
    command: 'npm run docs:build && npm run docs:preview',
    url: 'http://localhost:4173',
    reuseExistingServer: !process.env.CI,
    timeout: 120000,
  },
  use: {
    baseURL: 'http://localhost:4173',
  },
  projects: [
    { name: 'chromium', use: { ...devices['Desktop Chrome'] } },
    // Firefox moves the focus before the microtasks of a key's handlers run; two workers, as the axe analysis of the
    // a11y tests crashes Firefox pages under more
    { name: 'firefox', use: { ...devices['Desktop Firefox'] }, workers: 2 },
  ],
});
