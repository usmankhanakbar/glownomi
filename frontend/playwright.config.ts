import { defineConfig, devices } from "@playwright/test";

const PORT = 3100;
// One output folder per run, so failure traces from earlier runs are never cleared. Workers inherit the id.
const RUN_ID = (process.env.GLOWNOMI_RUN_ID ??= new Date().toISOString().replace(/[:.]/g, "-"));

export default defineConfig({
  testDir: "./tests/e2e",
  fullyParallel: true,
  workers: 2, // more workers have exhausted memory on the 16 GB development machine
  forbidOnly: !!process.env.CI,
  retries: 0, // failures must stay visible, including the intermittent navigation stall
  outputDir: `test-results/${RUN_ID}`,
  reporter: [["list"]],
  use: {
    baseURL: `http://localhost:${PORT}`,
    trace: "retain-on-failure",
  },
  projects: [
    { name: "desktop-chromium", use: { ...devices["Desktop Chrome"], viewport: { width: 1440, height: 900 } } },
    { name: "mobile-chromium", use: { ...devices["Pixel 7"] } },
  ],
  webServer: {
    // Builds first so the tests never run against a stale production build.
    command: `npm run build && npm run start -- --port ${PORT}`,
    url: `http://localhost:${PORT}`,
    reuseExistingServer: false,
    timeout: 180_000,
    env: { NEXT_TELEMETRY_DISABLED: "1" },
  },
});
