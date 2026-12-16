import { expect, test } from "@playwright/test";
import { canLeaveBranch, openWorkspace, stayWithDraft } from "./workspace-drafts";

test("allocation search stays clean until a student is chosen and Change resets the draft", async ({ page }) => {
    const session = await openWorkspace(page, "allocations");
    await page.locator(".ui-allocations-page").getByRole("button", { name: "Allocate seat" }).click();
    const dialog = page.getByRole("dialog", { name: "Allocate seat" });
    const search = dialog.getByRole("textbox", { name: "Search active students" });
    await search.fill("Meera");
    expect(await canLeaveBranch(page)).toBe(true);
    await dialog.getByRole("button", { name: "Meera Singh" }).click();
    await expect(dialog.getByRole("group", { name: "Seat and shift selection" })).toBeFocused();
    await stayWithDraft(page);
    await dialog.getByRole("button", { name: "Change", exact: true }).click();
    await expect(search).toBeFocused();
    expect(await canLeaveBranch(page)).toBe(true);
    expect(session.writes).toEqual([]);
});

test("searching for an outstanding due does not start a payment draft", async ({ page }) => {
    await page.route("**/api/branches/pilot/renewals?**", route => route.fulfill({ json: { items: [], nextCursor: null } }));
    const session = await openWorkspace(page, "payments");
    await page.getByRole("button", { name: "Record payment", exact: true }).click();
    const dialog = page.getByRole("dialog", { name: "Record payment" });
    await dialog.getByRole("searchbox").fill("Sample");
    await expect(dialog.getByText("No recorded dues found.")).toBeVisible();
    expect(await canLeaveBranch(page)).toBe(true);
    expect(session.writes).toEqual([]);
});

test("recording a collection releases the draft and saving a receipt language does not reopen it", async ({ page }) => {
    const session = await openWorkspace(page, "payments");
    await page.getByRole("button", { name: "Collect fee", exact: true }).first().click();
    const dialog = page.getByRole("dialog", { name: "Collect fee" });
    await dialog.getByLabel("Amount received (whole ₹)").fill("700");
    await stayWithDraft(page);
    await dialog.getByRole("button", { name: "Confirm collection", exact: true }).click();
    const receipt = page.getByRole("dialog", { name: "Collection recorded" });
    await expect(receipt.locator(".ui-receipt-amount")).toContainText("Received: ₹700");
    expect(await canLeaveBranch(page)).toBe(true);
    const language = receipt.getByRole("combobox", { name: "Document language" });
    await language.selectOption("hi");
    await expect(receipt.getByRole("status")).toHaveText("Saved");
    await expect(language).toHaveValue("hi");
    expect(await canLeaveBranch(page)).toBe(true);
    expect(session.writes).toEqual(["POST /api/branches/pilot/collections"]);
});

test("individual consent stays protected on failure and clears after the recipient reloads", async ({ page }) => {
    let attempts = 0;
    const recipient = {
        id: "sample-recipient", relationship: "SELF", status: "ACTIVE", phoneMatchesCurrentStudent: true,
        consentType: "OPERATIONAL", consentStatus: "OPTED_IN", consentSource: "IN_PERSON", policyVersion: "sample",
    };
    await page.route("**/api/branches/pilot/whatsapp/recipients/student/*", route => route.fulfill({ json: {
        assignedSender: { id: "sample-sender", status: "ACTIVE" }, recipient: attempts > 1 ? recipient : null,
    } }));
    await page.route("**/api/branches/pilot/whatsapp/recipients", route => ++attempts === 1
        ? route.fulfill({ status: 503, json: { error: "Retry" } })
        : route.fulfill({ json: { changed: true, recipient } }));
    const session = await openWorkspace(page, "students", "PRO");
    await page.locator(".ui-student-roster .ui-record-results").getByRole("button", { name: "Actions", exact: true }).first().click();
    await page.getByRole("menuitem", { name: "WhatsApp consent" }).click();
    const dialog = page.getByRole("dialog", { name: "WhatsApp recipient and consent" });
    await dialog.getByRole("checkbox").check();
    const save = dialog.getByRole("button", { name: "Record operational consent" });
    await save.click();
    await expect(dialog.getByRole("alert")).toBeVisible();
    await stayWithDraft(page);
    await save.click();
    await expect(dialog.getByText("Operational consent active")).toBeVisible();
    expect(await canLeaveBranch(page)).toBe(true);
    expect(session.writes).toEqual(Array(2).fill("POST /api/branches/pilot/whatsapp/recipients"));
});

test("bulk consent tracks Select loaded students and clears after reset or successful submission", async ({ page }) => {
    await page.route("**/api/branches/pilot/whatsapp/recipients/bulk", route => {
        const count = route.request().postDataJSON().recipients.length;
        return route.fulfill({ json: { requestedCount: count, associatedCount: count, unchangedCount: 0, skipped: [] } });
    });
    const session = await openWorkspace(page, "students", "PRO");
    await page.getByRole("button", { name: "Tools", exact: true }).click();
    await page.getByRole("menuitem", { name: "Bulk WhatsApp consent" }).click();
    const dialog = page.getByRole("dialog", { name: "Bulk WhatsApp operational consent" });
    const select = dialog.getByRole("button", { name: "Select loaded students" });
    await select.click();
    await stayWithDraft(page);
    await dialog.getByRole("button", { name: "Clear selection" }).click();
    expect(await canLeaveBranch(page)).toBe(true);
    await select.click();
    await dialog.getByRole("combobox", { name: "Relationship for every selected student" }).click();
    await page.getByRole("option", { name: "Student", exact: true }).click();
    await dialog.getByRole("checkbox", { name: /I attest/ }).check();
    await dialog.getByRole("button", { name: /Record consent for/ }).click();
    await expect(dialog.getByText(/Bulk consent finished/)).toBeVisible();
    expect(await canLeaveBranch(page)).toBe(true);
    expect(session.writes).toEqual(["POST /api/branches/pilot/whatsapp/recipients/bulk"]);
});

test("attendance student lookup and switching scanner cameras never start a draft", async ({ page }) => {
    await page.addInitScript(() => {
        Object.defineProperty(navigator, "mediaDevices", { configurable: true, value: {
            getUserMedia: async () => new MediaStream(),
            enumerateDevices: async () => ["Front", "Rear"].map(label => ({ kind: "videoinput", deviceId: label, label })),
        } });
    });
    await page.route(/\/api\/branches\/pilot\/attendance(?:\?.*)?$/, route => route.fulfill({ json: {
        items: [], total: 0, nextCursor: null, date: "2026-09-22", today: "2026-09-22", timezone: "Asia/Kolkata",
        shifts: [], counts: { attended: 0, absent: 0, notMarked: 0, open: 0 },
    } }));
    const session = await openWorkspace(page, "attendance", "PRO");
    await page.getByRole("button", { name: "Link a student" }).click();
    const picker = page.getByRole("dialog", { name: "Link a student" });
    await picker.getByRole("searchbox").fill("Sample");
    await expect(picker.getByText("No students match this search.")).toBeVisible();
    expect(await canLeaveBranch(page)).toBe(true);
    await page.keyboard.press("Escape");
    await expect(picker).toBeHidden();
    await page.getByRole("button", { name: "Scan student card" }).click();
    const camera = page.getByRole("dialog").getByRole("combobox", { name: "Camera", exact: true });
    await camera.selectOption("Rear");
    await expect(camera).toHaveValue("Rear");
    expect(await canLeaveBranch(page)).toBe(true);
    expect(session.writes).toEqual([]);
});

test("locker lookup stays clean and an actual selection and charge stay protected through review until save", async ({ page }) => {
    const student = { id: "sample-student", name: "Sample student", status: "ACTIVE", seatAllocations: [] };
    const locker = { id: "locker-a", label: "A-17", rentals: [] };
    await page.route("**/api/branches/pilot/lockers**", route => {
        if (route.request().method() === "POST") return route.fulfill({ json: { ok: true } });
        const lookup = new URL(route.request().url()).searchParams.get("view") === "students";
        return route.fulfill({ json: { items: lookup ? [student] : [locker], total: 1, available: 1, next: null } });
    });
    const session = await openWorkspace(page, "lockers", "PRO");
    await page.getByRole("button", { name: "Issue locker" }).click();
    const dialog = page.getByRole("dialog", { name: locker.label });
    const search = dialog.getByRole("searchbox");
    const select = dialog.getByRole("button", { name: /Sample student/ });
    await search.fill("Sample");
    expect(await canLeaveBranch(page)).toBe(true);
    await select.click();
    const change = dialog.getByRole("button", { name: "Change student" });
    await expect(change).toBeVisible();
    await stayWithDraft(page);
    await change.click();
    await expect(search).toBeVisible();
    expect(await canLeaveBranch(page)).toBe(true);
    await select.click();
    await dialog.getByRole("checkbox").check();
    await dialog.getByRole("spinbutton").fill("450");
    await dialog.getByLabel("Charge through date", { exact: true }).fill("2027-01-15");
    await change.click();
    await search.fill("Sample");
    await stayWithDraft(page);
    await select.click();
    await dialog.getByRole("button", { name: "Review key handover" }).click();
    await expect(dialog.locator("time")).toHaveAttribute("datetime", "2027-01-15");
    await stayWithDraft(page);
    expect(session.writes).toEqual([]);
    await dialog.getByRole("button", { name: "Confirm key handover" }).click();
    await expect(dialog).toBeHidden();
    expect(session.writes).toEqual(["POST /api/branches/pilot/lockers"]);
    expect(await canLeaveBranch(page)).toBe(true);
});
