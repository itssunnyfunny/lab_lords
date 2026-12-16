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

test.describe("Monthly fee choices", () => {
    for (const scenario of [
        { action: "allow editing a manual fee to zero", initial: "1234", final: "0" },
        { action: "allow clearing a manual fee", initial: "1234", final: "" },
        { action: "drop an ineligible single-shift link", initial: null, final: "" },
    ]) {
        test(`independent shifts ${scenario.action}`, async ({ page }) => {
            const { session, dialog } = await changeAllocation(page);
            const moves: unknown[] = [];
            const fees: unknown[] = [];
            await page.route("**/api/seat-allocations/*", route => {
                if (route.request().method() !== "PATCH") return route.fallback();
                moves.push(route.request().postDataJSON());
                return route.fulfill({ json: { current: true, replayed: false, allocations: [] } });
            });
            await page.route("**/api/branches/pilot/students", route => {
                if (route.request().method() !== "PATCH") return route.fallback();
                fees.push(route.request().postDataJSON());
                return route.fulfill({ json: { id: "student-aarav" } });
            });
            const fee = dialog.locator("#update-allocation-fee");
            if (scenario.initial !== null) await fee.fill(scenario.initial);
            if (scenario.final === "") {
                const link = dialog.getByRole("checkbox");
                await link.check();
                await expect(fee).toBeDisabled();
                await expect(fee).toHaveValue("");
                await expect(fee).toHaveAttribute("placeholder", "Linked to shift price");
                if (scenario.initial !== null) {
                    await link.uncheck();
                    await expect(fee).toHaveValue(scenario.initial);
                }
            }
            await dialog.locator(".ui-shift-choice").filter({ hasText: "Evening" }).first().click();
            await expect(fee).toBeVisible();
            await expect(fee).toBeEditable();
            await expect(fee).toHaveValue(scenario.initial ?? "");
            await expect(dialog.getByRole("checkbox")).toHaveCount(0);
            if (scenario.initial !== null) await fee.fill(scenario.final);
            await dialog.getByRole("button", { name: "Seat A2", exact: true }).click();
            await dialog.getByRole("button", { name: "Save changes" }).click();
            await expect(dialog).toHaveCount(0);
            expect(moves).toEqual([expect.objectContaining({ seatId: "seat-a2", shiftIds: ["shift-morning", "shift-evening"] })]);
            expect(moves[0]).not.toHaveProperty("multiShiftId");
            expect(fees).toEqual(scenario.final === "" ? [] : [{
                id: "student-aarav", monthlyFee: Number(scenario.final), feeLinkedShiftId: null, feeLinkedMultiShiftId: null,
            }]);
            expect(session.writes).toHaveLength(scenario.final === "" ? 1 : 2);
        });
    }

    for (const amount of ["", "1250"]) {
        test(`disabling optional seating restores the ${amount ? "manual fee" : "branch default"} before admission`, async ({ page }) => {
            const session = await openWorkspace(page, "students");
            const admissions: unknown[] = [];
            await page.route("**/api/branches/pilot/students", route => {
                if (route.request().method() !== "POST") return route.fallback();
                admissions.push(route.request().postDataJSON());
                return route.fulfill({ status: 201, json: { id: "student-new" } });
            });
            await page.getByRole("button", { name: "Add student", exact: true }).click();
            const dialog = page.getByRole("dialog", { name: "Add new student" });
            const fee = dialog.locator("#add-student-monthly-fee");
            const allocate = dialog.locator("#add-student-allocation");
            const link = dialog.getByRole("checkbox", { name: /Link monthly fee/ });
            await dialog.locator("#add-student-name").fill("Sample student");
            await dialog.locator("#add-student-phone").fill("9876543219");
            if (amount) await fee.fill(amount);
            await allocate.check();
            await dialog.locator(".ui-shift-choice").filter({ hasText: "Evening" }).first().click();
            await link.check();
            await expect(fee).toBeDisabled();
            await expect(fee).toHaveValue("");
            await expect(fee).toHaveAttribute("placeholder", "Linked to shift price");
            await allocate.uncheck();
            await expect(fee).toBeEditable();
            await expect(fee).toHaveValue(amount);
            if (!amount) await expect(fee).toHaveAttribute("placeholder", "Branch default");
            await allocate.check();
            await expect(link).not.toBeChecked();
            await allocate.uncheck();
            await dialog.locator('button[form="add-student-form"]').click();
            await expect(dialog).toHaveCount(0);
            expect(session.writes).toEqual(["POST /api/branches/pilot/students"]);
            expect(admissions[0]).toMatchObject({ feeLinkedShiftId: null, feeLinkedMultiShiftId: null });
            if (amount) expect(admissions[0]).toHaveProperty("monthlyFee", Number(amount));
            else expect(admissions[0]).not.toHaveProperty("monthlyFee");
        });
    }
});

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
