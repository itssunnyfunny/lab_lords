import { expect, test, type Page } from "@playwright/test";

async function openForm(page: Page) {
    await page.route("**/main.tsx*", route => route.fulfill({
        contentType: "text/javascript", body: 'import "/join-retry.tsx";',
    }));
    await page.route("**/api/join/branch", route => route.fulfill({ json: {
        branchName: "Study Library", revision: 2, fields: { name: "required", phone: "required", preference: "optional" },
    } }));
    await page.goto("/join#" + "x".repeat(43));
    await page.getByLabel(/Student name/).fill("Synthetic applicant");
    await page.getByLabel(/Mobile number/).fill("9876543210");
}

test("a lost application receipt leaves the original answers visible and retries the exact request", async ({ page }, info) => {
    const requests: string[] = [];
    await page.route("**/api/join", route => {
        requests.push(route.request().postData()!);
        if (requests.length === 1) return route.abort("failed");
        return route.fulfill({ status: 202, json: { received: true } });
    });
    await openForm(page);
    await page.getByRole("button", { name: "Submit application" }).click();
    await expect(page.getByRole("alert")).toContainText("For corrections, contact the desk.");
    await expect(page.getByLabel(/Mobile number/)).toHaveValue("9876543210");
    for (const input of await page.locator("form input").all()) await expect(input).not.toBeEditable();
    const mobile = page.getByLabel(/Mobile number/);
    await mobile.selectText();
    await mobile.pressSequentially("9876543211");
    await expect(mobile).toHaveValue("9876543210");
    await expect(page.getByText(/the desk will review your application/)).toHaveCount(0);
    const selector = page.getByRole("combobox");
    for (const lang of ["hi", "hinglish", "en"]) {
        await selector.selectOption(lang);
        if (lang !== "en") {
            await expect(page.getByRole("alert")).not.toContainText("For corrections");
            await page.screenshot({ path: info.outputPath("join-retry-" + lang + ".png"), fullPage: true });
        }
        expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
    }
    await page.screenshot({ path: info.outputPath("join-retry.png"), fullPage: true });
    await page.getByRole("button", { name: "Retry same application" }).press("Enter");
    await expect(page.getByRole("status")).toContainText("the desk will review your application");
    expect(requests).toHaveLength(2);
    expect(requests[1]).toBe(requests[0]);
});

test("a rejected submission can be corrected and a conflicting key never shows a receipt or reload action", async ({ page }) => {
    let attempts = 0;
    await page.route("**/api/join", route => {
        if (++attempts === 1) return route.fulfill({ status: 400, json: { error: "Check the form values and try again." } });
        return route.fulfill({ status: 409, json: { error: "Your changes were not sent. Contact the desk to correct your application." } });
    });
    await openForm(page);
    await page.getByRole("button", { name: "Submit application" }).click();
    await expect(page.getByRole("alert")).toContainText("Check the form values");
    await page.getByLabel(/Mobile number/).fill("9876543211");
    await page.getByRole("button", { name: "Submit application" }).click();
    await expect(page.getByRole("alert")).toContainText("Your changes were not sent.");
    await expect(page.getByRole("button", { name: "Reload form" })).toHaveCount(0);
    await expect(page.getByRole("status")).toHaveCount(0);
    expect(attempts).toBe(2);
});

test("the applicant can still reload a form that the owner changed before submission", async ({ page }) => {
    await page.route("**/api/join", route => route.fulfill({ status: 409, json: {
        error: "The branch updated its form. Reload it before submitting.",
    } }));
    await openForm(page);
    await page.getByRole("button", { name: "Submit application" }).click();
    await expect(page.getByRole("button", { name: "Reload form" })).toBeVisible();
    await expect(page.getByRole("button", { name: "Submit application" })).toHaveCount(0);
});
