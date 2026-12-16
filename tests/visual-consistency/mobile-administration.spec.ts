import { expect, test, type Page } from "@playwright/test";
import { installSettingsRouteFixture } from "../application-design-pilot/settings-route-closeout-fixture";
import { installStaffFixture } from "../application-design-pilot/staff-family-fixture";
import { installSettingsFixture } from "../application-design-pilot/settings-family-fixture";
import { installCompletionImport } from "./completion-import-fixture.mjs";

test.beforeEach(async ({ context, page }, info) => {
    test.skip(!info.project.name.startsWith("mobile"), "Phone layout only");
    await context.route("**/*", route =>
        new URL(route.request().url()).hostname === "127.0.0.1" ? route.continue() : route.abort()
    );
    await installSettingsRouteFixture(page);
});

async function open(page: Page, path: string) {
    await page.goto(path + "?mode=after&lang=en");
    await page.getByTestId("synthetic-pilot-label").evaluate(node => node.remove());
    await page.getByRole("heading").first().waitFor();
    await page.evaluate(() => document.fonts.ready);
}

test("settings keep a section jump and save actions above the daily bar while editing", async ({ page }) => {
    await open(page, "/branch/pilot/settings");
    await page.getByRole("button", { name: "Edit settings", exact: true }).click();
    const city = page.getByLabel("City", { exact: true });
    await city.fill("New city");
    const save = page.getByRole("button", { name: "Save changes", exact: true });
    const section = page.locator(".ui-settings-mobile-navigation [role=combobox]");
    await expect(save).toBeEnabled();
    await section.tap();
    await page.getByRole("option", { name: "Student fee defaults" }).tap();
    await expect(page.locator("#defaults-heading")).toBeInViewport({ ratio: 1 });
    await expect(section).toBeInViewport({ ratio: 1 });
    await expect(save).toBeInViewport({ ratio: 1 });
    expect(await page.evaluate(() => {
        const rect = (selector: string) => document.querySelector(selector)!.getBoundingClientRect();
        return rect(".ui-settings-save").bottom <= rect(".ui-daily-nav").top + 1
            && rect("#defaults-heading").top >= rect(".ui-settings-mobile-navigation").bottom;
    })).toBe(true);
    await page.getByRole("button", { name: "Cancel", exact: true }).click();
    await page.getByRole("button", { name: "Keep editing" }).click();
    await expect(city).toHaveValue("New city");
});

test("the shift utilization table fits the phone and links to the seat map", async ({ page }) => {
    await installSettingsFixture(page);
    await open(page, "/branch/pilot/dashboard-settings");
    const table = page.locator(".ui-dashboard-setup [role=region]").filter({ has: page.locator("table") });
    await expect(table.getByText("Morning", { exact: true })).toBeVisible();
    expect(await table.evaluate(el => el.scrollWidth <= el.clientWidth)).toBe(true);
    await expect(page.getByRole("link", { name: "Open seat map" })).toHaveAttribute("href", "/branch/pilot/seats");
});

test("staff role details expand independently and changes remain available through the long permissions list", async ({ page }) => {
    const commands = await installStaffFixture(page);
    await open(page, "/branch/pilot/staff");
    await page.locator("[data-staff-record-card] .ui-record-card-details").first().tap();
    const dialog = page.locator(".ui-staff-access");
    const save = dialog.getByRole("button", { name: "Save Access" });
    await expect(save).toBeInViewport({ ratio: 1 });
    const guide = dialog.locator(".ui-role-guide");
    await guide.locator("summary").tap();
    await expect(guide.locator("p")).toBeVisible();
    await guide.locator("summary").tap();
    await dialog.locator(".ui-staff-permission").last().getByRole("button", { name: "Block", exact: true }).tap();
    await expect(save).toBeEnabled();
    await expect(save).toBeInViewport({ ratio: 1 });
    expect(await dialog.evaluate(el => el.scrollWidth <= el.clientWidth)).toBe(true);
    expect(commands.some(command => command.method === "PATCH")).toBe(false);
});

test("the branch chooser separates unavailable values and preserves the dashboard link", async ({ page }) => {
    await page.route("**/api/organizations/org-pilot/branches", route => route.fulfill({ json: [
        { id: "pilot", organizationId: "org-pilot", name: "Test library", city: "Indore", _count: { students: 3, seats: 8, shifts: 2 } },
    ] }));
    await page.route("**/api/analytics/org/org-pilot/snapshot", route => route.fulfill({ status: 503, json: {} }));
    await open(page, "/org/org-pilot");
    const branch = page.getByRole("link", { name: "Open Test library dashboard" });
    await expect(branch).toHaveAttribute("href", "/branch/pilot");
    const facts = branch.locator(".ui-branch-facts");
    await expect(facts.getByText("Unavailable", { exact: true })).toHaveCount(2);
    expect(await facts.evaluate(el => [...el.querySelectorAll("p")].every(p => p.scrollWidth <= p.clientWidth))).toBe(true);
});

test("import editor keeps a draft action reachable and allows scrolling on short screens", async ({ page }) => {
    await installCompletionImport(page);
    await open(page, "/branch/pilot/onboarding/import/session-guided");
    await page.getByRole("button", { name: "Confirm joining date", exact: true }).first().tap();
    const editor = page.getByRole("dialog");
    await editor.getByLabel("Joined date", { exact: true }).fill("2026-08-12");
    const save = editor.getByRole("button", { name: "Save draft", exact: true });
    await expect(save).toBeInViewport({ ratio: 1 });
    await page.setViewportSize({ width: page.viewportSize()!.width, height: 360 });
    await save.scrollIntoViewIfNeeded();
    await expect(save).toBeInViewport({ ratio: 1 });
    expect(await editor.evaluate(el => el.scrollWidth <= el.clientWidth)).toBe(true);
});
