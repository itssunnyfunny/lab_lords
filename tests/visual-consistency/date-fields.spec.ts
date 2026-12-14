import { expect, test, type Page } from "@playwright/test";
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

test("collection history selects a month without inventing a day", async ({ page }, info) => {
    await open(page, "payments");
    const field = page.getByLabel("Collection month", { exact: true });
    await field.fill("2026-05");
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
});

test("Escape closes just the nested calendar and returns to the unsaved follow-up", async ({ page }) => {
    await page.route("**/api/branches/pilot/dashboard/follow-ups**", route => route.fulfill({ json: {
        items: [{ id: "local", studentName: "Sample member", periodStart: "2026-09-01", outcome: "CONTACTED", note: "Return call" }],
        counts: { pending: 1, dueToday: 1, completed: 0 }, nextCursor: null,
    } }));
    await open(page, "follow-ups");
    await page.getByRole("button", { name: "Update follow-up" }).first().click();
    const note = page.getByRole("dialog").locator("textarea");
    await note.fill("Draft note");
    const trigger = page.getByRole("button", { name: "Open calendar for Next follow-up date" });
    await trigger.click();
    await expect(page.locator(".ui-calendar-dialog")).toBeVisible();
    await page.keyboard.press("Escape");
    await expect(trigger).toBeFocused();
    await expect(note).toHaveValue("Draft note");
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
