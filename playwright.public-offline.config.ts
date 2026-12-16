import { defineConfig } from "@playwright/test";
import base from "./playwright.config";

// Use only after scripts/verify-offline-build.mjs. Never attach to an existing server.
const baseURL = "http://localhost:4473";
export default defineConfig({
  ...base,
  testMatch: /public-(billing|site|localization)\.spec\.ts$/,
  metadata: { offlinePublic: true },
  outputDir: "test-results/public-offline",
  updateSnapshots: "none",
  use: { ...base.use, baseURL, serviceWorkers: "block", video: "off" },
  webServer: {
    command: "node scripts/verify-offline-build.mjs --serve-public",
    url: baseURL,
    reuseExistingServer: false,
    timeout: 180_000,
    stdout: "pipe",
  },
});
