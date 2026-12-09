import { previewAddress } from "../preview-server.mjs";
import path from "node:path";
import { defineConfig } from "@playwright/test";
const root = path.resolve(import.meta.dirname, "../../..");
const pilot = previewAddress("pilot");
export default defineConfig({
    globalSetup: path.resolve(import.meta.dirname, "../verify-preview.mjs"),
    metadata: { previewFixture: "pilot" },
 testDir: import.meta.dirname, testMatch: "journey.spec.ts", workers: 1, timeout: 45000,
 outputDir: path.join(root,"test-results/organization-preview"),
 reporter: [["list"],["json",{outputFile:path.join(root,"test-results/organization-preview/results.json")}]],
 use: {baseURL:pilot.origin,locale:"en-IN",timezoneId:"Asia/Kolkata",screenshot:"only-on-failure",trace:"retain-on-failure"},
 projects: [{name:"desktop",use:{viewport:{width:1440,height:1000}}},{name:"mobile",use:{viewport:{width:390,height:844}}}],
 webServer:{command:"node tests/application-design-pilot/server.mjs",cwd:root,url:pilot.origin,reuseExistingServer:true},
});
