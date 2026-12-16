import { expect, test } from "@playwright/test";
import { installSettingsRouteFixture } from "../application-design-pilot/settings-route-closeout-fixture";

const student = { id: "student-aarav", name: "Aarav Mehta", phone: "+91 98765 43210" };
const monthly = {
    id: "monthly", type: "MONTHLY", studentId: student.id, student, status: "DUE", ledgerBacked: true,
    dueDate: "2026-09-01", periodStart: "2026-09-01", periodEnd: "2026-09-30", isOverdue: true,
    amount: 600, collectedAmount: 100, waivedAmount: 50,
};
const locker = {
    ...monthly, id: "rent", type: "LOCKER_RENT", lockerRental: { locker: { label: "B-24" } },
    dueDate: "2026-09-22", isOverdue: false, amount: 200, collectedAmount: 0, waivedAmount: 0,
};
const path = "/branch/pilot/fees?plan=BASIC&legacy=1&mode=after&lang=en";

test.beforeEach(async ({ page, context }) => {
    await context.route("**/*", route => new URL(route.request().url()).hostname === "127.0.0.1" ? route.continue() : route.abort());
    await installSettingsRouteFixture(page);
    await page.route("**/api/branches/pilot/basic-overview", route => route.fulfill({ json: {
        branchId: "pilot", today: "2026-09-22", activeStudents: 3, money: { collectedThisMonth: 100, pendingDues: 650 },
    } }));
    await page.route("**/api/branches/pilot/payments?*", route => {
        const status = new URL(route.request().url()).searchParams.get("status");
        return route.fulfill({ json: { items: status === "WAIVED" ? [] : [locker, monthly], nextCursor: null } });
    });
});

test("Basic separates overdue balances from current dues even when filtered by phone or overdue status", async ({ page }) => {
    await page.route("**/api/branches/pilot/collections*", route => route.fulfill({ json: { items: [], nextCursor: null } }));
    await page.goto(path);
    const balances = page.locator(".bp-account-balance");
    await expect(balances.locator("strong")).toHaveText("Total due ₹650");
    await expect(balances.locator(".bp-fee-overdue")).toHaveText("Overdue ₹450");
    const search = page.getByLabel("Search fees");
    await search.fill("098765 43210");
    await page.getByRole("button", { name: /Overdue 1/ }).click();
    await expect(balances.locator(".bp-fee-overdue")).toHaveText("Overdue ₹450");
    await expect(balances.locator("strong")).toHaveText("Total due ₹650");
    await search.fill("098765 43211");
    await expect(balances).toHaveCount(0);
});

test("Basic includes paged waivers exactly once without offering them for collection", async ({ page }) => {
    const waivedLocker = { ...locker, status: "WAIVED", waivedAmount: 200 };
    const settled = {
        ...monthly, id: "settled", status: "WAIVED", isOverdue: false, collectedAmount: 0, waivedAmount: 600,
        studentId: "settled-student", student: { id: "settled-student", name: "Riya Shah" },
    };
    await page.route("**/api/branches/pilot/payments?*", route => {
        const params = new URL(route.request().url()).searchParams;
        // The locker was waived between the all-time read and the waiver read.
        if (params.get("status") !== "WAIVED") return route.fallback();
        const second = params.get("cursor") === "next";
        return route.fulfill({ json: { items: second ? [settled] : [waivedLocker], nextCursor: second ? null : "next" } });
    });
    await page.route("**/api/branches/pilot/collections*", route => route.fulfill({ json: { items: [], nextCursor: null } }));
    await page.goto(path);
    const rows = page.locator(".bp-fee-row");
    const paidUp = rows.filter({ hasText: settled.student.name });
    await expect(paidUp).toContainText("No outstanding dues");
    await expect(paidUp.getByRole("button", { name: "Record payment" })).toHaveCount(0);
    await paidUp.getByText("Fee balances and waivers").click();
    await expect(paidUp.locator("dl > div").filter({ hasText: "Waived" })).toContainText("₹600");
    await page.getByRole("button", { name: /^Due 1/ }).click();
    await expect(rows).toHaveCount(1);
    await expect(rows).toContainText(student.name);
    await expect(page.locator(".bp-fee-summary strong").first()).toHaveText("₹450");
    await rows.getByText("Fee balances and waivers").click();
    const rent = rows.locator(".bp-ledger-entry").filter({ hasText: "B-24" });
    await expect(rent).toHaveCount(1);
    await expect(rent.locator("dl > div").filter({ hasText: "Waived" })).toContainText("₹200");
    await rows.getByRole("button", { name: "Record payment" }).click();
    const dialog = page.getByRole("dialog", { name: "Record a payment" });
    await expect(dialog.getByRole("checkbox")).toHaveCount(1);
    await expect(dialog).not.toContainText("B-24");
    await expect(dialog.getByLabel("Amount received", { exact: true })).toHaveValue("450");
});

test("Basic keeps a typed instalment when dues change and clears the guard after reverting all edits", async ({ page }) => {
    await page.route("**/api/branches/pilot/collections*", route => route.fulfill({ json: { items: [], nextCursor: null } }));
    await page.goto(path);
    await page.getByLabel("Search fees").fill("9876543210");
    const account = page.locator(".bp-fee-row").filter({ hasText: student.name });
    await expect(account).toContainText("₹650");
    await account.getByText("Fee balances and waivers").click();
    await expect(account).toContainText("B-24");
    await expect(account).toContainText("₹450");
    await account.getByRole("button", { name: "Record payment" }).click();

    const dialog = page.getByRole("dialog", { name: "Record a payment" });
    const amount = dialog.getByLabel("Amount received", { exact: true });
    const rent = dialog.getByRole("checkbox", { name: /B-24/ });
    const record = dialog.getByRole("button", { name: "Record payment" });
    await expect(amount).toHaveValue("650");
    await amount.fill("500");
    await rent.uncheck();
    await expect(amount).toHaveValue("500");
    await expect(record).toBeDisabled();
    await amount.fill("125");
    await expect(record).toBeEnabled();
    await expect(dialog).toContainText("₹525");
    await rent.check();
    await expect(amount).toHaveValue("125");
    await amount.fill("650");

    const method = dialog.getByRole("combobox", { name: "Received by" });
    await method.click();
    await page.getByRole("option", { name: "UPI" }).click();
    await dialog.getByRole("button", { name: "Cancel" }).click();
    const guard = page.getByRole("alertdialog", { name: "Unsaved changes" });
    await guard.getByRole("button", { name: "Cancel" }).click();
    await expect(method).toContainText("UPI");
    await method.click();
    await page.getByRole("option", { name: "Cash" }).click();
    await dialog.getByRole("button", { name: "Cancel" }).click();
    await expect(dialog).toHaveCount(0);
    await expect(guard).toHaveCount(0);
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
});

test("Basic keeps a frozen payment across a truncated success and a malformed lookup", async ({ page }) => {
    const keys: string[] = [];
    let lookups = 0;
    await page.route("**/api/branches/pilot/collections*", route => {
        const request = route.request();
        if (request.method() === "POST") {
            keys.push(request.postDataJSON().idempotencyKey);
            expect(request.headers()["x-collection-account"]).toBe("pilot-owner");
            return route.fulfill({ status: 201, body: "{" });
        }
        if (request.url().includes("recoveryKey=")) {
            lookups++;
            return route.fulfill({ status: 200, body: "{" });
        }
        return route.fulfill({ json: { items: [], nextCursor: null } });
    });
    await page.goto(path);
    await page.getByRole("button", { name: "Record payment", exact: true }).click();
    const dialog = page.getByRole("dialog", { name: "Record a payment" });
    const submit = dialog.getByRole("button", { name: "Record payment", exact: true });
    await submit.click();
    const check = dialog.getByRole("button", { name: "Check saved operation" });
    await check.click();
    await expect.poll(() => lookups).toBe(1);
    await expect(check).toBeEnabled();
    await expect(submit).toBeDisabled();
    expect(keys).toHaveLength(1);
    expect(await page.evaluate(() => sessionStorage.getItem("basic-operation:v1:pilot-owner:pilot"))).toContain(keys[0]);
});

test("Basic reviews changed balances before submitting a typed instalment", async ({ page }) => {
    let changed = false;
    const writes: unknown[] = [];
    await page.route("**/api/branches/pilot/access", async route => {
        const response = await route.fetch({ maxRetries: 2 });
        const access = await response.json();
        if (changed) access.branchName = "Renamed library";
        await route.fulfill({ response, json: access });
    });
    await page.route("**/api/branches/pilot/payments?*", route => {
        if (!changed || new URL(route.request().url()).searchParams.get("status") === "WAIVED") return route.fallback();
        return route.fulfill({ json: { items: [locker, { ...monthly, collectedAmount: 150 }], nextCursor: null } });
    });
    await page.route("**/api/branches/pilot/collections*", route => {
        if (route.request().method() !== "POST") return route.fulfill({ json: { items: [], nextCursor: null } });
        writes.push(route.request().postDataJSON());
        return route.fulfill({ status: 400, json: { error: "Synthetic rejection" } });
    });
    await page.goto(path);
    await page.getByRole("button", { name: "Record payment", exact: true }).click();
    const dialog = page.getByRole("dialog", { name: "Record a payment" });
    const amount = dialog.getByLabel("Amount received", { exact: true });
    const submit = dialog.getByRole("button", { name: "Record payment", exact: true });
    await amount.fill("125");
    await expect(submit).toBeEnabled();
    changed = true;
    await page.evaluate(() => window.dispatchEvent(new Event("billing-access-changed")));
    await expect(dialog.getByRole("alert")).toContainText("The unpaid fees changed.");
    await expect(dialog).toContainText("₹475");
    await expect(amount).toHaveValue("125");
    await expect(submit).toBeDisabled();
    expect(writes).toHaveLength(0);
    await dialog.getByRole("button", { name: "I reviewed the updated dues" }).click();
    await submit.click();
    await expect.poll(() => writes.length).toBe(1);
    expect(writes[0]).toMatchObject({ studentId: student.id, amount: 125, paymentIds: [monthly.id, locker.id] });
});

test("Basic distinguishes historical paid fees from downloadable receipts", async ({ page }) => {
    const historical = { ...monthly, status: "PAID", isOverdue: false, ledgerBacked: false, collectedAmount: 0, waivedAmount: 0 };
    await page.route("**/api/branches/pilot/payments?*", route => {
        const status = new URL(route.request().url()).searchParams.get("status");
        return route.fulfill({ json: { items: status === "WAIVED" ? [] : [historical], nextCursor: null } });
    });
    await page.route("**/api/branches/pilot/collections*", route => route.fulfill({ json: { items: [], nextCursor: null } }));
    await page.goto(path);
    const account = page.locator(".bp-fee-row");
    await account.getByText("Fee balances and waivers").click();
    await expect(account).toContainText("Historical record · no generated receipt");
    await expect(account.getByRole("button", { name: "Record payment" })).toHaveCount(0);
    await expect(page.locator(".bp-history")).toContainText("No receipts recorded yet.");
});

test("Basic does not download a receipt after the cashier closes it during PDF generation", async ({ page }) => {
    const receipt = {
        id: "first", receiptNumber: "LL-001", amount: 50, method: "CASH",
        snapshot: {
            studentName: student.name, studentId: student.id, branchName: "Pilot", organizationName: "Library",
            collectedAt: "2026-09-20T11:00:00Z", recordedBy: "Staff", amount: 50, method: "CASH",
            allocations: [], remainingBalance: 600,
        },
    };
    await page.route("**/api/branches/pilot/collections*", route => route.fulfill({ json: { items: [receipt], nextCursor: null } }));
    await page.route("**/api/branches/pilot/collections/first", route => route.fulfill({ json: receipt }));
    await page.goto(path);
    await page.getByRole("button", { name: /View receipt/ }).click();
    const dialog = page.getByRole("dialog", { name: "Fee receipt" });
    // Pause rendering after the receipt has been rechecked, then observe the completed file and any download.
    await page.evaluate(() => {
        const load = document.fonts.load.bind(document.fonts);
        document.fonts.load = (font, text) => text !== "फीस की रसीद" ? load(font, text) : new Promise<FontFace[]>(resolve => {
            document.body.dataset.rendering = "true";
            window.addEventListener("release-pdf", () => resolve([]), { once: true });
        });
        window.File = new Proxy(File, {
            construct(target, args) {
                const file = Reflect.construct(target, args) as File;
                if (file.type === "application/pdf") document.body.dataset.rendered = file.name;
                return file;
            },
        });
        HTMLAnchorElement.prototype.click = function () { document.body.dataset.download = this.download; };
    });
    await dialog.getByRole("button", { name: "Download PDF" }).click();
    const body = page.locator("body");
    await expect(body).toHaveAttribute("data-rendering", "true");
    await dialog.getByRole("button", { name: "Done" }).click();
    await expect(dialog).toHaveCount(0);
    await page.evaluate(() => window.dispatchEvent(new Event("release-pdf")));
    await expect(body).toHaveAttribute("data-rendered", "LL-001.pdf");
    await expect(body).not.toHaveAttribute("data-download");
});

test("Basic retries the same history page without dropping or repeating earlier receipts", async ({ page }) => {
    let fail = true;
    await page.route("**/api/branches/pilot/collections*", route => {
        const cursor = new URL(route.request().url()).searchParams.get("cursor");
        if (cursor === "next" && fail) return route.fulfill({ status: 503, json: { error: "Unavailable" } });
        const item = {
            id: cursor ? "second" : "first", amount: 50, method: "CASH", receiptNumber: cursor ? "LL-002" : "LL-001",
            snapshot: { studentName: student.name, collectedAt: "2026-09-20T11:00:00Z" },
        };
        return route.fulfill({ json: { items: [item], nextCursor: cursor ? null : "next" } });
    });
    await page.goto(path);
    const history = page.locator(".bp-history");
    const receipts = history.getByRole("button", { name: /View receipt/ });
    await history.getByRole("button", { name: "Load more" }).click();
    await expect(history.getByRole("alert")).toBeVisible();
    await expect(receipts).toHaveCount(1);
    await expect(receipts.first()).toContainText("LL-001");
    fail = false;
    await history.getByRole("button", { name: "Retry" }).click();
    await expect(receipts).toHaveCount(2);
    await expect(receipts.last()).toContainText("LL-002");
    await expect(history.getByRole("alert")).toHaveCount(0);
});
