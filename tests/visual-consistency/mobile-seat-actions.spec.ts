import { expect, test, type Locator, type Page } from "@playwright/test";

test.beforeEach(async ({ context }, info) => {
    test.skip(!info.project.name.startsWith("mobile"), "Phone layout only");
    await context.route("**/*", route =>
        new URL(route.request().url()).hostname === "127.0.0.1" ? route.continue() : route.abort()
    );
});

async function openSeats(page: Page) {
    await page.goto("/branch/pilot/seats?mode=after&lang=en");
    await page.getByTestId("synthetic-pilot-label").evaluate(node => node.remove());
    await page.evaluate(() => document.fonts.ready);
    return page.getByRole("button", { name: "View seat A1", exact: true });
}

async function checkDrawer(drawer: Locator) {
    await expect(drawer).toBeVisible();
    expect(await drawer.evaluate(el => el.scrollWidth <= el.clientWidth)).toBe(true);
    expect(await drawer.locator(".ui-dialog-body").evaluate(el => el.scrollWidth <= el.clientWidth)).toBe(true);
    expect(await drawer.locator("button:visible, summary:visible").evaluateAll(nodes => nodes.every(node => {
        const box = node.getBoundingClientRect();
        return box.width >= 44 && box.height >= 44 && box.right <= innerWidth && box.left >= 0;
    }))).toBe(true);
}

test("blocked seats explain who is using them and link to the exact allocation without a release shortcut", async ({ page }, info) => {
    const view = await openSeats(page);
    const scope = page.getByRole("combobox", { name: "Shift scope" });
    await scope.tap();
    await page.getByRole("option", { name: /Full day/i }).tap();
    await expect(scope).toBeFocused();
    await expect(view.getByText("Blocked", { exact: true })).toBeVisible();
    await view.tap();
    const drawer = page.getByRole("dialog", { name: "Seat A1", exact: true });
    await drawer.locator("summary").focus();
    await expect(drawer.locator("summary")).toBeFocused();
    await page.keyboard.press("Tab");
    await expect(drawer.getByRole("button", { name: "Close seat details" })).toBeFocused();
    await page.keyboard.press("Shift+Tab");
    await expect(drawer.locator("summary")).toBeFocused();
    await drawer.locator("summary").tap();
    await expect(drawer.locator(".ui-seat-assignment")).toContainText("Morning");
    await expect(drawer.getByRole("button", { name: /Release|Assign this seat/ })).toHaveCount(0);
    await checkDrawer(drawer);
    await page.screenshot({ path: info.outputPath("seat-conflict.png"), animations: "disabled" });
    await drawer.getByRole("button", { name: "View allocation" }).tap();
    await expect(page.locator(".ui-allocation-card[aria-current='true']")).toContainText("Aarav Mehta");
    expect(new URL(page.url()).searchParams.get("allocationId")).toBe("allocation-1");
});

test("release errors remain inside the confirmation and cancellation restores the seat action", async ({ page }, info) => {
    let attempts = 0;
    await page.route(url => url.hostname === "127.0.0.1" && url.pathname === "/api/seat-allocations/allocation-1", route => {
        expect(route.request().method()).toBe("PUT");
        attempts++;
        return route.fulfill({ status: 409, json: { error: "Failed to release seat." } });
    });
    const view = await openSeats(page);
    await view.tap();
    const drawer = page.getByRole("dialog", { name: "Seat A1", exact: true });
    const release = drawer.getByRole("button", { name: "Release", exact: true });
    await checkDrawer(drawer);
    await release.tap();
    const confirmation = page.getByRole("alertdialog");
    await expect(confirmation).toContainText("Aarav Mehta");
    await expect(confirmation).toContainText("Seat A1 · Morning");
    await confirmation.getByRole("button", { name: "Release seat", exact: true }).tap();
    await expect(confirmation.getByRole("alert")).toBeVisible();
    await page.screenshot({ path: info.outputPath("seat-release-error.png"), animations: "disabled" });
    await page.keyboard.press("Escape");
    await expect(release).toBeFocused();
    await release.tap();
    await expect(confirmation.getByRole("alert")).toHaveCount(0);
    await confirmation.getByRole("button", { name: "Cancel" }).tap();
    await expect(release).toBeFocused();
    expect(attempts).toBe(1);
});

test("bundle components expose one release with an explicit warning about every shift", async ({ page }, info) => {
    await page.route(url => url.hostname === "127.0.0.1" && url.pathname === "/api/branches/pilot/seats", async route => {
        const response = await route.fetch();
        const body = await response.json();
        const seat = body.items.find((row: { label: string }) => row.label === "A1");
        const first = seat.seatAllocations[0];
        first.multiShiftId = "multi-full-day";
        first.multiShift = { id: "multi-full-day", name: "Full day" };
        first.student.name = "Long demonstration student name for narrow screens";
        seat.seatAllocations.push({
            ...first, id: "allocation-bundle-evening", shiftId: "shift-evening",
            shift: { id: "shift-evening", name: "Evening", startTime: "14:00", endTime: "21:00" },
        });
        await route.fulfill({ json: body });
    });
    const view = await openSeats(page);
    await view.tap();
    const drawer = page.getByRole("dialog", { name: "Seat A1", exact: true });
    await expect(drawer.locator(".ui-seat-assignment")).toHaveCount(2);
    await checkDrawer(drawer);
    const release = drawer.getByRole("button", { name: "Release bundle" });
    await expect(release).toHaveCount(1);
    await release.tap();
    const confirmation = page.getByRole("alertdialog");
    await expect(confirmation).toContainText("Seat A1 · Full day");
    await expect(confirmation).toContainText("every shift in the bundle");
    await expect(confirmation.getByRole("button", { name: "Release complete bundle" })).toBeInViewport({ ratio: 1 });
    await page.screenshot({ path: info.outputPath("seat-release-bundle.png"), animations: "disabled" });
});
