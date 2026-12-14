import { expect, test, type Page } from "@playwright/test";
import { installStaffFixture } from "../application-design-pilot/staff-family-fixture";

test.beforeEach(async ({ context }) => {
    await context.route("**/*", route =>
        new URL(route.request().url()).hostname === "127.0.0.1" ? route.continue() : route.abort()
    );
});

async function open(page: Page, path: string) {
    await page.goto(`/branch/pilot/${path}?mode=after&lang=en`);
    await page.getByTestId("synthetic-pilot-label").evaluate(node => node.remove());
    await page.evaluate(() => document.fonts.ready);
}

test("active invites support retry, cancel and a failed revoke without losing context", async ({ page }, info) => {
    await installStaffFixture(page);
    let reads = 0;
    let deletes = 0;
    await page.route("**/api/branches/pilot/staff-invites**", route => {
        if (route.request().method() === "DELETE") {
            return ++deletes === 1
                ? route.fulfill({ status: 503, json: { error: "Failed to revoke invite." } })
                : route.fulfill({ json: { success: true } });
        }
        return ++reads === 1
            ? route.fulfill({ status: 503, json: { error: "Could not load invites." } })
            : route.fulfill({ json: [{
                id: "preview", role: "MANAGER", inviteUrl: "https://example.invalid/invite/preview",
                createdAt: "2026-12-10T06:00:00Z", expiresAt: "2026-12-17T06:00:00Z",
            }] });
    });
    await open(page, "staff");
    await page.getByRole("button", { name: "Invite staff", exact: true }).click();
    const panel = page.locator(".ui-staff-invites");
    await panel.getByRole("button", { name: "Retry" }).click();
    await expect(panel.locator(".ui-invite-dates time")).toHaveCount(2);
    const revoke = panel.getByRole("button", { name: "Revoke", exact: true });
    await revoke.click();
    const dialog = page.getByRole("alertdialog");
    await dialog.getByRole("button", { name: "Cancel" }).click();
    await expect(revoke).toBeFocused();
    expect(deletes).toBe(0);
    await page.screenshot({ path: info.outputPath("active-invites.png"), animations: "disabled" });
    await revoke.click();
    const confirm = dialog.getByRole("button", { name: "Revoke link" });
    await confirm.click();
    await expect(dialog.getByRole("alert")).toHaveText("Could not revoke the invite link. Try again.");
    await expect(confirm).toBeEnabled();
    await page.screenshot({ path: info.outputPath("invite-retry.png"), animations: "disabled" });
    await confirm.click();
    await expect(dialog).toHaveCount(0);
    await expect(page.getByRole("heading", { name: "Active invite links" })).toBeFocused();
    await expect(panel.getByText("No active invite links.")).toBeVisible();
    expect(deletes).toBe(2);
});

test("showing older imports focuses the first new record and keeps long file names readable", async ({ page }, info) => {
    const sessions = Array.from({ length: 10 }, (_, i) => ({
        id: `example-${i}`, sourceType: "CSV", goal: "STUDENTS", status: "ANALYZED",
        fileName: i === 8 ? "विद्यार्थी-सूची-December-" + "semester".repeat(6) + ".csv" : `Students-${i + 1}.csv`,
        isCurrentExperience: i !== 8, updatedAt: "2026-12-10T06:00:00Z",
        summary: { totalRows: 35, readinessScore: 80 },
    }));
    await page.route("**/api/branches/pilot/import-sessions", route => route.fulfill({ json: sessions }));
    await open(page, "onboarding/import");
    const records = page.locator(".ui-import-session");
    await expect(records).toHaveCount(8);
    const more = page.getByRole("button", { name: "Show more imports" });
    await more.click();
    await expect(records).toHaveCount(10);
    await expect(more).toHaveCount(0);
    const next = records.nth(8);
    await expect(next).toBeFocused();
    await expect(next).toHaveAccessibleName("View import history " + sessions[8].fileName);
    expect(await next.evaluate(node => node.scrollWidth <= node.clientWidth)).toBe(true);
    await page.screenshot({ path: info.outputPath("older-imports.png"), animations: "disabled" });
});
