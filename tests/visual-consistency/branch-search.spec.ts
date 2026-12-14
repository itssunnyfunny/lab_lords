import { expect, test } from "@playwright/test";

test("a new branch search clears the old keyboard target before the response arrives", async ({ page, context }) => {
    await context.route("**/*", route =>
        new URL(route.request().url()).hostname === "127.0.0.1" ? route.continue() : route.abort()
    );
    await page.goto("/branch/pilot/tasks?mode=after&lang=en");
    await page.getByTestId("synthetic-pilot-label").evaluate(node => node.remove());
    const field = page.getByRole("combobox", { name: "Search current branch" });
    if (page.viewportSize()!.width < 1024) {
        await page.getByRole("button", { name: "Search current branch" }).click();
    } else {
        await field.click();
    }
    await expect(field).toHaveAttribute("aria-activedescendant", /.+/);
    let finish!: () => void;
    const pending = new Promise<void>(resolve => { finish = resolve; });
    await page.route("**/api/branches/pilot/search?*", async route => {
        await pending;
        await route.fulfill({ json: [] });
    });
    const sent = page.waitForRequest("**/api/branches/pilot/search?*");
    await field.fill("missing record");
    await field.press("Enter");
    await sent;
    try {
        await expect(field).not.toHaveAttribute("aria-activedescendant", /.+/);
        await field.press("Enter");
        await expect(field).toHaveValue("missing record");
        await expect(page).toHaveURL(/\/tasks\?/);
    } finally {
        finish();
    }
    await expect(page.getByText("No matches for “missing record”.", { exact: true }).last()).toBeVisible();
    await field.press("Escape");
});
