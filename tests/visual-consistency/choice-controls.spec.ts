import { expect, test, type Locator, type Page } from "@playwright/test";

const longName = "कार्यालय " + "ExampleLongUnbrokenLabel".repeat(3);
const assignees = [
    "Alpha", "Alpine", ...Array.from({ length: 65 }, (_, index) => `Sample owner ${index + 1}`), longName,
].map((name, index) => ({ id: `sample-${index}`, name }));

test.beforeEach(async ({ page, context }) => {
    await context.route("**/*", route =>
        new URL(route.request().url()).hostname === "127.0.0.1" ? route.continue() : route.abort()
    );
    await page.route("**/api/branches/pilot/dashboard/tasks**", route =>
        route.fulfill({ json: { items: [], assignees, nextCursor: null } })
    );
    await page.goto("/branch/pilot/tasks?mode=after&lang=en");
    await page.getByTestId("synthetic-pilot-label").evaluate(node => node.remove());
    await expect(page.locator(".ui-task-list .ui-record-empty")).toBeVisible();
    await page.evaluate(() => document.fonts.ready);
});

async function active(field: Locator, text: string) {
    await expect.poll(() => field.evaluate(node => {
        const id = node.getAttribute("aria-activedescendant");
        return id ? document.getElementById(id)?.textContent : null;
    })).toBe(text);
}

async function withinViewport(page: Page) {
    await expect.poll(() => page.locator(".ui-choice-popup").evaluate(element => {
        const box = element.getBoundingClientRect();
        return box.left >= 7 && box.top >= 7 && box.right <= innerWidth - 7 && box.bottom <= innerHeight - 7;
    })).toBe(true);
}

test("typing on a closed short list mounts its options without committing a change", async ({ page }) => {
    const status = page.getByRole("combobox", { name: "Status", exact: true });
    await status.press("c");
    await expect(status).toHaveAttribute("aria-expanded", "true");
    await expect(page.getByRole("listbox", { name: "Status" })).toBeVisible();
    await expect(page.locator(".ui-choice-search")).toHaveCount(0);
    await active(status, "Completed");
    await expect(page.getByRole("option", { name: "Open", exact: true })).toHaveAttribute("aria-selected", "true");
    await withinViewport(page);
    await status.press("Escape");
    await expect(status).toHaveText("Open");
    await expect(status).toBeFocused();
    await status.press("Home");
    await status.press("ArrowUp");
    await active(status, "All");
    await status.press("Enter");
    await expect(status).toHaveText("All");
    await expect(status).toHaveAttribute("aria-expanded", "false");
});

test("keyboard navigation stays in the list and Escape closes only the popup", async ({ page }) => {
    await page.getByRole("button", { name: "Add task", exact: true }).click();
    const dialog = page.getByRole("dialog");
    const owner = dialog.getByRole("combobox", { name: "Owner" });
    await owner.press("Enter");
    await expect(page.locator("[data-dialog-overlay]").getByRole("listbox")).toBeVisible();
    await expect(owner).toBeFocused();
    const y = (await owner.boundingBox())!.y;
    await owner.press("a");
    await owner.press("l");
    await active(owner, "Alpha");
    await owner.press("PageDown");
    await active(owner, "Sample owner 6");
    await owner.press("End");
    await active(owner, longName);
    const last = page.getByRole("option", { name: longName });
    await expect(last).toBeInViewport({ ratio: 0.98 });
    expect(await last.evaluate(node => node.scrollWidth <= node.clientWidth)).toBe(true);
    expect((await owner.boundingBox())!.y).toBeCloseTo(y, 0);
    await withinViewport(page);
    await owner.press("Escape");
    await expect(page.getByRole("listbox")).toHaveCount(0);
    await expect(owner).toHaveText("Unassigned");
    await expect(owner).toBeFocused();
    await expect(dialog).toBeVisible();
});

test("large sets allow explicit search, narrow resizing, and selecting a complete long label", async ({ page }, info) => {
    await page.getByRole("button", { name: "Add task", exact: true }).click();
    const owner = page.getByRole("dialog").getByRole("combobox", { name: "Owner" });
    const mobile = info.project.name.startsWith("mobile");
    if (mobile) await owner.tap();
    else await owner.click();
    const search = page.locator(".ui-choice-search").getByRole("searchbox");
    await expect(search).not.toBeFocused();
    await withinViewport(page);
    if (mobile) {
        const panel = (await page.locator(".ui-choice-popup").boundingBox())!;
        expect(panel.y + panel.height).toBeLessThan((await owner.boundingBox())!.y);
        await search.tap();
    } else {
        await owner.press("Tab");
        await expect(search).toBeFocused();
        await search.press("Shift+Tab");
        await expect(owner).toBeFocused();
        await owner.press("Tab");
    }
    await expect(search).toBeFocused();
    await search.fill("unknown");
    await expect(page.locator(".ui-choice-popup [role=status]")).toContainText("No matches");
    await search.press("Enter");
    await expect(owner).toHaveText("Unassigned");
    if (mobile) await page.setViewportSize({ width: 320, height: 360 });
    await search.fill("कार्यालय");
    await withinViewport(page);
    await expect(page.getByRole("listbox").getByRole("option")).toHaveCount(1);
    await active(search, longName);
    const result = page.getByRole("option", { name: longName });
    await expect(result).toBeInViewport();
    expect((await result.boundingBox())!.height).toBeGreaterThanOrEqual(44);
    await page.screenshot({ path: info.outputPath("choice-search.png"), animations: "disabled" });
    if (mobile) await result.tap();
    else await search.press("Enter");
    await expect(owner).toHaveText(longName);
    await expect(owner).toBeFocused();
    expect(await owner.evaluate(node => node.scrollWidth <= node.clientWidth)).toBe(true);
    await owner.press("Enter");
    await expect(search).toHaveValue("");
    await expect(page.getByRole("option", { name: longName })).toHaveAttribute("aria-selected", "true");
});
