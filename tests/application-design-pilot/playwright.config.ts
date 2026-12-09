import { previewAddress } from "./preview-server.mjs";
import path from "node:path";
import { defineConfig } from "@playwright/test";

const repositoryRoot = path.resolve(import.meta.dirname, "../..");

const pilot = previewAddress("pilot");
export default defineConfig({
    globalSetup: path.resolve(import.meta.dirname, "./verify-preview.mjs"),
    metadata: { previewFixture: "pilot" },
    testDir: import.meta.dirname,
    // Original pilot composition/capture specs remain historical evidence only.
    // The selected full dashboard is verified by the reference suite.
    testMatch: ["pilot.spec.ts", "reference.spec.ts", "reference-regression.spec.ts"],
    outputDir: path.join(repositoryRoot, "test-results/application-design-pilot"),
    workers: 1,
    timeout: 60_000,
    expect: { timeout: 10_000 },
    use: {
        baseURL: pilot.origin,
        locale: "en-IN",
        timezoneId: "Asia/Kolkata",
        screenshot: "only-on-failure",
        trace: "retain-on-failure",
    },
    projects: [
        {
            name: "desktop-1440",
            use: { viewport: { width: 1440, height: 1024 } },
        },
        {
            name: "tablet-834",
            use: { viewport: { width: 834, height: 1112 }, hasTouch: true },
        },
        {
            name: "mobile-390",
            use: { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true },
        },
        {
            name: "mobile-320",
            use: { viewport: { width: 320, height: 720 }, isMobile: true, hasTouch: true },
        },
    ],
    webServer: {
        command: "node tests/application-design-pilot/server.mjs",
        cwd: repositoryRoot,
        url: pilot.origin,
        reuseExistingServer: true,
        timeout: 120_000,
    },
});
