import { expect, test, type Page } from "@playwright/test";
import type { WorkspaceDirectory } from "@/types";

test.beforeEach(async ({ context }, info) => {
    test.skip(!info.project.name.startsWith("mobile"), "Phone layout only");
    await context.route("**/*", route =>
        new URL(route.request().url()).hostname === "127.0.0.1" ? route.continue() : route.abort()
    );
});

async function open(page: Page, path = "", lang = "en") {
    await page.goto(`/branch/pilot${path}?mode=after&lang=${lang}`);
    await page.getByTestId("synthetic-pilot-label").evaluate(node => node.remove());
    await expect(page.locator(".ui-daily-nav")).toBeInViewport({ ratio: 1 });
    await page.evaluate(() => document.fonts.ready);
}

test("the whole priority row opens its destination and the daily bar stays reachable", async ({ page }) => {
    await open(page);
    const row = page.locator(".rd-attention-list article").first();
    await expect(row).toBeInViewport({ ratio: 1 });
    const metric = await page.locator(".rd-metrics").boundingBox();
    const last = await page.locator(".rd-attention-list article").last().boundingBox();
    expect(last!.y + last!.height).toBeLessThanOrEqual(metric!.y);
    const target = await row.getByRole("link").getAttribute("href");
    const label = await row.locator("h3").boundingBox();
    await page.touchscreen.tap(label!.x + 5, label!.y + 5);
    await expect.poll(() => new URL(page.url()).pathname).toBe(new URL(target!, page.url()).pathname);
    await expect(page.locator(".ui-daily-nav")).toBeInViewport({ ratio: 1 });
});

test("long workspace names and a short viewport keep the switcher and branch search operable", async ({ page }) => {
    const branchName = "Central library and examination reading room, second floor";
    await page.route("**/api/workspaces", async route => {
        const response = await route.fetch();
        const directory = await response.json() as WorkspaceDirectory;
        for (const organization of directory.organizations) {
            organization.name = "Shanti Learning and Competitive Examination Study Centres";
            for (const branch of organization.branches) branch.name = branchName;
        }
        await route.fulfill({ json: directory });
    });
    await open(page);
    const header = page.locator(".reference-topbar");
    await expect(header.locator(".ui-workspace-branch-name")).toHaveText(branchName);
    await expect(header.getByRole("combobox")).toBeInViewport({ ratio: 1 });
    expect(await header.evaluate(el => el.scrollWidth <= el.clientWidth && el.scrollHeight <= el.clientHeight)).toBe(true);
    const search = header.getByRole("button", { name: "Search current branch" });
    await search.click();
    await page.setViewportSize({ width: page.viewportSize()!.width, height: 370 });
    const dialog = page.getByRole("dialog", { name: "Search this branch" });
    const field = dialog.getByRole("combobox");
    await expect(field).toBeFocused();
    await expect(field).toBeInViewport({ ratio: 1 });
    await expect(field).toHaveCSS("font-size", "16px");
    await expect(dialog.getByRole("option").first()).toBeInViewport({ ratio: 1 });
    await field.press("ArrowDown");
    await expect(dialog.getByRole("option").nth(1)).toHaveAttribute("aria-selected", "true");
    await field.press("Escape");
    await expect(search).toBeFocused();
});

test("seat filters and all three fee states fit without a sideways swipe", async ({ page }, info) => {
    test.setTimeout(100_000);
    for (const language of ["en", "hi", "hinglish"]) {
        for (const area of ["seats", "payments"]) {
            await open(page, "/" + area, language);
            const seats = area === "seats";
            const group = page.locator(seats ? ".ui-seat-status" : ".ui-fee-tabs");
            await expect(group.getByRole("button")).toHaveCount(3);
            const first = page.locator(seats ? ".ui-seat-grid article" : "[data-payment-record-card]").first();
            await expect(first).toBeInViewport({ ratio: 1 });
            const controls = page.locator(".ui-daily-nav > *, .ui-fee-tabs button, .ui-fee-month button, .ui-seat-status button, .ui-seat-filters .ui-choice-trigger, .ui-seat-filter-actions button:visible");
            expect(await controls.evaluateAll(nodes => nodes.every(node => {
                const box = node.getBoundingClientRect();
                return box.width >= 44 && box.height >= 44 && box.left >= 0 && box.right <= innerWidth;
            }))).toBe(true);
            expect(await page.locator("main, .ui-fee-tabs, .ui-seat-status, .ui-daily-nav").evaluateAll(
                nodes => nodes.every(node => node.scrollWidth <= node.clientWidth)
            )).toBe(true);
            await page.screenshot({ path: info.outputPath(`${area}-${language}.png`), animations: "disabled" });
            if (!seats) {
                await page.locator(".ui-payment-history .ui-secondary-tools summary").click();
                await expect(page.locator('.ui-secondary-tools a[href$="/desk/expenses"]')).toBeVisible();
            }
        }
    }
});

test("fees stay readable with the breakdown open and collection returns focus", async ({ page }) => {
    await open(page, "/payments");
    const first = page.locator("[data-payment-record-card]").first();
    const breakdown = first.locator("summary");
    await breakdown.tap();
    await expect(first.locator(".ui-fee-breakdown")).toBeVisible();
    expect(await first.evaluate(el => el.scrollWidth <= el.clientWidth)).toBe(true);
    const collect = first.getByRole("button", { name: "Collect fee", exact: true });
    await collect.click();
    await expect(page.getByRole("dialog")).toBeVisible();
    await page.keyboard.press("Escape");
    await expect(collect).toBeFocused();
    await expect(first.locator(".ui-fee-breakdown")).toBeVisible();
});
