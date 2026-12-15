import { expect, test, type Locator, type Page } from "@playwright/test";

test.beforeEach(async ({ context }) => {
    await context.route("**/*", route =>
        new URL(route.request().url()).hostname === "127.0.0.1" ? route.continue() : route.abort()
    );
    await context.addInitScript(() => localStorage.setItem("lab-lords:data-view-mode", "grid"));
});

async function open(page: Page, area: "students" | "payments", params: Record<string, string> = {}) {
    const query = new URLSearchParams({ mode: "after", plan: "PRO", lang: "en", ...params });
    await page.goto(`/branch/pilot/${area}?${query}`);
    await page.getByTestId("synthetic-pilot-label").evaluate(node => node.remove());
    await page.evaluate(() => document.fonts.ready);
}

async function checkInside(cards: Locator) {
    await expect(cards.first()).toBeVisible();
    expect(await cards.evaluateAll(nodes => nodes.every(card =>
        card.scrollWidth <= card.clientWidth && Array.from(card.querySelectorAll("dd, summary, button")).every(element => {
            if (!element.getClientRects().length) return true;
            const box = element.getBoundingClientRect();
            const outer = card.getBoundingClientRect();
            return box.left >= outer.left && box.right <= outer.right;
        })
    ))).toBe(true);
}

test("roster groups seat and enrollment separately from the three balance figures", async ({ page }, info) => {
    await open(page, "students");
    const cards = page.locator("[data-student-record-card]");
    const first = cards.first();
    await expect(first.locator(".ui-student-context")).toContainText("Joined");
    await expect(first.locator(".ui-student-context")).toContainText("A1");
    const figures = first.locator(".ui-student-amounts");
    await expect(figures.locator("dt")).toHaveText(["Due:", "Paid:", "Monthly fee:"]);
    await expect(figures.locator("dd")).toHaveText([/₹\s?2,400/, /₹\s?400/, /₹\s?1,400/]);
    await expect(cards.nth(1).locator(".ui-record-card-due")).toHaveAttribute("data-outstanding", "false");
    await checkInside(cards);
    await page.screenshot({ path: info.outputPath("roster-grid.png"), animations: "disabled" });

    await open(page, "students", { role: "restricted" });
    await expect(first).toContainText("No payment access");
    await expect(first.locator(".ui-student-amounts")).toHaveCount(0);
    await expect(first).not.toContainText("₹");
});

test("equal locker rent charges identify the selected locker through waiver confirmation", async ({ page }, info) => {
    const waived: string[] = [];
    const lockers = ["L-11", "L-12"];
    await page.route("**/api/branches/pilot/payments?*", async route => {
        if (new URL(route.request().url()).searchParams.get("status") !== "DUE") return route.continue();
        const { items: [payment] } = await (await route.fetch()).json();
        const items = lockers.map((label, index) => ({
            ...payment, id: `rent-${index}`, type: "LOCKER_RENT", amount: 200, collectedAmount: 0,
            lockerRental: { locker: { label } },
        })).filter(row => !waived.includes(row.id));
        await route.fulfill({ json: { items, total: items.length, nextCursor: null } });
    });
    await page.route("**/api/payments/*/waive", route => {
        const id = new URL(route.request().url()).pathname.split("/").at(-2)!;
        waived.push(id);
        return route.fulfill({ json: { id, status: "WAIVED" } });
    });
    await open(page, "payments");
    const cards = page.locator('[data-fee-status="DUE"]');
    await expect(cards).toHaveCount(2);
    await checkInside(cards);
    const dialog = page.getByRole("alertdialog", { name: "Waive Payment" });
    for (const label of lockers) {
        const identity = "Locker rent · " + label;
        const card = cards.filter({ hasText: identity });
        await expect(card).toHaveCount(1);
        await expect(card.getByText(identity, { exact: true })).toBeVisible();
        await expect(card.locator(".ui-fee-amount dd")).toHaveText(/₹\s?200/);
        await card.locator('button[aria-haspopup="menu"]').click();
        await page.getByRole("menuitem", { name: "Waive Payment" }).click();
        await expect(dialog.getByText(identity, { exact: true })).toBeVisible();
        await expect(dialog).toContainText("Aarav Mehta");
        await expect(dialog).toContainText(/Remaining due · ₹\s?200/);
        if (label === lockers[0]) {
            await dialog.getByRole("button", { name: "Cancel" }).click();
            await expect(dialog).toHaveCount(0);
            expect(waived).toEqual([]);
        } else {
            await page.screenshot({ path: info.outputPath("locker-waiver.png"), animations: "disabled" });
            await dialog.getByRole("button", { name: "Yes, Waive" }).click();
        }
    }
    await expect(dialog).toHaveCount(0);
    expect(waived).toEqual(["rent-1"]);
    await expect(cards).toHaveCount(1);
    await expect(cards).toContainText("Locker rent · L-11");
});

test("fee cards distinguish partial, settled and partly waived fees and keep details operable", async ({ page }, info) => {
    await page.route("**/api/branches/pilot/payments?*", async route => {
        const url = new URL(route.request().url());
        if (url.searchParams.get("status") !== "WAIVED") return route.continue();
        url.searchParams.set("status", "DUE");
        const response = await route.fetch({ url: url.href });
        const { items } = await response.json();
        const waived = { ...items[0], id: "sample-waived", status: "WAIVED", collectedAmount: 400, waivedAmount: 1000 };
        const legacy = { ...items[1], id: "sample-legacy", status: "WAIVED", ledgerBacked: false };
        await route.fulfill({ json: { items: [waived, legacy], total: 2, nextCursor: null } });
    });
    await open(page, "payments");
    const due = page.locator('[data-fee-status="DUE"]').first();
    await expect(due.locator(".ui-fee-partial")).toContainText(/Partially paid · ₹\s?400/);
    await expect(due.locator(".ui-fee-amount dd")).toHaveText(/₹\s?1,000/);
    await expect(due.locator(".ui-fee-date dd")).toHaveText("05 Jul 2026");
    await checkInside(due);
    await page.screenshot({ path: info.outputPath("fee-grid.png"), animations: "disabled" });
    const toggle = due.locator("summary");
    await toggle.focus();
    await page.keyboard.press("Enter");
    await expect(due.locator(".ui-fee-breakdown dd")).toHaveText([/₹\s?1,400/, /₹\s?400/, /₹\s?0/, /₹\s?1,000/]);
    await expect(toggle).toBeFocused();
    await checkInside(due);

    const tabs = page.locator(".ui-fee-tabs");
    await tabs.getByRole("button", { name: /^Paid/ }).click();
    const paid = page.locator('[data-fee-status="PAID"]').first();
    await expect(paid.locator(".ui-fee-state")).toHaveText("Paid");
    await expect(paid.locator(".ui-fee-amount")).toContainText("1,500");
    await expect(paid.getByRole("button", { name: "History" })).toBeVisible();
    await tabs.getByRole("button", { name: /^Waived/ }).click();
    const waived = page.locator('[data-fee-status="WAIVED"]');
    await expect(waived.first().locator(".ui-fee-facts")).toContainText(/Collected amount\s*₹\s?400/);
    await expect(waived.first().locator(".ui-fee-facts")).toContainText(/Waived amount\s*₹\s?1,000/);
    await expect(waived.getByRole("button", { name: "Collect fee" })).toHaveCount(0);
    await expect(waived.last()).toContainText("Historical record · no generated receipt");
    await expect(waived.last().locator("summary")).toHaveCount(0);
    await checkInside(waived);
    await page.screenshot({ path: info.outputPath("waived-grid.png"), animations: "disabled" });
});

test("long Hindi grid records retain all allocations and large financial figures", async ({ page }) => {
    await page.route("**/api/branches/pilot/students?*", async route => {
        const response = await route.fetch();
        const data = await response.json();
        const first = data.items[0];
        if (first?.seatAllocations?.length) {
            first.name = "परीक्षा केंद्र अध्ययन कक्ष बहुत लंबा छात्र नाम";
            first.monthlyFee = 2147483647;
            first.seatAllocations.push({ ...first.seatAllocations[0], id: "other-allocation",
                seat: { id: "upper", label: "Upper" }, shift: { id: "long", name: "ExtendedHours".repeat(4) } });
        }
        await route.fulfill({ json: data });
    });
    await open(page, "students", { lang: "hi" });
    const card = page.locator("[data-student-record-card]").first();
    await expect(card.locator(".ui-student-seats li")).toHaveCount(2);
    await expect(card.locator(".ui-student-amounts")).toContainText("2,14,74,83,647");
    await checkInside(card);
});
