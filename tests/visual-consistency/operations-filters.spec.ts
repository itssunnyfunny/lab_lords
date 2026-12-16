import { expect, test } from "@playwright/test";
import { installTasksFixture } from "../application-design-pilot/tasks-family-fixture";

test.beforeEach(async ({ context }) => {
    await context.route("**/*", route =>
        new URL(route.request().url()).hostname === "127.0.0.1" ? route.continue() : route.abort()
    );
});

test("report date errors block preview and download until the calendar restores a 93-day range", async ({ page }) => {
    const ranges: string[] = [];
    await page.route("**/api/branches/pilot/reports?*", route => {
        const params = new URL(route.request().url()).searchParams;
        ranges.push([params.get("from"), params.get("through")].join("/"));
        return route.fulfill({ json: {
            columns: ["Student"], rows: [["Sample"]], count: 1, asOf: "2026-04-03T06:00:00.000Z",
        } });
    });
    await page.goto("/branch/pilot/reports?mode=after&lang=en");
    await page.getByTestId("synthetic-pilot-label").evaluate(node => node.remove());
    const from = page.getByLabel("From date", { exact: true });
    const through = page.getByLabel("Through date", { exact: true });
    const download = page.getByRole("button", { name: "Download CSV" });
    const error = page.locator("#report-date-error");
    await expect(download).toBeEnabled();
    ranges.length = 0;
    await page.getByRole("button", { name: "Open calendar for From date" }).click();
    await page.getByRole("dialog").getByRole("button", { name: "Clear" }).click();
    await expect(error).toHaveText("Choose a start and end date.");
    for (const field of [from, through]) {
        await expect(field).toHaveAttribute("aria-invalid", "true");
        await expect(field).toHaveAttribute("aria-describedby", "report-date-error");
    }
    await expect(download).toHaveCount(0);
    await through.fill("2026-04-03");
    await from.fill("2026-04-04");
    await expect(error).toHaveText("The end date must be on or after the start date.");
    await from.fill("2025-12-31");
    await expect(error).toHaveText("Choose a date range of 93 days or less.");
    await from.press("Alt+ArrowDown");
    await expect(page.locator(".ui-calendar-grid button:focus")).toHaveText("31");
    await page.keyboard.press("ArrowRight");
    await expect(page.locator(".ui-calendar-grid button:focus")).toHaveText("1");
    await page.keyboard.press("Enter");
    await expect(from).toHaveValue("2026-01-01");
    await expect(error).toHaveCount(0);
    await expect(download).toBeEnabled();
    expect(ranges).toEqual(["2026-01-01/2026-04-03"]);
});

test("tasks keep paging actions together and clear a search from the second page", async ({ page }, info) => {
    await installTasksFixture(page);
    await page.goto("/branch/pilot/tasks?mode=after&lang=en&scenario=pagination");
    await page.getByTestId("synthetic-pilot-label").evaluate(node => node.remove());
    const pager = page.locator(".ui-task-pages");
    const next = pager.getByRole("button", { name: "Next page" });
    const previous = pager.getByRole("button", { name: "Previous page" });
    await expect(next).toBeEnabled();
    await expect(previous).toBeDisabled();
    if (info.project.name.startsWith("mobile")) {
        await page.evaluate(() => document.fonts.ready);
        const boxes = await pager.getByRole("button").evaluateAll(buttons => buttons.map(button => button.getBoundingClientRect().toJSON()));
        expect(boxes).toHaveLength(3);
        expect(boxes.every(box => box.top === boxes[0].top && box.height >= 44 && box.width >= 44)).toBe(true);
        expect(await pager.evaluate(node => node.scrollWidth <= node.clientWidth)).toBe(true);
    }
    await next.click();
    await expect(previous).toBeEnabled();
    await expect(next).toBeDisabled();
    await previous.click();
    await expect(next).toBeEnabled();
    await next.click();
    await expect(previous).toBeEnabled();
    await page.getByLabel("Search tasks").fill("no matching record");
    await expect(page.getByRole("heading", { name: "No tasks match these filters." })).toBeVisible();
    await expect(pager).toHaveCount(0);
    await page.getByRole("button", { name: "Clear filters" }).click();
    await expect(page.getByLabel("Search tasks")).toHaveValue("");
    await expect(previous).toBeDisabled();
    await expect(next).toBeEnabled();
});
