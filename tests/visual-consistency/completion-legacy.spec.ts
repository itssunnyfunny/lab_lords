import { expect, test } from "@playwright/test";
import { installCompletionImport } from "./completion-import-fixture.mjs";

for (const kind of ["unmarked", "november"] as const) {
    test(`retired ${kind} draft offers a fresh upload without opening an editor`, async ({ page }) => {
        const state = await installCompletionImport(page, kind);
        await page.goto(`/branch/pilot/onboarding/import/session-${kind}?mode=after&lang=en`);
        await expect(page.getByRole("heading", { name: "This import is read-only", exact: true })).toBeVisible();
        await expect(page.getByRole("combobox", { name: "Import step" })).toHaveCount(0);
        await expect(page.getByRole("navigation", { name: "Import steps" })).toHaveCount(0);
        await expect(page.getByRole("button", { name: "Confirm columns" })).toHaveCount(0);
        await expect(page.getByRole("button", { name: /Review and save|Confirm import/ })).toHaveCount(0);
        if (kind === "november") {
            for (const label of ["Rows fully imported", "Rows partly saved", "Rows left out", "Rows without saved work"]) {
                const total = page.getByText(label, { exact: true }).locator("..");
                await expect(total.getByText("1", { exact: true })).toBeVisible();
            }
            await expect(page.getByRole("link", { name: "View saved students" })).toHaveAttribute("href", "/branch/pilot/students");
        }
        const restart = page.getByRole("link", { name: "Start a new import" });
        await expect(restart).toHaveAttribute("href", "/branch/pilot/onboarding/import");
        await restart.click();
        await expect(page.getByRole("heading", { name: "Import assistant", exact: true })).toBeVisible();
        expect(state.requests).toEqual([]);
    });
}
