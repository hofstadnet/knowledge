// Nettlesertestene (tests/e2e/). Workeren kjøres lokalt med en egen tom database (.state-e2e/) og testbrukeren som
// eier, og testene legger inn det oppdiktede prøveinnholdet (tests/support/innhold.mjs). Ingen nett eller hemmeligheter.
import { defineConfig, devices } from '@playwright/test';

const executablePath = process.env.PW_CHROMIUM || undefined;
const PORT = 4356;

export default defineConfig({
  testDir: 'tests/e2e',
  testMatch: '*.spec.mjs',
  timeout: 30e3,
  retries: 0,
  workers: 1,
  reporter: process.env.CI ? [['github'], ['list']] : 'list',
  use: { baseURL: `http://localhost:${PORT}`, trace: 'off', launchOptions: { executablePath } },
  projects: [
    { name: 'pc', use: { ...devices['Desktop Chrome'], launchOptions: { executablePath } } },
    { name: 'mobil', use: { ...devices['Pixel 7'], launchOptions: { executablePath } } },
  ],
  webServer: {
    command: `node scripts/vendor.mjs && rm -rf .state-e2e && wrangler dev --port ${PORT} --persist-to .state-e2e --var DEV_USER:eier@example.invalid --var OWNER_EMAIL:eier@example.invalid`,
    url: `http://localhost:${PORT}/`,
    reuseExistingServer: !process.env.CI,
    timeout: 120e3,
  },
});
