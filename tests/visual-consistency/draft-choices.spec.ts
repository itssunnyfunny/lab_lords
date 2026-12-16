import { expect, test, type Page } from "@playwright/test";
import type { RenewalPage } from "@/lib/renewals";
import { installStaffFixture } from "../application-design-pilot/staff-family-fixture";
import { canLeaveBranch, openWorkspace, stayWithDraft } from "./workspace-drafts";

test("adding a seat range protects the new labels until the range is removed", async ({ page }) => {
    const session = await openWorkspace(page, "seats");
    await page.locator(".ui-seat-page").getByRole("button", { name: "Add seat", exact: true }).click();
    const dialog = page.getByRole("dialog", { name: "Add seats" });
    await dialog.getByRole("group", { name: "Seat creation mode" }).getByRole("button", { name: "Generate seats" }).click();
    expect(await canLeaveBranch(page)).toBe(true);
    await dialog.getByRole("button", { name: "Add range", exact: true }).click();
    await stayWithDraft(page);
    const second = dialog.getByLabel("Range 2 prefix");
    await expect(second).toHaveValue("B");
    await dialog.getByRole("button", { name: "Remove range" }).last().click();
    await expect(second).toHaveCount(0);
    expect(await canLeaveBranch(page)).toBe(true);
    expect(session.writes).toEqual([]);
});

for (const choice of ["reserved switch", "bundle component"]) {
    test(`a shift's ${choice} alone protects it on downgrade unless restored`, async ({ page }) => {
        const session = await openWorkspace(page, "shifts");
        await page.locator(".ui-shifts-page").getByRole("button", { name: "Add shift" }).click();
        const types = page.locator(".ui-shift-types .ui-dialog-body button");
        const bundle = choice === "bundle component";
        await (bundle ? types.last() : types.first()).click();
        const form = page.locator(".ui-shift-form");
        const control = bundle ? form.locator(".ui-shift-components button").first() : form.locator('[role="switch"]');
        const state = bundle ? "aria-pressed" : "aria-checked";
        const name = form.locator(bundle ? "#multi-shift-name" : "#shift-name");
        await expect(name).toBeFocused();
        await expect(control).toHaveAttribute(state, "false");
        await control.click();
        await expect(control).toHaveAttribute(state, "true");
        await expect(name).toHaveAttribute("aria-invalid", "false");
        await control.click();
        await expect(control).toHaveAttribute(state, "false");
        expect(await canLeaveBranch(page)).toBe(true);
        await control.click();
        await session.switchToBasic();
        await expect(page.getByRole("dialog", { name: "Workspace access changed" })).toBeVisible();
        await expect(control).toHaveAttribute(state, "true");
        expect(session.writes).toEqual([]);
    });
}

test("Basic setup saves only the selected card and keeps other edits protected until reverted or discarded", async ({ page }) => {
    const rows = [{ id: "morning", name: "Morning", startTime: "06:00", endTime: "10:00", status: "ACTIVE" }];
    await page.route("**/api/branches/pilot/shifts", route => {
        if (route.request().method() === "GET") return route.fulfill({ json: rows });
        const shift = { ...route.request().postDataJSON(), id: "evening", status: "ACTIVE" };
        rows.push(shift);
        return route.fulfill({ status: 201, json: shift });
    });
    const session = await openWorkspace(page, "setup", "BASIC");
    const name = page.getByRole("textbox", { name: "Library name", exact: true });
    const prefix = page.getByLabel("Prefix (optional)", { exact: true });
    const add = page.getByRole("group", { name: "Add shift", exact: true });
    await name.fill("Library draft");
    await prefix.fill("B");
    await add.getByLabel("Shift name").fill("Evening");
    await add.getByLabel("Start time").fill("18:00");
    await add.getByLabel("End time").fill("20:00");
    await add.getByRole("button", { name: "Add shift" }).click();
    await expect(page.getByRole("group", { name: /^Evening/ })).toBeVisible();
    await expect(add.getByLabel("Shift name")).toHaveValue("");
    await expect(name).toHaveValue("Library draft");
    await expect(prefix).toHaveValue("B");
    await name.fill("Shanti Study Library");
    await stayWithDraft(page);
    await prefix.clear();
    expect(await canLeaveBranch(page)).toBe(true);
    await name.fill("Discard this draft");
    expect(await canLeaveBranch(page)).toBe(false);
    await page.getByRole("alertdialog").getByRole("button", { name: "Continue", exact: true }).click();
    await expect(name).toHaveValue("Shanti Study Library");
    expect(await canLeaveBranch(page)).toBe(true);
    expect(session.writes).toEqual(["POST /api/branches/pilot/shifts"]);
});

test("staff roles and permission overrides each protect a draft and allow reverting it", async ({ page }) => {
    const commands = await installStaffFixture(page);
    await openWorkspace(page, "staff");
    await page.locator('[data-record-list] button[aria-haspopup="menu"]:visible').first().click();
    await page.getByRole("menuitem", { name: "Set Access", exact: true }).click();
    const dialog = page.getByRole("dialog", { name: "Staff Access" });
    const roles = dialog.getByRole("group", { name: "Staff role", exact: true });
    await roles.getByRole("button", { name: /^Staff/ }).click();
    await stayWithDraft(page);
    await roles.getByRole("button", { name: /^Manager/ }).click();
    expect(await canLeaveBranch(page)).toBe(true);
    const payments = dialog.getByRole("group", { name: "View payments", exact: true });
    await payments.getByRole("button", { name: "Block", exact: true }).click();
    await stayWithDraft(page);
    await payments.getByRole("button", { name: "Default", exact: true }).click();
    expect(await canLeaveBranch(page)).toBe(true);
    expect(commands).toEqual([]);
});

test("inviting or adding a manager protects a role-only draft and a successful invite clears it", async ({ page }) => {
    const commands = await installStaffFixture(page);
    await openWorkspace(page, "staff");
    await page.getByRole("button", { name: "Invite staff", exact: true }).click();
    const roles = page.getByRole("group", { name: "Invite role" });
    await roles.getByRole("button", { name: "Manager" }).click();
    await stayWithDraft(page);
    await page.keyboard.press("Escape");
    await expect(roles).toHaveCount(0);
    await page.getByRole("button", { name: "Invite staff", exact: true }).click();
    await expect(roles.getByRole("button", { name: "Manager" })).toHaveAttribute("aria-pressed", "true");
    await stayWithDraft(page);
    await page.getByLabel("Invite email", { exact: true }).fill("review@example.test");
    await page.getByRole("button", { name: "Create invite", exact: true }).click();
    await expect(page.getByLabel("Latest invite link")).toBeVisible();
    expect(await canLeaveBranch(page)).toBe(true);
    await page.keyboard.press("Escape");
    await page.getByRole("button", { name: "Add existing account", exact: true }).click();
    await page.getByRole("group", { name: "Role", exact: true }).getByRole("button", { name: /^Manager/ }).click();
    await stayWithDraft(page);
    expect(commands).toEqual([{ method: "POST", path: "/api/branches/pilot/staff-invites",
        body: { email: "review@example.test", role: "MANAGER" } }]);
});

async function openRenewals(page: Page) {
    const queue: RenewalPage = {
        items: [{ key: "sample", studentId: "sample", studentName: "Sample Student", phone: null,
            studentStatus: "ACTIVE", paymentId: "payment", type: "MONTHLY", amount: 900, expected: false,
            periodStart: "2026-07-10T00:00:00Z", periodEnd: "2026-08-10T00:00:00Z", dueDate: "2026-08-10T00:00:00Z",
            allocations: [], followUp: { note: "Return call", outcome: "CONTACTED", author: null,
                nextFollowUpAt: "2026-09-24T00:00:00Z", updatedAt: "2026-09-22T00:00:00Z" } }],
        counts: { ALL: 1, TODAY: 0, UPCOMING: 0, OUTSTANDING: 1, OVERDUE: 1 },
        outstandingAmount: 900, expectedAmount: 0, nextCursor: null, asOf: "2026-09-22T00:00:00Z",
    };
    await page.route("**/api/branches/pilot/renewals?**", route => route.fulfill({ json: queue }));
    return openWorkspace(page, "renewals");
}

for (const area of ["renewals", "overdue"] as const) {
    test(`Pro owners can copy ${area} reminders without WhatsApp during the hold`, async ({ page }) => {
        await page.addInitScript(() => Object.defineProperty(navigator, "clipboard", {
            configurable: true, value: { writeText: async () => undefined },
        }));
        const session = await openWorkspace(page, area, "PRO");
        if (area === "renewals") {
            await page.getByRole("button", { name: "Reminder options" }).first().click();
            await page.getByRole("button", { name: "Copy reminder", exact: true }).click();
            await expect(page.getByText("Copied for manual sharing. Delivery is not confirmed.")).toBeVisible();
        } else {
            await page.getByRole("checkbox", { name: /Select .* overdue payment/ }).first().check();
            await page.getByRole("button", { name: "Draft selected (1)" }).click();
            await page.getByRole("button", { name: "Copy message" }).click();
            await expect(page.getByRole("button", { name: "Copied", exact: true })).toBeVisible();
        }
        await expect(page.getByText("Approved WhatsApp reminder", { exact: true })).toHaveCount(0);
        await expect(page.getByRole("button", { name: /Preview approved reminder|Confirm and queue/ })).toHaveCount(0);
        expect(session.writes).toEqual([]);
    });
}

test("the language of a copy-only renewal reminder does not create a draft", async ({ page }) => {
    const session = await openRenewals(page);
    await page.getByRole("button", { name: "Reminder options" }).click();
    const language = page.getByRole("combobox", { name: "Message language" });
    await language.press("End");
    await language.press("Enter");
    await expect(language).toHaveText("Hindi");
    expect(await canLeaveBranch(page)).toBe(true);
    expect(session.writes).toEqual([]);
});

test("clearing a scheduled renewal follow-up alone protects the draft", async ({ page }) => {
    const session = await openRenewals(page);
    await page.getByRole("button", { name: "Update follow-up" }).click();
    const date = page.getByLabel("Next follow-up date", { exact: true });
    await expect(date).toHaveValue("2026-09-24");
    expect(await canLeaveBranch(page)).toBe(true);
    await page.getByRole("button", { name: "Clear follow-up date", exact: true }).click();
    await stayWithDraft(page);
    await expect(date).toHaveValue("");
    expect(session.writes).toEqual([]);
});
