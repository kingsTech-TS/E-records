import { defineConfig } from "@playwright/test";

/**
 * End-to-end smoke tests against a running frontend + backend seeded with
 * `python scripts/seed_synthetic.py` (synthetic data only).
 *
 *   E2E_BASE_URL   frontend URL (default http://localhost:3000)
 *   E2E_PASSWORD   the shared demo password printed by the seed script (required)
 *   E2E_CHANNEL    browser channel, e.g. "msedge" or "chrome" (default: Playwright's bundled Chromium)
 */
export default defineConfig({
  testDir: "./e2e",
  timeout: 60_000,
  expect: { timeout: 10_000 },
  fullyParallel: false,
  workers: 1,
  reporter: [["list"]],
  use: {
    baseURL: process.env.E2E_BASE_URL ?? "http://localhost:3000",
    channel: process.env.E2E_CHANNEL || undefined,
    viewport: { width: 1440, height: 900 },
    trace: "retain-on-failure",
  },
});
