import { previewAddress } from "./preview-server.mjs";
import path from "node:path";
import { defineConfig } from "@playwright/test";

/** Same isolated component server; no database, authentication or providers. */
const pilot = previewAddress("pilot");
export default defineConfig({
    globalSetup: path.resolve(import.meta.dirname, "./verify-preview.mjs"),
    metadata: { previewFixture: "pilot" },
    testDir: import.meta.dirname, testMatch: "reference-regression.spec.ts", workers: 1,
    timeout: 45_000, expect: { timeout: 10_000 }, reporter: "list",
    outputDir: path.resolve("test-results/reference-dashboard-regression"),
    use: { baseURL: pilot.origin, locale: "en-IN", timezoneId: "Asia/Kolkata", viewport: { width: 1491, height: 1076 }, screenshot: "only-on-failure", trace: "retain-on-failure" },
    webServer: { command: "node tests/application-design-pilot/server.mjs", cwd: path.resolve(import.meta.dirname, "../.."), url: pilot.origin, reuseExistingServer: true, timeout: 120_000 },
});
