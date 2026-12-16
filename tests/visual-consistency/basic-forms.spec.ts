import { expect, test } from "@playwright/test";
import { canLeaveBranch, openWorkspace, stayWithDraft } from "./workspace-drafts";

test("Basic admission validates the first invalid field and a reverted edit leaves no draft", async ({ page }) => {
    const session = await openWorkspace(page, "students", "BASIC");
    await page.getByRole("button", { name: "Add student", exact: true }).click();
    const form = page.getByRole("dialog", { name: "Add a student", exact: true });
    const name = form.getByLabel("Student name", { exact: true });
    const phone = form.getByLabel("Mobile number", { exact: true });
    const submit = form.getByRole("button", { name: "Save without a seat", exact: true });
    await submit.click();
    await expect(name).toBeFocused();
    await expect(name).toHaveAccessibleDescription("Student name is required.");
    await name.fill("Sample student");
    await phone.fill("123");
    await submit.click();
    await expect(phone).toBeFocused();
    await expect(phone).toHaveAccessibleDescription("Enter a valid Indian mobile number.");
    await stayWithDraft(page);
    await phone.clear();
    await name.clear();
    expect(await canLeaveBranch(page)).toBe(true);
    await page.keyboard.press("Escape");
    await expect(form).toHaveCount(0);
    expect(await page.evaluate(() => Object.keys(sessionStorage).some(key => key.startsWith("basic-student-draft:")))).toBe(false);
    expect(session.writes).toEqual([]);
});

test("Basic edit keeps the original monthly fee link when only the name changes", async ({ page }) => {
    const bodies: unknown[] = [];
    await page.route("**/api/branches/pilot/students", route => {
        if (route.request().method() !== "PATCH") return route.fallback();
        bodies.push(route.request().postDataJSON());
        return route.fulfill({ json: { id: "student-aarav" } });
    });
    const session = await openWorkspace(page, "students/student-aarav", "BASIC");
    await page.getByRole("button", { name: "Edit details", exact: true }).click();
    const form = page.getByRole("dialog", { name: "Edit student" });
    const fee = form.getByLabel("Monthly fee", { exact: true });
    const originalFee = await fee.inputValue();
    await fee.fill(String(Number(originalFee) + 1));
    await stayWithDraft(page);
    await fee.fill(originalFee);
    expect(await canLeaveBranch(page)).toBe(true);
    await form.getByLabel("Student name", { exact: true }).fill("Updated student");
    await form.getByRole("button", { name: "Save changes" }).click();
    await expect(form).toHaveCount(0);
    expect(bodies).toEqual([{ id: "student-aarav", name: "Updated student" }]);
    expect(session.writes).toEqual(["PATCH /api/branches/pilot/students"]);
});

test("Basic setup previews valid seat numbers and keeps a collapsed shift edit protected", async ({ page }) => {
    await page.route("**/api/branches/pilot/shifts", route => route.fulfill({ json: [
        { id: "morning", name: "Morning", startTime: "06:00", endTime: "10:00", status: "ACTIVE" },
    ] }));
    const session = await openWorkspace(page, "setup", "BASIC");
    const prefix = page.getByLabel("Prefix (optional)", { exact: true });
    const seats = page.getByRole("form", { name: "Seats", exact: true });
    const start = seats.getByLabel("First seat number", { exact: true });
    await prefix.fill("A");
    await expect(seats).toContainText("A01 – A20");
    await start.fill("21");
    await expect(seats).toContainText("The last seat number cannot be lower than the first.");
    await expect(seats.getByRole("button", { name: "Add seats" })).toBeDisabled();
    await start.fill("1");
    await prefix.clear();
    expect(await canLeaveBranch(page)).toBe(true);

    const shift = page.getByRole("group", { name: "Morning", exact: true });
    const toggle = shift.locator("summary");
    await toggle.click();
    const end = shift.getByLabel("End time", { exact: true });
    await end.clear();
    await expect(shift).toContainText("Enter both times or leave both blank.");
    await toggle.click();
    await expect(end).toBeHidden();
    await stayWithDraft(page);
    await toggle.click();
    await expect(end).toHaveValue("");
    await end.fill("10:00");
    expect(await canLeaveBranch(page)).toBe(true);
    expect(session.writes).toEqual([]);
});

test("Basic restored edits preserve a newer phone and linked fee while saving the edited name", async ({ page }) => {
    const student = {
        id: "student-aarav", name: "Aarav Mehta", status: "ACTIVE", phone: "+91 98765 43210",
        monthlyFee: 1400, feeLinkedShiftId: "morning", joinedAt: "2026-08-01", seatAllocations: [],
    };
    const bodies: unknown[] = [];
    await page.route("**/api/branches/pilot/students?*", route => route.fulfill({ json: { items: [student], nextCursor: null } }));
    await page.route("**/api/branches/pilot/students", route => {
        bodies.push(route.request().postDataJSON());
        return route.fulfill({ json: student });
    });
    const session = await openWorkspace(page, "students/student-aarav", "BASIC");
    const edit = page.getByRole("button", { name: "Edit details", exact: true });
    const form = page.getByRole("dialog", { name: "Edit student" });
    const name = form.getByLabel("Student name", { exact: true });
    await edit.click();
    await name.fill("Updated student");
    await page.keyboard.press("Escape");
    await page.getByRole("alertdialog").getByRole("button", { name: "Continue", exact: true }).click();
    await expect(form).toHaveCount(0);
    student.phone = "+91 98888 76543";
    student.monthlyFee = 1750;
    await page.reload();
    await edit.click();
    await expect(name).toHaveValue("Updated student");
    await expect(form.getByLabel("Mobile number", { exact: true })).toHaveValue(student.phone);
    await expect(form.getByLabel("Monthly fee", { exact: true })).toHaveValue("1750");
    await form.getByRole("button", { name: "Save changes" }).click();
    await expect(form).toHaveCount(0);
    expect(bodies).toEqual([{ id: student.id, name: "Updated student" }]);
    expect(session.writes).toEqual(["PATCH /api/branches/pilot/students"]);
});

test("Basic setup recovery checks the edited shift ID and recognizes a saved full day", async ({ page }) => {
    const morning = { id: "morning", name: "Morning", startTime: "06:00", endTime: "10:00", status: "ACTIVE" };
    const evening = { id: "evening", name: "Evening", startTime: "17:00", endTime: "20:00", status: "ACTIVE" };
    const fullDay = { name: "All day", startTime: null, endTime: null, status: "ACTIVE" };
    let saved = false;
    await page.route("**/api/branches/pilot/shifts", route => route.fulfill({ json: saved
        ? [{ ...fullDay, id: "morning" }]
        : [morning, evening] }));
    await page.route("**/api/branches/pilot/shifts/morning", route =>
        route.fulfill({ status: 503, json: { error: "Uncertain shift response" } }));
    const session = await openWorkspace(page, "setup", "BASIC");
    const shift = page.getByRole("group", { name: "Morning", exact: true });
    await shift.locator("summary").click();
    const name = shift.getByLabel("Shift name", { exact: true });
    const start = shift.getByLabel("Start time", { exact: true });
    const end = shift.getByLabel("End time", { exact: true });
    const submit = shift.getByRole("button", { name: "Save changes" });
    const check = page.getByRole("button", { name: "Check saved operation" });
    // The request may have failed as a duplicate. Another shift is not a match.
    await name.fill(evening.name);
    await start.fill(evening.startTime);
    await end.fill(evening.endTime);
    await submit.click();
    await check.click();
    await expect(page.locator(".bp-recovery")).toContainText("The result is not confirmed.");
    await page.getByRole("button", { name: "I reviewed the records" }).click();
    await page.getByRole("alertdialog").getByRole("button", { name: "Continue", exact: true }).click();
    await expect(name).toHaveValue(evening.name);
    // A later save succeeds, but its response is lost. The API normalizes whitespace and blank times.
    await name.fill("All   day");
    await start.clear();
    await end.clear();
    await submit.click();
    saved = true;
    await check.click();
    await expect(check).toHaveCount(0);
    await expect(page.getByRole("group", { name: "All day", exact: true }).locator("summary")).toContainText("Full day");
    expect(await canLeaveBranch(page)).toBe(true);
    expect(session.writes).toEqual(["PATCH /api/branches/pilot/shifts/morning", "PATCH /api/branches/pilot/shifts/morning"]);
});
