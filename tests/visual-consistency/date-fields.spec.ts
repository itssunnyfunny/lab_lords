import { expect, test, type Locator, type Page } from "@playwright/test";
import { WORKSPACE_NAVIGATION_REQUEST } from "../../lib/workspaceNavigationGuard";
import { installSettingsFixture } from "../application-design-pilot/settings-family-fixture";

test.beforeEach(async ({ context }) => {
    await context.route("**/*", route =>
        new URL(route.request().url()).hostname === "127.0.0.1" ? route.continue() : route.abort()
    );
});

async function open(page: Page, area: string) {
    await page.goto(`/branch/pilot/${area}?mode=after&lang=en`);
    await page.getByTestId("synthetic-pilot-label").evaluate(node => node.remove());
    await page.evaluate(() => document.fonts.ready);
}

// Ask the mounted workspace guard without actually leaving the open editor.
function canLeave(page: Page) {
    return page.evaluate(type => window.dispatchEvent(new CustomEvent(type, {
        cancelable: true, detail: { resume: () => {} },
    })), WORKSPACE_NAVIGATION_REQUEST);
}

function observeCommits(field: Locator) {
    return field.evaluateHandle(input => {
        const values: string[] = [];
        document.addEventListener("input", event => {
            if (event.target === input && input instanceof HTMLInputElement) values.push(input.value);
        });
        return values;
    });
}

test("direct entry, leap day, month navigation and cancelling preserve the report range", async ({ page }, info) => {
    await page.route("**/api/branches/pilot/reports?*", route => route.fulfill({ json: {
        columns: ["Student"], rows: [["Sample"]], count: 1, asOf: "2026-09-28T06:00:00.000Z",
    } }));
    await open(page, "reports");
    const from = page.getByLabel("From date", { exact: true });
    await from.fill("2026-01-31");
    const trigger = page.getByRole("button", { name: "Open calendar for From date" });
    await trigger.click();
    const calendar = page.locator(".ui-calendar-dialog");
    await expect(calendar.locator('[aria-pressed="true"]')).toBeFocused();
    await calendar.getByLabel("Calendar year").selectOption("2024");
    await calendar.getByLabel("Calendar month").selectOption("1");
    await expect(calendar.locator('.ui-calendar-grid button[tabindex="0"]')).toHaveText("29");
    expect(await calendar.evaluate(element => element.scrollWidth <= element.clientWidth)).toBe(true);
    await page.screenshot({ path: info.outputPath("calendar.png"), animations: "disabled" });
    await calendar.locator(".ui-calendar-grid button").filter({ hasText: /^29$/ }).click();
    await expect(from).toHaveValue("2024-02-29");
    await expect(trigger).toBeFocused();
    await from.press("Alt+ArrowDown");
    await page.keyboard.press("PageDown");
    await expect(calendar.locator(".ui-calendar-grid button:focus")).toHaveText("29");
    await expect(calendar.getByLabel("Calendar month")).toHaveValue("2");
    await page.keyboard.press("Escape");
    await expect(from).toHaveValue("2024-02-29");
    await expect(from).toBeFocused();
    expect(await canLeave(page)).toBe(true);
});

test("attendance blocks future dates according to the branch day", async ({ page }) => {
    const day = "2026-09-23";
    await page.route("**/api/branches/pilot/attendance?*", route => route.fulfill({ json: {
        items: [], total: 0, date: day, today: day, timezone: "Asia/Kolkata", shifts: [],
        counts: { attended: 0, absent: 0, notMarked: 0, open: 0 },
    } }));
    await open(page, "attendance");
    const field = page.getByLabel("Attendance date", { exact: true });
    await expect(field).toHaveValue(day);
    await field.press("Alt+ArrowDown");
    const calendar = page.locator(".ui-calendar-dialog");
    await expect(calendar.locator('[aria-current="date"]')).toHaveText("23");
    await expect(calendar.locator(".ui-calendar-grid button").filter({ hasText: /^24$/ })).toBeDisabled();
    await expect(calendar.getByRole("button", { name: "Next month" })).toBeDisabled();
    await page.keyboard.press("ArrowLeft");
    await expect(calendar.locator(".ui-calendar-grid button:focus")).toHaveText("22");
    await page.keyboard.press("Enter");
    await expect(field).toHaveValue("2026-09-22");
});

test("changing history filters inside the attendance drawer does not create a draft", async ({ page }) => {
    const day = "2026-09-23";
    const student = { id: "sample", name: "Sample member", status: "ACTIVE" };
    const writes: string[] = [];
    await page.route("**/api/branches/pilot/attendance**", route => {
        const request = route.request();
        if (request.method() !== "GET") {
            writes.push(request.method());
            return route.abort();
        }
        const { pathname, searchParams } = new URL(request.url());
        if (pathname.endsWith("/reception")) return route.fulfill({ json: { status: "none" } });
        if (searchParams.has("studentId")) return route.fulfill({ json: {
            student, today: day, from: searchParams.get("from") ?? "2026-09-01", to: searchParams.get("to") ?? day,
            timezone: "Asia/Kolkata", marks: [], visits: [], audits: [], qr: null,
        } });
        return route.fulfill({ json: {
            items: [{ ...student, attendance: "NOT_MARKED", mark: null, visits: [], openVisit: null, currentAllocations: [] }],
            total: 1, date: day, today: day, timezone: "Asia/Kolkata", shifts: [],
            counts: { attended: 0, absent: 0, notMarked: 1, open: 0 },
        } });
    });
    await open(page, "attendance");
    await page.getByRole("button", { name: "History & QR" }).click();
    const drawer = page.getByRole("dialog", { name: student.name });
    const from = drawer.getByLabel("From", { exact: true });
    await expect(from).toHaveValue("2026-09-01");
    await from.press("Alt+ArrowDown");
    await page.locator(".ui-calendar-grid button").filter({ hasText: /^10$/ }).click();
    await expect(from).toHaveValue("2026-09-10");
    const filtered = page.waitForRequest(request => {
        const params = new URL(request.url()).searchParams;
        return params.get("studentId") === student.id && params.get("from") === "2026-09-10" && params.get("to") === "2026-09-20";
    });
    await drawer.getByLabel("Through", { exact: true }).fill("2026-09-20");
    await filtered;
    await expect(drawer.getByText("No visits in this range.")).toBeVisible();
    expect(await canLeave(page)).toBe(true);
    expect(writes).toEqual([]);
});

test("collection history selects a month without inventing a day", async ({ page }, info) => {
    await open(page, "payments");
    const field = page.getByLabel("Collection month", { exact: true });
    await field.fill("2026-05");
    const commits = await observeCommits(field);
    await field.press("Alt+ArrowDown");
    const calendar = page.locator(".ui-calendar-dialog");
    await calendar.getByRole("button", { name: "Previous year" }).click();
    await page.screenshot({ path: info.outputPath("months.png"), animations: "disabled" });
    await calendar.getByRole("button", { name: "September 2025" }).click();
    await expect(field).toHaveValue("2025-09");
    await field.press("Alt+ArrowDown");
    await calendar.getByRole("button", { name: "Clear" }).click();
    await expect(field).toHaveValue("");
    await expect(page.locator(".ui-collection-history .ui-calendar-value")).toHaveText("All months");
    expect(await commits.jsonValue()).toEqual(["2025-09", ""]);
    expect(await canLeave(page)).toBe(true);
});

async function openFollowUp(page: Page) {
    await page.route("**/api/branches/pilot/dashboard/follow-ups**", route => route.fulfill({ json: {
        items: [{ id: "local", studentName: "Sample member", periodStart: "2026-09-01", outcome: "CONTACTED",
            nextFollowUpAt: "2026-09-10", note: "Return call" }],
        counts: { pending: 1, dueToday: 1, completed: 0 }, nextCursor: null,
    } }));
    await open(page, "follow-ups");
    await page.getByRole("button", { name: "Update follow-up" }).first().click();
}

test("only a changed calendar value protects the follow-up and emits one input per edit", async ({ page }) => {
    await page.clock.setFixedTime(new Date("2026-09-23T10:00:00+05:30"));
    await openFollowUp(page);
    const field = page.getByLabel("Next follow-up date", { exact: true });
    const commits = await observeCommits(field);
    const calendar = page.locator(".ui-calendar-dialog");
    const focused = calendar.locator(".ui-calendar-grid button:focus");
    await field.press("Alt+ArrowDown");
    await expect(focused).toHaveText("10");
    await page.keyboard.press("Enter");
    await expect(field).toBeFocused();
    expect(await commits.jsonValue()).toEqual([]);
    expect(await canLeave(page)).toBe(true);

    await field.press("Alt+ArrowDown");
    await expect(focused).toHaveText("10");
    await page.keyboard.press("ArrowRight");
    await expect(focused).toHaveText("11");
    await page.keyboard.press("Enter");
    await expect(field).toHaveValue("2026-09-11");
    expect(await canLeave(page)).toBe(false);
    await page.getByRole("alertdialog").getByRole("button", { name: "Cancel" }).click();
    await expect(field).toHaveValue("2026-09-11");

    for (const [action, value] of [["Clear", ""], ["Today", "2026-09-23"], ["Today", "2026-09-23"]]) {
        await field.press("Alt+ArrowDown");
        await calendar.getByRole("button", { name: action, exact: true }).click();
        await expect(field).toBeFocused();
        await expect(field).toHaveValue(value);
    }
    expect(await commits.jsonValue()).toEqual(["2026-09-11", "", "2026-09-23"]);
});

test("Escape closes just the nested calendar and returns to the unsaved follow-up", async ({ page }) => {
    await openFollowUp(page);
    const note = page.getByRole("dialog").locator("textarea");
    await note.fill("Draft note");
    const trigger = page.getByRole("button", { name: "Open calendar for Next follow-up date" });
    await trigger.click();
    const calendar = page.locator(".ui-calendar-dialog");
    await calendar.getByLabel("Calendar year").selectOption("2025");
    await calendar.getByLabel("Calendar month").selectOption("5");
    await page.keyboard.press("Escape");
    await expect(trigger).toBeFocused();
    await expect(note).toHaveValue("Draft note");
    await expect(page.getByLabel("Next follow-up date", { exact: true })).toHaveValue("2026-09-10");
    expect(await canLeave(page)).toBe(false);
    await expect(page.getByRole("alertdialog", { name: "Unsaved changes" })).toBeVisible();
});

test("ending a term early uses the recorded bounds even after editing the start", async ({ page }) => {
    await installSettingsFixture(page);
    await open(page, "dashboard-settings");
    await page.getByRole("button", { name: "Membership terms" }).click();
    await page.getByRole("button", { name: "Manage term" }).first().click();
    const dialog = page.getByRole("dialog");
    await dialog.getByLabel("Start date", { exact: true }).fill("2026-09-15");
    await dialog.getByRole("combobox", { name: "Change type" }).click();
    await page.getByRole("option", { name: "Record a genuine early end" }).click();
    const end = dialog.getByLabel("End date", { exact: true });
    await expect(end).toHaveAttribute("min", "2026-07-01");
    await expect(end).toHaveAttribute("max", "2026-09-29");
    await end.fill("2026-08-15");
    await dialog.getByRole("textbox", { name: "Reason for change" }).fill("Early departure");
    await expect(dialog.getByRole("button", { name: "Save change" })).toBeEnabled();
});
