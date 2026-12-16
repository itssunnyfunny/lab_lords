import { expect, test, type Locator, type Page } from "@playwright/test";

test.beforeEach(async ({ context }, info) => {
    test.skip(!info.project.name.startsWith("mobile"), "Phone layout only");
    await context.route("**/*", route =>
        new URL(route.request().url()).hostname === "127.0.0.1" ? route.continue() : route.abort()
    );
});

async function open(page: Page, area: string) {
    await page.goto(`/branch/pilot/${area}?mode=after&lang=en`);
    await page.getByTestId("synthetic-pilot-label").evaluate(node => node.remove());
    await page.evaluate(() => document.fonts.ready);
}

async function checkForm(dialog: Locator) {
    await expect(dialog.locator(".ui-dialog-footer")).toBeInViewport({ ratio: 1 });
    expect(await dialog.evaluate(el => el.scrollWidth <= el.clientWidth)).toBe(true);
    const body = dialog.locator(".ui-dialog-body");
    expect(await body.evaluate(el => el.scrollWidth <= el.clientWidth)).toBe(true);
    const buttons = dialog.locator("button:visible");
    expect(await buttons.evaluateAll(nodes => nodes.every(node => {
        const box = node.getBoundingClientRect();
        return box.height >= 44 && box.width >= 44;
    }))).toBe(true);
}

test("the selected seat stays readable and changing students clears seat, shifts and fee choice", async ({ page }, info) => {
    await open(page, "allocations");
    await page.locator(".ui-allocations-page").getByRole("button", { name: "Allocate seat" }).tap();
    const dialog = page.getByRole("dialog", { name: "Allocate seat" });
    const confirm = dialog.getByRole("button", { name: "Confirm", exact: true });
    await expect(confirm).toBeDisabled();
    await dialog.getByRole("button", { name: "Meera Singh" }).tap();
    const morning = dialog.locator(".ui-shift-choice").filter({ hasText: "Morning" }).first();
    await morning.tap();
    const seat = dialog.getByRole("button", { name: "Seat A2", exact: true });
    await seat.tap();
    await expect(seat).toHaveAttribute("aria-pressed", "true");
    await expect(seat.getByText("A2", { exact: true })).toBeVisible();
    const fee = dialog.getByRole("checkbox");
    await fee.check();
    await checkForm(dialog);
    await page.screenshot({ path: info.outputPath("seat-choice.png"), animations: "disabled" });
    await dialog.getByRole("button", { name: "Change", exact: true }).tap();
    await expect(dialog.locator("#allocate-seat-student-search")).toBeFocused();
    await expect(confirm).toBeDisabled();
    await dialog.getByRole("button", { name: "Nisha Verma" }).tap();
    await expect(morning).toHaveAttribute("aria-pressed", "false");
    await morning.tap();
    await expect(seat).toHaveAttribute("aria-pressed", "false");
    await expect(fee).not.toBeChecked();

    // A pair of independent primary shifts and the matching bundle have
    // different availability and fee rules.
    const evening = dialog.locator(".ui-shift-choice").filter({ hasText: "Evening" }).first();
    const bundle = dialog.locator(".ui-shift-choice").filter({ hasText: "Full day" });
    await evening.tap();
    await expect(bundle).toHaveAttribute("aria-pressed", "false");
    await bundle.tap();
    await expect(bundle).toHaveAttribute("aria-pressed", "true");
    await expect(dialog.locator(".ui-allocation-student")).toContainText("Full day");
    await morning.tap();
    await expect(evening).toHaveAttribute("aria-pressed", "true");
    await expect(bundle).toHaveAttribute("aria-pressed", "false");
    await expect(dialog.locator(".ui-allocation-student")).not.toContainText("Full day");
    await expect(dialog.locator(".ui-allocation-student")).toContainText("Nisha Verma · Evening");
});

test("a 120-seat map filters by label and availability without assigning or losing the selection", async ({ page }, info) => {
    const seats = Array.from({ length: 120 }, (_, index) => ({
        seatId: "test-" + index, label: "A" + (index + 1), occupied: index === 110, occupiedBy: null,
    }));
    await page.route("**/api/branches/pilot/shifts/*/seat-map*", route => route.fulfill({
        json: { seats, totalSeats: seats.length, occupiedCount: 1, availableCount: seats.length - 1 },
    }));
    await open(page, "allocations");
    await page.getByRole("button", { name: "Allocate seat" }).tap();
    const dialog = page.getByRole("dialog", { name: "Allocate seat" });
    await dialog.getByRole("button", { name: "Meera Singh" }).tap();
    await dialog.locator(".ui-shift-choice").filter({ hasText: "Morning" }).first().tap();
    const search = dialog.getByRole("searchbox", { name: "Search seats" });
    await search.fill("a11");
    await search.press("Enter");
    const choices = dialog.locator(".ui-seat-choices button");
    await expect(choices).toHaveCount(11);
    await expect(dialog.getByRole("button", { name: /Seat A111/ })).toBeDisabled();
    await dialog.getByRole("button", { name: "Available only" }).tap();
    await expect(choices).toHaveCount(10);
    await dialog.getByRole("button", { name: "Seat A119", exact: true }).tap();
    await expect(dialog.locator(".ui-seat-find strong")).toContainText("A119");
    await checkForm(dialog);
    await page.screenshot({ path: info.outputPath("seat-search.png"), animations: "disabled" });
    await search.fill("A111");
    await expect(dialog.getByText("No seats match this view")).toBeVisible();
    await search.press("Escape");
    await expect(search).toHaveValue("");
    await expect(dialog.getByRole("button", { name: "Seat A119", exact: true })).toHaveAttribute("aria-pressed", "true");
    await expect(dialog.getByRole("button", { name: "Confirm", exact: true })).toBeEnabled();
});

test("active allocation cards offer separate change and end confirmation paths", async ({ page }, info) => {
    await open(page, "allocations");
    const card = page.locator(".ui-allocation-card:visible").first();
    await expect(card).toBeVisible();
    await page.screenshot({ path: info.outputPath("allocations.png"), animations: "disabled" });
    await card.getByRole("button", { name: "Change" }).tap();
    const change = page.getByRole("dialog", { name: "Change seat or shift" });
    await expect(change.locator(".ui-seat-choices")).toBeVisible();
    await expect(change).toHaveAccessibleDescription("Aarav Mehta · Morning");
    await change.locator(".ui-shift-choice").filter({ hasText: "Evening" }).first().tap();
    await expect(change).toHaveAccessibleDescription("Aarav Mehta · Morning, Evening");
    await change.locator(".ui-shift-choice").filter({ hasText: "Full day" }).tap();
    await expect(change).toHaveAccessibleDescription("Aarav Mehta · Full day");
    await change.locator(".ui-shift-choice").filter({ hasText: "Morning" }).first().tap();
    await expect(change).toHaveAccessibleDescription("Aarav Mehta · Evening");
    await checkForm(change);
    await page.keyboard.press("Escape");
    await expect(change).toHaveCount(0);
    await card.getByRole("button", { name: "End" }).tap();
    await expect(page.getByRole("alertdialog")).toBeVisible();
});

test("switching from a single seat to numbered seats keeps creation actions in view", async ({ page }, info) => {
    await open(page, "seats");
    await page.locator(".ui-seat-page").getByRole("button", { name: "Add seat", exact: true }).tap();
    const dialog = page.getByRole("dialog", { name: "Add seats" });
    await expect(dialog.locator("#add-seat-label")).toBeFocused();
    await dialog.locator(".ui-seat-modes").getByRole("button", { name: "Generate seats" }).tap();
    await expect(dialog.locator("#add-seat-label")).toHaveCount(0);
    await checkForm(dialog);
    await page.screenshot({ path: info.outputPath("seat-numbering.png"), animations: "disabled" });
    await dialog.getByRole("button", { name: "Single seat", exact: true }).tap();
    await dialog.getByRole("button", { name: "Create Seat", exact: true }).tap();
    await expect(dialog.getByRole("alert")).toHaveText("Seat label is required.");
});

test("shift types expose a full-sized switch and selectable bundle components", async ({ page }, info) => {
    await open(page, "shifts");
    const add = page.locator(".ui-shifts-page").getByRole("button", { name: "Add shift" });
    const types = page.locator(".ui-shift-types .ui-dialog-body button");
    await add.tap();
    await expect(types).toHaveCount(2);
    await types.first().tap();
    const form = page.locator(".ui-shift-form");
    const reserved = form.getByRole("switch");
    await reserved.tap();
    await expect(reserved).toHaveAttribute("aria-checked", "true");
    await checkForm(form);
    await page.screenshot({ path: info.outputPath("shift-times.png"), animations: "disabled" });
    await page.keyboard.press("Escape");
    await expect(form).toHaveCount(0);
    await add.tap();
    await types.last().tap();
    const component = form.locator(".ui-shift-components button").first();
    await component.tap();
    await expect(component).toHaveAttribute("aria-pressed", "true");
    await checkForm(form);
});
