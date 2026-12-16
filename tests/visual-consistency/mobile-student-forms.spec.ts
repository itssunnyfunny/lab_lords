import { expect, test, type Locator, type Page } from "@playwright/test";

test.beforeEach(async ({ context }, info) => {
    test.skip(!info.project.name.startsWith("mobile"), "Phone layout only");
    await context.route("**/*", route =>
        new URL(route.request().url()).hostname === "127.0.0.1" ? route.continue() : route.abort()
    );
});

async function open(page: Page, path: string) {
    await page.goto(`/branch/pilot/${path}?mode=after&lang=en`);
    await page.getByTestId("synthetic-pilot-label").evaluate(node => node.remove());
    await page.evaluate(() => document.fonts.ready);
}

async function checkFieldSizes(fields: Locator) {
    await expect(fields.first()).toBeVisible();
    // The dialog enters at 98% scale. Measure the final touch targets.
    await fields.first().evaluate(async node => {
        const animations = node.closest('[role="dialog"]')?.getAnimations() ?? [];
        await Promise.all(animations.map(animation => animation.finished));
    });
    expect(await fields.evaluateAll(nodes => nodes.flatMap(node => {
        const box = node.getBoundingClientRect();
        const fontSize = parseFloat(getComputedStyle(node).fontSize);
        return box.height >= 44 && box.left >= 0 && box.right <= innerWidth && fontSize >= 16
            ? [] : [{ id: node.id, height: box.height, left: box.left, right: box.right, fontSize }];
    }))).toEqual([]);
}

test("student admission and editing lead back to the first invalid field", async ({ page }, info) => {
    await open(page, "students");
    const add = page.getByRole("button", { name: "Add student", exact: true });
    await add.click();
    const form = page.locator("#add-student-form");
    await expect(form.locator(".ui-admission-fields input")).toHaveCount(4);
    await checkFieldSizes(form.locator(".ui-admission-fields input"));
    expect((await form.locator("label:has(#add-student-allocation)").boundingBox())!.height).toBeGreaterThanOrEqual(44);
    const submit = page.locator('button[form="add-student-form"]');
    await expect(submit).toBeInViewport({ ratio: 1 });
    await page.screenshot({ path: info.outputPath("admission.png"), animations: "disabled" });
    await submit.click();
    await expect(form.locator("#add-student-name")).toBeFocused();
    await expect(form.locator("#add-student-name-error")).toBeInViewport();
    await form.locator("#add-student-name").fill("Pilot student");
    await submit.click();
    await expect(form.locator("#add-student-phone")).toBeFocused();
    await page.keyboard.press("Escape");
    await expect(add).toBeFocused();

    await page.locator("[data-student-record-card] .ui-record-card-details").first().click();
    const edit = page.getByRole("dialog", { name: "Edit student" });
    await checkFieldSizes(edit.locator('input[id^="edit-student"]'));
    await edit.locator("#edit-student-name").fill("");
    await edit.getByRole("button", { name: "Save Changes" }).click();
    await expect(edit.locator("#edit-student-name")).toBeFocused();
    await expect(edit.locator("#edit-student-name")).toHaveAttribute("aria-invalid", "true");
});

test("student balances and collection are visible ahead of receipt filters", async ({ page }, info) => {
    await open(page, "students");
    await page.locator("[data-student-record-card] .ui-record-card-actions button").first().click();
    await page.getByRole("menuitem", { name: /View Fees/ }).click();
    const drawer = page.locator(".ui-student-fees");
    const totals = drawer.locator(".ui-student-totals");
    await expect(totals).toBeInViewport({ ratio: 1 });
    const collect = drawer.getByRole("button", { name: "Collect fee", exact: true });
    await expect(collect).toBeInViewport({ ratio: 1 });
    expect((await totals.boundingBox())!.y).toBeLessThan((await collect.boundingBox())!.y);
    await checkFieldSizes(drawer.locator(".ui-collection-history input"));
    await expect(drawer.locator(".ui-collection-history")).toContainText("Aarav Mehta");
    await expect(drawer.locator(".ui-collection-history")).not.toContainText("Nisha Verma");
    await expect(drawer.locator(".ui-student-payments")).toHaveCSS("max-height", "none");
    expect(await drawer.evaluate(node => node.scrollWidth <= node.clientWidth)).toBe(true);
    await page.screenshot({ path: info.outputPath("student-fees.png"), animations: "disabled" });
});

test("a partial payment previews before notes and the resulting receipt wraps long details", async ({ page }, info) => {
    const branchName = "Pilot reading room with an exceptionally long branch name";
    await page.route("**/api/branches/pilot/collections", async route => {
        const response = await route.fetch();
        const body = await response.json();
        if (route.request().method() === "POST") body.snapshot.branchName = branchName;
        await route.fulfill({ response, json: body });
    });
    await page.goto("/branch/pilot/payments?mode=after&lang=en&surface=collection");
    await page.getByTestId("synthetic-pilot-label").evaluate(node => node.remove());
    const dialog = page.getByRole("dialog", { name: "Collect fee" });
    await dialog.getByLabel("Amount received (whole ₹)").fill("700");
    await checkFieldSizes(dialog.locator(".ui-collect-fields :is(input, select, textarea)"));
    const preview = dialog.locator(".ui-collect-preview");
    await expect(preview).toContainText("apply ₹700");
    const reference = dialog.getByLabel("Reference (optional)");
    expect((await preview.boundingBox())!.y).toBeLessThan((await reference.boundingBox())!.y);
    await page.screenshot({ path: info.outputPath("collection.png"), animations: "disabled" });
    await reference.fill("A".repeat(120));
    await dialog.getByRole("button", { name: "Confirm collection", exact: true }).click();

    const receipt = page.locator(".ui-fee-receipt");
    await expect(receipt.locator(".ui-receipt-amount")).toContainText("Received: ₹700");
    await expect(page.getByRole("heading", { name: "Collection recorded" })).toBeInViewport();
    await expect(receipt.getByText(branchName, { exact: false })).toHaveCSS("white-space", "normal");
    expect(await receipt.locator("article").evaluate(node => node.scrollWidth <= node.clientWidth)).toBe(true);
    await expect(receipt.locator(".ui-receipt-actions button")).toHaveCount(4);
    expect(await receipt.locator(".ui-receipt-actions button, summary").evaluateAll(nodes => nodes.every(
        node => node.getBoundingClientRect().height >= 44
    ))).toBe(true);
    await page.screenshot({ path: info.outputPath("receipt.png"), animations: "disabled" });
    await receipt.locator("summary").click();
    await expect(receipt.getByText("student-aarav", { exact: true })).toBeVisible();
});
