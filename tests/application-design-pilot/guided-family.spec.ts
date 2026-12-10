import { reviewEvidencePath } from "../browser/helpers/review-evidence";
import fs from "node:fs";
import { expect, test, type Page, type TestInfo } from "@playwright/test";
import { installCompletionImport } from "../visual-consistency/completion-import-fixture.mjs";
import AxeBuilder from "@axe-core/playwright";

const evidence = reviewEvidencePath("docs/redesign/application-rollout-evidence/guided");
const sessionPath = "/branch/pilot/onboarding/import/session-guided";
const selectedCaptures = new Set([
    "onboarding-entry:desktop-1440",
    "onboarding-entry:mobile-390",
    "onboarding-review:mobile-390",
    "onboarding-hi:mobile-320",
    "invite-review:mobile-390",
    "import-assistant:desktop-1440",
    "import-assistant:mobile-390",
    "import-review:mobile-390",
]);

function expectNoHorizontalOverflow(page: Page) {
    return expect(page.evaluate(() => Math.max(document.documentElement.scrollWidth, document.body.scrollWidth) <= innerWidth + 1)).resolves.toBe(true);
}

async function capture(page: Page, info: TestInfo, name: string) {
    if (!selectedCaptures.has(`${name}:${info.project.name}`)) return;
    fs.mkdirSync(evidence, { recursive: true });
    await page.evaluate(() => document.fonts.ready);
    await page.screenshot({ path: `${evidence}/${name}-${info.project.name}.png`, animations: "disabled" });
}

type ImportFixture = {
    historyFails: boolean;
    createFails: boolean;
    creates: Array<{ method: string; body: Record<string, unknown> }>;
};

async function installImportFixtures(page: Page): Promise<ImportFixture> {
    const fixture: ImportFixture = { historyFails: false, createFails: false, creates: [] };
    await page.route(/\/api\/branches\/pilot\/import-sessions(?:\?.*)?$/, async route => {
        if (route.request().method() === "GET") {
            await route.fulfill(fixture.historyFails
                ? { status: 503, json: { error: "Synthetic import history failure" } }
                : { json: [{
                    id: "session-guided", branchId: "pilot", sourceType: "PASTED_TABLE", fileName: "Pasted table",
                    status: "ANALYZED", engineVersion: 2, goal: "FULL", isCurrentExperience: true, draftRevision: 1,
                    activeEvaluationRevision: 1, archivedAt: null, summary: { totalRows: 1, readinessScore: 100 },
                    createdAt: "2026-09-28T06:00:00.000Z", updatedAt: "2026-09-28T06:00:00.000Z",
                }, {
                    id: "session-unmarked", branchId: "pilot", sourceType: "CSV", fileName: "Older register.csv",
                    status: "PARTIAL", engineVersion: 2, goal: "FULL", isCurrentExperience: false, draftRevision: 1,
                    summary: { totalRows: 4, readinessScore: 50 }, updatedAt: "2026-09-20T06:00:00.000Z",
                }] });
            return;
        }
        if (route.request().method() === "POST") {
            fixture.creates.push({ method: "POST", body: route.request().postDataJSON() as Record<string, unknown> });
            await route.fulfill(fixture.createFails
                ? { status: 503, json: { error: "Synthetic staging failure" } }
                : { json: { sessionId: "session-guided", runId: null, status: "ANALYZED" } });
            return;
        }
        await route.fulfill({ status: 405, json: { error: "Fixture method not allowed" } });
    });
    return fixture;
}

test("onboarding keeps four-step validation and staged trial request identity", async ({ page }, info) => {
    const errors: string[] = [];
    page.on("pageerror", error => errors.push(error.message));
    const requests: Array<Record<string, unknown>> = [];
    await page.route(/\/api\/onboarding(?:\?.*)?$/, async route => {
        requests.push(route.request().postDataJSON() as Record<string, unknown>);
        await route.fulfill({ status: 503, json: { error: "Synthetic setup failure" } });
    });
    await page.goto("/onboarding?mode=after&lang=en");
    await expect(page.getByRole("heading", { level: 1, name: "Set up Lab Lords" })).toBeVisible();
    await expect(page.locator('[data-app-design-pilot="workspace"]').first()).toBeVisible();
    await expect(page.getByRole("heading", { level: 2, name: "Tell us about your business" })).toBeVisible();
    await capture(page, info, "onboarding-entry");
    await expectNoHorizontalOverflow(page);
    await page.getByRole("button", { name: "Continue", exact: true }).click();
    await expect(page.locator("#setup-business-error")).toBeVisible();
    await page.getByLabel("Library / centre name", { exact: true }).fill("Shanti Study Library");
    await page.getByLabel("Owner phone", { exact: true }).fill("9876543210");
    await page.locator("summary").filter({ hasText: "Workspace name (optional)" }).click();
    await page.getByLabel("Workspace name", { exact: true }).fill("Shanti Learning Spaces");
    await page.getByRole("button", { name: "Continue", exact: true }).click();
    await expect(page.getByRole("heading", { level: 2, name: "Make room for your students" })).toBeVisible();
    await page.getByLabel("How many physical seats are here?", { exact: true }).fill("8");
    await page.getByLabel("Student monthly fee (₹)", { exact: true }).fill("600");
    await page.getByRole("button", { name: "Continue", exact: true }).click();
    await expect(page.getByRole("heading", { level: 2, name: "Try the plan that fits your work" })).toBeVisible();
    await page.getByRole("button").filter({ has: page.getByText("Standard", { exact: true }) }).click();
    await page.getByRole("button", { name: "Continue", exact: true }).click();
    await expect(page.getByRole("heading", { level: 2, name: "A good start, your way" })).toBeVisible();
    await page.getByRole("button", { name: /Import existing records/ }).click();
    await capture(page, info, "onboarding-review");
    expect(requests).toHaveLength(0);
    await page.getByRole("button", { name: "Create my workspace", exact: true }).click();
    await expect.poll(() => requests.length).toBe(1);
    expect(requests[0]).toMatchObject({
        orgName: "Shanti Learning Spaces", branchName: "Shanti Study Library", seatCount: 8,
        trialPlan: "STANDARD", selectedPostTrialPlan: "STANDARD", multiShifts: [],
        shifts: [{ name: "Daily session", startTime: "06:00", endTime: "22:00", price: 600 }],
    });
    await expect(page.getByText("Something went wrong. Try again.")).toBeVisible();
    await expect(page.getByRole("heading", { level: 2, name: "Recover your saved setup" })).toBeVisible();
    await page.getByRole("button", { name: "Retry saved setup", exact: true }).click();
    await expect.poll(() => requests.length).toBe(2);
    expect(requests[1]).toEqual(requests[0]);
    expect(errors).toEqual([]);
});

test("guided entry stays localized at Hindi, Hinglish and 320px", async ({ page }, info) => {
    const errors: string[] = [];
    page.on("pageerror", error => errors.push(error.message));
    for (const [lang, htmlLang] of [["hi", "hi-IN"], ["hinglish", "hi-Latn-IN"]] as const) {
        await page.goto(`/onboarding?mode=after&lang=${lang}`);
        await expect(page.locator("html")).toHaveAttribute("lang", htmlLang);
        await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
        await expect(page.getByRole("heading", { level: 2 })).toBeVisible();
        await expectNoHorizontalOverflow(page);
        if (info.project.name === "mobile-320" && lang === "hi") await capture(page, info, "onboarding-hi");
    }
    expect(errors).toEqual([]);
});

test("invite preview keeps accept, signed-out and invalid states distinct", async ({ page }, info) => {
    const errors: string[] = [];
    page.on("pageerror", error => errors.push(error.message));
    let attempts = 0;
    await page.route(/\/api\/invites\/invite-pilot\/accept$/, async route => {
        attempts++;
        await route.fulfill(attempts === 1
            ? { status: 503, json: { error: "Synthetic invite failure" } }
            : { json: { branchId: "pilot" } });
    });
    await page.goto("/invite/invalid?mode=after&lang=en");
    await expect(page.getByRole("heading", { level: 1, name: "Invite not found" })).toBeVisible();
    await expect(page.locator('[data-app-design-pilot="workspace"]').first()).toBeVisible();
    await expect(page.getByRole("link", { name: "Return to workspaces" })).toHaveAttribute("href", "/app");
    await expectNoHorizontalOverflow(page);
    if (info.project.name !== "mobile-320") {
        const { violations } = await new AxeBuilder({ page }).analyze();
        expect(violations.filter(item => ["serious", "critical"].includes(item.impact!))).toEqual([]);
    }
    await page.goto("/invite/signed-out?mode=after&lang=en");
    await expect(page.getByRole("link", { name: "Sign in to join" })).toHaveAttribute("href", /redirect_url=%2Finvite%2Finvite-pilot/);
    await expect(page.getByRole("link", { name: "Create account" })).toBeVisible();
    await page.goto("/invite/empty-email?mode=after&lang=en");
    await expect(page.getByRole("button", { name: "Accept invite" })).toBeVisible();
    await expect(page.getByRole("link", { name: "Sign in to join" })).toHaveCount(0);
    await page.goto("/invite/invite-pilot?mode=after&lang=en");
    await expect(page.getByRole("heading", { level: 1, name: "Join Shanti Study Library" })).toBeVisible();
    await expect(page.getByText("staff@example.test")).toBeVisible();
    await expect(page.getByRole("button", { name: "Accept invite" })).toBeVisible();
    await capture(page, info, "invite-review");
    await page.getByRole("button", { name: "Accept invite" }).focus();
    await expect(page.getByRole("button", { name: "Accept invite" })).toBeFocused();
    await page.keyboard.press("Enter");
    await expect(page.getByRole("alert")).toContainText("Something went wrong. Try again.");
    await page.getByRole("button", { name: "Accept invite" }).click();
    await expect.poll(() => attempts).toBe(2);
    await expect(page).toHaveURL(/\/app$/);
    expect(errors).toEqual([]);
});

test("import assistant recovers history and preserves pasted staging request", async ({ page }, info) => {
    const errors: string[] = [];
    page.on("pageerror", error => errors.push(error.message));
    const fixture = await installImportFixtures(page);
    await installCompletionImport(page);
    fixture.historyFails = true;
    await page.goto("/branch/pilot/onboarding/import?mode=after&lang=en");
    await expect(page.getByRole("heading", { level: 1, name: "Import assistant" })).toBeVisible();
    await expect(page.locator('[data-app-design-pilot="workspace"]').first()).toBeVisible();
    await expect(page.getByText("Nothing is created until the final review.", { exact: false })).toBeVisible();
    await expect(page.getByRole("button", { name: "Retry history" })).toBeVisible();
    fixture.historyFails = false;
    await page.getByRole("button", { name: "Retry history" }).click();
    await expect(page.getByRole("button", { name: "Resume Pasted table" })).toBeVisible();
    await expect(page.getByRole("button", { name: /View import history.*Older register/ })).toBeVisible();
    await page.locator("#main-content").evaluate(async element => {
        element.scrollTop = 0;
        await new Promise(requestAnimationFrame);
    });
    await capture(page, info, "import-assistant");
    await page.getByRole("button", { name: "Paste table" }).click();
    const pastedRows = page.getByRole("textbox", { name: "Paste rows with a header" });
    const table = "Name\tMobile\nAarav Mehta\t9876543210";
    await pastedRows.fill(table);
    await page.getByRole("button", { name: "Upload file" }).click();
    await page.locator('input[type="file"]').setInputFiles({
        name: "synthetic-workbook.xlsx",
        mimeType: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
        buffer: Buffer.from("synthetic workbook fixture"),
    });
    await page.route("**/api/branches/pilot/import-sessions", async route => {
        if (!route.request().headers()["content-type"]?.startsWith("multipart/form-data")) return route.fallback();
        await route.fulfill({ status: 422, json: {
            code: "IMPORT_WORKBOOK_SELECTION_REQUIRED",
            workbook: { sheets: [{
                name: "Roster", populatedRows: 7, columnCount: 2, suggestedHeaderRow: 1,
                headerCandidates: [{ rowNumber: 1, values: ["Name", "Mobile"], filledCells: 2 }],
            }] },
        } });
    });
    await page.getByRole("button", { name: "Prepare my records" }).click();
    const headerRow = page.getByRole("spinbutton", { name: "Header row number" });
    await headerRow.fill("3");
    await page.getByRole("button", { name: "Paste table" }).click();
    await expect(pastedRows).toHaveValue(table);
    await page.getByRole("button", { name: "Upload file" }).click();
    await expect(headerRow).toHaveValue("3");
    await expect(page.getByText("synthetic-workbook.xlsx", { exact: true })).toBeVisible();
    await page.getByRole("button", { name: "Paste table" }).click();
    fixture.createFails = true;
    await page.getByRole("button", { name: "Prepare my records", exact: true }).click();
    await expect(page.getByRole("alert")).toContainText("Something went wrong. Try again.");
    expect(fixture.creates[0]).toMatchObject({ method: "POST", body: { goal: "FULL", experience: "GUIDED_SETUP_V2", fileName: "Pasted table", pastedTable: "Name\tMobile\nAarav Mehta\t9876543210" } });
    fixture.createFails = false;
    await page.getByRole("button", { name: "Prepare my records", exact: true }).click();
    await expect(page).toHaveURL(/\/onboarding\/import\/session-guided\?goal=FULL/);
    await expect(page.getByRole("heading", { name: "Check your students" })).toBeVisible();
    await expect.poll(() => fixture.creates.length).toBe(2);
    await expectNoHorizontalOverflow(page);
    expect(errors).toEqual([]);
});

test("import review retries and shows the current workspace with editable source meanings", async ({ page }, info) => {
    const errors: string[] = [];
    page.on("pageerror", error => errors.push(error.message));
    const fixture = await installCompletionImport(page);
    fixture.failRead = true;
    await page.goto(`${sessionPath}?mode=after&lang=en`);
    await expect(page.getByRole("heading", { name: "Import could not be loaded" })).toBeVisible();
    fixture.failRead = false;
    await page.getByRole("button", { name: "Try again", exact: true }).click();
    await expect(page.getByRole("heading", { name: "Check your students", exact: true })).toBeVisible();
    const steps = ["Records", "Timings", "Seats and assignments", "Review and import"];
    if (page.viewportSize()!.width < 768) {
        await page.getByRole("combobox", { name: "Import step" }).click();
        for (const name of steps) await expect(page.getByRole("option", { name, exact: true })).toBeVisible();
        await page.keyboard.press("Escape");
    } else {
        const navigation = page.getByRole("navigation", { name: "Import steps" });
        for (const name of steps) await expect(navigation.getByRole("button", { name, exact: true })).toBeVisible();
    }
    await capture(page, info, "import-review");
    await page.getByText("Inspect uploaded columns and meanings", { exact: true }).click();
    const field = page.getByRole("combobox", { name: "ERP field for Name" });
    const column = field.locator("xpath=ancestor::*[self::tr or self::article][1]");
    await expect(column.getByText("Matched the uploaded heading.", { exact: true })).toBeVisible();
    await field.click();
    await page.getByRole("option", { name: "Phone number", exact: true }).click();
    await expect(column.getByText("Reviewed manually", { exact: true })).toBeVisible();
    await expect(column.getByText("Selected during column review.", { exact: true })).toBeVisible();
    await page.getByRole("button", { name: "Reset column changes", exact: true }).click();
    await expect(field).toContainText("Student name");
    await expect(column.getByText("Matched the uploaded heading.", { exact: true })).toBeVisible();
    await expectNoHorizontalOverflow(page);
    await page.goto(`${sessionPath}?mode=after&lang=en&role=readonly`);
    await expect(page.getByText("Import access is currently unavailable.")).toBeVisible();
    await page.getByText("Inspect uploaded columns and meanings", { exact: true }).click();
    await expect(page.getByRole("button", { name: "Confirm columns" })).toBeDisabled();
    expect(fixture.requests).toEqual([]);
    expect(errors).toEqual([]);
});
