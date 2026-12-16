import { reviewEvidencePath } from "../browser/helpers/review-evidence";
import { sampleBranchReport } from "../visual-consistency/operations-branch-fixtures.mjs";
import { reportResponseSchema } from "../../ai/contracts/branchReport";
import fs from "node:fs";
import { expect, test } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";

const originalEvidence = "docs/redesign/application-rollout-evidence/reporting";
const captureDirectory = reviewEvidencePath(originalEvidence);
const evidence = captureDirectory === originalEvidence ? "test-results/reporting" : captureDirectory;
const aiReport = reportResponseSchema.parse(sampleBranchReport);
const reportApi = /\/api\/ai\/branch\/pilot(?:\?.*)?$/;
const reportPage = "/branch/pilot/ai/reports?mode=after&lang=en";

test("real branch reporting pages preserve filtered export and report presentation", async ({ page }, info) => {
    const errors: string[] = [];
    page.on("pageerror", error => errors.push(error.message));
    const csvRequests: URL[] = [];
    await page.route(/\/api\/branches\/pilot\/reports(?:\?.*)?$/, async route => {
        const url = new URL(route.request().url());
        if (url.searchParams.get("format") === "csv") {
            csvRequests.push(url);
            await route.fulfill({ status: 200, contentType: "text/csv", body: '"Student","Amount"\r\n"Aarav Mehta","1000"\r\n' });
            return;
        }
        await route.fulfill({ json: { columns: ["Student", "Amount", "Status"], rows: [["Aarav Mehta", 1000, "Due"]], count: 1, asOf: "2026-09-28T06:00:00.000Z" } });
    });
    await page.route(/\/api\/branches\/pilot(?:\?.*)?$/, route => route.fulfill({ json: { id: "pilot", name: "Shanti Study Library" } }));
    await page.route(/\/api\/analytics\/branch\/pilot\/snapshot(?:\?.*)?$/, async route => {
        const response = await route.fetch();
        await route.fulfill({ response, json: { ...await response.json(), financialAccess: true } });
    });
    await page.route(/\/api\/analytics\/branch\/pilot\/trends(?:\?.*)?$/, route => {
        const kind = new URL(route.request().url()).searchParams.get("type");
        const dates = ["2026-09-01", "2026-09-07", "2026-09-14", "2026-09-21", "2026-09-28"];
        const points = dates.flatMap((date, index) => kind === "seat"
            ? [{ date: `${date}T00:00:00.000Z`, value: 12 + index * 2, category: "Occupied" }]
            : [{ date: `${date}T00:00:00.000Z`, value: 1000 + index * 500, category: "Revenue" },
                { date: `${date}T00:00:00.000Z`, value: 700 + index * 300, category: "Collected" },
                { date: `${date}T00:00:00.000Z`, value: 300 + index * 200, category: "Pending" }]);
        return route.fulfill({ json: points });
    });
    await page.route(/\/api\/organizations\/org-pilot\/billing(?:\?.*)?$/, route => route.fulfill({ json: { experience: {
        organizationId: "org-pilot", accessMode: "FULL", effectivePlan: "STANDARD", selectedPostTrialPlan: "STANDARD", providerStatus: "active",
        customerState: "STANDARD_ACTIVE", customerMessage: "Standard workspace is active.", trialEndsAt: null, trialDaysRemaining: null,
        paidThrough: "2026-10-01T00:00:00.000Z", confirmedQuantity: 1, projectedQuantity: 1, currentUnitAmount: 499,
        currentMonthlyTotal: 499, projectedUnitAmount: 499, projectedMonthlyTotal: 499, authorizationStatus: "AUTHORIZED",
        planFeeDueToday: 0, nextChargeAt: "2026-10-01T00:00:00.000Z", paymentAction: "NONE",
        entitlements: ["STAFF_MANAGEMENT", "ADVANCED_ANALYTICS", "AI_ACCESS"], latestOperation: null, activeOperation: null,
        scheduledChanges: [], branch: null, viewer: { isOwner: true, canManageBilling: true }, hasActiveOperation: false,
    } } }));
    await page.route(/\/api\/analytics\/org\/org-pilot\/snapshot(?:\?.*)?$/, route => route.fulfill({ json: {
        asOf: "2026-09-28T06:00:00.000Z", organization: { totalBranches: 1 },
        seats: { totalSeats: 16, occupiedSeats: 2, utilizationRatio: 0.125, physicalSeats: 8, totalSlots: 16, usedSlots: 2 },
        students: { active: 3, inactive: 0, total: 3 },
        payments: { dueCount: 2, paidCount: 2, overdueCount: 2, dueAmount: 2400, paidAmount: 1900 },
        branches: [{ branchId: "pilot", branchName: "Shanti Study Library", snapshot: {
            seats: { overall: { totalSeats: 16, occupiedSeats: 2, utilizationRatio: 0.125 } },
            students: { status: { active: 3, inactive: 0, total: 3 }, seating: { seated: 2, notSeated: 1, activeStudents: 3 } },
            payments: { dueCount: 2, paidCount: 2, overdueCount: 2, dueAmount: 2400, paidAmount: 1900 },
        } }],
    } }));
    await page.route(reportApi, route => route.fulfill({ json: aiReport }));

    for (const [route, heading] of [["reports", "Exports & Reports"], ["analytics", "Analytics"], ["ai/reports", "AI Branch Report"]] as const) {
        await page.goto(`/branch/pilot/${route}?mode=after&lang=en`);
        await expect(page.getByRole("heading", { level: 1, name: heading })).toBeVisible();
        await expect(page.locator(".ui-panel--compact:visible").first()).toBeVisible();
        expect(await page.evaluate(() => document.documentElement.scrollWidth > innerWidth)).toBe(false);
        if (route === "ai/reports") {
            await expect(page.getByRole("heading", { name: "What to review", exact: true })).toBeVisible();
            await page.evaluate(() => document.fonts.ready);
            fs.mkdirSync(evidence, { recursive: true });
            await page.screenshot({ path: `${evidence}/ai-reports-${info.project.name}.png`, animations: "disabled", fullPage: true });
            const audit = await new AxeBuilder({ page }).include(".ai-report-screen").analyze();
            expect(audit.violations.filter(item => ["serious", "critical"].includes(item.impact!))).toEqual([]);
            if (info.project.name === "mobile-390") {
                await page.getByRole("heading", { name: "Shift capacity" }).scrollIntoViewIfNeeded();
                await page.screenshot({ path: `${evidence}/ai-reports-shifts-mobile-390.png`, animations: "disabled" });
            }
        } else if (info.project.name === "mobile-390") {
            fs.mkdirSync(evidence, { recursive: true });
            await page.evaluate(() => document.fonts.ready);
            await page.screenshot({ path: `${evidence}/${route.replace("/", "-")}-mobile-390.png`, animations: "disabled" });
            if (route === "analytics") {
                await expect(page.getByRole("heading", { name: "Revenue Trend" })).toBeVisible();
                await page.waitForTimeout(1500); // Let the chart's SVG entrance animation finish before capture.
                await page.getByRole("heading", { name: "Revenue Trend" }).locator("xpath=ancestor::section[1]")
                    .screenshot({ path: `${evidence}/analytics-chart-mobile-390.png`, animations: "disabled" });
            }
        }
    }
    await page.goto("/branch/pilot/reports?mode=after&lang=en");
    await expect(page.getByRole("rowheader", { name: "Aarav Mehta" })).toBeVisible();
    await page.getByRole("button", { name: "Download CSV" }).click();
    await expect.poll(() => csvRequests.length).toBe(1);
    expect(csvRequests[0].searchParams.get("kind")).toBe("fees");
    expect(csvRequests[0].searchParams.get("format")).toBe("csv");
    for (const [lang, htmlLang] of [["hi", "hi-IN"], ["hinglish", "hi-Latn-IN"]] as const) {
        await page.goto(`/branch/pilot/reports?mode=after&lang=${lang}`);
        await expect(page.locator("html")).toHaveAttribute("lang", htmlLang);
        await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
    }
    if (info.project.name === "mobile-390") {
        await page.setViewportSize({ width: 320, height: 800 });
        await page.goto("/branch/pilot/reports?mode=after&lang=en");
        await expect(page.locator(".ui-record-surface")).toBeVisible();
        expect(await page.evaluate(() => document.documentElement.scrollWidth > innerWidth)).toBe(false);
    }
    await page.goto("/org/org-pilot/analytics?mode=after&lang=en");
    await expect(page.getByRole("heading", { name: "Cross-branch health", level: 1 })).toBeVisible();
    await expect(page.locator(".ui-record-surface")).toBeVisible();
    if (info.project.name === "mobile-390") {
        await page.setViewportSize({ width: 390, height: 844 });
        await page.evaluate(() => document.fonts.ready);
        await page.screenshot({ path: `${evidence}/org-analytics-mobile-390.png`, animations: "disabled" });
        await page.locator(".ui-record-card:visible").first().screenshot({ path: `${evidence}/org-analytics-card-mobile-390.png`, animations: "disabled" });
    }
    expect(await page.evaluate(() => document.documentElement.scrollWidth > innerWidth)).toBe(false);
    const { violations } = await new AxeBuilder({ page }).analyze();
    expect(violations.filter(item => ["serious", "critical"].includes(item.impact!))).toEqual([]);
    expect(errors).toEqual([]);
});

test("AI report links evidence to review queues and replaces its figures on refresh", async ({ page }) => {
    let response = aiReport;
    await page.route(reportApi, route => route.fulfill({ json: response }));
    await page.goto(reportPage);
    for (const name of ["What to review", "Collections", "Shift capacity"]) {
        await expect(page.getByRole("heading", { name, exact: true })).toBeVisible();
    }
    const main = page.locator("main");
    const amounts = main.locator(".ai-report-screen .report-metrics strong");
    const positions = await amounts.evaluateAll(elements => elements.map(el => el.getBoundingClientRect().bottom));
    expect(positions).toHaveLength(4);
    expect(positions[0]).toBeCloseTo(positions[1], 0);
    await expect(main.locator('a[href="/branch/pilot/overdue"]')).toBeInViewport({ ratio: 0.95 });
    for (const control of await main.locator(".ai-report-screen .ui-record-actions button").all()) {
        expect((await control.boundingBox())?.height).toBeGreaterThanOrEqual(44);
    }
    await expect(main.locator('a[href="/branch/pilot/follow-ups?filter=DUE"]')).toBeVisible();
    for (const text of ["Morning", "Evening", "4,200", "8,600", "6,400", sampleBranchReport.report.commentary.observation]) {
        await expect(main.getByText(text).filter({ visible: true }).first()).toBeVisible();
    }
    await page.setViewportSize({ width: 320, height: 800 });
    await page.evaluate(() => document.fonts.ready);
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(320);
    response = {
        ...aiReport,
        snapshot: { ...aiReport.snapshot, fees: { ...aiReport.snapshot.fees, outstanding: 6600, overdue: 3200 } },
        report: { ...aiReport.report, commentary: null },
    };
    await page.getByRole("button", { name: "Refresh", exact: true }).click();
    await expect(main.getByText("3,200").filter({ visible: true }).first()).toBeVisible();
    await expect(main).not.toContainText(sampleBranchReport.report.commentary.observation);
    await expect(main.locator('a[href="/branch/pilot/overdue"]')).toBeVisible();
});

test("AI report download and print use document language without regenerating the English screen", async ({ page, browser }) => {
    let requests = 0;
    await page.route(reportApi, route => {
        requests++;
        return route.fulfill({ json: aiReport });
    });
    await page.goto(reportPage);
    const print = page.locator(".ai-report-print-root");
    await expect(print).toHaveAttribute("lang", "en-IN");
    const trigger = page.getByRole("button", { name: "Download or print" });
    await trigger.click();
    const dialog = page.getByRole("dialog");
    const picker = dialog.getByRole("combobox", { name: "Document language" });
    await picker.click();
    await page.getByRole("option", { name: "हिंदी" }).click();
    await expect(print).toHaveAttribute("lang", "hi-IN");
    await expect(page.locator(".ai-report-screen h1")).toHaveText("AI Branch Report");
    const download = page.waitForEvent("download");
    await dialog.getByRole("button", { name: "Download HTML" }).click();
    const file = await download;
    expect(file.suggestedFilename()).toMatch(/\.html$/);
    const html = fs.readFileSync(await file.path(), "utf8");
    expect(html).toContain('lang="hi-IN"');
    expect(html).toContain("AI ब्रांच रिपोर्ट");
    expect(html).toContain(sampleBranchReport.report.commentary.observation);
    expect(html).toContain("4,200");
    const offline = await browser.newPage({ offline: true, viewport: page.viewportSize() });
    await offline.setContent(html);
    await expect(offline.getByRole("heading", { level: 1 })).toHaveText("AI ब्रांच रिपोर्ट");
    await expect(offline.locator(".report-meter")).toHaveCount(4);
    await expect(offline.locator("script, a, button")).toHaveCount(0);
    expect(await offline.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(offline.viewportSize()!.width);
    await offline.close();
    await picker.click();
    await page.getByRole("option", { name: "Hinglish" }).click();
    await expect(print).toHaveAttribute("lang", "hi-Latn-IN");
    await page.evaluate(() => { window.print = () => document.body.setAttribute("data-test-print", "true"); });
    await dialog.getByRole("button", { name: "Print report" }).click();
    await expect(page.locator("body")).toHaveAttribute("data-test-print", "true");
    await page.emulateMedia({ media: "print" });
    await expect(dialog).toBeHidden();
    await expect(print).toBeVisible();
    await expect(print).toContainText("Morning");
    await expect(print).toContainText(sampleBranchReport.report.commentary.question);
    await expect(page.locator(".ai-report-screen")).toBeHidden();
    expect(requests).toBe(1);
});

test("document controls follow a late preference read without saving a new choice", async ({ page }) => {
    let writes = 0;
    let release!: () => void;
    const pending = new Promise<void>(resolve => { release = resolve; });
    await page.route(reportApi, route => route.fulfill({ json: aiReport }));
    await page.route("**/api/users/me", async route => {
        if (route.request().method() === "PATCH") writes++;
        await pending;
        await route.fulfill({ json: { interfaceLanguage: "en", documentLanguage: "hi" } });
    });
    const picker = page.getByRole("combobox", { name: "Document language" });
    try {
        await page.goto(reportPage);
        await page.getByRole("button", { name: "Download or print" }).click();
        await expect(picker).toHaveText("English");
    } finally {
        release();
    }
    await expect(picker).toHaveText("हिंदी");
    await expect(page.locator(".ai-report-print-root")).toHaveAttribute("lang", "hi-IN");
    await expect(page.getByRole("button", { name: "Download HTML" })).toBeEnabled();
    expect(writes).toBe(0);
});

test("document controls cancel with Escape and keep a failed language selection for one retry", async ({ page }) => {
    let reads = 0;
    const writes: unknown[] = [];
    await page.route(reportApi, route => {
        reads++;
        return route.fulfill({ json: aiReport });
    });
    let release!: () => void;
    const pending = new Promise<void>(resolve => { release = resolve; });
    await page.route("**/api/users/me", async route => {
        if (route.request().method() !== "PATCH") return route.continue();
        writes.push(route.request().postDataJSON());
        if (writes.length === 1) return route.fulfill({ status: 503, json: {} });
        await pending;
        await route.fulfill({ json: {} });
    });
    await page.goto(reportPage);
    const trigger = page.getByRole("button", { name: "Download or print" });
    await trigger.press("Enter");
    const picker = page.getByRole("combobox", { name: "Document language" });
    await picker.press("Enter");
    await expect(page.getByRole("listbox")).toBeVisible();
    await page.keyboard.press("Escape");
    await expect(picker).toBeFocused();
    await page.keyboard.press("Escape");
    await expect(trigger).toBeFocused();
    expect(writes).toEqual([]);
    await trigger.click();
    await picker.click();
    await page.getByRole("option", { name: "हिंदी" }).click();
    await expect(page.getByRole("alert")).toHaveText("Unable to save language. Try again.");
    await expect(picker).toBeFocused();
    await expect(picker).toHaveText("हिंदी");
    const download = page.getByRole("button", { name: "Download HTML" });
    await expect(download).toBeDisabled();
    await expect(page.locator(".ai-report-print-root")).toHaveAttribute("lang", "en-IN");
    await page.getByRole("button", { name: "Try again" }).click();
    try {
        await expect(page.getByRole("button", { name: "Print report" })).toBeDisabled();
        await expect(picker).toBeDisabled();
        await expect(download).toBeDisabled();
    } finally {
        release();
    }
    await expect(download).toBeEnabled();
    await expect(picker).toBeFocused();
    await expect(page.locator(".ai-report-print-root")).toHaveAttribute("lang", "hi-IN");
    expect(writes).toEqual([{ documentLanguage: "hi" }, { documentLanguage: "hi" }]);
    expect(reads).toBe(1);
});

test("a failed refresh keeps the saved report, then retries once with current amounts", async ({ page }) => {
    let reads = 0;
    await page.route(reportApi, route => {
        reads++;
        if (reads === 2) return route.fulfill({ status: 503, json: {} });
        return route.fulfill({ json: reads === 1 ? aiReport : {
            ...aiReport, snapshot: { ...aiReport.snapshot, fees: { ...aiReport.snapshot.fees, overdue: 3200 } },
        } });
    });
    await page.goto(reportPage);
    const lead = page.locator('.ai-report-screen a[href="/branch/pilot/overdue"]');
    await page.getByRole("button", { name: "Refresh", exact: true }).click();
    await expect(page.getByRole("alert")).toContainText("Showing the last saved report.");
    await expect(lead).toContainText("4,200");
    await page.getByRole("button", { name: "Try again" }).click();
    await expect(lead).toContainText("3,200");
    await expect(page.getByRole("alert")).toHaveCount(0);
    expect(reads).toBe(3);
});

test("AI report drops saved figures and disables export if the branch turns AI off", async ({ page }) => {
    let enabled = true;
    await page.route(reportApi, route => route.fulfill(enabled ? { json: aiReport }
        : { status: 403, json: { error: "Report unavailable", code: "AI_DISABLED" } }));
    await page.goto(reportPage);
    await expect(page.getByRole("heading", { name: "What to review" })).toBeVisible();
    enabled = false;
    await page.getByRole("button", { name: "Refresh", exact: true }).click();
    await expect(page.getByText("AI reports are unavailable while AI is off for this branch.")).toBeVisible();
    await expect(page.locator(".ai-report-print-root, .report-metrics")).toHaveCount(0);
    await expect(page.getByRole("button", { name: "Download or print" })).toHaveCount(0);
});

test("narrow translated AI reports keep all figures readable during cooldown", async ({ page }) => {
    await page.setViewportSize({ width: 320, height: 800 });
    await page.route(reportApi, route => route.fulfill({ json: {
        ...aiReport, hasPendingChanges: true, nextAllowedCallAt: new Date(Date.now() + 300_000).toISOString(),
    } }));
    for (const lang of ["hi", "hinglish"]) {
        await page.goto(reportPage.replace("lang=en", "lang=" + lang));
        await expect(page.locator(".ai-report-screen .report-metrics strong")).toHaveCount(4);
        await expect(page.locator(".ai-report-screen .ui-record-actions button").first()).toBeDisabled();
        await expect(page.locator(".ai-report-screen [role=status] strong")).toBeVisible();
        expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(320);
    }
});

test("AI report protects branch access and keeps large amounts readable on Standard", async ({ page }) => {
    let reads = 0;
    await page.route(reportApi, route => {
        reads++;
        return route.fulfill({ json: {
            ...aiReport,
            meta: { ...aiReport.meta, branchName: "Long branch name for the competitive examination reading room" },
            snapshot: {
                ...aiReport.snapshot,
                fees: { ...aiReport.snapshot.fees, outstanding: 123456789, overdue: 12345678 },
                seats: { ...aiReport.snapshot.seats, shifts: [
                    { name: "Morning and afternoon study session with extended hours", capacity: 12, used: 12 },
                    { name: "Evening", capacity: 12, used: 5 },
                ] },
            },
        } });
    });
    await page.goto(reportPage + "&role=restricted");
    await expect(page.getByRole("heading", { name: "No access" })).toBeVisible();
    await page.goto(reportPage + "&plan=BASIC");
    await expect(page.getByText("Shanti Study Library needs the Standard plan for this feature.", { exact: true })).toBeVisible();
    await expect(page.getByRole("link", { name: "Manage branch plan" })).toBeVisible();
    expect(reads).toBe(0);
    await page.goto(reportPage + "&plan=STANDARD");
    const metrics = page.locator(".ai-report-screen .report-metrics strong");
    await expect(metrics.first()).toHaveText("₹12,34,56,789");
    await page.evaluate(() => document.fonts.ready);
    expect(await metrics.evaluateAll(elements => elements.every(el => {
        const range = document.createRange();
        range.selectNodeContents(el);
        return range.getClientRects().length === 1 && el.scrollWidth <= el.clientWidth;
    }))).toBe(true);
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
    expect(reads).toBe(1);
});

test("AI report rejects legacy and malformed data, then recovers to a genuinely empty branch", async ({ page }) => {
    const empty = reportResponseSchema.parse({
        ...aiReport,
        snapshot: {
            students: { active: 0, inactive: 0, unseated: 0 },
            seats: { capacity: 0, used: 0, shifts: [] },
            fees: { outstanding: 0, overdue: 0, overdueFees: 0, overdueStudents: 0,
                activeOverdueStudents: 0, oldestDaysBeyondGrace: 0, upcoming: 0, upcomingFees: 0 },
            collections: { month: 0, recent: 0, previous: 0 }, followUpsDue: 0,
        },
        report: { health: "EMPTY", priorities: [], commentary: null },
    });
    let response: unknown = { version: "1.0", report: { executiveSummary: "Obsolete summary" } };
    await page.route(reportApi, route => route.fulfill({ json: response }));
    await page.goto(reportPage);
    const unavailable = page.getByText("Report unavailable", { exact: true });
    await expect(unavailable).toBeVisible();
    await expect(page.locator("body")).not.toContainText("Obsolete summary");
    response = { ...aiReport, snapshot: { ...aiReport.snapshot, fees: null } };
    await page.reload();
    await expect(unavailable).toBeVisible();
    await expect(page.getByRole("button", { name: "Download or print" })).toHaveCount(0);
    response = empty;
    await page.getByRole("button", { name: "Try again" }).click();
    await expect(page.getByRole("heading", { name: "No activity yet" })).toBeVisible();
    await expect(page.locator('main a[href="/branch/pilot/overdue"]')).toHaveCount(0);
});
