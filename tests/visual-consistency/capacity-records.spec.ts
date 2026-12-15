import { expect, test, type Locator, type Page } from "@playwright/test";

test.beforeEach(async ({ context }) => {
    await context.route("**/*", route =>
        new URL(route.request().url()).hostname === "127.0.0.1" ? route.continue() : route.abort()
    );
});

async function open(page: Page, area: string, query = "") {
    await page.goto(`/branch/pilot/${area}?mode=after&lang=en${query}`);
    await page.getByTestId("synthetic-pilot-label").evaluate(node => node.remove());
    await page.evaluate(() => document.fonts.ready);
}

async function expectFit(records: Locator) {
    await expect(records.first()).toBeVisible();
    expect(await records.evaluateAll(nodes => nodes.every(node => {
        const box = node.getBoundingClientRect();
        return box.left >= 0 && box.right <= innerWidth && node.scrollWidth <= node.clientWidth + 1;
    }))).toBe(true);
}

test("allocated seats show identity, timing and a separate assignment action", async ({ page }, info) => {
    await open(page, "seats");
    const tile = page.getByRole("article", { name: "Seat A1", exact: true });
    await expect(tile.locator(".ui-seat-occupant")).toHaveText("Aarav Mehta");
    await expect(tile.locator(".ui-seat-timing")).toHaveText("Morning");
    await expectFit(page.locator(".capacity-seat"));
    const inspect = tile.getByRole("button", { name: "View seat A1" });
    const action = tile.getByRole("button", { name: "Add shift" });
    const upper = await inspect.boundingBox();
    const lower = await action.boundingBox();
    expect(lower!.height).toBeGreaterThanOrEqual(44);
    expect(lower!.y).toBeGreaterThanOrEqual(upper!.y + upper!.height);
    await page.screenshot({ path: info.outputPath("seat-records.png"), animations: "disabled" });
    await inspect.click();
    await expect(inspect).toHaveAttribute("aria-pressed", "true");
});

test("read-only staff can view the exact allocation without gaining release access", async ({ page }) => {
    await open(page, "seats", "&role=readonly");
    await page.getByRole("button", { name: "View seat A1", exact: true }).click();
    const details = page.getByRole(page.viewportSize()!.width < 1024 ? "dialog" : "complementary", { name: "Seat A1", exact: true });
    await expect(details.getByRole("button", { name: "Release", exact: true })).toBeDisabled();
    await expectFit(details.locator(".ui-seat-assignment"));
    await details.getByRole("button", { name: "View allocation", exact: true }).click();
    await expect(page.locator(".ui-allocation-card[aria-current=true]:visible, .capacity-allocation-table tr[aria-current=true]:visible")).toContainText("Aarav Mehta");
    expect(new URL(page.url()).searchParams.get("allocationId")).toBe("allocation-1");
});

test("changing allocation view preserves seat identity, actual shift times and separate end action", async ({ page }, info) => {
    await open(page, "allocations", "&allocationId=allocation-1");
    if (page.viewportSize()!.width >= 768) {
        const row = page.locator(".capacity-allocation-table tr[aria-current=true]");
        await expect(row.locator(".capacity-table-seat")).toHaveText("A1");
        await expect(row).toContainText("06:00 – 12:00");
        await expectFit(page.locator(".capacity-allocation-table"));
        await page.getByRole("button", { name: "Grid view" }).click();
    }
    const card = page.locator(".capacity-allocation[aria-current=true]");
    await expect(card.getByRole("heading")).toHaveText("Aarav Mehta");
    await expect(card.locator(".capacity-seat-label strong")).toHaveText("A1");
    await expect(card.locator(".capacity-shift-window")).toContainText("06:00 – 12:00");
    await expectFit(page.locator(".capacity-allocation:visible"));
    const change = card.getByRole("button", { name: "Change", exact: true });
    const end = card.getByRole("button", { name: "End", exact: true });
    const primary = await change.boundingBox();
    const danger = await end.boundingBox();
    expect(primary!.height).toBeGreaterThanOrEqual(44);
    expect(danger!.height).toBeGreaterThanOrEqual(44);
    expect(danger!.x).toBeGreaterThan(primary!.x + primary!.width);
    await page.screenshot({ path: info.outputPath("allocation-records.png"), animations: "disabled" });
    await end.click();
    await expect(page.getByRole("alertdialog")).toBeVisible();
});

test("the bundle caption counts displayed groups while status tabs retain the source totals", async ({ page }) => {
    await page.route(url => url.hostname === "127.0.0.1" && url.pathname === "/api/branches/pilot/seat-allocations", async route => {
        const ended = new URL(route.request().url()).searchParams.get("status") === "ENDED";
        const assignments = (period: string, endDate: string | null) => ["Morning", "Evening"].map(name => ({
            id: period + name, studentId: "student-a", student: { name: "Synthetic student", status: "ACTIVE" },
            seat: { id: "seat-a1", label: "A1" }, shiftId: name, shift: { name, isReserved: false },
            multiShiftId: "multi-full-day", multiShift: { id: "multi-full-day", name: "Full day" },
            startDate: period + "-01T00:00:00Z", endDate,
        }));
        const items = ended ? [
            ...assignments("2026-06", "2026-06-30T00:00:00Z"),
            ...assignments("2026-07", "2026-07-31T00:00:00Z"),
        ] : assignments("2026-08", null);
        await route.fulfill({ json: { items, total: items.length, nextCursor: null } });
    });
    await open(page, "allocations");
    const tabs = page.getByRole("group", { name: "Allocation status filter" });
    await expect(tabs.getByRole("button", { name: /Active/ })).toContainText("2");
    const ended = tabs.getByRole("button", { name: /Ended/ });
    await expect(ended).toContainText("4");
    const summary = page.getByText("Combined assignments shown").locator("strong");
    const records = page.locator(".capacity-allocation:visible, .capacity-allocation-table tbody tr:visible");
    await expect(records).toHaveCount(1);
    await expect(summary).toHaveText("1");
    await ended.click();
    await expect(records).toHaveCount(2);
    await expect(summary).toHaveText("2");
});

test("editing a primary shift immediately updates the matching bundle window", async ({ page }) => {
    await page.route("/api/branches/pilot/shifts/shift-morning", async route => {
        expect(route.request().method()).toBe("PATCH");
        const changes = route.request().postDataJSON();
        expect(changes).toMatchObject({ name: "Early morning", startTime: "06:30", endTime: "12:00" });
        await route.fulfill({ json: { id: "shift-morning", ...changes } });
    });
    await open(page, "shifts");
    const primary = page.locator("#shift-card-shift-morning:visible, #shift-row-shift-morning:visible");
    const bundle = page.locator("#shift-card-multi-full-day:visible, #shift-row-multi-full-day:visible");
    const windows = bundle.locator(".capacity-shift-window");
    await expect(windows.first()).toContainText("06:00 – 12:00");
    await primary.locator('[aria-haspopup="menu"]').click();
    await page.getByRole("menuitem", { name: "Edit", exact: true }).click();
    const editor = page.getByRole("dialog", { name: "Edit shift" });
    await editor.locator("#shift-name").fill("Early morning");
    await editor.getByLabel("Start time").fill("06:30");
    await editor.getByRole("button", { name: "Save changes" }).click();
    await expect(editor).toBeHidden();
    await expect(primary).toContainText("Early morning");
    await expect(windows.first()).toContainText("Early morning");
    await expect(windows.first()).toContainText("06:30 – 12:00");
    await expect(windows.last()).toContainText("14:00 – 21:00");
});

test("the visible linked shift retains focus and communicates each separate time range", async ({ page }, info) => {
    await open(page, "shifts", "&shiftId=multi-full-day");
    const table = page.viewportSize()!.width >= 1024;
    const target = page.locator(table ? "#shift-row-multi-full-day" : "#shift-card-multi-full-day");
    await expect(target).toBeFocused();
    const slots = target.locator(".capacity-shift-window");
    await expect(slots).toHaveCount(2);
    await expect(slots.first()).toContainText("06:00 – 12:00");
    await expect(slots.last()).toContainText("14:00 – 21:00");
    await expectFit(page.locator(table ? ".capacity-shifts-table" : ".capacity-shift"));
    await page.screenshot({ path: info.outputPath("shift-records.png"), animations: "disabled" });
    await target.locator("[aria-haspopup=menu]").click();
    await expect(page.getByRole("menuitem", { name: "Delete" })).toBeVisible();
});
