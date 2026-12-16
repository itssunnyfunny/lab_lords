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

const editors = [
    { resource: "settings", section: undefined, field: "Threshold (%)", before: "30", edit: "42", save: "Save threshold" },
    { resource: "expectations", section: "Attendance expectations", field: "Expected by", before: "09:00", edit: "10:00", save: "Save expectation" },
    { resource: "terms", section: "Membership terms", field: "End date", before: "", edit: "2026-12-31", save: "Save membership term" },
] as const;

for (const editor of editors) {
    test(`dashboard save refresh keeps ${editor.resource} values and retries only the read`, async ({ page }) => {
        const commands = await openDashboard(page, editor.section);
        const field = page.getByLabel(editor.field, { exact: true });
        await expect(field).toHaveValue(editor.before);
        await field.fill(editor.edit);
        const save = page.getByRole("button", { name: editor.save, exact: true });
        const panel = page.locator("section.ui-panel--compact").filter({ has: save });
        const path = "/api/branches/pilot/dashboard/" + editor.resource;
        let reads = 0;
        await page.route(new RegExp(path + "(?:[?].*)?$"), route => {
            if (route.request().method() === "GET" && ++reads <= 2) {
                return route.fulfill({ status: 503, json: { error: "Unable to load the saved settings." } });
            }
            return route.fallback();
        });
        await save.click();
        for (const expectedReads of [1, 2]) {
            await expect.poll(() => reads).toBe(expectedReads);
            await expect(panel.getByRole("alert")).toContainText("Saved. Retry to load the latest records.");
            await expect(field).toHaveValue(editor.edit);
            await expect(field).toBeDisabled();
            await expect(save).toBeDisabled();
            if (editor.section) await expect(page.getByRole("combobox", { name: "Student", exact: true })).toBeDisabled();
            expect(await canLeaveBranch(page)).toBe(true);
            expect(commands.map(command => command.path)).toEqual([path]);
            await panel.getByRole("button", { name: "Retry", exact: true }).click();
        }
        await expect(panel.getByRole("alert")).toHaveCount(0);
        await expectSaved(page);
        if (editor.resource === "terms") {
            await expect(page.getByLabel("Start date", { exact: true })).toHaveValue("2027-01-01");
            await expect(field).toHaveValue("");
        } else {
            await expect(field).toHaveValue(editor.edit);
            await expect(save).toBeEnabled();
        }
        expect(reads).toBe(3);
        expect(commands.map(command => command.path)).toEqual([path]);
    });

    if (!editor.section) continue;
    test(`dashboard switching students asks before discarding ${editor.resource} edits`, async ({ page }) => {
        const commands = await openDashboard(page, editor.section);
        const field = page.getByLabel(editor.field, { exact: true });
        const student = page.getByRole("combobox", { name: "Student", exact: true });
        const confirm = page.getByRole("alertdialog", { name: "Discard changes?" });
        await field.fill(editor.edit);
        for (const action of ["Cancel", "Discard changes"]) {
            await student.click();
            await page.getByRole("option", { name: "Nisha Verma" }).click();
            await confirm.getByRole("button", { name: action, exact: true }).click();
            if (action === "Cancel") {
                await expect(student).toHaveText("Aarav Mehta");
                await expect(field).toHaveValue(editor.edit);
                await stayWithDraft(page);
            }
        }
        await expect(student).toHaveText("Nisha Verma");
        await expect(field).toBeEnabled();
        await expect(field).not.toHaveValue(editor.edit);
        expect(await canLeaveBranch(page)).toBe(true);
        expect(commands).toEqual([]);
    });

    test(`dashboard same student selection preserves ${editor.resource} drafts from the picker and row`, async ({ page }) => {
        const commands = await openDashboard(page, editor.section);
        const field = page.getByLabel(editor.field, { exact: true });
        await field.fill(editor.edit);
        await page.getByRole("combobox", { name: "Student", exact: true }).click();
        await page.getByRole("option", { name: "Aarav Mehta" }).click();
        await expect(field).toHaveValue(editor.edit);
        await stayWithDraft(page);
        const action = editor.resource === "terms" ? "Renew term" : "Edit";
        await page.getByRole("button", { name: action, exact: true }).first().click();
        await expect(field).toHaveValue(editor.edit);
        await stayWithDraft(page);
        expect(commands).toEqual([]);
    });
}

test("dashboard switching sections waits for an explicit discard and preserves a cancelled edit", async ({ page }) => {
    const commands = await openDashboard(page);
    const threshold = page.getByLabel("Threshold (%)");
    const section = page.getByRole("button", { name: "Attendance expectations", exact: true });
    const confirm = page.getByRole("alertdialog", { name: "Discard changes?" });
    await threshold.fill("42");
    await page.getByRole("button", { name: "Utilization review" }).click();
    await expect(confirm).toHaveCount(0);
    await section.click();
    await confirm.getByRole("button", { name: "Cancel" }).click();
    await expect(threshold).toHaveValue("42");
    await section.click();
    await confirm.getByRole("button", { name: "Discard changes", exact: true }).click();
    await expect(page.getByRole("combobox", { name: "Student", exact: true })).toBeEnabled();
    expect(await canLeaveBranch(page)).toBe(true);
    expect(commands).toEqual([]);
});

test("dashboard threshold locks pending edits and uses the latest verified value after a failed refresh", async ({ page }) => {
    await openDashboard(page);
    const field = page.getByLabel("Threshold (%)");
    const section = page.getByRole("button", { name: "Attendance expectations", exact: true });
    await expect(field).toHaveValue("30");
    const posts: unknown[] = [];
    let release!: () => void;
    const pending = new Promise<void>(resolve => { release = resolve; });
    let reads = 0;
    await page.route("**/api/branches/pilot/dashboard/settings", async route => {
        if (route.request().method() === "POST") {
            posts.push(route.request().postDataJSON());
            await pending;
            return route.fulfill({ json: { utilizationThreshold: 42 } });
        }
        if (++reads === 1) return route.fulfill({ status: 503, json: { error: "Read unavailable" } });
        return route.fulfill({ json: { utilizationThreshold: 45 } });
    });
    await field.fill("42");
    await page.getByRole("button", { name: "Save threshold" }).click();
    try {
        await expect(field).toBeDisabled();
        await expect(section).toBeDisabled();
    } finally { release(); }
    await expect(field).toHaveValue("42");
    await expect(page.getByRole("alert").filter({ hasText: "Saved. Retry" })).toBeVisible();
    await section.click();
    await page.getByRole("button", { name: "Utilization review", exact: true }).click();
    await expect(field).toHaveValue("45");
    await expect(field).toBeEnabled();
    expect(posts).toEqual([{ utilizationThreshold: 42 }]);
    expect(await canLeaveBranch(page)).toBe(true);
});

test("dashboard failed write keeps the unsaved threshold editable and protected", async ({ page }) => {
    await openDashboard(page);
    const field = page.getByLabel("Threshold (%)");
    await expect(field).toHaveValue("30");
    await page.route("**/api/branches/pilot/dashboard/settings", route =>
        route.fulfill({ status: 400, json: { error: "Invalid threshold." } }));
    await field.fill("42");
    const save = page.getByRole("button", { name: "Save threshold" });
    await save.click();
    await expect(page.locator("section.ui-panel--compact").filter({ has: save }).getByRole("alert")).toBeVisible();
    await expect(field).toBeEnabled();
    await expect(field).toHaveValue("42");
    await stayWithDraft(page);
    await expect(save).toBeEnabled();
});
