import { expect, test, type Page, type TestInfo } from "@playwright/test";
import { installTasksFixture } from "../application-design-pilot/tasks-family-fixture";

test.beforeEach(async ({ context }, info) => {
    test.skip(!info.project.name.startsWith("mobile"), "Phone layout only");
    await context.route("**/*", route =>
        new URL(route.request().url()).hostname === "127.0.0.1" ? route.continue() : route.abort()
    );
});

async function open(page: Page, info: TestInfo, area: string, lang = "en") {
    await page.goto(`/branch/pilot/${area}?mode=after&lang=${lang}`);
    await page.getByTestId("synthetic-pilot-label").evaluate(node => node.remove());
    await expect(page.locator(".ui-operations")).toBeVisible();
    await expect(page.locator('.ui-operations [aria-busy="true"]')).toHaveCount(0);
    await page.evaluate(() => document.fonts.ready);
    expect(await page.locator("main, .ui-operations, .ui-record-toolbar, .ui-record-card:visible").evaluateAll(
        nodes => nodes.every(node => node.scrollWidth <= node.clientWidth + 1)
    )).toBe(true);
    await page.screenshot({ path: info.outputPath(`${area.replace("/", "-")}-${lang}.png`), animations: "disabled" });
}

test("task status, task editor and follow-up editor remain reachable", async ({ page }, info) => {
    await installTasksFixture(page);
    await open(page, info, "tasks");
    await page.locator(".ui-record-toolbar").getByRole("combobox").tap();
    await page.getByRole("option", { name: "Completed", exact: true }).tap();
    const task = page.locator("[data-task-record-card]:visible").first();
    await expect(task).toContainText("Check entry desk supplies");
    await task.locator(".ui-record-card-details").tap();
    await expect(page.locator("#task-due")).toHaveCSS("font-size", "16px");
    await page.getByRole("button", { name: "Cancel", exact: true }).click();
    await expect(task.locator(".ui-record-card-details")).toBeFocused();

    await page.route("**/api/branches/pilot/dashboard/follow-ups**", route => route.fulfill({ json: {
        items: [{ id: "local", studentName: "Sample member", periodStart: "2026-09-01", outcome: "CONTACTED", note: "Return call" }],
        counts: { pending: 1, dueToday: 1, completed: 0 }, nextCursor: null,
    } }));
    await open(page, info, "follow-ups");
    await page.locator(".ui-record-card:visible").getByRole("button", { name: "Update follow-up" }).tap();
    await expect(page.getByRole("dialog").locator("textarea")).toHaveValue("Return call");
    await expect(page.getByRole("dialog").locator("textarea")).toHaveCSS("font-size", "16px");
});

test("upcoming fees remain estimates and reminder tools follow explicit selection", async ({ page }, info) => {
    await open(page, info, "renewals");
    const filter = page.getByRole("combobox", { name: "Fee filters" });
    await filter.tap();
    await page.getByRole("option", { name: /Next 7 days/ }).tap();
    const first = page.locator(".ui-renewal-card").first();
    await expect(first).toContainText("Expected fee");
    await expect(first.getByRole("button", { name: "Collect fee" })).toHaveCount(0);
    await expect(filter).toContainText("Next 7 days");
    await open(page, info, "overdue");
    const tools = page.locator(".ui-reminder-tools");
    await expect(tools).toBeHidden();
    const checkbox = page.locator(".ui-record-card:visible").first().getByRole("checkbox");
    await checkbox.check();
    await expect(tools).toBeVisible();
    await expect(tools.getByRole("button")).toBeEnabled();
    await checkbox.uncheck();
    await expect(tools).toBeHidden();
    await open(page, info, "renewals", "hi");
    await open(page, info, "overdue", "hinglish");
});

test("attendance keeps its selected date and confirmation separate from a manual mark", async ({ page }, info) => {
    const day = "2026-09-28";
    await page.route("**/api/branches/pilot/attendance?*", route => route.fulfill({ json: {
        items: [{ id: "sample", name: "Sample member", status: "ACTIVE", attendance: "NOT_MARKED", mark: null, visits: [], openVisit: null, currentAllocations: [] }],
        total: 1, date: day, today: day, timezone: "Asia/Kolkata", shifts: [], counts: { attended: 0, absent: 0, notMarked: 1, open: 0 },
    } }));
    await open(page, info, "attendance");
    await expect(page.getByLabel("Attendance date", { exact: true })).toHaveValue(day);
    await page.locator(".ui-attendance-filters summary").first().tap();
    await expect(page.locator(".ui-attendance-filters select").first()).toHaveCSS("font-size", "16px");
    await page.getByRole("button", { name: "Mark Present", exact: true }).tap();
    await expect(page.getByRole("dialog").getByRole("button", { name: "Confirm", exact: true })).toBeVisible();
});

test("a large report keeps its column and student headers visible while scrolling", async ({ page }, info) => {
    await page.route("**/api/branches/pilot/reports?*", route => route.fulfill({ json: {
        columns: ["Student", "Type", "Start", "End", "Due", "Amount", "Status"], count: 75,
        rows: Array.from({ length: 50 }, (_, i) => [`Student ${i}`, "Monthly", "2026-09-01", "2026-09-30", "2026-09-01", 1200, "Due"]),
    } }));
    await open(page, info, "reports");
    const region = page.locator(".ui-report-preview .ui-table--compact");
    const placement = await region.evaluate(node => {
        node.scrollTo({ left: 120, top: 120, behavior: "instant" });
        const bounds = node.getBoundingClientRect();
        const student = node.querySelector("tbody th")!.getBoundingClientRect();
        const heading = node.querySelector("thead th")!.getBoundingClientRect();
        return node.scrollLeft > 0 && node.scrollTop > 0 && student.left >= bounds.left - 1 && heading.top >= bounds.top - 1;
    });
    expect(placement).toBe(true);
    await expect(page.getByRole("button", { name: "Download CSV" })).toBeEnabled();
});

test("analytics supports changing the chart and AI findings stay expandable", async ({ page }, info) => {
    await page.clock.setFixedTime(new Date("2026-09-28T11:30:00+05:30"));
    await page.route(/\/api\/branches\/pilot(?:\?.*)?$/, route => route.fulfill({ json: { id: "pilot", name: "Sample" } }));
    await open(page, info, "analytics");
    const metric = page.locator(".ui-analytics-mobile-controls").getByRole("combobox", { name: "Chart metric" });
    await metric.tap();
    await page.getByRole("option", { name: "Utilization", exact: true }).tap();
    await expect(page.getByRole("heading", { name: "Utilization Trend" })).toBeVisible();
    const chartToggle = page.locator(".ui-analytics-chart summary");
    await chartToggle.tap();
    // Two of the sixteen available seat-shift places are in use.
    await expect(page.locator(".ui-analytics-chart details tbody td").last()).toHaveText("13%");
    await chartToggle.tap();
    await metric.tap();
    await page.getByRole("option", { name: "Students", exact: true }).tap();
    await expect(metric).toContainText("Students");
    await page.locator(".ui-analytics-chart summary").tap();
    const chartData = page.locator(".ui-analytics-chart details [role=region]");
    await expect(chartData).toBeVisible();
    expect(await chartData.evaluate(node => node.scrollWidth <= node.clientWidth)).toBe(true);
    const analysis = { observation: "Test observation", riskLevel: "LOW" };
    await page.route("**/api/ai/branch/pilot", route => route.fulfill({ json: { report: {
        executiveSummary: "Test summary", healthScore: "HEALTHY", priorityFocus: "Review dues",
        keyFindings: ["Sample finding"], suggestedActions: [], generatedAt: "2026-09-28T06:00:00Z",
        financialAnalysis: analysis, utilizationAnalysis: analysis, studentActivityAnalysis: analysis,
    } } }));
    await open(page, info, "ai/reports");
    const why = page.locator(".ai-report-screen summary").first();
    await why.tap();
    await expect(page.locator(".ai-report-screen details[open]").first()).toContainText("Sample finding");
});
