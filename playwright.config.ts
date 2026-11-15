import { defineConfig } from "@playwright/test";

/**
 * Browser-flow tests on mobile and desktop (handoff verification item 3).
 * Reuses a dev server already running on :3030; otherwise starts one.
 * Tests create fresh guest identities per context, so they never collide with
 * existing guest data in the dev database.
 */
export default defineConfig({
  testDir: "./e2e",
  timeout: 60_000,
  expect: { timeout: 10_000 },
  // Serial on purpose: parallel runs share one IP and can trip the coarse
  // per-IP mutation rate limit (300/min) that protects real write routes.
  fullyParallel: false,
  workers: 1,
  retries: 1,
  reporter: [["list"]],
  use: {
    baseURL: "http://localhost:3030",
    actionTimeout: 8_000,
  },
  webServer: {
    command: "npm run dev",
    url: "http://localhost:3030",
    reuseExistingServer: true,
    timeout: 120_000,
  },
});
