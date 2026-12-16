import { expect, test, type Page } from "@playwright/test";

test.beforeEach(async ({ context }) => {
    await context.route("**/*", route =>
        new URL(route.request().url()).hostname === "127.0.0.1" ? route.continue() : route.abort()
    );
});

async function open(page: Page, path: string) {
    await page.goto(`/branch/pilot/${path}`);
    await page.getByTestId("synthetic-pilot-label").evaluate(node => node.remove());
    await page.evaluate(() => document.fonts.ready);
}

test("retry students and clear a matching search independently of the shift and status", async ({ page }, info) => {
    let fail = true;
    await page.route("**/api/branches/pilot/students?*", route => fail
        ? route.fulfill({ status: 503, json: { error: "Synthetic directory failure" } })
        : route.continue());
    await open(page, "students?mode=after&lang=en");
    await expect(page.getByRole("heading", { name: "Student directory unavailable" })).toBeVisible();
    fail = false;
    const roster = page.locator(".ui-student-roster");
    await roster.getByRole("button", { name: "Try again" }).click();
    const results = roster.locator(".ui-record-results");
    await expect(results).toContainText("Aarav Mehta");
    const shift = roster.getByRole("combobox", { name: "Filter students by shift" });
    const search = roster.getByLabel("Search students by name or phone");
    await shift.click();
    await page.getByRole("option", { name: "Morning", exact: true }).click();
    await search.fill("Aarav");
    await expect(roster.locator(".ui-record-footer")).toContainText("1 active student");
    await expect(roster.getByText("1 student", { exact: true })).toBeVisible();
    const reset = roster.getByRole("button", { name: "Clear filters", exact: true });
    await expect(reset).toBeVisible();
    expect((await reset.boundingBox())!.height).toBeGreaterThanOrEqual(44);
    const toolbar = roster.locator(".ui-record-toolbar");
    expect(await toolbar.evaluate(node => node.scrollWidth <= node.clientWidth)).toBe(true);
    await page.screenshot({ path: info.outputPath("filtered-directory.png"), animations: "disabled" });

    await search.press("Escape");
    await expect(search).toHaveValue("");
    await expect(shift).toHaveText("Morning");
    await roster.getByRole("button", { name: /^Inactive/ }).click();
    await search.fill("Ravi");
    await expect(results).toContainText("Ravi Kumar");
    await reset.click();
    await expect(search).toHaveValue("");
    await expect(shift).toHaveText("All Shifts");
    await expect(reset).toHaveCount(0);
    await expect(roster.getByRole("button", { name: /^Inactive/ })).toHaveAttribute("aria-pressed", "true");
    await expect(results).toContainText("Ravi Kumar");
});

test("empty fee states identify the selected month and return to the current one", async ({ page }, info) => {
    await open(page, "payments?mode=after&lang=en&state=empty&month=2020-01&status=WAIVED");
    const empty = page.locator(".ui-payment-history .ui-record-empty");
    await expect(empty).toContainText("No waived fees for January 2020");
    const reset = page.getByRole("button", { name: "This month", exact: true });
    expect((await reset.boundingBox())!.height).toBeGreaterThanOrEqual(44);
    const period = page.locator(".ui-fee-month");
    expect(await period.evaluate(node => node.scrollWidth <= node.clientWidth)).toBe(true);
    await page.screenshot({ path: info.outputPath("empty-month.png"), animations: "disabled" });
    const tabs = page.locator(".ui-fee-tabs");
    await tabs.getByRole("button", { name: /^Paid/ }).click();
    await expect(empty).toContainText("No paid fees for January 2020");
    await tabs.getByRole("button", { name: /^Due/ }).click();
    await expect(empty).toContainText("No fees due for January 2020");
    await reset.click();
    await expect(period).toContainText("Current month");
    await expect(reset).toHaveCount(0);
    const heading = period.locator('[aria-live="polite"]');
    await expect(heading).toBeFocused();
    await expect(empty).toContainText(`No fees due for ${await heading.innerText()}`);
    await period.getByRole("button", { name: "Previous month" }).click();
    await expect(reset).toBeVisible();
    await period.getByRole("button", { name: "Next month" }).click();
    await expect(reset).toHaveCount(0);
});
