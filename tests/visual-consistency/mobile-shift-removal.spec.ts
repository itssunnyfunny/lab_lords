import { expect, test, type Locator, type Page } from "@playwright/test";

const path = "/api/branches/pilot/shifts/shift-morning";
const allocation = (index: number) => ({
    allocationId: "allocation-" + index, studentId: "student-" + index,
    studentName: ["Aarav Mehta", "Nisha Verma"][index] ?? "Student " + index, seatLabel: "A" + (index + 1),
    eligibleTargetShiftIds: ["shift-evening", "shift-afternoon"],
});
const impact = {
    isLastActiveShift: false, studentsInShift: 2, allocations: [allocation(0), allocation(1)],
    totalEmptyElsewhere: 7, shiftsWithEnoughCapacity: ["shift-evening"], willOverflowBy: 0,
    otherShifts: [
        { shiftId: "shift-evening", name: "Evening", totalSeats: 8, activeAllocations: 2, emptySeats: 6 },
        { shiftId: "shift-afternoon", name: "Afternoon", totalSeats: 8, activeAllocations: 7, emptySeats: 1 },
    ],
};

async function open(page: Page, bundle = false) {
    await page.goto("/branch/pilot/shifts?mode=after&lang=en");
    await page.getByTestId("synthetic-pilot-label").evaluate(label => label.remove());
    await page.evaluate(() => document.fonts.ready);
    const id = bundle ? "multi-full-day" : "shift-morning";
    await page.locator(`#shift-card-${id}:visible, #shift-row-${id}:visible`).locator('[aria-haspopup="menu"]').click();
    await page.getByRole("menuitem", { name: "Delete" }).click();
    const dialog = page.getByRole("alertdialog");
    await expect(dialog).toBeVisible();
    return dialog;
}

async function fits(dialog: Locator) {
    await expect(dialog.locator(".ui-dialog-footer")).toBeInViewport({ ratio: 1 });
    expect(await dialog.evaluate(el => el.scrollWidth <= el.clientWidth &&
        Array.from(el.querySelectorAll(".ui-dialog-body")).every(body => body.scrollWidth <= body.clientWidth))).toBe(true);
}

test.beforeEach(async ({ context }) => {
    await context.route("**/*", route => {
        const request = route.request();
        return new URL(request.url()).hostname === "127.0.0.1" && request.method() === "GET"
            ? route.continue() : route.abort();
    });
});

test("choosing how to remove a shift never submits a change and a bulk target is explicit", async ({ page }, info) => {
    const writes: unknown[] = [];
    await page.route(path + "/analyze", route => route.fulfill({ json: impact }));
    await page.route(path, route => {
        writes.push([route.request().method(), route.request().postDataJSON()]);
        return route.fulfill({ status: 409, json: { error: "Target shift is full." } });
    });
    const dialog = await open(page);
    const move = dialog.getByRole("button", { name: /Move All to One Shift/ });
    await expect(move).toBeVisible();
    await expect(dialog.locator(".ui-dialog-footer button")).toHaveCount(1);
    await fits(dialog);
    await page.screenshot({ path: info.outputPath("shift-choice.png"), animations: "disabled" });

    await dialog.getByRole("button", { name: /End All Allocations/ }).click();
    await expect(dialog.getByText("Aarav Mehta")).toBeVisible();
    await expect(dialog.getByRole("button", { name: "End All & Delete" })).toBeVisible();
    await fits(dialog);
    await page.screenshot({ path: info.outputPath("shift-end.png"), animations: "disabled" });
    await dialog.getByRole("button", { name: "Back", exact: true }).click();
    await move.click();
    const submit = dialog.getByRole("button", { name: "Move All & Delete" });
    await expect(submit).toBeDisabled();
    await dialog.getByRole("combobox", { name: "Select target shift" }).click();
    await expect(page.getByRole("listbox").getByRole("option")).toHaveCount(1);
    await page.getByRole("option", { name: /Evening/ }).click();
    await fits(dialog);
    await page.screenshot({ path: info.outputPath("shift-bulk.png"), animations: "disabled" });
    expect(writes).toEqual([]);
    await submit.click();
    await expect(dialog.getByRole("alert")).toBeInViewport();
    await expect(dialog.getByRole("combobox")).toContainText("Evening");
    expect(writes).toEqual([["DELETE", { resolution: { type: "REALLOCATE_BULK", targetShiftId: "shift-evening" } }]]);
});

test("individual moves explain capacity and keep choices after Back without losing the last action", async ({ page }, info) => {
    await page.route(path + "/analyze", route => route.fulfill({ json: { ...impact, shiftsWithEnoughCapacity: [],
        otherShifts: impact.otherShifts.map(shift => ({ ...shift, activeAllocations: 7, emptySeats: 1 })), totalEmptyElsewhere: 2,
    } }));
    const dialog = await open(page);
    const manual = dialog.getByRole("button", { name: /Assign Per Student/ });
    await expect(manual).toBeVisible();
    await expect(dialog.getByRole("button", { name: /Move All to One Shift/ })).toHaveCount(0);
    await manual.click();
    const targets = dialog.getByRole("combobox");
    const submit = dialog.getByRole("button", { name: "Assign & Delete" });
    await expect(submit).toBeDisabled();
    for (const input of await targets.all()) {
        await input.click();
        await page.getByRole("option", { name: /Afternoon/ }).click();
    }
    await expect(dialog.getByRole("status")).toContainText("overflow");
    await expect(dialog.getByRole("status")).toContainText("Shifts selected for 2 of 2");
    await expect(submit).toBeDisabled();
    await fits(dialog);
    await page.screenshot({ path: info.outputPath("shift-overflow.png"), animations: "disabled" });
    await targets.first().click();
    await page.getByRole("option", { name: /Evening/ }).click();
    await expect(submit).toBeEnabled();
    await dialog.getByRole("button", { name: "Back", exact: true }).click();
    await manual.click();
    await expect(targets.first()).toContainText("Evening");
    await expect(targets.last()).toContainText("Afternoon");
    await fits(dialog);
    await page.screenshot({ path: info.outputPath("shift-manual.png"), animations: "disabled" });
});

test("failed analysis only allows retry or exit and the last shift stays protected", async ({ page }, info) => {
    let attempts = 0;
    await page.route(path + "/analyze", route => ++attempts === 1
        ? route.fulfill({ status: 503, json: { error: "Service unavailable" } })
        : route.fulfill({ json: { ...impact, isLastActiveShift: true } }));
    const dialog = await open(page);
    await expect(dialog.getByRole("alert")).toContainText("Could not check this shift");
    await expect(dialog.getByRole("button", { name: /delete/i })).toHaveCount(0);
    await page.screenshot({ path: info.outputPath("shift-retry.png"), animations: "disabled" });
    await dialog.getByRole("button", { name: "Retry" }).click();
    await expect(dialog.getByRole("alert")).toContainText("only active shift");
    await expect(dialog.getByRole("button", { name: /delete/i })).toHaveCount(0);
    await fits(dialog);
    await page.screenshot({ path: info.outputPath("shift-blocked.png"), animations: "disabled" });
});

test("editing instead of deleting is reversible, even with a long assignment list and short viewport", async ({ page }, info) => {
    const allocations = Array.from({ length: 18 }, (_, i) => allocation(i));
    allocations[0].eligibleTargetShiftIds = [];
    await page.route(path + "/analyze", route => route.fulfill({ json: { ...impact, allocations,
        studentsInShift: 18, shiftsWithEnoughCapacity: [], willOverflowBy: 11,
    } }));
    const dialog = await open(page);
    await dialog.getByRole("button", { name: /Assign Per Student/ }).click();
    await expect(dialog.getByText("No eligible shift for this student.")).toBeVisible();
    await expect(dialog.getByRole("button", { name: "Assign & Delete" })).toBeDisabled();
    await dialog.getByRole("combobox").last().scrollIntoViewIfNeeded();
    if (info.project.name.startsWith("mobile")) await fits(dialog);
    await dialog.getByRole("button", { name: "Back", exact: true }).click();
    await dialog.getByRole("button", { name: /Rename.*Retime Instead/ }).click();
    await expect(dialog.getByRole("button", { name: /delete/i })).toHaveCount(0);
    await page.screenshot({ path: info.outputPath("shift-rename.png"), animations: "disabled" });
    await page.setViewportSize({ width: 320, height: 405 });
    await dialog.locator("#rename-shift-name").fill("");
    await dialog.getByRole("button", { name: "Save Changes" }).click();
    await expect(dialog.locator("#rename-shift-name")).toBeFocused();
    await dialog.getByRole("button", { name: "Back", exact: true }).click();
    await dialog.getByRole("button", { name: "Cancel" }).click();
    await expect(dialog).toHaveCount(0);
});

test("an empty shift and a bundle have separate cancellable confirmations", async ({ page }, info) => {
    await page.route(path + "/analyze", route => route.fulfill({ json: { ...impact, studentsInShift: 0, allocations: [] } }));
    const empty = await open(page);
    await expect(empty.getByText(/no active students/)).toBeVisible();
    await fits(empty);
    await page.screenshot({ path: info.outputPath("shift-empty.png"), animations: "disabled" });
    await empty.getByRole("button", { name: "Cancel" }).click();
    const bundle = await open(page, true);
    await expect(bundle).toContainText("Student allocations remain");
    await fits(bundle);
    await page.screenshot({ path: info.outputPath("shift-bundle.png"), animations: "disabled" });
    await bundle.getByRole("button", { name: "Cancel" }).click();
    await expect(bundle).toHaveCount(0);
});
