import { defineConfig, devices } from '@playwright/test';

// Drives a real browser against the built docs site, which has no dev-server dependency pre-bundling delay.
// E2E_PORT picks the port; a server already listening there is reused only with E2E_REUSE_SERVER set, so a run never
// tests another checkout's build.
const port = Number(process.env.E2E_PORT ?? 4173);

export default defineConfig({
  testDir: './e2e',
  timeout: 30000,
  webServer: {
    command: `npm run docs:build && npx vitepress preview docs --port ${port} --strictPort`,
    url: `http://localhost:${port}`,
    reuseExistingServer: !!process.env.E2E_REUSE_SERVER,
    timeout: 120000,
  },
  use: {
    baseURL: `http://localhost:${port}`,
  },
  projects: [
    { name: 'chromium', use: { ...devices['Desktop Chrome'] } },
    // Firefox moves the focus before the microtasks of a key's handlers run; two workers, as the axe analysis of the
    // a11y tests crashes Firefox pages under more
    { name: 'firefox', use: { ...devices['Desktop Firefox'] }, workers: 2 },
  ],
});
