import { expect, test, type Page } from "@playwright/test";
import { installSettingsRouteFixture } from "../application-design-pilot/settings-route-closeout-fixture";

test.beforeEach(async ({ context, page }, info) => {
    test.skip(!info.project.name.startsWith("mobile"), "Phone navigation only");
    await context.route("**/*", route => new URL(route.request().url()).hostname === "127.0.0.1" ? route.continue() : route.abort());
    await installSettingsRouteFixture(page);
    await page.route("**/api/branches/pilot/basic-overview", route => route.fulfill({ json: {
        branchId: "pilot", today: "2026-09-22", activeStudents: 3, money: { collectedThisMonth: 1900, pendingDues: 2400 },
    } }));
});

async function openDrawer(page: Page, trigger: "More navigation" | "Open navigation") {
    await page.getByRole("button", { name: trigger, exact: true }).click();
    const drawer = page.getByRole("dialog", { name: "Branch navigation", exact: true });
    await expect(drawer).toBeVisible();
    return drawer;
}

test("More closes on the current page and on a section of the current page", async ({ page }) => {
    await page.goto("/branch/pilot/settings?mode=after&lang=en");
    await page.getByTestId("synthetic-pilot-label").evaluate(node => node.remove());
    const drawer = await openDrawer(page, "More navigation");
    await drawer.locator('a[aria-current="page"][href="/branch/pilot/settings"]').click();
    await expect(drawer).toHaveCount(0);
    await expect(page).toHaveURL(/\/branch\/pilot\/settings$/);
    await openDrawer(page, "More navigation");
    await drawer.getByRole("link", { name: "WhatsApp", exact: true }).click();
    await expect(page).toHaveURL(/\/branch\/pilot\/settings#whatsapp$/);
    await expect(drawer).toHaveCount(0);
    await expect(page.getByRole("button", { name: "More navigation", exact: true })).toBeFocused();
});

test("Basic dismisses the current link unless the draft guard cancels navigation", async ({ page }) => {
    await page.goto("/branch/pilot/setup?mode=after&lang=en&plan=BASIC&legacy=1");
    await page.getByTestId("synthetic-pilot-label").evaluate(node => node.remove());
    const field = page.getByRole("textbox", { name: "Library name", exact: true });
    await expect(field).toBeVisible();
    const drawer = await openDrawer(page, "Open navigation");
    const setup = drawer.getByRole("link", { name: "Library setup", exact: true });
    await expect(setup).toHaveAttribute("aria-current", "page");
    await setup.click();
    await expect(drawer).toHaveCount(0);
    await expect(page).toHaveURL(/\/branch\/pilot\/setup\?/);

    await field.fill("Unsaved library name");
    await openDrawer(page, "Open navigation");
    await setup.click();
    await page.getByRole("alertdialog").getByRole("button", { name: "Cancel", exact: true }).click();
    await expect(drawer).toBeVisible();
    await drawer.getByRole("button", { name: "Close navigation", exact: true }).click();
    await expect(field).toHaveValue("Unsaved library name");
});
