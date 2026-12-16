import { expect, test, type Page, type TestInfo } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";
import { canLeaveBranch, openWorkspace } from "./workspace-drafts";

const browserErrors = new WeakMap<Page, string[]>();
const nativeDialogs = new WeakMap<Page, string[]>();

const basic = "?mode=after&lang=en&plan=BASIC&legacy=1";
const draftName = "Synthetic retained draft";
const draftKey = "basic-student-draft:v1:pilot-owner:pilot:new";
const operationKey = "basic-operation:v1:pilot-owner:pilot";

async function capture(page: Page, info: TestInfo, name: string) {
    await page.evaluate(() => document.fonts.ready);
    expect(await page.evaluate(() => document.documentElement.scrollWidth > innerWidth)).toBe(false);
    await page.screenshot({ path: info.outputPath(`${name}.png`), animations: "disabled", fullPage: true });
}
async function readyBasic(page: Page, area: string) {
    await page.goto(`/branch/pilot/${area}${basic}`);
    await expect(page.locator("#bp-main")).toHaveAttribute("aria-busy", "false");
}
async function basicLink(page: Page, href: string) {
    const link = () => page.locator(`a[href*="${href}"]:visible`).first();
    if (!await link().count()) await page.getByRole("button", { name: "Open navigation", exact: true }).click();
    return link();
}
async function closeNavigation(page: Page) {
    const drawer = page.getByRole("dialog", { name: "Branch navigation", exact: true });
    if (await drawer.isVisible()) await drawer.getByRole("button", { name: "Close navigation", exact: true }).click();
}
async function setupDraft(page: Page) {
    await readyBasic(page, "setup");
    await page.getByRole("textbox", { name: "Library name", exact: true }).fill(draftName);
}
const cancel = (page: Page) => page.getByRole("alertdialog").getByRole("button", { name: "Cancel", exact: true }).click();
const approve = (page: Page) => page.getByRole("alertdialog").getByRole("button", { name: "Continue", exact: true }).click();

test.beforeEach(async ({ context, page }) => {
    const errors: string[] = [], dialogs: string[] = [];
    browserErrors.set(page, errors); nativeDialogs.set(page, dialogs);
    page.on("pageerror", error => errors.push(error.message));
    page.on("dialog", async dialog => { dialogs.push(dialog.type()); await dialog.dismiss(); });
    await context.route("**/*", route => new URL(route.request().url()).hostname === "127.0.0.1" ? route.continue() : route.abort());
    await page.route("**/api/branches/pilot", route => route.request().method() === "GET" ? route.fulfill({ json: {
        id: "pilot", name: "Shanti Study Library", organizationId: "org-pilot", defaultFee: 1400, defaultAdmissionFee: 0,
    } }) : route.fallback());
    await page.route("**/api/branches/pilot/basic-overview", route => route.fulfill({ json: {
        branchId: "pilot", today: "2026-09-22", activeStudents: 3,
        money: { collectedThisMonth: 1900, pendingDues: 2400 },
    } }));
    await page.route("**/api/branches/pilot/shifts", async route => {
        // The local fixture can reset a pooled connection between browser tests.
        // Retry only the read. HTTP errors and all UI assertions still surface.
        const response = await route.fetch({ maxRetries: route.request().method() === "GET" ? 2 : 0 });
        const rows = await response.json();
        await route.fulfill({ response, json: rows.map((row: object) => ({ ...row, status: "ACTIVE" })) });
    });
});

test.afterEach(async ({ page }) => {
    expect(browserErrors.get(page)).toEqual([]);
    expect(nativeDialogs.get(page)).toEqual([]);
});

for (const area of ["fees", "setup", "students/student-aarav"]) test(`${area} keeps the selected cold loading and error canvas`, async ({ page }, info) => {
        for (const boundary of ["loading", "error"]) {
            await page.goto(`/branch/pilot/${area}?mode=after&lang=en&boundary=${boundary}`);
            await expect(page.locator('[data-app-design-pilot="workspace"]')).toBeVisible();
            await expect.poll(() => page.evaluate(() => getComputedStyle(document.body).backgroundColor)).toBe("rgb(247, 248, 246)");
            await expect(page.getByText("Synthetic internal detail")).toHaveCount(0);
            await capture(page, info, `${area.replaceAll("/", "-")}-${boundary}`);
        }
});

test("initial access loading and failure stay themed, fail closed, and retry", async ({ page }, info) => {
    let release: (() => void) | undefined;
    let failed = true;
    await page.route("**/api/branches/pilot/access", async route => {
        if (!failed) return route.continue();
        await new Promise<void>(resolve => { release = resolve; });
        await route.fulfill({ status: 503, json: { error: "Synthetic access failure" } });
    });
    await page.goto("/branch/pilot/students?mode=after&lang=en");
    await expect(page.getByRole("status")).toContainText("Loading workspace");
    await expect(page.locator('[data-app-design-pilot="workspace"]')).toBeVisible();
    await expect(page.getByRole("button", { name: "Retry" })).toHaveCount(0);
    await expect(page.getByRole("button", { name: "Add student", exact: true })).toHaveCount(0);
    await expect.poll(() => Boolean(release)).toBe(true);
    release!();
    const retry = page.getByRole("button", { name: "Retry", exact: true });
    await expect(retry).toBeVisible();
    await expect(page.getByRole("alert")).toContainText("Access could not be refreshed");
    await expect.poll(() => page.evaluate(() => getComputedStyle(document.body).backgroundColor)).toBe("rgb(247, 248, 246)");
    if (info.project.name.startsWith("mobile")) expect((await retry.boundingBox())!.height).toBeGreaterThanOrEqual(44);
    await capture(page, info, "access-error");
    failed = false;
    await retry.click();
    await expect(page.getByRole("button", { name: "Add student", exact: true })).toBeVisible();
});

test("admission has a distinct primary action and import choices meet touch sizing", async ({ page }, info) => {
    await page.goto("/branch/pilot/students?mode=after&lang=en");
    await page.getByRole("button", { name: "Add student", exact: true }).click();
    const submit = page.locator('button[form="add-student-form"]');
    await expect(submit).toHaveClass(/ui-button-primary-bg/);
    const form = page.getByRole("dialog");
    expect(await submit.evaluate(element => getComputedStyle(element).backgroundColor)).not.toBe(await form.getByRole("button", { name: "Cancel", exact: true }).evaluate(element => getComputedStyle(element).backgroundColor));
    await capture(page, info, "admission-primary");
    await page.keyboard.press("Escape");
    await page.goto("/branch/pilot/onboarding/import?mode=after&lang=en");
    for (const name of ["Upload file", "Paste table"]) {
        const choice = page.getByRole("button", { name, exact: true });
        await expect(choice).toBeVisible();
        expect((await choice.boundingBox())!.height).toBeGreaterThanOrEqual(44);
        await choice.click();
        await expect(choice).toHaveAttribute("aria-pressed", "true");
    }
    await capture(page, info, "import-source");
});

test("seat summaries translate complete messages and preserve stored shift names", async ({ page }, info) => {
    for (const lang of ["hi", "hinglish"]) {
        await page.goto(`/branch/pilot/seats?mode=after&lang=${lang}`);
        const main = page.getByRole("main");
        await main.locator("details").filter({ hasText: lang === "hi" ? "क्षमता का विवरण" : "Capacity ka vivaran" }).locator("summary").click();
        await expect(main).toContainText(lang === "hi" ? "स्लॉट का उपयोग" : "Slots ka use");
        await expect(main).toContainText(lang === "hi" ? "कुल 8" : "Kul 8");
        await expect(main).toContainText("Morning");
        if (lang === "hi") await expect(main.locator("article").first()).not.toContainText(/Allocated|Available|No active allocation/);
        await expect(main).not.toContainText(/loaded shift slots used|loaded active slots|Slot use|loaded unallocated seats/);
        await capture(page, info, `seats-${lang}`);
    }
});

test("mobile dashboard controls fit touch targets inside the named matrix scroll area", async ({ page }, info) => {
    test.skip(!info.project.name.startsWith("mobile"), "Touch target checks apply to mobile widths.");
    await page.goto("/branch/pilot?mode=after&lang=en");
    await expect(page.locator(".rd-heatmap button").first()).toBeVisible();
    const undersized = await page.locator(".reference-dashboard").evaluate(root => Array.from(root.querySelectorAll("button,a[href],summary,select")).flatMap(element => {
        const box = element.getBoundingClientRect();
        if (!box.width || !box.height || getComputedStyle(element).visibility === "hidden") return [];
        return box.height < 43.9 || box.width < 43.9 ? [{ text: element.textContent, width: box.width, height: box.height }] : [];
    }));
    expect(undersized).toEqual([]);
    const matrix = page.getByRole("tabpanel", { name: "This week" });
    await expect(matrix).toHaveAttribute("tabindex", "0");
    expect(await matrix.evaluate(element => element.scrollWidth > element.clientWidth)).toBe(true);
    await page.locator(".rd-heatmap button").last().click();
    await expect(page.locator(".rd-cell-detail")).toBeVisible();
    await page.getByRole("tab", { name: "This week" }).focus();
    await page.keyboard.press("ArrowRight");
    await expect(page.getByRole("tab", { name: "Seat map" })).toHaveAttribute("aria-selected", "true");
    await page.getByRole("tab", { name: "This week" }).click();
    await capture(page, info, "dashboard-touch");
});

async function chooseBasicStudent(page: Page, name: string) {
    const student = page.getByRole("combobox", { name: "Student", exact: true });
    await student.click();
    // An option may also include a phone number for distinguishing names.
    await page.getByRole("listbox", { name: "Student", exact: true }).getByRole("option", { name }).click();
    await expect(student).toHaveText(name);
    await expect(student).toHaveAttribute("aria-expanded", "false");
}

async function largeBasicMap(page: Page) {
    const seats = Array.from({ length: 120 }, (_, i) => ({
        seatId: `seat-${i + 1}`, label: String(i + 1), occupied: i === 1, occupiedBy: null,
        repairReason: i === 2 ? "Loose leg" : null, repairRevision: 1, hasActiveAllocation: i === 1,
    }));
    await page.route("**/api/branches/pilot/shifts/*/seat-map*", route => route.fulfill({
        json: { seats, availableCount: 118, totalSeats: seats.length },
    }));
    await readyBasic(page, "seats");
}

test("Basic student filters survive a profile visit and never prompt on navigation", async ({ page }) => {
    await readyBasic(page, "students");
    const query = page.getByRole("textbox", { name: "Search students" });
    const inactive = page.getByRole("button", { name: /^Inactive\s*1$/ });
    await inactive.click();
    await query.fill("+91 97777 66554");
    const rows = page.locator(".bp-student-row");
    await expect(rows).toHaveCount(1);
    await expect(rows).toContainText("Ravi Kumar");
    await rows.first().click();
    await expect(page.getByRole("heading", { name: "Ravi Kumar" })).toBeVisible();
    await page.getByRole("button", { name: "All students", exact: true }).click();
    await expect(query).toHaveValue("+91 97777 66554");
    await expect(inactive).toHaveAttribute("aria-pressed", "true");
    await query.fill("No result");
    await page.getByRole("button", { name: "Clear filters", exact: true }).click();
    await expect(rows).toHaveCount(4);
    expect(await canLeaveBranch(page)).toBe(true);
});

test("Basic seat selection from overview requires a single confirmation to leave", async ({ page }) => {
    await page.route("**/api/branches/pilot/shifts/*/seat-map*", route => route.fulfill({ json: {
        seats: [{ seatId: "available", label: "B5", occupied: false, occupiedBy: null }],
        totalSeats: 1, availableCount: 1,
    } }));
    await page.goto("/branch/pilot" + basic);
    const seat = page.getByRole("button", { name: "Seat B5, Available", exact: true });
    await seat.click();
    await expect(page.locator(".bp-chosen-seat")).toContainText("B5");
    await expect(seat).toHaveAttribute("aria-pressed", "true");
    const link = await basicLink(page, "/students");
    await link.click();
    await cancel(page);
    await expect(seat).toHaveAttribute("aria-pressed", "true");
    await link.click();
    await approve(page);
    await expect(page.getByRole("heading", { name: "Your students" })).toBeVisible();
    await expect(page.getByRole("alertdialog")).toHaveCount(0);
});

async function basicBundleFixture(page: Page) {
    const shifts = [
        ["Morning", "06:00", "12:00"], ["Afternoon", "12:00", "18:00"], ["Evening", "18:00", "22:00"],
        ["Late afternoon", "17:00", "19:00"], ["Full day", "00:00", "00:00"],
    ].map(([name, startTime, endTime]) => ({ id: name.toLowerCase().replace(" ", "-"), name, startTime, endTime, status: "ACTIVE" }));
    const multiShift = { id: "bundle", name: "Morning + Afternoon" };
    const student = {
        id: "meera", name: "Meera Singh", status: "ACTIVE", monthlyFee: 1000,
        seatAllocations: shifts.slice(0, 2).map(shift => ({
            id: "allocation-" + shift.id, seat: { id: "a1", label: "A1" }, seatId: "a1",
            shift, shiftId: shift.id, multiShift, multiShiftId: multiShift.id, endDate: null,
        })),
    };
    await page.route("**/api/branches/pilot/shifts", route => route.fulfill({ json: shifts }));
    await page.route("**/api/branches/pilot/students?*", route => route.fulfill({ json: { items: [student], nextCursor: null } }));
    await page.route("**/api/branches/pilot/shifts/*/seat-map*", route => {
        const params = new URL(route.request().url()).searchParams;
        const moving = params.has("multiShiftId") || params.has("excludeAllocationIds");
        return route.fulfill({ json: {
            seats: [{ seatId: "b5", label: "B5", occupied: moving, occupiedBy: null }],
            totalSeats: 1, availableCount: moving ? 0 : 1,
        } });
    });
    const writes: { method: string; body: unknown }[] = [];
    await page.route(/\/api\/(?:branches\/pilot\/)?seat-allocations(?:\/|$)/, route => {
        const request = route.request();
        if (request.method() === "GET") return route.fallback();
        writes.push({ method: request.method(), body: request.postDataJSON() });
        return route.fulfill({ status: 201, json: { id: "assigned" } });
    });
    const allocation = page.getByRole("combobox", { name: "Allocation to change" });
    const evening = page.getByRole("button", { name: /^Evening/ });
    async function beginMove() {
        await allocation.click();
        await page.getByRole("option", { name: "A1 · Morning + Afternoon" }).click();
        await expect(evening).toBeDisabled();
        await expect(page.getByRole("button", { name: "Seat B5, Occupied" })).toBeDisabled();
    }
    return { beginMove, allocation, evening, writes, student };
}

test("Basic leaves a bundled move behind when opening Evening availability from Overview", async ({ page }) => {
    const { beginMove, allocation, evening, writes } = await basicBundleFixture(page);
    await page.goto("/branch/pilot" + basic);
    await page.getByRole("link", { name: /Available seats · Morning/ }).click();
    await chooseBasicStudent(page, "Meera Singh");
    await beginMove();
    await page.goBack();
    await expect(page.getByRole("heading", { name: "Your library overview" })).toBeVisible();
    await evening.click();
    await page.getByRole("link", { name: /Available seats · Evening/ }).click();
    await expect(page.getByRole("combobox", { name: "Student", exact: true })).toHaveText("Choose a student");
    await expect(allocation).toHaveCount(0);
    await expect(evening).toHaveAttribute("aria-pressed", "true");
    await chooseBasicStudent(page, "Meera Singh");
    await expect(allocation).toHaveText("Add a shift and keep current seats");
    await page.getByRole("button", { name: "Seat B5, Available" }).click();
    await expect(page.locator(".bp-chosen-seat")).toContainText("Evening");
    expect(writes).toEqual([]);
    await page.getByRole("button", { name: "Assign seat", exact: true }).click();
    await expect(page.getByText("Seat assignment confirmed.", { exact: true })).toBeVisible();
    expect(writes).toEqual([{ method: "POST", body: {
        branchId: "pilot", studentId: "meera", seatId: "b5", shiftIds: ["evening"],
    } }]);
});

test("Basic clears a previous move on profile re-entry and browser Back and Forward", async ({ page }) => {
    const { beginMove, allocation, evening, writes } = await basicBundleFixture(page);
    await readyBasic(page, "students/meera");
    const open = page.getByRole("button", { name: "Choose or change a seat" });
    await open.click();
    await beginMove();
    await page.getByRole("button", { name: "Review student fees" }).click();
    await open.click();
    await expect(allocation).toHaveText("Add a shift and keep current seats");
    await beginMove();
    await page.goBack();
    await expect(open).toBeVisible();
    await page.goForward();
    await expect(page.getByRole("combobox", { name: "Student", exact: true })).toHaveText("Choose a student");
    await expect(allocation).toHaveCount(0);
    await expect(evening).toBeEnabled();
    expect(writes).toEqual([]);
});

test("Basic preserves the selected bundle when a roster refresh reorders its shifts", async ({ page }) => {
    const { beginMove, allocation, evening, writes, student } = await basicBundleFixture(page);
    let reordered = false;
    await page.route("**/api/branches/pilot/access", async route => {
        const response = await route.fetch({ maxRetries: 2 });
        const access = await response.json();
        if (reordered) access.branchName = "Renamed library";
        await route.fulfill({ response, json: access });
    });
    await readyBasic(page, "seats");
    await chooseBasicStudent(page, "Meera Singh");
    await beginMove();
    student.seatAllocations.reverse();
    student.name = "Meera Joshi";
    reordered = true;
    await page.evaluate(() => window.dispatchEvent(new Event("billing-access-changed")));
    await expect(page.getByRole("combobox", { name: "Student", exact: true })).toHaveText("Meera Joshi");
    await expect(allocation).toHaveText("A1 · Morning + Afternoon");
    await expect(evening).toBeDisabled();
    await allocation.click();
    await expect(page.getByRole("option", { name: "A1 · Morning + Afternoon" })).toHaveCount(1);
    expect(writes).toEqual([]);
});

test("Basic blocks overlapping student shifts but permits adjacent times", async ({ page }) => {
    const { evening, writes } = await basicBundleFixture(page);
    await readyBasic(page, "seats");
    await chooseBasicStudent(page, "Meera Singh");
    const pick = page.getByRole("button", { name: "Seat B5, Available" });
    const assign = page.getByRole("button", { name: "Assign seat", exact: true });
    await page.getByRole("button", { name: /^Late afternoon/ }).click();
    await pick.click();
    await expect(page.getByText(/seat in Afternoon overlaps the selected time/)).toBeVisible();
    await expect(assign).toBeDisabled();
    await page.getByRole("button", { name: /^Full day/ }).click();
    await pick.click();
    await expect(assign).toBeDisabled();
    await evening.click();
    await pick.click();
    await expect(assign).toBeEnabled();
    expect(writes).toEqual([]);
});

test("Basic refreshes an occupied seat after a rejection before the next assignment", async ({ page }) => {
    const { evening } = await basicBundleFixture(page);
    const attempts: string[] = [];
    await page.route("**/api/branches/pilot/shifts/*/seat-map*", route => route.fulfill({ json: {
        seats: [
            { seatId: "b5", label: "B5", occupied: attempts.length > 0, occupiedBy: null },
            { seatId: "c2", label: "C2", occupied: attempts.length > 1, occupiedBy: null },
        ], totalSeats: 2, availableCount: 2 - attempts.length,
    } }));
    await page.route("**/api/branches/pilot/seat-allocations", route => {
        attempts.push(route.request().postDataJSON().seatId);
        return attempts.length === 1
            ? route.fulfill({ status: 400, json: { error: "Seat is already occupied during this time" } })
            : route.fulfill({ status: 201, json: [{ id: "new-assignment" }] });
    });
    await readyBasic(page, "seats");
    await chooseBasicStudent(page, "Meera Singh");
    await evening.click();
    await page.getByRole("button", { name: "Seat B5, Available" }).click();
    const assign = page.getByRole("button", { name: "Assign seat", exact: true });
    await assign.click();
    await expect(page.getByRole("button", { name: "Seat B5, Occupied" })).toBeDisabled();
    await expect(page.getByRole("button", { name: "Clear seat" })).toHaveCount(0);
    await expect(assign).toBeDisabled();
    expect(attempts).toEqual(["b5"]);
    await page.getByRole("button", { name: "Seat C2, Available" }).click();
    await assign.click();
    await expect(page.getByText("Seat assignment confirmed.", { exact: true })).toBeVisible();
    expect(attempts).toEqual(["b5", "c2"]);
});

test("Basic unlocks a move if the target went under repair but keeps ambiguous conflicts frozen", async ({ page }) => {
    const { allocation } = await basicBundleFixture(page);
    let attempts = 0;
    await page.route("**/api/branches/pilot/shifts/*/seat-map*", route => route.fulfill({ json: {
        seats: [
            { seatId: "b5", label: "B5", occupied: false, occupiedBy: null, repairReason: attempts ? "Broken" : null },
            { seatId: "c2", label: "C2", occupied: false, occupiedBy: null },
        ], totalSeats: 2, availableCount: attempts ? 1 : 2,
    } }));
    await page.route("**/api/seat-allocations/*", route => route.fulfill({ status: 409, json: {
        error: ++attempts === 1 ? "Seat is under repair." : "This change request was already used with different details.",
    } }));
    await readyBasic(page, "seats");
    await chooseBasicStudent(page, "Meera Singh");
    await allocation.click();
    await page.getByRole("option", { name: "A1 · Morning + Afternoon" }).click();
    await page.getByRole("button", { name: "Seat B5, Available" }).click();
    const change = page.getByRole("button", { name: "Change seat", exact: true });
    const fresh = page.waitForResponse("**/shifts/*/seat-map*");
    await change.click();
    await fresh;
    await expect(change).toBeDisabled();
    await page.getByRole("button", { name: "Seat C2, Available" }).click();
    expect(await page.evaluate(key => sessionStorage.getItem(key), operationKey)).toBeNull();
    await change.click();
    await expect(page.getByRole("button", { name: "Check saved operation" })).toBeVisible();
    await expect(change).toBeDisabled();
    expect(attempts).toBe(2);
});

test("Basic distinguishes a recorded move from the current assignment", async ({ page }) => {
    const { allocation } = await basicBundleFixture(page);
    await page.route("**/api/branches/pilot/shifts/*/seat-map*", route => route.fulfill({ json: {
        seats: [{ seatId: "b5", label: "B5", occupied: false, occupiedBy: null }], totalSeats: 1, availableCount: 1,
    } }));
    await page.route("**/api/seat-allocations/*", route => route.fulfill({ json: { replayed: true, current: false, allocations: [] } }));
    await readyBasic(page, "seats");
    await chooseBasicStudent(page, "Meera Singh");
    await allocation.click();
    await page.getByRole("option", { name: "A1 · Morning + Afternoon" }).click();
    await page.getByRole("button", { name: "Seat B5, Available" }).click();
    await page.getByRole("button", { name: "Change seat", exact: true }).click();
    await expect(page.getByText(/the allocation has changed since/)).toBeVisible();
    await expect(page.getByText("Seat assignment confirmed.", { exact: true })).toHaveCount(0);
});

test("Basic refreshes the map after recovering a committed seat without replaying the assignment", async ({ page }) => {
    let writes = 0;
    const shift = { id: "morning", name: "Morning", status: "ACTIVE" };
    const seat = { id: "seat-b5", label: "B5" };
    await page.route("**/api/branches/pilot/shifts", route => route.fulfill({ json: [shift] }));
    await page.route("**/api/branches/pilot/shifts/*/seat-map*", route => route.fulfill({ json: {
        seats: [{ seatId: seat.id, label: seat.label, occupied: !!writes, occupiedBy: null }],
        totalSeats: 1, availableCount: writes ? 0 : 1,
    } }));
    await page.route("**/api/branches/pilot/students?*", route => route.fulfill({ json: {
        items: [{ id: "meera", name: "Meera Singh", status: "ACTIVE", seatAllocations: writes ? [{
            id: "assigned", seat, seatId: seat.id, shift, shiftId: shift.id, endDate: null,
        }] : [] }], nextCursor: null,
    } }));
    await page.route("**/api/branches/pilot/seat-allocations", route => {
        writes += 1;
        return route.fulfill({ status: 503, json: { error: "Unconfirmed assignment" } });
    });
    await readyBasic(page, "seats");
    await chooseBasicStudent(page, "Meera Singh");
    await page.getByRole("button", { name: "Seat B5, Available" }).click();
    await page.getByRole("button", { name: "Assign seat", exact: true }).click();
    await page.getByRole("button", { name: "Check saved operation" }).click();
    await expect(page.getByRole("button", { name: "Seat B5, Occupied" })).toBeDisabled();
    await expect(page.locator(".bp-map-count")).toContainText("0 / 1");
    expect(writes).toBe(1);
    expect(await canLeaveBranch(page)).toBe(true);
});

test("Basic never carries a picked seat into a replacement shift on access refresh", async ({ page }) => {
    let removed = false;
    await page.route("**/api/branches/pilot/access", async route => {
        const response = await route.fetch({ maxRetries: 2 });
        const access = await response.json();
        // The provider reuses identical snapshots. A renamed branch triggers a data refresh.
        if (removed) access.branchName = "Renamed library";
        await route.fulfill({ response, json: access });
    });
    await page.route("**/api/branches/pilot/shifts", route => route.fulfill({ json: [
        { id: "morning", name: "Morning", status: "ACTIVE" },
        { id: "evening", name: "Evening", status: "ACTIVE" },
    ].slice(removed ? 1 : 0) }));
    await largeBasicMap(page);
    await chooseBasicStudent(page, "Meera Singh");
    const seat = page.getByRole("button", { name: "Seat 01, Available", exact: true });
    await seat.click();
    const assign = page.getByRole("button", { name: "Assign seat", exact: true });
    await expect(assign).toBeEnabled();
    removed = true;
    await page.evaluate(() => window.dispatchEvent(new Event("billing-access-changed")));
    await expect(page.locator(".bp-shifts button[aria-pressed=true]")).toContainText("Evening");
    await expect(seat).toHaveAttribute("aria-pressed", "false");
    await expect(assign).toBeDisabled();
    expect(await canLeaveBranch(page)).toBe(true);
});

test("Basic drops an open student editor when viewing access is revoked", async ({ page }) => {
    let revoked = false;
    await page.route("**/api/branches/pilot/access", async route => {
        const response = await route.fetch({ maxRetries: 2 });
        const access = await response.json();
        if (revoked) {
            access.isOwner = false;
            access.permissions.students = false;
        }
        await route.fulfill({ response, json: access });
    });
    await readyBasic(page, "students/student-aarav");
    await page.getByRole("button", { name: "Edit details" }).click();
    await page.getByLabel("Student name", { exact: true }).fill("Draft name");
    revoked = true;
    await page.evaluate(() => window.dispatchEvent(new Event("billing-access-changed")));
    await expect(page.getByRole("dialog", { name: "Edit student" })).toHaveCount(0);
    await expect(page.getByText("Aarav Mehta")).toHaveCount(0);
    expect(await canLeaveBranch(page)).toBe(true);
});

test("Basic mobile assignment choices are readable and reachable from the map", async ({ page }, info) => {
    test.skip(!info.project.name.startsWith("mobile"));
    await readyBasic(page, "seats");
    await page.getByRole("button", { name: "Choose a student", exact: true }).click();
    const select = page.getByRole("combobox", { name: "Student", exact: true });
    await expect(select).toBeFocused();
    await expect(select).toBeInViewport({ ratio: 1 });
    expect(await select.evaluate(element => parseFloat(getComputedStyle(element).fontSize))).toBeGreaterThanOrEqual(16);
    expect((await select.boundingBox())!.height).toBeGreaterThanOrEqual(44);
    await chooseBasicStudent(page, "Aarav Mehta");
    const allocation = page.getByRole("combobox", { name: "Allocation to change", exact: true });
    await allocation.click();
    const options = page.getByRole("listbox", { name: "Allocation to change", exact: true });
    await expect(options.getByRole("option", { selected: true })).toHaveText("Add a shift and keep current seats");
    await page.keyboard.press("Escape");
    await expect(allocation).toBeFocused();
    await capture(page, info, "basic-assignment");
});

test("Basic phone seat selection reaches assignment without scrolling through the map", async ({ page }, info) => {
    test.skip(!info.project.name.startsWith("mobile"));
    await largeBasicMap(page);
    const first = page.getByRole("button", { name: "Seat 01, Available", exact: true });
    await first.click();
    const jump = page.locator(".bp-assignment-jump");
    await expect(jump).toBeInViewport({ ratio: 1 });
    const rect = await jump.boundingBox();
    expect(rect!.height).toBeGreaterThanOrEqual(44);
    expect(rect!.y + rect!.height).toBeLessThanOrEqual((await page.locator(".bp-mobile-nav").boundingBox())!.y);
    await expect(jump).toContainText("Seat 01");
    await jump.click();
    const student = page.getByRole("combobox", { name: "Student", exact: true });
    await expect(student).toBeFocused();
    await expect(student).toBeInViewport({ ratio: 1 });
    await chooseBasicStudent(page, "Meera Singh");
    await expect(first).toHaveAttribute("aria-pressed", "true");
    await expect(page.locator(".bp-chosen-seat")).toContainText("Seat 01");
    const assign = page.getByRole("button", { name: "Assign seat", exact: true });
    await expect(assign).toBeEnabled();
    await chooseBasicStudent(page, "Aarav Mehta");
    await expect(first).toHaveAttribute("aria-pressed", "false");
    await expect(assign).toBeDisabled();
    await chooseBasicStudent(page, "Choose a student");
    await first.click();
    await jump.click();
    await chooseBasicStudent(page, "Aarav Mehta");
    await expect(assign).toBeDisabled();
    await expect(jump).toHaveCount(0);
    await page.getByRole("button", { name: /^Pick a seat/ }).click();
    await expect(page.locator('.bp-shifts button[aria-pressed="true"]')).toBeFocused();
    await expect(first).toBeInViewport({ ratio: 1 });
});

test("Basic desktop and tablet keep a seat chosen before an unseated student", async ({ page }, info) => {
    test.skip(info.project.name.startsWith("mobile"));
    await largeBasicMap(page);
    const first = page.getByRole("button", { name: "Seat 01, Available", exact: true });
    const assign = page.getByRole("button", { name: "Assign seat", exact: true });
    await first.click();
    await expect(assign).toBeDisabled();
    await chooseBasicStudent(page, "Meera Singh");
    await expect(assign).toBeEnabled();
    await chooseBasicStudent(page, "Meera Singh");
    await expect(first).toHaveAttribute("aria-pressed", "true");
    await expect(page.locator(".bp-chosen-seat")).toContainText("Seat 01");
    await expect(assign).toBeEnabled();
    await chooseBasicStudent(page, "Aarav Mehta");
    await expect(first).toHaveAttribute("aria-pressed", "false");
    await expect(assign).toBeDisabled();
});

test("Basic seat filters preserve real choices and deselecting the same seat clears the draft", async ({ page }) => {
    await largeBasicMap(page);
    const map = page.getByRole("region", { name: "Seat availability" });
    const search = map.getByRole("searchbox", { name: "Search seats" });
    const free = map.getByRole("button", { name: "Available only" });
    const last = map.getByRole("button", { name: "Seat 120, Available", exact: true });
    const taken = map.getByRole("button", { name: "Seat 02, Occupied", exact: true });
    const blocked = map.getByRole("button", { name: "Seat 03, Under repair", exact: true });
    await expect(taken).toBeDisabled();
    await expect(blocked).toBeDisabled();
    await free.click();
    await expect(taken).toHaveCount(0);
    await expect(blocked).toHaveCount(0);
    await search.fill("120");
    await expect(map.getByRole("group", { name: "Seats", exact: true }).getByRole("button")).toHaveCount(1);
    expect(await canLeaveBranch(page)).toBe(true);
    await last.click();
    await search.fill("999");
    await expect(map.getByText("No seats match this view")).toBeVisible();
    await expect(map.getByText("Seat 120 · Selected")).toBeVisible();
    expect(await canLeaveBranch(page)).toBe(false);
    await cancel(page);
    await map.getByRole("button", { name: "Clear filters" }).click();
    await expect(search).toHaveValue("");
    await expect(free).toHaveAttribute("aria-pressed", "false");
    await expect(last).toHaveAttribute("aria-pressed", "true");
    await last.press("Space");
    await expect(last).toHaveAttribute("aria-pressed", "false");
    expect(await canLeaveBranch(page)).toBe(true);
    await search.fill("03");
    await expect(blocked).toBeDisabled();
    await map.getByRole("button", { name: "Seat repairs" }).click();
    await expect(map.getByRole("button", { name: "Reopen seat", exact: true })).toBeVisible();
    await search.fill("120");
    await map.getByRole("button", { name: "Mark under repair · 120" }).click();
    const repair = page.getByRole("dialog", { name: "Mark under repair" });
    await expect(repair).toContainText("Seat 120");
    await repair.getByRole("button", { name: "Cancel" }).click();
    await map.getByRole("button", { name: "Seat repairs" }).click();
    await search.press("Escape");
    await expect(search).toHaveValue("");
    expect(await canLeaveBranch(page)).toBe(true);
});

test("Basic unsaved form dialog preserves drafts, traps focus and restores the parent", async ({ page }, info) => {
    await readyBasic(page, "students");
    await page.getByRole("button", { name: "Add student", exact: true }).click();
    const form = page.getByRole("dialog", { name: "Add a student", exact: true });
    await form.getByRole("textbox", { name: "Student name", exact: true }).fill(draftName);
    expect(await page.evaluate(() => !window.dispatchEvent(new Event("beforeunload", { cancelable: true })))).toBe(true);
    await form.getByRole("button", { name: "Close dialog" }).click();
    const confirmation = page.getByRole("alertdialog", { name: "Unsaved changes" });
    await expect(confirmation).toBeVisible();
    await expect(confirmation.getByRole("button", { name: "Cancel", exact: true })).toBeFocused();
    for (let i = 0; i < 7; i++) {
        await page.keyboard.press("Tab");
        expect(await confirmation.evaluate(element => element.contains(document.activeElement))).toBe(true);
    }
    await capture(page, info, "basic-unsaved-dialog");
    const { violations } = await new AxeBuilder({ page }).analyze();
    expect(violations.filter(item => ["serious", "critical"].includes(item.impact!))).toEqual([]);
    await page.keyboard.press("Escape");
    await expect(confirmation).toHaveCount(0);
    await expect(form.getByRole("textbox", { name: "Student name", exact: true })).toHaveValue(draftName);
    await expect(form.getByRole("button", { name: "Close dialog" })).toBeFocused();
    await form.getByRole("button", { name: "Close dialog" }).click();
    await approve(page);
    await expect(page.getByRole("dialog")).toHaveCount(0);
    expect(await page.evaluate(key => JSON.parse(sessionStorage.getItem(key)!).name, draftKey)).toBe(draftName);
    await page.getByRole("button", { name: "Add student", exact: true }).click();
    await expect(form.getByRole("textbox", { name: "Student name", exact: true })).toHaveValue(draftName);
});

test("Basic link and programmatic branch navigation resume only after confirmation", async ({ page }, info) => {
    await page.route("**/api/workspaces", async route => {
        const response = await route.fetch(); const directory = await response.json();
        const org = directory.organizations[0];
        org.branches.push({ ...org.branches[0], id: "second", name: "Second synthetic branch", href: "/branch/second" });
        await route.fulfill({ response, json: directory });
    });
    await setupDraft(page);
    const studentsLink = await basicLink(page, "/branch/pilot/students");
    await studentsLink.click();
    await expect(page.getByRole("alertdialog")).toBeVisible();
    await cancel(page);
    await closeNavigation(page);
    await expect(page).toHaveURL(/\/branch\/pilot\/setup/);
    await expect(page.getByRole("textbox", { name: "Library name", exact: true })).toHaveValue(draftName);
    await page.getByRole("combobox", { name: "Switch branch" }).selectOption("second");
    await expect(page.getByRole("alertdialog")).toBeVisible();
    await cancel(page);
    await expect(page.getByRole("combobox", { name: "Switch branch" })).toHaveValue("pilot");
    await page.getByRole("combobox", { name: "Switch branch" }).selectOption("second");
    await approve(page);
    await expect(page).toHaveURL(/\/branch\/second\/settings/);
    await expect(page.getByRole("alertdialog")).toHaveCount(0);
    // The fixture intentionally denies this unconfigured branch; no old branch draft is exposed.
    await expect(page.getByRole("textbox", { name: "Library name", exact: true })).toHaveCount(0);
    await capture(page, info, "basic-switch-denied");
});

test("Basic Back and Forward cancel safely and replay the selected history entry once", async ({ page }) => {
    await readyBasic(page, "students");
    await (await basicLink(page, "/branch/pilot/setup")).click();
    await page.getByRole("textbox", { name: "Library name", exact: true }).fill(draftName);
    await page.evaluate(() => history.back());
    await expect(page.getByRole("alertdialog")).toBeVisible();
    await cancel(page);
    await expect(page).toHaveURL(/\/branch\/pilot\/setup/);
    await expect(page.getByRole("textbox", { name: "Library name", exact: true })).toHaveValue(draftName);
    await page.evaluate(() => history.back());
    await expect(page.getByRole("alertdialog")).toBeVisible();
    await approve(page);
    await expect(page).toHaveURL(/\/branch\/pilot\/students/);
    await page.getByRole("button", { name: "Add student", exact: true }).click();
    await page.getByRole("textbox", { name: "Student name", exact: true }).fill(draftName);
    await page.evaluate(() => history.forward());
    await expect(page.getByRole("alertdialog")).toBeVisible();
    await cancel(page);
    await expect(page).toHaveURL(/\/branch\/pilot\/students/);
    await page.evaluate(() => history.forward());
    await expect(page.getByRole("alertdialog")).toBeVisible();
    await approve(page);
    await expect(page).toHaveURL(/\/branch\/pilot\/setup/);
    await expect(page.getByRole("dialog")).toHaveCount(0);
});

async function openBasicEditor(page: Page, qr: boolean) {
    const area = qr ? "students" : "seats";
    await page.route("**/api/branches/pilot/admissions", route => route.fulfill({ json: {
        link: { revision: 1, code: null, fields: { name: "required", phone: "required", preference: "optional" } },
        defaultFee: 1200, defaultAdmissionFee: 150, nextCursor: null, rows: [],
    } }));
    await page.route("**/api/branches/pilot/shifts/*/seat-map*", route => route.fulfill({ json: {
        seats: [{ seatId: "test", label: "01", occupied: false, occupiedBy: null, repairRevision: 1, hasActiveAllocation: false }],
        availableCount: 1, totalSeats: 1,
    } }));
    const session = await openWorkspace(page, "setup", "BASIC");
    await expect(page.getByRole("textbox", { name: "Library name", exact: true })).toBeVisible();
    await (await basicLink(page, "/branch/pilot/" + area)).click();
    const dialog = page.getByRole("dialog", { name: qr ? "QR applications" : "Mark under repair" });
    const shift = dialog.getByRole("combobox", { name: "Preferred shift" });
    const reason = dialog.getByRole("textbox", { name: "Repair reason" });
    async function edit() {
        if (qr) {
            await page.getByRole("button", { name: "QR applications" }).click();
            await dialog.getByText("QR form settings", { exact: true }).click();
            await expect(shift).toHaveText("Student may skip");
            await shift.click();
            await page.getByRole("option", { name: "Staff fill at the desk" }).click();
        } else {
            await page.getByRole("button", { name: /Mark under repair/ }).click();
            await expect(reason).toHaveValue("");
            await reason.fill("Loose leg");
        }
        await expect(page.locator(".bp-sr-only").filter({ hasText: "Unsaved changes" })).toHaveCount(1);
    }
    async function expectDraft() {
        if (qr) await expect(shift).toHaveText("Staff fill at the desk");
        else await expect(reason).toHaveValue("Loose leg");
    }
    await edit();
    return { session, dialog, edit, expectDraft, here: page.url(), back: () => page.evaluate(() => history.back()) };
}

for (const editor of ["QR settings", "seat repair"]) {
    const qr = editor === "QR settings";
    test(`Basic ${editor} releases Back once and protects the next edit`, async ({ page }) => {
        const { session, dialog, edit, expectDraft, here, back } = await openBasicEditor(page, qr);
        await back();
        await cancel(page);
        await expect(page).toHaveURL(here);
        await expectDraft();
        await back();
        await approve(page);
        await expect(page.getByRole("textbox", { name: "Library name", exact: true })).toBeVisible();
        await expect(page.getByRole("alertdialog")).toHaveCount(0);
        await page.evaluate(() => history.forward());
        await expect(page).toHaveURL(here);
        await expect(dialog).toHaveCount(0);
        await edit();
        await back();
        await approve(page);
        await expect(page.getByRole("textbox", { name: "Library name", exact: true })).toBeVisible();
        expect(session.writes).toEqual([]);
    });

    test(`Basic ${editor} blocks Back during a pending save and retains the rejected edit`, async ({ page }) => {
        let release!: () => void;
        const pending = new Promise<void>(resolve => { release = resolve; });
        const message = "This change could not be saved. Refresh and check your access and the current record.";
        let writes = 0;
        if (!qr) {
            // Hold the pilot's server action substitute without loading Next or accessing a database.
            await page.exposeFunction("rejectRepair", async () => {
                writes++;
                await pending;
                return { ok: false, message };
            });
            await page.route("**/seat-repair-action.ts*", route => route.fulfill({
                contentType: "text/javascript", body: "export const changeSeatRepair = window.rejectRepair;",
            }));
        }
        const { dialog, expectDraft, here, back } = await openBasicEditor(page, qr);
        if (qr) await page.route("**/api/branches/pilot/admissions", async route => {
            if (route.request().method() !== "POST") return route.fallback();
            writes++;
            await pending;
            await route.fulfill({ status: 400, json: { error: message } });
        });
        try {
            await dialog.getByRole("button", { name: qr ? "Save form settings" : "Mark under repair", exact: true }).click();
            await expect.poll(() => writes).toBe(1);
            await expect(page.locator("#bp-main")).toHaveAttribute("aria-busy", "true");
            await back();
            await expect(page.getByText("Wait for the current operation to finish.")).toBeVisible();
            await expect(page).toHaveURL(here);
            await expect(page.getByRole("alertdialog")).toHaveCount(0);
            await expectDraft();
        } finally { release(); }
        await expect(dialog.getByRole("alert")).toHaveText(message);
        await expect(page.locator("#bp-main")).toHaveAttribute("aria-busy", "false");
        await expectDraft();
        await back();
        await cancel(page);
        await expect(page).toHaveURL(here);
        await expectDraft();
        expect(writes).toBe(1);
    });
}

test("Basic pending operations block navigation and recovery clearing keeps the draft", async ({ page }) => {
    let release: (() => void) | undefined;
    let writes = 0;
    await page.route("**/api/branches/pilot", async route => {
        if (route.request().method() !== "PATCH") return route.fallback();
        writes++;
        await new Promise<void>(resolve => { release = resolve; });
        await route.fulfill({ status: 503, json: { error: "Synthetic uncertain operation" } });
    });
    await setupDraft(page);
    await page.getByRole("button", { name: "Save setup", exact: true }).click();
    await expect.poll(() => writes).toBe(1);
    await (await basicLink(page, "/branch/pilot/students")).click();
    await closeNavigation(page);
    await expect(page.getByText("Wait for the current operation to finish.")).toBeVisible();
    await expect(page).toHaveURL(/\/branch\/pilot\/setup/);
    await expect(page.getByRole("alertdialog")).toHaveCount(0);
    release!();
    await page.getByRole("button", { name: "I reviewed the records" }).click();
    await cancel(page);
    expect(await page.evaluate(key => Boolean(sessionStorage.getItem(key)), operationKey)).toBe(true);
    await expect(page.getByRole("textbox", { name: "Library name", exact: true })).toHaveValue(draftName);
    await page.getByRole("button", { name: "I reviewed the records" }).click();
    await approve(page);
    expect(await page.evaluate(key => sessionStorage.getItem(key), operationKey)).toBeNull();
    await expect(page.getByRole("textbox", { name: "Library name", exact: true })).toHaveValue(draftName);
    expect(writes).toBe(1);
});


test("Basic admission recovery closes only after review and retains the original draft", async ({ page }) => {
    let writes = 0;
    page.on("request", request => { if (["POST", "PATCH", "DELETE"].includes(request.method())) writes++; });
    await page.addInitScript(({ operationKey, draftKey, draftName }) => {
        sessionStorage.setItem(draftKey, JSON.stringify({ name: draftName, phone: "9876543210", fee: "1400", admission: "0" }));
        sessionStorage.setItem(operationKey, JSON.stringify({ version: 1, scope: "pilot-owner:pilot", kind: "student",
            url: "/branches/pilot/students", method: "POST", body: { name: draftName, phone: "9876543210", monthlyFee: 1400, admissionFee: 0 }, key: "synthetic-uncertain-admission" }));
    }, { operationKey, draftKey, draftName });
    await readyBasic(page, "students");
    await page.getByRole("button", { name: "Check saved operation", exact: true }).click();
    const review = page.getByRole("dialog", { name: "Review uncertain admission", exact: true });
    await expect(review).toBeVisible();
    await review.getByRole("button", { name: "Close recovery and keep draft" }).click();
    await cancel(page);
    expect(await page.evaluate(key => Boolean(sessionStorage.getItem(key)), operationKey)).toBe(true);
    await review.getByRole("button", { name: "Close recovery and keep draft" }).click();
    await approve(page);
    await expect(page.getByRole("dialog")).toHaveCount(0);
    expect(await page.evaluate(key => sessionStorage.getItem(key), operationKey)).toBeNull();
    await page.getByRole("button", { name: "Add student", exact: true }).click();
    await expect(page.getByRole("textbox", { name: "Student name", exact: true })).toHaveValue(draftName);
    expect(writes).toBe(0);
});

test("Basic lets staff close a frozen admission without student access or another write", async ({ page }) => {
    let revoked = false;
    let admissions = 0;
    await page.route("**/api/branches/pilot/access", async route => {
        const response = await route.fetch({ maxRetries: 2 });
        const access = await response.json();
        if (revoked) {
            access.isOwner = false;
            access.permissions.students = false;
        }
        await route.fulfill({ response, json: access });
    });
    await page.route("**/api/branches/pilot/students", route => {
        if (route.request().method() !== "POST") return route.fallback();
        admissions++;
        return route.fulfill({ status: 503, json: { error: "Uncertain admission for " + draftName } });
    });
    await readyBasic(page, "students");
    await page.getByRole("button", { name: "Add student", exact: true }).click();
    const form = page.getByRole("dialog", { name: "Add a student" });
    await form.getByLabel("Student name", { exact: true }).fill(draftName);
    await form.getByLabel("Mobile number", { exact: true }).fill("9876543210");
    await form.getByRole("button", { name: "Save without a seat", exact: true }).click();
    await form.getByRole("button", { name: "Check saved operation" }).click();
    const review = page.getByRole("dialog", { name: "Review uncertain admission" });
    await expect(review).toBeVisible();
    const saved = await page.evaluate(key => sessionStorage.getItem(key), operationKey);
    expect(saved).toBeTruthy();
    revoked = true;
    await page.evaluate(() => window.dispatchEvent(new Event("billing-access-changed")));
    const close = page.getByRole("button", { name: "Close recovery and keep draft" });
    await expect(review).toHaveCount(0);
    await expect(close).toBeVisible();
    await expect(page.getByText(draftName, { exact: false })).toHaveCount(0);
    await expect(page.getByRole("button", { name: "Check saved operation" })).toHaveCount(0);
    await close.click();
    await cancel(page);
    expect(await page.evaluate(key => sessionStorage.getItem(key), operationKey)).toBe(saved);
    await close.click();
    await approve(page);
    await expect(close).toHaveCount(0);
    expect(await page.evaluate(key => sessionStorage.getItem(key), operationKey)).toBeNull();
    expect(await page.evaluate(key => sessionStorage.getItem(key), draftKey)).toContain(draftName);
    await (await basicLink(page, "/branch/pilot/fees")).click();
    await closeNavigation(page);
    await expect(page.getByRole("button", { name: "Refresh due fees" })).toBeEnabled();
    revoked = false;
    const rosterRestored = page.waitForResponse("**/api/branches/pilot/students?*");
    await page.evaluate(() => window.dispatchEvent(new Event("billing-access-changed")));
    await rosterRestored;
    await (await basicLink(page, "/branch/pilot/students")).click();
    await closeNavigation(page);
    await page.getByRole("button", { name: "Add student", exact: true }).click();
    await expect(form.getByLabel("Student name", { exact: true })).toHaveValue(draftName);
    expect(admissions).toBe(1);
});

async function saveUncertainCommand(page: Page, kind: "payment" | "move") {
    await readyBasic(page, "setup");
    const key = "frozen-" + kind;
    const command = { version: 1, scope: "pilot-owner:pilot", kind, key, ...(kind === "payment"
        ? { method: "POST", url: "/branches/pilot/collections", body: { amount: 125, paymentIds: ["original"], idempotencyKey: key } }
        : { method: "PATCH", url: "/seat-allocations/original", body: { seatId: "old-target" } }) };
    await page.evaluate(({ operationKey, command }) => sessionStorage.setItem(operationKey, JSON.stringify(command)), { operationKey, command });
    await page.reload();
    await expect(page.locator("#bp-main")).toHaveAttribute("aria-busy", "false");
    return command;
}

for (const kind of ["payment", "move"] as const) {
    test(`Basic preserves an uncertain ${kind} across a different save after permission loss`, async ({ page }) => {
        let allowed = false;
        const writes: string[] = [];
        let saves = 0;
        await page.route("**/api/branches/pilot/access", async route => {
            const response = await route.fetch({ maxRetries: 2 });
            const access = await response.json();
            access.isOwner = false;
            access.permissions[kind === "payment" ? "mark_payment_paid" : "seat_allocation"] = allowed;
            await route.fulfill({ response, json: access });
        });
        await page.route("**/api/branches/pilot", async route => {
            if (route.request().method() !== "PATCH") return route.fallback();
            saves++;
            return route.fulfill({ json: { id: "pilot", name: draftName } });
        });
        const command = await saveUncertainCommand(page, kind);
        await page.route("**/api" + command.url + "*", route => {
            if (route.request().method() === "GET") return route.fulfill({ body: "null", contentType: "application/json" });
            if (kind === "payment") expect(route.request().headers()["x-collection-account"]).toBe("pilot-owner");
            writes.push(route.request().headers()["idempotency-key"]);
            return kind === "move" ? route.fulfill({ json: { current: false, replayed: true } })
                : route.fulfill({ status: 400, json: { error: "The unpaid fees changed. Review the current balance and confirm again." } });
        });
        const check = page.getByRole("button", { name: "Check saved operation" });
        if (kind === "payment") {
            await check.click();
            await expect(page.getByText(/No receipt was found/)).toBeVisible();
        } else await expect(check).toHaveCount(0);
        await page.getByRole("textbox", { name: "Library name", exact: true }).fill(draftName);
        await page.getByRole("button", { name: "Save setup", exact: true }).click();
        await expect(page.getByText("Library setup saved.")).toBeVisible();
        expect(saves).toBe(1);
        await page.reload();
        await expect(page.locator("#bp-main")).toHaveAttribute("aria-busy", "false");
        expect(JSON.parse((await page.evaluate(key => sessionStorage.getItem(key), operationKey))!)).toEqual(command);
        expect(writes).toEqual([]);
        allowed = true;
        const refresh = page.waitForResponse("**/api/branches/pilot/basic-overview");
        await page.evaluate(() => window.dispatchEvent(new Event("billing-access-changed")));
        await refresh;
        await check.click();
        await expect(check).toHaveCount(0);
        if (kind === "move") await expect(page.getByText(/the allocation has changed since/)).toBeVisible();
        else await expect(page.getByText(/The unpaid fees changed/)).toBeVisible();
        expect(writes).toEqual([command.key]);
        expect(await page.evaluate(key => sessionStorage.getItem(key), operationKey)).toBeNull();
    });
}

test("Basic cancels a pending receipt lookup on permission loss before it can post", async ({ page }) => {
    let revoked = false;
    let writes = 0;
    let release!: () => void;
    const held = new Promise<void>(resolve => { release = resolve; });
    await page.route("**/api/branches/pilot/access", async route => {
        const response = await route.fetch({ maxRetries: 2 });
        const access = await response.json();
        if (revoked) {
            access.isOwner = false;
            access.permissions.view_payments = false;
        }
        await route.fulfill({ response, json: access });
    });
    await saveUncertainCommand(page, "payment");
    await page.route("**/api/branches/pilot/collections*", async route => {
        if (route.request().method() === "POST") writes++;
        await held;
        await route.fulfill({ body: "null", contentType: "application/json" });
    });
    const check = page.getByRole("button", { name: "Check saved operation" });
    const lookup = page.waitForRequest("**/collections?recoveryKey=*");
    await check.click();
    await lookup;
    await expect(check).toBeDisabled();
    revoked = true;
    await page.evaluate(() => window.dispatchEvent(new Event("billing-access-changed")));
    await expect(check).toHaveCount(0);
    release();
    await expect(page.locator("#bp-main")).toHaveAttribute("aria-busy", "false");
    await expect(page.getByRole("button", { name: "Save setup", exact: true })).toBeEnabled();
    expect(writes).toBe(0);
    expect(await page.evaluate(key => sessionStorage.getItem(key), operationKey)).toContain("frozen-payment");
});

test("Basic keeps the student editor through a failed refresh and retries inside the dialog", async ({ page }) => {
    let failing = false;
    await page.route("**/api/branches/pilot/access", async route => {
        const response = await route.fetch({ maxRetries: 2 });
        const access = await response.json();
        if (failing) access.branchName = "Updated library";
        await route.fulfill({ response, json: access });
    });
    await page.route("**/api/branches/pilot/basic-overview", route => failing
        ? route.fulfill({ status: 503, json: { error: "Synthetic refresh failure" } }) : route.fallback());
    await readyBasic(page, "students");
    await page.getByRole("button", { name: "Add student", exact: true }).click();
    const dialog = page.getByRole("dialog", { name: "Add a student" });
    const name = dialog.getByLabel("Student name", { exact: true });
    await name.fill(draftName);
    await dialog.getByLabel("Mobile number", { exact: true }).fill("9876543210");
    const save = dialog.getByRole("button", { name: "Save without a seat" });
    await expect(save).toBeEnabled();
    failing = true;
    await page.evaluate(() => window.dispatchEvent(new Event("billing-access-changed")));
    await expect(dialog.getByRole("alert")).toContainText("Something went wrong. Try again.");
    await expect(save).toBeDisabled();
    failing = false;
    await dialog.getByRole("button", { name: "Retry" }).click();
    await expect(save).toBeEnabled();
    await expect(name).toHaveValue(draftName);
});

test("Basic closes untouched dialogs when browser history changes the page", async ({ page }) => {
    await readyBasic(page, "seats");
    await (await basicLink(page, "/branch/pilot/students")).click();
    await closeNavigation(page);
    await page.getByRole("button", { name: "Add student", exact: true }).click();
    await expect(page.getByRole("dialog", { name: "Add a student" })).toBeVisible();
    await page.goBack();
    await expect(page).toHaveURL(/\/branch\/pilot\/seats/);
    await expect(page.getByRole("dialog")).toHaveCount(0);
    await expect(page.getByRole("alertdialog")).toHaveCount(0);
});

test("Basic access refresh errors and presentation changes retain the draft until confirmed", async ({ page }, info) => {
    let fail = false;
    let full = false;
    await page.route("**/api/branches/pilot/access", async route => {
        if (fail) return route.fulfill({ status: 503, json: { error: "Synthetic access refresh failure" } });
        const response = await route.fetch(); const access = await response.json();
        if (full) { access.effectivePlan = "PRO"; access.billingExperience.effectivePlan = "PRO"; }
        await route.fulfill({ response, json: access });
    });
    await setupDraft(page);
    fail = true;
    await page.evaluate(() => window.dispatchEvent(new Event("billing-access-changed")));
    const refresh = page.getByRole("dialog", { name: "Access could not be refreshed", exact: true });
    await expect(refresh).toBeVisible();
    await capture(page, info, "basic-access-refresh");
    fail = false;
    await refresh.getByRole("button", { name: "Retry", exact: true }).click();
    await expect(refresh).toHaveCount(0);
    await expect(page.getByRole("textbox", { name: "Library name", exact: true })).toHaveValue(draftName);
    full = true;
    await page.evaluate(() => window.dispatchEvent(new Event("billing-access-changed")));
    const transition = page.getByRole("dialog", { name: "Workspace access changed", exact: true });
    await transition.getByRole("button", { name: "Continue to the updated workspace", exact: true }).click();
    await cancel(page);
    await expect(transition).toBeVisible();
    await transition.getByRole("button", { name: "Continue to the updated workspace", exact: true }).click();
    const confirmation = page.getByRole("alertdialog", { name: "Workspace access changed", exact: true });
    await capture(page, info, "workspace-transition-confirmation");
    await confirmation.getByRole("button", { name: "Continue to the updated workspace", exact: true }).click();
    await expect(transition).toHaveCount(0);
    await expect(page.locator("[data-basic-workspace]")).toHaveCount(0);
    await expect(page.locator('div[data-app-design-pilot="workspace"]')).toBeVisible();
    expect(await page.locator("#root").evaluate(element => (element as HTMLElement).inert)).toBe(false);
});


test("Basic preserves a seat on the same shift and clears the draft when the shift changes", async ({ page }) => {
    await page.route("**/api/branches/pilot/shifts/*/seat-map*", route => route.fulfill({ json: {
        seats: [{ seatId: "test", label: "01", occupied: false, occupiedBy: null }], availableCount: 1, totalSeats: 1,
    } }));
    await readyBasic(page, "seats");
    const seat = page.getByRole("button", { name: "Seat 01, Available", exact: true });
    await seat.click();
    await page.locator('.bp-shifts button[aria-pressed="true"]').click();
    await expect(seat).toHaveAttribute("aria-pressed", "true");
    const dirty = page.locator(".bp-sr-only").filter({ hasText: "Unsaved changes" });
    await expect(dirty).toHaveCount(1);
    await page.locator('.bp-shifts button[aria-pressed="false"]').first().click();
    await expect(seat).toHaveAttribute("aria-pressed", "false");
    await expect(dirty).toHaveCount(0);
});

test("Basic rejoining date survives a switch to Pro and clears with the calendar", async ({ page }) => {
    const session = await openWorkspace(page, "students/student-ravi", "BASIC");
    await page.getByRole("button", { name: "Reactivate student", exact: true }).click();
    const open = page.getByRole("button", { name: "Open calendar for Rejoining date" });
    await open.click();
    const day = page.getByRole("button", { name: /21 September 2026/ });
    await day.click();
    const field = page.locator('input[aria-label="Rejoining date"]');
    await expect(field).toHaveValue("2026-09-21");
    const dirty = page.locator(".bp-sr-only").filter({ hasText: "Unsaved changes" });
    await expect(dirty).toHaveCount(1);
    await open.click();
    await page.getByRole("button", { name: "Clear", exact: true }).click();
    await expect(dirty).toHaveCount(0);
    await open.click();
    await day.click();
    await session.switchToPro();
    await expect(page.getByRole("dialog", { name: "Workspace access changed" })).toBeVisible();
    await expect(field).toHaveValue("2026-09-21");
});

test("Basic repair reason is independent of a seat selection and stays through an upgrade", async ({ page }) => {
    await page.route("**/api/branches/pilot/shifts/*/seat-map*", route => route.fulfill({ json: {
        seats: [{ seatId: "test", label: "01", occupied: false, occupiedBy: null, repairRevision: 1, hasActiveAllocation: false }],
        availableCount: 1, totalSeats: 1,
    } }));
    const session = await openWorkspace(page, "seats", "BASIC");
    const open = page.getByRole("button", { name: /Mark under repair/ });
    await open.click();
    const reason = page.getByRole("textbox", { name: "Repair reason" });
    await reason.fill("Loose leg");
    const dirty = page.locator(".bp-sr-only").filter({ hasText: "Unsaved changes" });
    await expect(dirty).toHaveCount(1);
    await reason.clear();
    await expect(dirty).toHaveCount(0);
    await reason.fill("Loose leg");
    await session.switchToPro();
    await expect(page.getByRole("dialog", { name: "Workspace access changed" })).toBeVisible();
    await expect(page.locator(".ui-seat-repair textarea")).toHaveValue("Loose leg");
    expect(session.writes).toEqual([]);
});

test("renewal notes stay mounted behind a cancelled downgrade", async ({ page }) => {
    const session = await openWorkspace(page, "renewals");
    await page.getByRole("button", { name: "Update follow-up" }).first().click();
    const note = page.locator("textarea").first();
    await note.fill("Call after class");
    await session.switchToBasic();
    const warning = page.getByRole("dialog", { name: "Workspace access changed" });
    await warning.getByRole("button", { name: "Continue to the updated workspace" }).click();
    await cancel(page);
    await expect(warning).toBeVisible();
    await expect(note).toHaveValue("Call after class");
    expect(session.writes).toEqual([]);
});

test.describe("calendar access refresh", () => {
    async function openRejoiningCalendar(page: Page) {
        await page.getByRole("button", { name: /^Inactive/ }).click();
        const results = page.locator(".ui-student-roster .ui-record-results");
        await expect(results).toContainText("Ravi Kumar");
        await results.getByRole("button", { name: "Actions", exact: true }).click();
        await page.getByRole("menuitem", { name: "Activate", exact: true }).click();
        const editor = page.getByRole("dialog", { name: "Reactivate Student" });
        await editor.getByRole("button", { name: "Open calendar for Rejoining date" }).click();
        const calendar = page.getByRole("dialog", { name: "Rejoining date", exact: true });
        await expect(calendar.locator('[aria-current="date"]')).toHaveText("22");
        return calendar;
    }

    test("a calendar-only rejoining draft survives cancellation until the workspace change is confirmed", async ({ page }) => {
        const session = await openWorkspace(page, "students");
        const calendar = await openRejoiningCalendar(page);
        // No typing or month navigation. The day button is the only edit.
        await calendar.getByRole("button", { name: /21 September 2026/ }).click();
        // The draft is still mounted but inert while the access dialog is on top.
        const rejoining = page.locator('input[aria-label="Rejoining date"]');
        await expect(rejoining).toHaveValue("2026-09-21");
        await session.switchToBasic();
        const title = { name: "Workspace access changed", exact: true };
        const transition = page.getByRole("dialog", title);
        const confirmation = page.getByRole("alertdialog", title);
        const proceed = { name: "Continue to the updated workspace", exact: true };
        await expect(transition).toBeVisible();
        await expect(page.locator("[data-basic-workspace]")).toHaveCount(0);
        await transition.getByRole("button", proceed).click();
        await expect(confirmation).toBeVisible();
        await cancel(page);
        await expect(transition).toBeVisible();
        await expect(rejoining).toHaveValue("2026-09-21");
        await transition.getByRole("button", proceed).click();
        await confirmation.getByRole("button", proceed).click();
        await expect(page.locator("#bp-main")).toHaveAttribute("aria-busy", "false");
        await expect(rejoining).toHaveCount(0);
        await expect(transition).toHaveCount(0);
        expect(session.writes).toEqual([]);
    });

    test("Today protects a Pro rejoining date when the plan changes to Basic", async ({ page }) => {
        const session = await openWorkspace(page, "students", "PRO");
        const calendar = await openRejoiningCalendar(page);
        await calendar.getByRole("button", { name: "Today", exact: true }).click();
        await session.switchToBasic();
        await expect(page.getByRole("dialog", { name: "Workspace access changed" })).toBeVisible();
        await expect(page.locator('input[aria-label="Rejoining date"]')).toHaveValue("2026-09-22");
        expect(session.writes).toEqual([]);
    });

    test("cancelling the calendar without a selection does not create a draft", async ({ page }) => {
        const session = await openWorkspace(page, "students");
        const calendar = await openRejoiningCalendar(page);
        await calendar.getByLabel("Calendar month").selectOption("7");
        await page.keyboard.press("Escape");
        await expect(calendar).toHaveCount(0);
        await expect(page.getByLabel("Rejoining date", { exact: true })).toHaveValue("");
        await session.switchToBasic();
        await expect(page.locator("#bp-main")).toHaveAttribute("aria-busy", "false");
        await expect(page.getByRole("dialog", { name: "Workspace access changed" })).toHaveCount(0);
        expect(session.writes).toEqual([]);
    });

    test("closing the reactivation editor discards the calendar draft before a later refresh", async ({ page }) => {
        const session = await openWorkspace(page, "students");
        const calendar = await openRejoiningCalendar(page);
        await calendar.getByRole("button", { name: /21 September 2026/ }).click();
        const editor = page.getByRole("dialog", { name: "Reactivate Student" });
        await expect(editor.getByLabel("Rejoining date", { exact: true })).toHaveValue("2026-09-21");
        await editor.getByRole("button", { name: "Cancel", exact: true }).click();
        await expect(editor).toHaveCount(0);
        await session.switchToBasic();
        await expect(page.locator("#bp-main")).toHaveAttribute("aria-busy", "false");
        await expect(page.getByRole("dialog", { name: "Workspace access changed" })).toHaveCount(0);
        expect(session.writes).toEqual([]);
    });

    async function openApplications(page: Page, paginated = false, plan: "BASIC" | "STANDARD" = "STANDARD") {
        const link = { revision: 1, code: null as string | null, fields: { name: "required", phone: "required", preference: "optional" } };
        await page.route("**/api/branches/pilot/admissions*", route => {
            if (route.request().method() === "POST") {
                const change = route.request().postDataJSON();
                expect(change.revision).toBe(link.revision);
                if (change.action === "publish") link.code = "sample-link";
                else {
                    expect(change.action).toBe("configure");
                    link.fields = change.fields;
                }
                link.revision++;
                return route.fulfill({ json: { status: "SAVED" } });
            }
            return route.fulfill({ json: {
                link, defaultFee: 1200, defaultAdmissionFee: 150,
                nextCursor: paginated && !new URL(route.request().url()).search ? "second" : null,
                rows: [{ id: "preview", name: "Synthetic applicant", phone: null, studentId: null,
                    preference: "Evening", status: "PENDING", possibleMatches: [] }],
            } });
        });
        const session = await openWorkspace(page, "students", plan);
        if (plan !== "BASIC" && page.viewportSize()!.width < 640) {
            await page.getByRole("button", { name: "Tools", exact: true }).click();
            await page.getByRole("menuitem", { name: "QR applications" }).click();
        } else {
            await page.getByRole("button", { name: "QR applications" }).click();
        }
        return { session, desk: page.getByRole("dialog", { name: "QR applications" }) };
    }

    for (const settings of [true, false]) test(`QR ${settings ? "settings" : "seating"} dropdown alone protects a draft`, async ({ page }) => {
        const { session, desk } = await openApplications(page);
        if (settings) await desk.getByText("QR form settings", { exact: true }).click();
        else await desk.getByRole("button", { name: /Synthetic applicant/ }).click();
        const select = desk.getByRole("combobox", { name: settings ? "Preferred shift" : "Seating decision" });
        const selection = settings ? "Staff fill at the desk" : "Admit without assigning a seat";
        if (settings) {
            await select.press("End");
            await select.press("Enter");
        } else {
            await select.click();
            await page.getByRole("option", { name: selection }).click();
        }
        await expect(select).toHaveText(selection);
        await session.switchToBasic();
        const transition = page.getByRole("dialog", { name: "Workspace access changed" });
        await expect(transition).toBeVisible();
        await transition.getByRole("button", { name: "Continue to the updated workspace" }).click();
        await cancel(page);
        await expect(transition).toBeVisible();
        // The underlying desk is inert until transition, but its selected value must survive Cancel.
        await expect(page.locator(".ui-admission-desk .ui-choice-value").filter({ hasText: selection })).toHaveCount(1);
        expect(session.writes).toEqual([]);
    });

    test("Basic preserves QR settings when the workspace refresh after publishing fails", async ({ page }) => {
        const { desk } = await openApplications(page, false, "BASIC");
        let failed = false;
        await page.route("**/api/branches/pilot/basic-overview", route => {
            if (failed) return route.fallback();
            failed = true;
            return route.fulfill({ status: 503, json: { error: "Unavailable" } });
        });
        await desk.getByText("QR form settings", { exact: true }).click();
        const preference = desk.getByRole("combobox", { name: "Preferred shift" });
        await preference.click();
        await page.getByRole("option", { name: "Staff fill at the desk" }).click();
        await desk.getByText("Branch intake link", { exact: true }).click();
        await desk.getByRole("button", { name: "Enable intake link" }).click();
        await page.getByRole("alertdialog").getByRole("button", { name: "Confirm" }).click();
        await desk.getByRole("button", { name: "Retry" }).click();
        await expect(desk.getByRole("button", { name: "Save form settings" })).toBeEnabled();
        await expect(preference).toHaveText("Staff fill at the desk");
        expect(await canLeaveBranch(page)).toBe(false);
        await cancel(page);
    });

    test("Basic QR preview stays clean and settings survive a switch to Pro", async ({ page }) => {
        const { session, desk } = await openApplications(page, false, "BASIC");
        await desk.getByText("QR form settings", { exact: true }).click();
        await desk.getByRole("button", { name: "Preview student form" }).click();
        await desk.getByRole("form", { name: "Preview student form" }).getByRole("textbox", { name: /Student name/ }).fill("Sample");
        await desk.getByRole("button", { name: "Close form preview" }).click();
        expect(await canLeaveBranch(page)).toBe(true);
        await desk.getByRole("combobox", { name: "Preferred shift" }).click();
        await page.getByRole("option", { name: "Staff fill at the desk" }).click();
        await session.switchToPro();
        await expect(page.getByRole("dialog", { name: "Workspace access changed" })).toBeVisible();
        await expect(page.locator(".ui-admission-desk [role=combobox]").last()).toHaveText("Staff fill at the desk");
        expect(session.writes).toEqual([]);
    });

    test("QR settings survive editing and leaving another application", async ({ page }) => {
        const { session, desk } = await openApplications(page);
        await desk.getByText("QR form settings", { exact: true }).click();
        const preference = desk.getByRole("combobox", { name: "Preferred shift" });
        await preference.click();
        await page.getByRole("option", { name: "Staff fill at the desk" }).click();
        await desk.getByRole("button", { name: /Synthetic applicant/ }).click();
        await desk.locator('input[name="name"]').fill("Another student");
        await desk.getByRole("button", { name: "All applications" }).click();
        await expect(preference).toHaveText("Staff fill at the desk");
        await session.switchToBasic();
        await expect(page.getByRole("dialog", { name: "Workspace access changed" })).toBeVisible();
        expect(session.writes).toEqual([]);
    });

    test("QR settings stay protected across pagination until access is revoked", async ({ page }) => {
        const { session, desk } = await openApplications(page, true);
        await desk.getByText("QR form settings", { exact: true }).click();
        const preference = desk.getByRole("combobox", { name: "Preferred shift" });
        await preference.click();
        await page.getByRole("option", { name: "Staff fill at the desk" }).click();
        await desk.getByRole("button", { name: "Next", exact: true }).click();
        await expect(desk.getByRole("button", { name: "Previous", exact: true })).toBeVisible();
        await expect(preference).toHaveText("Staff fill at the desk");
        expect(await canLeaveBranch(page)).toBe(false);
        await cancel(page);
        await page.route("**/api/branches/pilot/access", route => route.fulfill({ status: 403, json: {} }));
        await page.clock.fastForward(30_001);
        await expect(page.getByRole("heading", { name: "No access" })).toBeVisible();
        await expect(page.locator(".ui-admission-desk")).toHaveCount(0);
        await expect(page.getByRole("dialog", { name: "Workspace access changed" })).toHaveCount(0);
        expect(session.writes).toEqual([]);
    });

    test("restoring the original QR setting releases the draft", async ({ page }) => {
        const { session, desk } = await openApplications(page);
        await desk.getByText("QR form settings", { exact: true }).click();
        const preference = desk.getByRole("combobox", { name: "Preferred shift" });
        for (const name of ["Staff fill at the desk", "Student may skip"]) {
            await preference.click();
            await page.getByRole("option", { name, exact: true }).click();
        }
        await expect(desk.getByRole("button", { name: "Save form settings" })).toBeDisabled();
        expect(await canLeaveBranch(page)).toBe(true);
        await session.switchToBasic();
        await expect(page.locator("#bp-main")).toHaveAttribute("aria-busy", "false");
    });

    test("publishing a QR link preserves unsaved settings and uses the new revision on save", async ({ page }) => {
        const { session, desk } = await openApplications(page);
        await desk.getByText("QR form settings", { exact: true }).click();
        const preference = desk.getByRole("combobox", { name: "Preferred shift" });
        await preference.click();
        await page.getByRole("option", { name: "Staff fill at the desk" }).click();
        await desk.getByText("Branch intake link", { exact: true }).click();
        await desk.getByRole("button", { name: "Enable intake link" }).click();
        await page.getByRole("alertdialog").getByRole("button", { name: "Confirm" }).click();
        await expect(desk.getByRole("button", { name: "Replace intake link" })).toBeVisible();
        await expect(preference).toHaveText("Staff fill at the desk");
        expect(await canLeaveBranch(page)).toBe(false);
        await cancel(page);
        const save = desk.getByRole("button", { name: "Save form settings" });
        const originalId = await preference.getAttribute("id");
        await save.click();
        await expect(preference).not.toHaveAttribute("id", originalId!);
        await expect(save).toBeDisabled();
        expect(await canLeaveBranch(page)).toBe(true);
        expect(session.writes).toEqual(Array(2).fill("POST /api/branches/pilot/admissions"));
    });

    test("saving a QR dropdown change clears its draft while the desk stays open", async ({ page }) => {
        const { session, desk } = await openApplications(page);
        await desk.getByText("QR form settings", { exact: true }).click();
        const preference = desk.getByRole("combobox", { name: "Preferred shift" });
        await preference.click();
        await page.getByRole("option", { name: "Staff fill at the desk" }).click();
        const save = desk.getByRole("button", { name: "Save form settings" });
        const originalId = await preference.getAttribute("id");
        await save.click();
        await expect(desk.getByText("Saved.", { exact: true })).toBeVisible();
        await expect(preference).not.toHaveAttribute("id", originalId!);
        await expect(preference).toHaveText("Staff fill at the desk");
        await expect(save).toBeDisabled();
        await session.switchToBasic();
        await expect(page.locator("#bp-main")).toHaveAttribute("aria-busy", "false");
        expect(session.writes).toEqual(["POST /api/branches/pilot/admissions"]);
    });

    test("QR dropdown browsing and choosing the existing value leave no draft", async ({ page }) => {
        const { session, desk } = await openApplications(page);
        await desk.getByText("QR form settings", { exact: true }).click();
        const control = desk.getByRole("combobox", { name: "Preferred shift" });
        await control.press("End");
        await control.press("Escape");
        await control.click();
        await page.getByRole("option", { name: "Student may skip" }).click();
        await session.switchToBasic();
        await expect(page.locator("#bp-main")).toHaveAttribute("aria-busy", "false");
        expect(session.writes).toEqual([]);
    });

    for (const edited of [true, false]) test(edited
        ? "closing the QR preview preserves unsaved settings on downgrade"
        : "typing in the QR preview alone leaves no draft even while open", async ({ page }) => {
        const { session, desk } = await openApplications(page);
        await desk.getByText("QR form settings", { exact: true }).click();
        if (edited) {
            await desk.getByRole("combobox", { name: "Preferred shift" }).click();
            await page.getByRole("option", { name: "Staff fill at the desk" }).click();
        }
        await desk.getByRole("button", { name: "Preview student form" }).click();
        const preview = desk.getByRole("form", { name: "Preview student form" });
        await preview.getByRole("textbox", { name: /Student name/ }).fill("Sample student");
        if (edited) {
            await desk.getByRole("button", { name: "Close form preview" }).click();
            await expect(preview).toHaveCount(0);
            await expect(desk.getByRole("button", { name: "Save form settings" })).toBeEnabled();
        }
        await session.switchToBasic();
        if (edited) {
            const warning = page.getByRole("dialog", { name: "Workspace access changed" });
            await expect(warning).toBeVisible();
            await warning.getByRole("button", { name: "Continue to the updated workspace" }).click();
            await cancel(page);
            await expect(warning).toBeVisible();
            await expect(page.locator(".ui-admission-desk .ui-choice-value").filter({ hasText: "Staff fill at the desk" })).toHaveCount(1);
        } else {
            await expect(page.locator("#bp-main")).toHaveAttribute("aria-busy", "false");
        }
        expect(session.writes).toEqual([]);
    });

    for (const [edit, scenario] of [
        ["none", "seat search and clearing leave no draft"],
        ["fee", "seat search and clearing preserve a fee edit"],
        ["seat", "seat selection alone protects the allocation"],
        ["shift", "seat search and clearing preserve a shift change"],
    ] as const) test(scenario, async ({ page }) => {
        const seats = Array.from({ length: 16 }, (_, index) => ({
            seatId: "seat-" + (index + 1), label: "A" + (index + 1), occupied: index === 14, occupiedBy: null,
        }));
        await page.route("**/api/branches/pilot/shifts/*/seat-map*", route => route.fulfill({
            json: { seats, totalSeats: seats.length, occupiedCount: 1, availableCount: seats.length - 1 },
        }));
        const session = await openWorkspace(page, "allocations", "PRO");
        if (page.viewportSize()!.width >= 768) await page.getByRole("button", { name: "Grid view" }).click();
        await page.locator(".ui-allocation-card:visible").first().getByRole("button", { name: "Change" }).click();
        const dialog = page.getByRole("dialog", { name: "Change seat or shift" });
        const search = dialog.getByRole("searchbox", { name: "Search seats" });
        await expect(search).toBeVisible();
        if (edit === "fee") await dialog.locator("#update-allocation-fee").fill("1234");
        if (edit === "seat") await dialog.getByRole("button", { name: "Seat A12", exact: true }).click();
        if (edit === "shift") await dialog.locator(".ui-shift-choice").filter({ hasText: "Evening" }).first().click();
        if (edit !== "seat") {
            await search.fill("A15");
            await expect(dialog.getByRole("button", { name: /Seat A15/ })).toBeDisabled();
            await dialog.getByRole("button", { name: "Available only" }).click();
            await expect(dialog.getByText("No seats match this view")).toBeVisible();
            await search.press("Escape");
            await expect(search).toHaveValue("");
        }
        await session.switchToBasic();
        if (edit === "none") {
            await expect(page.locator("#bp-main")).toHaveAttribute("aria-busy", "false");
        } else {
            await expect(page.getByRole("dialog", { name: "Workspace access changed" })).toBeVisible();
            if (edit === "fee") await expect(page.locator("#update-allocation-fee")).toHaveValue("1234");
            if (edit === "seat") await expect(page.locator('.ui-seat-choices [aria-pressed="true"]')).toHaveText("A12");
            if (edit === "shift") await expect(page.locator('.ui-shift-choice[aria-pressed="true"]').filter({ hasText: "Evening" }).first()).toBeVisible();
        }
        expect(session.writes).toEqual([]);
    });

    test("student fee history search and calendar leave no draft inside the drawer", async ({ page }) => {
        const session = await openWorkspace(page, "students");
        await page.locator(".ui-student-roster .ui-record-results").getByRole("button", { name: "Actions", exact: true }).first().click();
        await page.getByRole("menuitem", { name: /View Fees/ }).click();
        const history = page.locator(".ui-student-fees .ui-collection-history");
        await history.getByRole("searchbox").fill("Aarav");
        await history.getByRole("button", { name: "Open calendar for Collection month" }).click();
        await page.getByRole("dialog", { name: "Collection month" }).getByRole("button", { name: "August 2026" }).click();
        await expect(history.getByLabel("Collection month", { exact: true })).toHaveValue("2026-08");
        await session.switchToBasic();
        await expect(page.locator("#bp-main")).toHaveAttribute("aria-busy", "false");
        expect(session.writes).toEqual([]);
    });

    test("a month filter is not an unsaved edit", async ({ page }) => {
        const session = await openWorkspace(page, "payments");
        await page.getByRole("button", { name: "Open calendar for Collection month" }).click();
        await page.getByRole("dialog", { name: "Collection month" }).getByRole("button", { name: "August 2026" }).click();
        await expect(page.getByLabel("Collection month", { exact: true })).toHaveValue("2026-08");
        await session.switchToBasic();
        await expect(page.locator("#bp-main")).toHaveAttribute("aria-busy", "false");
        await expect(page.getByRole("dialog", { name: "Workspace access changed" })).toHaveCount(0);
        expect(session.writes).toEqual([]);
    });
});

for (const status of [401, 403, 404]) test(`access ${status} clears drafts and shows a generic denied state`, async ({ page }, info) => {
    let denied = false;
    await page.route("**/api/branches/pilot/access", route => denied
        ? route.fulfill({ status, json: { error: "Synthetic denied access" } }) : route.continue());
    await page.goto("/branch/pilot/students?mode=after&lang=en");
    await page.getByRole("button", { name: "Add student", exact: true }).click();
    await page.locator("#add-student-name").fill(draftName);
    denied = true;
    await page.evaluate(() => window.dispatchEvent(new Event("billing-access-changed")));
    await expect(page.getByRole("heading", { name: "No access", exact: true })).toBeVisible();
    await expect(page.getByRole("dialog")).toHaveCount(0);
    await expect(page.locator("main")).not.toContainText(draftName);
    await expect(page.locator("main")).not.toContainText("Your draft is still here");
    await capture(page, info, `access-denied-${status}`);
    denied = false;
    await page.getByRole("button", { name: "Retry", exact: true }).click();
    await page.getByRole("button", { name: "Add student", exact: true }).click();
    await expect(page.locator("#add-student-name")).toHaveValue("");
});

test("row menus focus visible items on Enter and arrow keys and restore the trigger", async ({ page }) => {
    await page.goto("/branch/pilot/students?mode=after&lang=en");
    const trigger = page.locator('button[aria-label="Actions"]:visible').first();
    for (const key of ["Enter", "ArrowUp", "ArrowDown"]) {
        await trigger.focus();
        await page.keyboard.press(key);
        const items = page.getByRole("menuitem").filter({ visible: true });
        await expect(key === "ArrowUp" ? items.last() : items.first()).toBeFocused();
        await page.keyboard.press("Escape");
        await expect(trigger).toBeFocused();
        await expect(page.getByRole("menu")).toHaveCount(0);
    }
});
