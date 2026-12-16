import { expect, test, type Locator, type Page } from "@playwright/test";
import { canLeaveBranch, openWorkspace, stayWithDraft } from "./workspace-drafts";

async function changeAllocation(page: Page) {
    // The active allocation is excluded by the real availability query, so its seat is reusable.
    const seats = ["A1", "A2", "B2"].map(label => ({
        seatId: "seat-" + label.toLowerCase(), label, occupied: false, occupiedBy: null,
    }));
    await page.route("**/api/branches/pilot/shifts/*/seat-map*", route => route.fulfill({
        json: { seats, totalSeats: seats.length, availableCount: seats.length, occupiedCount: 0 },
    }));
    const session = await openWorkspace(page, "allocations", "PRO");
    if (page.viewportSize()!.width >= 768) await page.getByRole("button", { name: "Grid view" }).click();
    await page.locator(".ui-allocation-card:visible").first().getByRole("button", { name: "Change" }).click();
    const dialog = page.getByRole("dialog", { name: "Change seat or shift" });
    await expect(dialog.getByRole("button", { name: "Seat A2", exact: true })).toBeEnabled();
    return { session, dialog };
}

async function toggleSeatTwice(dialog: Locator) {
    const seat = dialog.getByRole("button", { name: "Seat A2", exact: true });
    await seat.click();
    await expect(seat).toHaveAttribute("aria-pressed", "true");
    await seat.click();
    await expect(seat).toHaveAttribute("aria-pressed", "false");
}

test.describe("Seat drafts", () => {
    test("resetting optional seating on a new student preserves independent profile and fee edits", async ({ page }) => {
        const session = await openWorkspace(page, "students");
        await page.getByRole("button", { name: "Add student", exact: true }).click();
        const dialog = page.getByRole("dialog", { name: "Add new student" });
        const allocate = dialog.locator("#add-student-allocation");
        const admission = dialog.locator("#add-student-admission-fee");
        await expect(admission).toHaveValue("0");
        await allocate.check();
        const morning = dialog.locator(".ui-shift-choice").filter({ hasText: "Morning" }).first();
        await morning.click();
        await toggleSeatTwice(dialog);
        await stayWithDraft(page);
        await morning.click();
        await allocate.uncheck();
        expect(await canLeaveBranch(page)).toBe(true);

        const name = dialog.locator("#add-student-name");
        await name.fill("Sample student");
        await allocate.check();
        await allocate.uncheck();
        await stayWithDraft(page);
        await name.clear();
        await admission.fill("300");
        await stayWithDraft(page);
        await admission.fill("0");
        expect(await canLeaveBranch(page)).toBe(true);
        const monthly = dialog.locator("#add-student-monthly-fee");
        await monthly.fill("0");
        await stayWithDraft(page);
        await monthly.clear();
        expect(await canLeaveBranch(page)).toBe(true);
        expect(session.writes).toEqual([]);
    });

    test("deselecting the proposed seat allows leaving and switching plans", async ({ page }) => {
        const { session, dialog } = await changeAllocation(page);
        await toggleSeatTwice(dialog);
        expect(await canLeaveBranch(page)).toBe(true);
        await session.switchToBasic();
        await expect(page.locator("#bp-main")).toHaveAttribute("aria-busy", "false");
        expect(session.writes).toEqual([]);
    });

    test("returning to the current seat releases the move unless its fee is edited", async ({ page }) => {
        const { session, dialog } = await changeAllocation(page);
        await dialog.getByRole("button", { name: "Seat A2", exact: true }).click();
        await stayWithDraft(page);
        const current = dialog.getByRole("button", { name: /Seat .+, current/ });
        await current.click();
        await expect(current).toHaveAttribute("aria-pressed", "true");
        expect(await canLeaveBranch(page)).toBe(true);
        const fee = dialog.locator("#update-allocation-fee");
        await fee.fill("1234");
        await toggleSeatTwice(dialog);
        await stayWithDraft(page);
        await expect(fee).toHaveValue("1234");
        await fee.clear();
        expect(await canLeaveBranch(page)).toBe(true);
        const link = dialog.getByRole("checkbox");
        await link.check();
        await toggleSeatTwice(dialog);
        await stayWithDraft(page);
        await link.uncheck();
        expect(await canLeaveBranch(page)).toBe(true);
        expect(session.writes).toEqual([]);
    });

    test("deselecting a seat preserves shift edits until the original shifts are restored", async ({ page }) => {
        const { session, dialog } = await changeAllocation(page);
        const evening = dialog.locator(".ui-shift-choice").filter({ hasText: "Evening" }).first();
        await evening.click();
        await toggleSeatTwice(dialog);
        await stayWithDraft(page);
        await evening.click();
        expect(await canLeaveBranch(page)).toBe(true);
        expect(session.writes).toEqual([]);
    });

    test("reverting a new allocation retains a chosen student but leaves a preselected student clean", async ({ page }) => {
        const session = await openWorkspace(page, "allocations");
        await page.locator(".ui-allocations-page").getByRole("button", { name: "Allocate seat" }).click();
        const dialog = page.getByRole("dialog", { name: "Allocate seat" });
        const morning = dialog.locator(".ui-shift-choice").filter({ hasText: "Morning" }).first();
        await dialog.getByRole("button", { name: "Meera Singh" }).click();
        await morning.click();
        await toggleSeatTwice(dialog);
        await morning.click();
        await stayWithDraft(page);
        await dialog.getByRole("button", { name: "Change", exact: true }).click();
        expect(await canLeaveBranch(page)).toBe(true);

        const link = new URL(page.url());
        link.searchParams.set("studentId", "student-meera");
        await page.goto(link.href);
        await morning.click();
        await toggleSeatTwice(dialog);
        await stayWithDraft(page);
        await morning.click();
        expect(await canLeaveBranch(page)).toBe(true);
        expect(session.writes).toEqual([]);
    });
});
