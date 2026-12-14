import { expect, test, type Page } from "@playwright/test";
import type { FeeCollectionView } from "@/lib/feeCollections";

test.beforeEach(async ({ context }, info) => {
    test.skip(!info.project.name.startsWith("mobile"), "Phone review dialogs only");
    await context.route("**/*", route =>
        new URL(route.request().url()).hostname === "127.0.0.1" ? route.continue() : route.abort()
    );
});

async function open(page: Page, area: "students" | "payments") {
    await page.goto(`/branch/pilot/${area}?mode=after&lang=en`);
    await page.getByTestId("synthetic-pilot-label").evaluate(node => node.remove());
    await page.evaluate(() => document.fonts.ready);
}

test("void review distinguishes two matching amounts and cancellation leaves both intact", async ({ page }, info) => {
    let writes = 0;
    await page.route("**/api/branches/pilot/collections/*", route => {
        if (route.request().method() === "PATCH") writes++;
        return route.abort();
    });
    const number = "SYNTHETIC-" + "1".repeat(38);
    await page.route("**/api/branches/pilot/collections?*", async route => {
        const response = await route.fetch();
        const { items } = await response.json() as { items: FeeCollectionView[] };
        const first = items[0];
        await route.fulfill({ json: { items: [
            first, { ...first, id: "second-receipt", receiptNumber: number },
        ], total: 2, nextCursor: null } });
    });
    await open(page, "payments");
    const history = page.locator(".ui-collection-history");
    const trigger = history.getByRole("article").filter({ hasText: number })
        .getByRole("button", { name: "Correct / void" });
    await trigger.click();
    const dialog = page.getByRole("dialog", { name: "Void mistaken collection" });
    await expect(dialog).toContainText("does not return cash or initiate a provider refund");
    const review = dialog.locator(".ui-fee-review");
    for (const text of [number, "Aarav Mehta", "UPI", /₹\s?400/]) await expect(review).toContainText(text);
    expect(await review.evaluate(node => node.scrollWidth <= node.clientWidth)).toBe(true);
    const reason = dialog.getByLabel("Required reason");
    const confirm = dialog.getByRole("button", { name: "Void collection", exact: true });
    const cancel = dialog.getByRole("button", { name: "Cancel", exact: true });
    await reason.fill("   ");
    await expect(confirm).toBeDisabled();
    await reason.fill("Synthetic duplicate");
    await expect(confirm).toBeEnabled();
    for (const button of [cancel, confirm]) expect((await button.boundingBox())!.height).toBeGreaterThanOrEqual(44);
    await page.screenshot({ path: info.outputPath("void-review.png"), animations: "disabled" });
    await cancel.click();
    await expect(trigger).toBeFocused();
    await expect(history.getByRole("article")).toHaveCount(2);
    expect(writes).toBe(0);
});

test("waiver review identifies the student, fee date and only the remaining amount", async ({ page }, info) => {
    await open(page, "payments");
    const row = page.locator("#payment-grid-payment-july");
    await row.locator('button[aria-haspopup="menu"]').click();
    await page.getByRole("menuitem", { name: "Waive Payment" }).click();
    const dialog = page.getByRole("alertdialog", { name: "Waive Payment" });
    const review = dialog.locator(".ui-fee-review");
    await expect(review).toContainText("Aarav Mehta");
    await expect(review).toContainText("05 Jul 2026");
    await expect(review).toContainText(/Remaining due · ₹\s?1,000/);
    await expect(review).not.toContainText("1,400");
    await expect(review).toBeInViewport({ ratio: 1 });
    await expect(dialog.getByRole("button", { name: "Cancel" })).toBeFocused();
    await page.screenshot({ path: info.outputPath("waiver-review.png"), animations: "disabled" });
    await page.keyboard.press("Escape");
    await expect(dialog).toHaveCount(0);
});

test("deactivation opens at the balance, retains Keep as Due and omits forbidden resolutions", async ({ page }, info) => {
    await page.route("**/api/branches/pilot/access", async route => {
        const response = await route.fetch();
        const access = await response.json();
        await route.fulfill({ json: { ...access, isOwner: false, role: "STAFF",
            permissions: { ...access.permissions, waive_payments: false } } });
    });
    await open(page, "students");
    const student = page.locator("[data-student-record-card]").filter({ hasText: "Aarav Mehta" }).first();
    await expect(student.locator(".ui-record-card-due")).toContainText("2,400");
    await student.getByRole("button", { name: "Actions", exact: true }).click();
    await page.getByRole("menuitem", { name: "Deactivate", exact: true }).click();
    const dialog = page.getByRole("alertdialog", { name: "Deactivate Aarav Mehta?" });
    await expect(dialog.getByRole("heading")).toBeInViewport({ ratio: 1 });
    await expect(dialog.locator(".ui-deactivation-review > p")).toBeInViewport({ ratio: 1 });
    const group = dialog.getByRole("group", { name: "How should these be resolved?" });
    await expect(group.getByRole("radio", { name: /Keep as Due/ })).toBeChecked();
    await expect(group.getByRole("radio", { name: /Mark as Waived/ })).toHaveCount(0);
    await expect(group.getByRole("radio", { name: /Collect remaining fees in Cash/ })).toBeVisible();
    await expect(dialog.getByRole("button", { name: "Cancel", exact: true })).toBeFocused();
    await page.screenshot({ path: info.outputPath("deactivation-review.png"), animations: "disabled" });
    await page.keyboard.press("Escape");
    await expect(dialog).toHaveCount(0);

    await open(page, "payments");
    const history = page.locator(".ui-collection-history");
    await expect(history.getByRole("button", { name: "View receipt" }).first()).toBeVisible();
    await expect(history.getByRole("button", { name: "Correct / void" })).toHaveCount(0);
    const fee = page.locator("#payment-grid-payment-july");
    await expect(fee.getByRole("button", { name: "Collect fee" })).toBeVisible();
    await expect(fee.locator('button[aria-haspopup="menu"]')).toHaveCount(0);
});
