import { reviewEvidencePath } from "../browser/helpers/review-evidence";
import fs from "node:fs";
import { expect, test } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";

const evidence = reviewEvidencePath("docs/redesign/application-rollout-evidence/attendance");
const day = "2026-09-28";
const rows = [
    { id: "student-aarav", name: "Aarav Mehta", phone: "+919876543210", status: "ACTIVE", attendance: "NOT_MARKED", mark: null, visits: [], openVisit: null, currentAllocations: [{ seat: "A3", shift: "Morning" }] },
    { id: "student-nisha", name: "Nisha Verma", phone: "+919876543211", status: "ACTIVE", attendance: "PRESENT", mark: { date: day, status: "PRESENT", version: 1, note: null, correctedAt: null, updatedAt: `${day}T04:00:00.000Z`, source: "MANUAL", actor: { name: "Ananya Sharma" } }, visits: [], openVisit: { id: "visit-nisha", date: day, timezone: "Asia/Kolkata", checkIn: `${day}T04:00:00.000Z`, checkOut: null, version: 1, source: "MANUAL", note: null, correctedAt: null, voidedAt: null, actor: { name: "Ananya Sharma" } }, currentAllocations: [{ seat: "B1", shift: "Morning" }] },
];

test("real attendance route retains roster, confirmation, and compact history", async ({ page }, info) => {
    const errors: string[] = [];
    page.on("pageerror", error => errors.push(error.message));
    const commands: Record<string, unknown>[] = [];
    await page.route(/\/api\/branches\/pilot\/attendance(?:\?.*)?$/, async route => {
        const request = route.request();
        if (request.method() === "POST") {
            commands.push(request.postDataJSON() as Record<string, unknown>);
            await route.fulfill({ json: { message: "Attendance recorded." } });
            return;
        }
        const url = new URL(request.url());
        if (url.searchParams.has("studentId")) {
            await route.fulfill({ json: { student: { id: "student-aarav", name: "Aarav Mehta", status: "ACTIVE" }, today: day, from: day, to: day, timezone: "Asia/Kolkata", marks: [], visits: [], audits: [], nextCursor: null, auditNextCursor: null, qr: null } });
            return;
        }
        await route.fulfill({ json: { items: rows, total: 2, nextCursor: null, date: day, today: day, timezone: "Asia/Kolkata", shifts: [{ id: "shift-morning", name: "Morning" }], counts: { attended: 1, absent: 0, notMarked: 1, open: 1 } } });
    });
    await page.goto("/branch/pilot/attendance?mode=after&lang=en");
    await expect(page.getByRole("heading", { name: "Attendance", level: 1 })).toBeVisible();
    await expect(page.locator(".ui-record-card:visible")).toHaveCount(2);
    if (info.project.name === "mobile-390") expect((await page.locator(".ui-record-card:visible").first().boundingBox())!.y).toBeLessThan(640);
    expect(await page.evaluate(() => document.documentElement.scrollWidth > innerWidth)).toBe(false);
    fs.mkdirSync(evidence, { recursive: true });
    await page.evaluate(() => document.fonts.ready);
    await page.screenshot({ path: `${evidence}/attendance-${info.project.name}.png`, animations: "disabled" });
    await page.locator(".ui-record-card:visible").first().screenshot({ path: `${evidence}/attendance-card-${info.project.name}.png`, animations: "disabled" });
    await expect(page.getByRole("button", { name: "Scan student card" })).toBeVisible();
    await expect(page.getByRole("heading", { name: "First visit only" })).toBeVisible();
    await expect(page.getByRole("heading", { name: "Every visit" })).toBeVisible();
    const reception = page.getByRole("link", { name: /Show reception QR/ });
    await expect(reception).toHaveAttribute("href", "/student-attendance/reception/pilot");
    await expect(reception).toHaveAttribute("target", "_blank");
    await page.getByRole("button", { name: "Link a student" }).click();
    const picker = page.getByRole("dialog", { name: "Link a student" });
    await expect(picker.getByRole("searchbox")).toBeFocused();
    await page.keyboard.press("Escape");
    await expect(picker).toBeHidden();
    await expect(page.getByRole("button", { name: "Link a student" })).toBeFocused();
    expect(commands).toHaveLength(0);
    await page.locator('.ui-record-card:visible').first().getByRole("button", { name: "Mark Present" }).click();
    const dialog = page.getByRole("dialog");
    await expect(dialog).toBeVisible();
    await expect(dialog.getByText("Mark Present", { exact: true })).toBeVisible();
    await expect(dialog.getByText(rows[0].name, { exact: true })).toBeVisible();
    expect(await dialog.evaluate(element => element.contains(document.activeElement))).toBe(true);
    await dialog.getByRole("button", { name: "Confirm" }).click();
    await expect.poll(() => commands.length).toBe(1);
    expect(commands[0]).toMatchObject({ kind: "MARK", status: "PRESENT" });
    await page.locator('.ui-record-card:visible').first().getByRole("button", { name: "History & QR" }).click();
    await expect(page.getByRole("dialog")).toBeVisible();
    for (const [lang, htmlLang] of [["hi", "hi-IN"], ["hinglish", "hi-Latn-IN"]] as const) {
        await page.goto(`/branch/pilot/attendance?mode=after&lang=${lang}`);
        await expect(page.locator("html")).toHaveAttribute("lang", htmlLang);
        await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
    }
    if (info.project.name === "mobile-390") {
        await page.setViewportSize({ width: 320, height: 800 });
        await page.goto("/branch/pilot/attendance?mode=after&lang=en");
        await expect(page.locator(".ui-record-card:visible")).toHaveCount(2);
        expect(await page.evaluate(() => document.documentElement.scrollWidth > innerWidth)).toBe(false);
    }
    const { violations } = await new AxeBuilder({ page }).analyze();
    expect(violations.filter(item => ["serious", "critical"].includes(item.impact!))).toEqual([]);
    expect(errors).toEqual([]);
});

test("member access removal restores focus on cancel and retries only the selected student", async ({ page, context }, info) => {
    const student = { ...rows[0], name: "Sample " + "Student".repeat(6) };
    const removals: unknown[] = [];
    const statusReads: (string | null)[] = [];
    await context.route("**/*", route =>
        new URL(route.request().url()).hostname === "127.0.0.1" ? route.continue() : route.abort()
    );
    await page.route("**/api/branches/pilot/attendance?*", route => route.fulfill({ json: {
        items: [student], total: 1, nextCursor: null, date: day, today: day, timezone: "Asia/Kolkata", shifts: [],
        counts: { attended: 0, absent: 0, notMarked: 1, open: 0 },
    } }));
    await page.route("**/api/branches/pilot/attendance/reception**", route => {
        const request = route.request();
        if (request.method() === "GET") {
            statusReads.push(new URL(request.url()).searchParams.get("studentId"));
            return route.fulfill({ json: { status: removals.length < 2 ? "linked" : "none" } });
        }
        removals.push(request.postDataJSON());
        return removals.length === 1
            ? route.fulfill({ status: 503, json: { error: "Attendance unavailable" } })
            : route.fulfill({ json: { revoked: true } });
    });
    await page.goto("/branch/pilot/attendance?mode=after&lang=en");
    await page.getByRole("button", { name: "Link a student" }).click();
    const picker = page.getByRole("dialog", { name: "Link a student" });
    await picker.getByRole("searchbox").fill("Sample");
    await picker.getByRole("button", { name: /Sample Student/ }).click();
    await expect(picker.getByRole("heading", { name: student.name })).toBeFocused();
    const trigger = picker.getByRole("button", { name: "Remove member access", exact: true });
    await picker.getByText("Manage account access", { exact: true }).click();
    await trigger.click();

    const dialog = page.getByRole("alertdialog", { name: "Remove member access" });
    const cancel = dialog.getByRole("button", { name: "Cancel", exact: true });
    await expect(cancel).toBeFocused();
    await expect(dialog.getByText(student.name, { exact: true })).toBeVisible();
    await expect(dialog).toContainText("This student will lose self check-in access.");
    await cancel.click();
    await expect(dialog).toHaveCount(0);
    await expect(trigger).toBeFocused();
    expect(removals).toEqual([]);

    const initialReads = statusReads.length;
    await trigger.click();
    const confirm = dialog.getByRole("button", { name: "Remove member access", exact: true });
    await confirm.click();
    await expect(dialog.getByRole("alert")).toHaveText("Attendance unavailable");
    await expect(confirm).toBeEnabled();
    expect(statusReads.slice(initialReads)).toEqual([student.id]);
    const command = { kind: "REVOKE", studentId: student.id, expectedStatus: "linked" };
    expect(removals).toEqual([command]);
    expect(await dialog.evaluate(node => node.scrollWidth <= node.clientWidth + 1)).toBe(true);
    await dialog.screenshot({ path: info.outputPath("member-removal-retry.png"), animations: "disabled" });

    await confirm.click();
    await expect(dialog).toHaveCount(0);
    await expect(picker.getByText("No account linked.", { exact: true })).toBeFocused();
    await expect(picker.getByRole("button", { name: "Create account invitation" })).toBeVisible();
    expect(removals).toEqual([command, command]);
});

test("a changed invitation returns focus to the refreshed account status without retrying removal", async ({ page, context }) => {
    const attempts: unknown[] = [];
    const conflict = "The account status changed. Check the latest status before trying again.";
    await context.route("**/*", route =>
        new URL(route.request().url()).hostname === "127.0.0.1" ? route.continue() : route.abort()
    );
    await page.route("**/api/branches/pilot/attendance?*", route => route.fulfill({ json: {
        items: [rows[0]], total: 1, nextCursor: null, date: day, today: day, timezone: "Asia/Kolkata", shifts: [],
        counts: { attended: 0, absent: 0, notMarked: 1, open: 0 },
    } }));
    await page.route("**/api/branches/pilot/attendance/reception**", route => {
        if (route.request().method() === "GET") {
            return route.fulfill({ json: { status: attempts.length ? "linked" : "pending" } });
        }
        attempts.push(route.request().postDataJSON());
        return route.fulfill({ status: 409, json: { error: conflict } });
    });
    await page.goto("/branch/pilot/attendance?mode=after&lang=en");
    await page.getByRole("button", { name: "Link a student" }).click();
    const picker = page.getByRole("dialog", { name: "Link a student" });
    await picker.getByRole("searchbox").fill("Aarav");
    await picker.getByRole("button", { name: /Aarav Mehta/ }).click();
    await picker.getByText("Manage invitation", { exact: true }).click();
    await picker.getByRole("button", { name: "Cancel account invitation" }).click();
    const confirmation = page.getByRole("alertdialog");
    await expect(confirmation).toContainText("The student will need a new invitation to link their account.");
    await confirmation.getByRole("button", { name: "Cancel account invitation", exact: true }).click();
    await expect(confirmation).toHaveCount(0);
    await expect(picker.getByText("Student account linked.", { exact: true })).toBeFocused();
    await expect(picker.getByText("Manage account access", { exact: true })).toBeVisible();
    await expect(picker.getByRole("alert")).toHaveText(conflict);
    expect(attempts).toEqual([{ kind: "REVOKE", studentId: rows[0].id, expectedStatus: "pending" }]);
});
