import { expect, test, type Page } from "@playwright/test";

test.beforeEach(async ({ context }) => {
    await context.route("**/*", route =>
        new URL(route.request().url()).hostname === "127.0.0.1" ? route.continue() : route.abort()
    );
});

async function openDesk(page: Page) {
    const calls: Record<string, string>[] = [];
    await page.exposeFunction("saveDeskRecord", (data: Record<string, string>) => {
        calls.push(data);
        return calls.length === 1 ? { ok: false, message: "Try again." } : { ok: true, message: "Saved." };
    });
    await page.route("**/main.tsx*", route => route.fulfill({
        contentType: "text/javascript", body: 'import "/desk-controls.tsx";',
    }));
    await page.goto("/branch/pilot/desk/expenses");
    return calls;
}

test("expense dates and choices protect edits, allow reversion and retain the original retry payload", async ({ page }, info) => {
    const calls = await openDesk(page);
    const add = page.getByRole("button", { name: "Add expense" });
    await add.click();
    const dialog = page.getByRole("dialog");
    const select = dialog.getByRole("combobox", { name: "Expense category" });
    const date = dialog.getByLabel("Paid on", { exact: true });
    const cancel = dialog.getByRole("button", { name: "Cancel" });
    await expect(select).toHaveText("Rent");
    await select.click();
    await page.getByRole("option", { name: "Repairs" }).click();
    await cancel.click();
    const confirm = page.getByRole("alertdialog");
    await confirm.getByRole("button", { name: "Cancel" }).click();
    await expect(select).toHaveText("Repairs");
    await select.click();
    await page.getByRole("option", { name: "Rent" }).click();
    await cancel.click();
    await expect(add).toBeFocused();
    await add.click();
    await date.press("Alt+ArrowDown");
    const focusedDay = page.locator(".ui-calendar-grid button:focus");
    await expect(focusedDay).toHaveText("10");
    await page.keyboard.press("ArrowRight");
    await expect(focusedDay).toHaveText("11");
    await page.keyboard.press("Enter");
    await expect(date).toHaveValue("2026-12-11");
    await cancel.click();
    await confirm.getByRole("button", { name: "Cancel" }).click();
    await expect(date).toHaveValue("2026-12-11");
    expect(calls).toHaveLength(0);
    const save = dialog.getByRole("button", { name: "Record paid expense" });
    await save.click();
    await expect(dialog.getByRole("alert")).toBeVisible();
    await page.screenshot({ path: info.outputPath("expense-retry.png"), animations: "disabled" });
    await save.click();
    await expect(add).toBeFocused();
    expect(calls).toEqual(Array(2).fill({ id: "sample-expense", category: "rent", paidOn: "2026-12-11" }));
});

test("an edited callback date survives changing the next step and does not replace the original date on closure", async ({ page }) => {
    const calls = await openDesk(page);
    await page.getByRole("button", { name: "Record callback" }).click();
    const dialog = page.getByRole("dialog");
    const step = dialog.getByRole("combobox", { name: "Next step" });
    const date = dialog.getByLabel("Callback date", { exact: true });
    await date.fill("2026-12-16");
    await step.click();
    await page.getByRole("option", { name: "Close enquiry" }).click();
    await expect(date).toBeHidden();
    await step.click();
    await page.getByRole("option", { name: "Schedule another call" }).click();
    await dialog.getByRole("button", { name: "Cancel" }).click();
    await page.getByRole("alertdialog").getByRole("button", { name: "Cancel" }).click();
    await expect(date).toHaveValue("2026-12-16");
    await dialog.getByRole("textbox", { name: "Call outcome" }).fill("No further calls");
    await step.click();
    await page.getByRole("option", { name: "Close enquiry" }).click();
    await dialog.getByRole("button", { name: "Save callback" }).click();
    await expect.poll(() => calls).toEqual([{ outcome: "No further calls", action: "close", nextContact: "2026-12-10" }]);
});

test("a missing shift blocks the form and search submits only the chosen option", async ({ page }) => {
    const calls = await openDesk(page);
    await page.getByRole("button", { name: "Join waiting list" }).click();
    const save = page.getByRole("button", { name: "Save" });
    await save.click();
    const field = page.getByRole("combobox", { name: "Preferred shift" });
    await expect(field).toBeFocused();
    await expect(field).toHaveAttribute("aria-invalid", "true");
    expect(calls).toHaveLength(0);
    await field.click();
    await page.locator(".ui-choice-search input").fill("period 12");
    await page.getByRole("option", { name: "Study period 12" }).click();
    await save.click();
    await expect.poll(() => calls).toEqual([{ shiftId: "11" }]);
});

test("locker handover reviews the charge, keeps the date on Back and retries the original command", async ({ page }, info) => {
    const requests: unknown[] = [];
    const student = { id: "sample-student", name: "Sample student", status: "ACTIVE", seatAllocations: [] };
    const locker = { id: "locker-a", label: "A-17", rentals: [] };
    await page.route("**/api/branches/pilot/lockers**", route => {
        if (route.request().method() === "POST") {
            requests.push(route.request().postDataJSON());
            return requests.length === 1 ? route.fulfill({ status: 503, json: { error: "Try again." } })
                : route.fulfill({ json: { ok: true } });
        }
        return route.fulfill({ json: { items: [locker], total: 1, available: 1, next: null, student } });
    });
    await page.goto("/branch/pilot/lockers?studentId=sample-student&mode=after&lang=en");
    await page.getByTestId("synthetic-pilot-label").evaluate(el => el.remove());
    await page.getByRole("button", { name: "Issue locker" }).click();
    const dialog = page.getByRole("dialog");
    await dialog.getByRole("checkbox").check();
    await dialog.getByRole("spinbutton").fill("450");
    const date = dialog.getByLabel("Charge through date", { exact: true });
    await date.fill("2027-01-15");
    const review = dialog.getByRole("button", { name: "Review key handover" });
    await review.click();
    await expect(dialog.locator("time")).toHaveAttribute("datetime", "2027-01-15");
    await dialog.getByRole("button", { name: "Back" }).click();
    await expect(date).toHaveValue("2027-01-15");
    expect(requests).toHaveLength(0);
    await review.click();
    expect(await dialog.evaluate(el => el.scrollWidth <= el.clientWidth)).toBe(true);
    await page.screenshot({ path: info.outputPath("locker-review.png"), animations: "disabled" });
    const confirm = dialog.getByRole("button", { name: "Confirm key handover" });
    await confirm.click();
    await expect(dialog.getByRole("alert")).toBeVisible();
    await confirm.click();
    await expect(dialog).toHaveCount(0);
    expect(requests).toHaveLength(2);
    expect(requests[0]).toMatchObject({ action: "issue", lockerId: locker.id, studentId: student.id,
        charge: { through: "2027-01-15", amount: 450 } });
    expect(requests[1]).toEqual(requests[0]);
});
