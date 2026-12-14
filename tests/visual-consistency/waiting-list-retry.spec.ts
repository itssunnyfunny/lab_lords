import { expect, test } from "@playwright/test";

test("a conflicting waiting-list confirmation stays open for refresh without claiming success", async ({ context, page }, info) => {
    const calls: [number, string][] = [];
    await context.exposeFunction("confirmWaitingSeat", (version: number, seatId: string) => {
        calls.push([version, seatId]);
        return calls.length === 1
            ? { ok: true, message: "Saved." }
            : { ok: false, message: "The waiting list changed. Refresh before continuing." };
    });
    await context.route("**/main.tsx*", route => route.fulfill({
        contentType: "text/javascript", body: 'import "/waiting-list-retry.tsx";',
    }));
    await context.route("**/api/branches/pilot/shifts/morning/seat-map", route => route.fulfill({ json: {
        shiftId: "morning", shiftName: "Morning", totalSeats: 2, availableCount: 2, occupiedCount: 0,
        seats: ["A", "B"].map(label => ({ label, seatId: "seat-" + label, occupied: false, occupiedBy: null })),
    } }));

    const other = await context.newPage();
    for (const [tab, label] of [[page, "A"], [other, "B"]] as const) {
        await tab.goto("/branch/pilot/desk/waiting-list");
        await tab.getByRole("button", { name: "Confirm a seat" }).click();
        await tab.getByRole("dialog").getByRole("button", { name: label, exact: true }).click();
    }
    await page.getByRole("button", { name: "Assign seat" }).click();
    await expect(page.getByText("Seat assigned", { exact: true })).toBeVisible();
    await expect(page.getByRole("dialog")).toBeHidden();

    const dialog = other.getByRole("dialog");
    await dialog.getByRole("button", { name: "Assign seat" }).click();
    await expect(dialog.getByRole("alert")).toHaveText("The waiting list changed. Refresh before continuing.");
    await expect(dialog.getByRole("button", { name: "Assign seat" })).toHaveCount(0);
    await expect(other.getByText("Seat assigned", { exact: true })).toHaveCount(0);
    await other.screenshot({ path: info.outputPath("waiting-list-conflict.png"), animations: "disabled" });
    const refreshed = other.evaluate(() => new Promise<void>(resolve => {
        window.addEventListener("pilot:navigation", () => resolve(), { once: true });
    }));
    await dialog.getByRole("button", { name: "Refresh" }).click();
    await refreshed;
    await expect(dialog).toBeHidden();
    await expect(other.getByRole("button", { name: "Confirm a seat" })).toBeFocused();
    expect(calls).toEqual([[2, "seat-A"], [2, "seat-B"]]);
});
