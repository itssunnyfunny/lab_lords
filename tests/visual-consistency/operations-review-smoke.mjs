import assert from "node:assert/strict";
import { readdirSync } from "node:fs";
import path from "node:path";
import { chromium } from "@playwright/test";
import { operationsPreviewAddresses, verifiedPreviewOrigin } from "../application-design-pilot/preview-server.mjs";
import { reviewPages } from "./operations-review-pages.mjs";

const paths = Object.values(reviewPages).flat().map(([, href]) => href);
const routeParts = readdirSync("app", { recursive: true })
    .map(file => file.replaceAll("\\", "/")).filter(file => /(^|\/)page\.tsx$/.test(file))
    .map(file => file.split("/").slice(0, -1));

function represented(parts, href) {
    const segments = new URL(href, "http://localhost").pathname.split("/").filter(Boolean);
    if (parts[0] === "[locale]") return ["hi", "hinglish"].includes(segments[0]);
    for (let i = 0; i < parts.length; i++) {
        if (parts[i].startsWith("[[...")) return true;
        if (!segments[i] || (!parts[i].startsWith("[") && parts[i] !== segments[i])) return false;
    }
    return segments.length === parts.length;
}
for (const parts of routeParts) assert(paths.some(href => represented(parts, href)), "Missing route example: /" + parts.join("/"));

const addresses = operationsPreviewAddresses();
const only = process.argv[3];
const versions = [
    ["working", addresses.working, process.cwd()],
    ["reference", addresses.reference, path.resolve(process.argv[2] || "../core-operations-main")],
];
const errors = [];
const browser = await chromium.launch({ channel: "chrome", args: ["--renderer-process-limit=2"] });
try {
    for (const [name, address, checkout] of versions) {
        if (only && name !== (only === "main" ? "reference" : only)) continue;
        const origin = await verifiedPreviewOrigin(name, address, checkout);
        const other = name === "working" ? addresses.reference : addresses.working;
        const context = await browser.newContext({ viewport: { width: 1280, height: 850 } });
        // The smoke run exercises only local UI. Block accidental external requests.
        await context.route(url => url.protocol.startsWith("http") && url.origin !== origin && url.origin !== other.origin,
            route => route.abort());
        const page = await context.newPage();
        page.setDefaultTimeout(12000);
        let current;
        let lastApiActivity = 0;
        const pendingApi = new Set();
        const counts = new Map();
        page.on("request", request => {
            const pathname = new URL(request.url()).pathname;
            if (pathname.startsWith("/api/")) {
                pendingApi.add(request);
                counts.set(pathname, (counts.get(pathname) ?? 0) + 1);
                lastApiActivity = Date.now();
            }
        });
        function finished(request) {
            if (pendingApi.delete(request)) lastApiActivity = Date.now();
        }
        page.on("requestfinished", finished);
        page.on("requestfailed", finished);
        page.on("pageerror", error => errors.push([name, current, error.name, error.message.slice(0, 170)]));
        page.on("response", response => {
            const url = new URL(response.url());
            // The dashboard intentionally ignores the body of its occupancy POST.
            // Chromium may retain that body after the server has acknowledged it.
            if (response.request().method() !== "GET") finished(response.request());
            if (url.origin === origin && response.status() >= 400) errors.push([name, current, response.status(), url.pathname]);
        });
        const selected = process.env.REVIEW_SMOKE_PATH ? [process.env.REVIEW_SMOKE_PATH] : paths;
        await page.goto(origin + "/__review", {waitUntil: "commit"});
        await page.getByRole("heading", { name: "Sample pages", exact: true }).waitFor({timeout: 60000});
        for (const href of selected) {
            current = href;
            const from = errors.length;
            counts.clear();
            try {
                const directoryLink = page.locator("#root a[href=" + JSON.stringify(href) + "]");
                if (await directoryLink.count()) {
                    await directoryLink.click();
                    await page.waitForURL(url => url.pathname !== "/__review");
                } else if (process.env.REVIEW_SMOKE_PATH) {
                    await page.goto(origin + href, {waitUntil: "commit"});
                } else throw Error("Missing sample link in directory: " + href);
                await page.locator("#root h1, #root h2, #root [data-preview-limitation]").first().waitFor({state:"attached"});
                if (href === "/branch/pilot" || href === "/app") {
                    await page.getByRole("heading", {name:"Collected this month", exact:true}).waitFor();
                }
                // Vite can keep optimizing assets after the UI has rendered.
                // Wait for application data, including requests started on mount.
                const deadline = Date.now() + 15000;
                lastApiActivity = Date.now();
                while (pendingApi.size || Date.now() - lastApiActivity < 350) {
                    if (Date.now() > deadline) {
                        const repeated = [...counts].sort((a,b) => b[1]-a[1]).slice(0,4);
                        const pending = [...pendingApi].map(request => [request.method(), new URL(request.url()).pathname]);
                        throw Error("Unsettled API: " + JSON.stringify({pending,repeated}));
                    }
                    await new Promise(resolve => setTimeout(resolve, 100));
                }
                assert.equal(await page.locator("[data-preview-error],[data-preview-not-found],vite-error-overlay").count(), 0, "Route failed to render");
                const content = await page.locator("#root").innerText();
                assert(!/failed to (load|fetch)|unable to load|could not be loaded|outside the design pilot|unhandled synthetic/i.test(content), "Visible data loading error");
                if (href === "/branch/pilot/analytics") {
                    await page.waitForFunction(() => Array.from(document.querySelectorAll(".ui-analytics-chart svg.recharts-surface")).some(svg => {
                        const { width, height } = svg.getBoundingClientRect();
                        return width > 0 && height > 0;
                    }), null, {timeout: 7000});
                }
                const link = page.locator("[data-review-switch]");
                const location = new URL(page.url());
                if (only) assert.equal(await link.count(), 0);
                else assert.equal(await link.getAttribute("href"), other.origin + location.pathname + location.search + location.hash);
            } catch (error) {
                errors.push([name, current, String(error.message).split("\n")[0].slice(0, 170)]);
            }
            console.log(name, href, errors.length === from ? "ok" : JSON.stringify(errors.slice(from, from+3)));
            if (!process.env.REVIEW_SMOKE_PATH) {
                await page.goBack({waitUntil:"commit", timeout:5000}).catch(() => null);
                if (new URL(page.url()).pathname !== "/__review") await page.goto(origin + "/__review", {waitUntil:"commit"});
                await page.getByRole("heading", {name:"Sample pages", exact:true}).waitFor();
            }
        }
        if (!process.env.REVIEW_SMOKE_PATH) {
            current = "directory and comparison links";
            await page.goto(origin + "/__review");
            await page.getByRole("link", { name: "Students", exact: true }).click();
            await page.waitForURL(origin + "/branch/pilot/students");
            if (!only) {
                await page.locator("[data-review-switch]").click();
                await page.waitForURL(other.origin + "/branch/pilot/students");
            }
            await page.goto(origin + "/branch/pilot/unknown-review-route");
            await page.locator("[data-preview-not-found]").waitFor();
        }
        await context.close();
    }
} finally { await browser.close(); }
if (errors.length) {
    console.error(errors.length + " preview errors");
    process.exitCode = 1;
} else console.log((process.env.REVIEW_SMOKE_PATH ? 1 : paths.length) + " sample URLs checked on " + (only || "each version") + "; " + routeParts.length + " application route patterns inventoried.");
