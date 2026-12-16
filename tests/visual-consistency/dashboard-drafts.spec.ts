import { expect, test, type Page } from "@playwright/test";
import { installSettingsFixture } from "../application-design-pilot/settings-family-fixture";
import { canLeaveBranch, openWorkspace, stayWithDraft } from "./workspace-drafts";

async function openDashboard(page: Page, section?: "Attendance expectations" | "Membership terms") {
    const commands = await installSettingsFixture(page);
    await openWorkspace(page, "dashboard-settings");
    if (section) {
        await page.getByRole("button", { name: section, exact: true }).click();
        await page.getByRole("combobox", { name: "Student", exact: true }).click();
        await page.getByRole("option", { name: "Aarav Mehta" }).click();
    }
    return commands;
}

async function expectSaved(page: Page) {
    await expect(page.getByRole("status").filter({ hasText: /^Saved$/ })).toBeVisible();
    expect(await canLeaveBranch(page)).toBe(true);
}

test("dashboard threshold protects edits, releases a reverted value and accepts the saved baseline", async ({ page }) => {
    const commands = await openDashboard(page);
    const threshold = page.getByLabel("Threshold (%)");
    await expect(threshold).toHaveValue("30");
    await threshold.fill("42");
    await stayWithDraft(page);
    await expect(threshold).toHaveValue("42");
    await threshold.fill("30");
    expect(await canLeaveBranch(page)).toBe(true);
    await threshold.fill("42");
    await page.getByRole("button", { name: "Save threshold" }).click();
    await expectSaved(page);
    await expect(threshold).toHaveValue("42");
    expect(commands).toEqual([{ path: "/api/branches/pilot/dashboard/settings", body: { utilizationThreshold: 42 } }]);
});

test("viewing attendance expectations is clean while weekday and time edits are protected", async ({ page }) => {
    const commands = await openDashboard(page, "Attendance expectations");
    const tuesday = page.getByRole("checkbox", { name: "Tuesday", exact: true });
    await expect(tuesday).not.toBeChecked();
    await expect(tuesday).toBeEnabled();
    expect(await canLeaveBranch(page)).toBe(true);
    await tuesday.check();
    await stayWithDraft(page);
    await tuesday.uncheck();
    expect(await canLeaveBranch(page)).toBe(true);
    await page.getByLabel("Expected by", { exact: true }).fill("10:00");
    await stayWithDraft(page);
    await page.getByRole("button", { name: "Save expectation" }).click();
    await expectSaved(page);
    expect(commands).toEqual([{ path: "/api/branches/pilot/dashboard/expectations",
        body: { studentId: "student-aarav", weekdays: [1, 3, 5], expectedBy: "10:00", enabled: true } }]);
});

test("membership term dates are protected until restored or saved for the selected student", async ({ page }) => {
    const commands = await openDashboard(page, "Membership terms");
    const start = page.getByLabel("Start date", { exact: true });
    const end = page.getByLabel("End date", { exact: true });
    await expect(start).toHaveValue("2026-10-01");
    expect(await canLeaveBranch(page)).toBe(true);
    await page.getByRole("button", { name: "Open calendar for End date" }).click();
    await page.getByRole("button", { name: /31 October 2026/ }).click();
    await stayWithDraft(page);
    await expect(end).toHaveValue("2026-10-31");
    await end.clear();
    expect(await canLeaveBranch(page)).toBe(true);
    await end.fill("2026-12-31");
    await page.getByRole("button", { name: "Save membership term" }).click();
    await expectSaved(page);
    await expect(start).toHaveValue("2027-01-01");
    await expect(end).toHaveValue("");
    expect(commands).toEqual([{ path: "/api/branches/pilot/dashboard/terms",
        body: { studentId: "student-aarav", label: "Quarterly", startDate: "2026-10-01", endDate: "2026-12-31" } }]);
});
