import { expect, test, type Page } from "@playwright/test";

test.beforeEach(async ({ context }) => {
    await context.route("**/*", route =>
        new URL(route.request().url()).hostname === "127.0.0.1" ? route.continue() : route.abort()
    );
});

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

test("QR review keeps the seating choice and fee when a decline is cancelled", async ({ page }, info) => {
    let writes = 0;
    await page.route("**/api/branches/pilot/admissions", route => {
        if (route.request().method() === "POST") writes++;
        return route.fulfill({ json: {
            link: null, defaultFee: 1200, defaultAdmissionFee: 150, nextCursor: null,
            rows: [{ id: "preview", name: "Synthetic applicant", phone: null, studentId: null,
                preference: "Evening with weekend study sessions", status: "PENDING", possibleMatches: [] }],
        } });
    });
    await page.goto("/branch/pilot/students?mode=after&lang=en");
    await page.getByTestId("synthetic-pilot-label").evaluate(node => node.remove());
    if (page.viewportSize()!.width < 640) {
        await page.getByRole("button", { name: "Tools", exact: true }).click();
        await expect(page.getByRole("menuitem", { name: "Enquiry callbacks" })).toBeVisible();
        await page.getByRole("menuitem", { name: "QR applications" }).click();
    } else {
        await page.getByRole("button", { name: "QR applications" }).click();
    }
    const desk = page.getByRole("dialog", { name: "QR applications" });
    const row = desk.getByRole("button", { name: /Synthetic applicant/ });
    await expect(row).toBeVisible();
    await page.screenshot({ path: info.outputPath("qr-inbox.png"), animations: "disabled" });
    await row.click();
    const fee = desk.getByLabel(/Monthly fee/);
    await fee.fill("1350");
    const choice = desk.getByRole("combobox", { name: "Seating decision" });
    await choice.click();
    await page.getByRole("option", { name: "Admit without assigning a seat" }).click();
    const decline = desk.getByRole("button", { name: "Decline application" });
    await decline.click();
    const confirmation = page.getByRole("alertdialog");
    await expect(confirmation).toContainText("Synthetic applicant");
    const cancel = confirmation.getByRole("button", { name: "Cancel" });
    await expect(cancel).toBeFocused();
    await cancel.click();
    await expect(decline).toBeFocused();
    await expect(choice).toHaveText("Admit without assigning a seat");
    await expect(fee).toHaveValue("1350");
    expect(await desk.evaluate(node => node.scrollWidth <= node.clientWidth)).toBe(true);
    await page.screenshot({ path: info.outputPath("qr-review.png"), animations: "disabled" });
    await desk.getByRole("button", { name: "All applications" }).click();
    await expect(row).toBeFocused();
    expect(writes).toBe(0);
});
