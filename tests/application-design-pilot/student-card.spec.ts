import { refreshInterfaceLanguage } from "../browser/helpers/preferences-refresh";
import { expect, test, type Page } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";

async function open(page: Page, query: Record<string, string> = {}) {
    await page.goto(`/branch/pilot/students?${new URLSearchParams({ mode: "after", lang: "en", ...query })}`);
    await expect(page.locator('[data-record-list] [aria-busy="true"]')).toHaveCount(0);
    await expect(page.locator('[data-student-record-card]:visible').first()).toBeVisible();
    await page.evaluate(() => document.fonts.ready);
}

test("short cards keep distinct financial values and fit both narrow widths in all three languages", async ({ page }, info) => {
    test.skip(!info.project.name.startsWith("mobile"), "Focused narrow-screen card check");
    await page.route("**/api/branches/pilot/students?**", async route => {
        const response = await route.fetch(); const data = await response.json();
        data.items = data.items.map((row: { id: string }) => row.id === "student-meera" ? { ...row, phone: null } : row);
        await route.fulfill({ response, json: data });
    });
    for (const [lang, htmlLang, subtitle] of [["en", "en-IN", "3 students"], ["hi", "hi-IN", "3 छात्र"], ["hinglish", "hi-Latn-IN", "3 students"]]) {
        await open(page, { lang });
        await expect(page.locator("html")).toHaveAttribute("lang", htmlLang);
        await expect(page.locator(".ui-record-description")).toHaveText(subtitle);
        const cards = page.locator('[data-student-record-card]:visible'); await expect(cards).toHaveCount(3);
        await expect(cards.nth(0)).toContainText("2,400"); await expect(cards.nth(0)).toContainText("400");
        await expect(cards.nth(1)).toContainText("1,500");
        await expect(cards.nth(2).locator(".ui-record-card-due")).toContainText("0");
        await expect(cards.nth(2).locator(".ui-record-card-meta").first()).not.toContainText("+91");
        expect(await page.evaluate(() => document.documentElement.scrollWidth > innerWidth)).toBe(false);
        const sizes = await cards.evaluateAll(nodes => nodes.map(node => ({ height: node.getBoundingClientRect().height, overflow: node.scrollWidth > node.clientWidth, nameTap: node.querySelector(".ui-record-card-details")!.getBoundingClientRect().height, menuTap: node.querySelector('button[aria-haspopup="menu"]')!.getBoundingClientRect().height })));
        expect(sizes.every(size => !size.overflow && size.nameTap >= 44 && size.menuTap >= 44)).toBe(true);
        // Density is checked on short English records, without capping translated or long cards.
        if (lang === "en" && info.project.name === "mobile-390") expect(sizes.every(size => size.height >= 170 && size.height <= 210)).toBe(true);
    }
});

test("long names and multiple allocation pairs wrap without losing information", async ({ page }, info) => {
    test.skip(!info.project.name.startsWith("mobile"), "Focused narrow-screen card check");
    await page.route("**/api/branches/pilot/students?**", async route => {
        const response = await route.fetch(); const data = await response.json();
        data.items = data.items.map((row: { id: string; seatAllocations: Array<Record<string, unknown>> }) => row.id === "student-nisha" ? { ...row,
            name: "सिंथेटिक छात्रा आराध्या शर्मा बहुत लंबा छात्र नाम",
            seatAllocations: [...row.seatAllocations, { ...row.seatAllocations[0], id: "synthetic-extra", seat: { id: "seat-a1", label: "A1" }, shift: { id: "extended", name: "Morning extended study session" }, multiShift: { id: "bundle", name: "Full day" } }] } : row);
        await route.fulfill({ response, json: data });
    });
    await open(page, { lang: "hi" });
    const card = page.locator('[data-student-record-card]:visible').nth(1);
    await expect(card).toContainText("बहुत लंबा छात्र नाम"); await expect(card).toContainText("B2"); await expect(card).toContainText("Evening");
    await expect(card).toContainText("A1"); await expect(card).toContainText("Full day (Morning extended study session)");
    await expect(card.locator("li")).toHaveCount(2);
    expect(await card.evaluate(node => node.scrollWidth > node.clientWidth)).toBe(false);
    expect(await page.evaluate(() => document.documentElement.scrollWidth > innerWidth)).toBe(false);
});

test("name and menu work independently by keyboard and restore focus and list context", async ({ page }, info) => {
    test.skip(!info.project.name.startsWith("mobile"), "Focused narrow-screen card check");
    await open(page);
    const search = page.getByLabel("Search students by name or phone"); await search.fill("Aarav");
    await expect(page.locator('[data-student-record-card]:visible')).toHaveCount(1);
    const card = page.locator('[data-student-record-card]:visible');
    const name = card.getByRole("button", { name: "Edit Details · Aarav Mehta", exact: true });
    await name.focus(); await page.keyboard.press("Enter");
    await expect(page.getByRole("dialog", { name: "Edit student" })).toBeVisible();
    await page.keyboard.press("Escape"); await expect(name).toBeFocused();
    const menu = card.getByRole("button", { name: "Actions", exact: true });
    await menu.focus(); await page.keyboard.press("Enter"); await expect(page.getByRole("menuitem").first()).toBeFocused();
    await page.keyboard.press("Escape"); await expect(menu).toBeFocused();
    await menu.click(); await page.getByRole("menuitem", { name: "View Fees", exact: true }).click();
    await expect(page.getByRole("dialog", { name: "Aarav Mehta" })).toBeVisible();
    await page.keyboard.press("Escape"); await expect(menu).toBeFocused(); await expect(search).toHaveValue("Aarav");
    await expect(card).toContainText("A1");
    const { violations } = await new AxeBuilder({ page }).analyze();
    expect(violations.filter(item => ["serious", "critical"].includes(item.impact!))).toEqual([]);
});

test("student actions put seat allocation next to lockers and open the selected student's allocator", async ({ page }, info) => {
    test.skip(!["desktop-1440", "mobile-390"].includes(info.project.name), "Check one table and one mobile card");
    const table = info.project.name === "desktop-1440";
    await page.goto("/branch/pilot/students?mode=after&lang=en");
    if (table) await page.getByRole("button", { name: "Table view", exact: true }).click();
    const row = (student: string) => page.locator("#student-" + (table ? "table" : "grid") + "-student-" + student + ":visible");
    await row("aarav").getByRole("button", { name: "Actions", exact: true }).click();
    const items = page.getByRole("menu").getByRole("menuitem");
    await expect(items.nth(0)).toHaveAccessibleName("Allocate Seat");
    await expect(items.nth(1)).toHaveAccessibleName("Lockers");
    await expect(items.nth(2)).toHaveAccessibleName("Change Seat");
    await page.keyboard.press("Escape");
    await row("meera").getByRole("button", { name: "Actions", exact: true }).click();
    await expect(page.getByRole("menuitem", { name: "Change Seat", exact: true })).toHaveCount(0);
    await items.first().click();
    await expect(page).toHaveURL(url => url.pathname === "/branch/pilot/allocations" && url.searchParams.get("studentId") === "student-meera");
    const allocator = page.getByRole("dialog", { name: "Allocate seat", exact: true });
    await expect(allocator).toBeVisible();
    await expect(allocator).toHaveAccessibleDescription(/Meera Singh/);
});

test("restricted, readonly and inactive cards retain existing permissions and meanings", async ({ page }, info) => {
    test.skip(!info.project.name.startsWith("mobile"), "Focused narrow-screen card check");
    await open(page, { role: "restricted" });
    const cards = page.locator('[data-student-record-card]:visible');
    await expect(cards.first()).toContainText("No payment access"); await expect(cards.first()).not.toContainText("Due:");
    await cards.first().getByRole("button", { name: "Actions", exact: true }).click();
    for (const label of ["View Fees", "Allocate Seat", "Change Seat", "Lockers"]) {
        await expect(page.getByRole("menuitem", { name: label, exact: true })).toHaveCount(0);
    }
    await page.keyboard.press("Escape");
    await open(page, { role: "readonly" });
    await cards.first().getByRole("button", { name: "View Fees · Aarav Mehta", exact: true }).click();
    const fees = page.getByRole("dialog", { name: "Aarav Mehta" }); await expect(fees).toBeVisible();
    await expect(fees.getByRole("button", { name: "Collect fee", exact: true })).toBeDisabled();
    await page.keyboard.press("Escape");
    await cards.first().getByRole("button", { name: "Actions", exact: true }).click();
    await expect(page.getByRole("menuitem", { name: /Edit Details/ })).toBeDisabled();
    await expect(page.getByRole("menuitem", { name: /Allocate Seat/ })).toBeDisabled();
    await page.keyboard.press("Escape");
    await page.getByRole("button", { name: /^Inactive/ }).click();
    await expect(cards).toHaveCount(1); await expect(cards.first()).toContainText("Inactive");
    await cards.first().getByRole("button", { name: "Actions", exact: true }).click();
    await expect(page.getByRole("menuitem", { name: /Activate/ })).toBeDisabled();
    await expect(page.getByRole("menuitem", { name: /Allocate Seat.*Reactivate this student before assigning a seat/ })).toBeDisabled();
    await expect(page.getByRole("menuitem", { name: "Change Seat", exact: true })).toHaveCount(0);
});

test("Edit keeps validation, language access, primary Save and blocked dismissal while saving", async ({ page }, info) => {
    test.skip(!info.project.name.startsWith("mobile"), "Focused narrow-screen card check");
    let release: (() => void) | undefined; let pending = false;
    await page.route("**/api/branches/pilot/students", async route => {
        if (route.request().method() === "PATCH") {
            pending = true; await new Promise<void>(resolve => { release = resolve; });
        }
        await route.continue();
    });
    await open(page);
    await page.locator('[data-student-record-card]:visible').first().getByRole("button", { name: "Edit Details · Aarav Mehta", exact: true }).click();
    const dialog = page.getByRole("dialog"); const name = dialog.locator("#edit-student-name"); const save = dialog.getByRole("button", { name: "Save Changes", exact: true });
    await expect(save).toBeDisabled(); await name.fill(""); await save.click();
    await expect(name).toHaveAttribute("aria-invalid", "true");
    await name.fill("Aarav retained review draft"); await expect(save).toBeEnabled();
    expect(await save.getAttribute("class")).toContain("--ui-button-primary-bg");
    expect(await dialog.getByRole("button", { name: "Cancel", exact: true }).getAttribute("class")).toContain("--ui-button-secondary-bg");
    await refreshInterfaceLanguage(page, "hi");
    await expect(name).toHaveValue("Aarav retained review draft");
    await refreshInterfaceLanguage(page, "en");
    await expect(dialog).toHaveAccessibleName("Edit student");
    expect(await page.locator("#root").evaluate(node => (node as HTMLElement).inert)).toBe(true);
    expect(await dialog.evaluate(node => node.scrollWidth > node.clientWidth)).toBe(false);
    await save.click(); await expect.poll(() => pending).toBe(true); await expect(dialog).toHaveAttribute("aria-busy", "true");
    await expect(dialog.getByRole("button", { name: "Cancel", exact: true })).toBeDisabled(); await page.keyboard.press("Escape"); await expect(dialog).toBeVisible();
    await refreshInterfaceLanguage(page, "hinglish"); await expect(name).toHaveValue("Aarav retained review draft");
    release!(); await expect(dialog).toHaveCount(0);
    await expect(page.locator('[data-student-record-card]:visible').first()).toContainText("Aarav retained review draft");
});

test("QR seating refresh discards a stale selection and reloads capacity after another operator claims the seat", async ({ page }, info) => {
    await page.context().route("**/*", route => {
        const url = new URL(route.request().url());
        return url.hostname === "127.0.0.1" ? route.continue() : route.abort();
    });
    let occupied = false, finished = false;
    const writes: string[] = [];
    await page.route("**/api/branches/pilot/admissions", async route => {
        if (route.request().method() === "POST") {
            const command = route.request().postDataJSON();
            writes.push(command.action + ":" + command.seatId);
            if (command.seatId === "qr-a") {
                occupied = true;
                await route.fulfill({ status: 409, json: { error: "Seat or shift unavailable." } });
            } else {
                finished = true;
                await route.fulfill({ json: { status: "APPROVED" } });
            }
        } else {
            await route.fulfill({ json: { link: null, defaultFee: 0, defaultAdmissionFee: 0, nextCursor: null,
                rows: finished ? [] : [{ id: "app-qr", name: "Synthetic QR member", studentId: "qr-member", phone: null,
                    preference: null, status: "NEEDS_SEAT", possibleMatches: [] }] } });
        }
    });
    await page.route("**/api/branches/pilot/shifts/capacity?studentId=qr-member", route => route.fulfill({ json: [{
        type: "PRIMARY", shiftId: "qr-shift", name: "QR Evening", startTime: "16:00", endTime: "20:00", price: 100,
        isReserved: false, totalSeats: 2, used: occupied ? 1 : 0, available: occupied ? 1 : 2,
        occupancyPercent: occupied ? 50 : 0, isFull: false, studentAlreadyAllocated: false,
    }] }));
    await page.route("**/api/branches/pilot/shifts/qr-shift/seat-map**", route => route.fulfill({ json: {
        shiftId: "qr-shift", shiftName: "QR Evening", isReserved: false, totalSeats: 2, occupiedCount: occupied ? 1 : 0,
        availableCount: occupied ? 1 : 2, seats: [{ seatId: "qr-a", label: "QA1", occupied, occupiedBy: null },
            { seatId: "qr-b", label: "QA2", occupied: false, occupiedBy: null }],
    } }));
    await page.goto("/branch/pilot/students?mode=after&lang=en");
    if (info.project.name.startsWith("mobile")) {
        await page.getByRole("button", { name: "Tools", exact: true }).click();
        await page.getByRole("menuitem", { name: "QR applications" }).click();
    } else {
        await page.getByRole("button", { name: "QR applications" }).click();
    }
    const dialog = page.getByRole("dialog", { name: "QR applications" });
    await dialog.getByRole("button", { name: /Synthetic QR member/ }).click();
    const shift = dialog.getByRole("button", { name: /QR Evening/ });
    await shift.click();
    await dialog.getByRole("button", { name: "Seat QA1", exact: true }).click();
    await dialog.getByRole("button", { name: "Assign seat" }).click();
    await expect(dialog.getByRole("alert")).toContainText("Seat assignment could not be confirmed");
    await dialog.getByRole("button", { name: "Refresh" }).click();
    await expect(shift).toHaveAttribute("aria-pressed", "false");
    await shift.click();
    await expect(dialog.getByRole("button", { name: /Seat QA1, Occupied/i })).toBeDisabled();
    await dialog.getByRole("button", { name: "Seat QA2", exact: true }).click();
    await dialog.getByRole("button", { name: "Assign seat" }).click();
    await expect(dialog.getByText("No applications awaiting review or seating.")).toBeVisible();
    expect(writes).toEqual(["seat:qr-a", "seat:qr-b"]);
});
