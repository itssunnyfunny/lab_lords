import { defineConfig, devices } from "@playwright/test";
import { previewAddress } from "./tests/application-design-pilot/preview-server.mjs";

const app = previewAddress("app");
const baseURL = process.env.PLAYWRIGHT_BASE_URL || app.origin;

export default defineConfig({
  testDir: "./tests/browser",
  fullyParallel: false,
  forbidOnly: Boolean(process.env.CI),
  retries: process.env.CI ? 2 : 0,
  workers: 1,
  timeout: 60_000,
  expect: {
    timeout: 15_000,
  },
  reporter: process.env.CI ? [["github"], ["html", { open: "never" }]] : "list",
  use: {
    baseURL,
    trace: "on-first-retry",
    screenshot: "only-on-failure",
    video: "retain-on-failure",
  },
  projects: [
    { name: "chromium", use: { ...devices["Desktop Chrome"] } },
    { name: "mobile-chromium", use: { ...devices["Pixel 7"] } },
  ],
  webServer: process.env.PLAYWRIGHT_BASE_URL
    ? undefined
    : {
        command: `pnpm dev --hostname localhost --port ${app.port}`,
        url: baseURL,
        reuseExistingServer: false,
        timeout: 120_000,
      },
});
