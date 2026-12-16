import { reviewEvidencePath } from "../browser/helpers/review-evidence";
import fs from "node:fs";
import path from "node:path";
import { expect, test, type Page } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";

const output = path.resolve(reviewEvidencePath("docs/redesign/reference-dashboard-evidence"));

// Unavailable sources keep a row explaining why data is missing, but do
// not add to the number of actionable items. Capacity is a separate advisory.
const dashboardStates = [
    { state: "empty", rows: 0, active: 0 },
    { state: "calm", rows: 0, active: 0 },
    { state: "unconfigured", rows: 2, active: 2 },
    { state: "sparse", rows: 4, active: 4 },
    { state: "locked", rows: 4, active: 4 },
    { state: "restricted", rows: 4, active: 1 },
    { state: "source-error", rows: 4, active: 3 },
];

async function expectSummary(page: Page, rows: number, active: number) {
    await expect(page.locator(".rd-metrics article")).toHaveCount(4);
    await expect(page.locator(".rd-attention-list article")).toHaveCount(rows);
    await expect(page.locator(".rd-attention-list a")).toHaveCount(active);
    await expect(page.locator(".rd-count")).toHaveText(String(active));
    await expect(page.locator(".rd-action-center .rd-empty")).toHaveCount(rows === 0 ? 1 : 0);
}

test("full composition, real interactions and loaded fonts", async ({ page }, info) => {
    const errors: string[] = [];
    page.on("pageerror", error => errors.push(error.message));
    await page.goto("/branch/pilot?mode=after&lang=en");
    await expectSummary(page, 4, 4);
    const summary = page.getByRole("region", { name: "Current branch summary" });
    await expect(summary.getByRole("heading")).toHaveText([
        "Collected this month", "Pending dues", "Active students", "Shift slot utilization",
    ]);
    await expect(summary.locator("strong")).toHaveText(["₹1,900", "₹1,715", "12", "21%"]);
    const actions = page.locator(".rd-primary-actions").getByRole("link");
    await expect(actions).toHaveText(["Add student", "Record payment"]);
    await expect(actions.first()).toHaveAttribute("href", "/branch/pilot/students?action=add");
    await expect(actions.last()).toHaveAttribute("href", "/branch/pilot/payments?action=collect");
    await expect(page.locator(".rd-attention-list h3")).toHaveText([
        "Overdue collections", "Follow-ups due today", "Attendance gaps today", "Renewals this week",
    ]);
    expect(await page.locator(".rd-attention-list a").evaluateAll(links => links.map(link => link.getAttribute("href")))).toEqual([
        "/branch/pilot/renewals?filter=OVERDUE", "/branch/pilot/follow-ups?filter=DUE",
        "/branch/pilot/dashboard-settings?section=expectations&filter=gaps", "/branch/pilot/dashboard-settings?section=terms",
    ]);
    await expect(page.locator(".rd-capacity-advisory a")).toHaveAttribute("href", "/branch/pilot/dashboard-settings?section=utilization");
    await expect(page.locator(".rd-followups tbody tr")).toHaveCount(4);
    await expect(page.locator(".rd-renewals tbody tr")).toHaveCount(3);
    const metricFont = await summary.locator("strong").first().evaluate(async element => {
        const { fontFamily, fontWeight, fontSize } = getComputedStyle(element);
        const faces = await document.fonts.load(`${fontWeight} ${fontSize} ${fontFamily}`, "1900");
        return faces.filter(face => face.status === "loaded").map(face => face.family);
    });
    expect(metricFont.some(family => /Inter/i.test(family))).toBe(true);
    await page.getByRole("tab", { name: "Seat map", exact: true }).click();
    await expect(page.locator(".rd-seat-map button")).toHaveCount(16);
    await page.locator(".rd-seat-map button").first().click();
    await expect(page.locator(".rd-cell-detail")).toContainText("A1");
    await page.getByRole("tab", { name: "Today", exact: true }).click();
    await expect(page.locator(".rd-today-matrix > div")).toHaveCount(3);
    await page.getByRole("tab", { name: "This week", exact: true }).click();
    await expect(page.locator(".rd-heatmap tbody button")).toHaveCount(21);
    await page.getByRole("tab", { name: "This week", exact: true }).focus();
    await page.keyboard.press("ArrowRight");
    await expect(page.getByRole("tab", { name: "Seat map", exact: true })).toBeFocused();
    await page.keyboard.press("Home");
    await expect(page.getByRole("tab", { name: "Today", exact: true })).toHaveAttribute("aria-selected", "true");
    await page.getByRole("tab", { name: "This week", exact: true }).click();
    await page.locator(".rd-period select").selectOption("2026-08");
    await expect(page.locator(".rd-chart")).toBeVisible();
    await expect(page.locator(".rd-chart text").filter({ hasText: "Aug" }).first()).toBeVisible();
    await page.locator(".rd-period select").selectOption("2026-09");
    const horizontal = await page.evaluate(() => document.documentElement.scrollWidth > innerWidth);
    expect(horizontal).toBe(false);
    fs.mkdirSync(path.join(output, info.project.name), { recursive: true });
    await page.screenshot({ path: path.join(output, info.project.name, "en-top.png") });
    await page.locator(".rd-worklists").scrollIntoViewIfNeeded();
    await page.screenshot({ path: path.join(output, info.project.name, "en-lower.png") });
    expect(errors).toEqual([]);
});

for (const language of ["en", "hi", "hinglish"]) {
    test(`responsive ${language} layout and source states`, async ({ page }, info) => {
        await page.goto(`/branch/pilot?mode=after&lang=${language}`);
        await expectSummary(page, 4, 4);
        await page.evaluate(async () => {
            await document.fonts.load('400 14px "Noto Sans Devanagari"', "हाजिरी");
            await document.fonts.ready;
        });
        const directory = path.join(output, info.project.name); fs.mkdirSync(directory, { recursive: true });
        await page.screenshot({ path: path.join(directory, `${language}-top.png`) });
        await page.locator(".rd-worklists").scrollIntoViewIfNeeded();
        await page.screenshot({ path: path.join(directory, `${language}-lower.png`) });
        expect(await page.evaluate(() => document.documentElement.scrollWidth > innerWidth)).toBe(false);
        for (const { state, rows, active } of dashboardStates) {
            await page.goto(`/branch/pilot?mode=after&lang=${language}&state=${state}`);
            await expectSummary(page, rows, active);
            await expect(page.locator(".rd-capacity-advisory")).toHaveCount(state === "calm" || state === "restricted" ? 0 : 1);
            if (state === "sparse") await expect(page.locator('.rd-heatmap button[data-fill="unknown"]')).toHaveCount(15);
            if (["locked", "restricted", "source-error"].includes(state)) {
                const chart = page.locator(".rd-collections");
                await expect(chart.getByRole("status")).toBeVisible();
                await expect(chart.locator(".rd-chart")).toHaveCount(0);
                await expect(chart.getByRole("button")).toHaveCount(state === "source-error" ? 1 : 0);
            }
            if (state === "restricted") {
                await expect(page.locator("#rd-value-overdue")).toHaveText("—");
                await expect(page.locator(".rd-metrics strong")).toHaveText(["—", "—", "12", "—"]);
                await expect(page.locator(".rd-attention-list [role=status]")).toHaveCount(3);
                await expect(page.locator(".rd-metrics")).not.toContainText("₹");
                await expect(page.locator(".rd-action-center")).not.toContainText("₹");
            }
            expect(await page.evaluate(() => document.documentElement.scrollWidth > innerWidth)).toBe(false);
            if (language === "en") await page.screenshot({ path: path.join(directory, `${state}.png`) });
        }
    });
}

test("native reference geometry and basic accessibility", async ({ page }, info) => {
    test.skip(info.project.name !== "desktop-native");
    await page.goto("/branch/pilot?mode=after&lang=en");
    await expectSummary(page, 4, 4);
    await page.evaluate(() => document.fonts.ready);
    const summary = (await page.locator(".rd-metrics").boundingBox())!;
    const action = (await page.locator(".rd-action-center").boundingBox())!;
    const chart = (await page.locator(".rd-collections").boundingBox())!;
    const seating = (await page.locator(".rd-seating").boundingBox())!;
    const lists = (await page.locator(".rd-worklists").boundingBox())!;
    // The current desktop grid puts a full-width queue above two charts
    // and a full-width pair of worklists below them.
    expect(action.y).toBeGreaterThanOrEqual(summary.y + summary.height);
    expect(chart.y).toBeGreaterThanOrEqual(action.y + action.height);
    expect(Math.abs(chart.y - seating.y)).toBeLessThanOrEqual(1);
    expect(chart.width / seating.width).toBeCloseTo(1.2, 1);
    expect(seating.x).toBeGreaterThan(chart.x + chart.width);
    const chartBottom = Math.max(chart.y + chart.height, seating.y + seating.height);
    expect(Math.abs(lists.y - chartBottom - 16)).toBeLessThanOrEqual(1);
    for (const row of [summary, action, lists]) {
        expect(Math.abs(row.x - chart.x)).toBeLessThanOrEqual(1);
        expect(Math.abs(row.x + row.width - seating.x - seating.width)).toBeLessThanOrEqual(1);
    }
    fs.mkdirSync(output, { recursive: true });
    const result = await new AxeBuilder({ page }).include(".reference-dashboard").withTags(["wcag2a", "wcag2aa"]).analyze();
    fs.writeFileSync(path.join(output, "accessibility.json"), JSON.stringify(result.violations.map(v => ({ id: v.id, impact: v.impact, description: v.description, nodes: v.nodes.map(n => n.target) })), null, 2));
    expect(result.violations).toEqual([]);
    await page.emulateMedia({ reducedMotion: "reduce" });
    expect(await page.locator(".rd-heading button svg").evaluate(e => getComputedStyle(e).animationName)).toBe("none");
});

test("stale old-branch responses never enter the new scope", async ({ page }) => {
    let release: (() => void) | undefined;
    let access: unknown;
    await page.route("**/api/branches/pilot/access", async route => { const response = await route.fetch(); access = await response.json(); await route.fulfill({ response }); });
    await page.route("**/api/branches/pilot/dashboard", async route => {
        if (route.request().method() !== "GET") return route.fulfill({json:{captured:true}});
        const response = await route.fetch();
        await new Promise<void>(resolve => { release = resolve; });
        await route.fulfill({ response }).catch(() => undefined);
    });
    await page.goto("/branch/pilot?mode=after&lang=en");
    await expect.poll(() => Boolean(release)).toBe(true);
    await page.route("**/api/branches/new-scope/access", route => route.fulfill({ json: { ...(access as Record<string, unknown>), branchId: "new-scope", branchName: "New scoped library" } }));
    await page.route("**/api/branches/new-scope/dashboard", async route => {
        if (route.request().method() !== "GET") return route.fulfill({json:{captured:true}});
        const response = await page.request.get("/api/branches/pilot/dashboard?month=2026-09");
        const data = await response.json(); data.branchId = "new-scope"; data.money.data.pendingDues = 900;
        await route.fulfill({json:data});
    });
    await page.evaluate(() => { history.pushState({}, "", "/branch/new-scope?mode=after&lang=en"); dispatchEvent(new PopStateEvent("popstate")); });
    await expect(page.locator(".rd-heading h1")).toHaveAccessibleName("New scoped library");
    release?.();
    await expect(page.locator(".rd-metrics article").nth(1)).toContainText("₹900");
});
