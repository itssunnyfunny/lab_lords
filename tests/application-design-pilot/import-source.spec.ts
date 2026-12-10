import { expect, test, type Route } from "@playwright/test";

const branchId = "pilot";
const now = "2026-08-18T10:00:00.000Z";

function fulfillJson(route: Route, body: unknown, status = 200) {
    return route.fulfill({
        status,
        contentType: "application/json",
        body: JSON.stringify(body),
    });
}

function analysisRun(status: string) {
    return {
        id: "run_analysis",
        importSessionId: "session_pdf",
        importPlanId: null,
        targetRevision: 0,
        kind: "ANALYSIS",
        status,
        totalItems: 0,
        completedItems: 0,
        succeededItems: 0,
        failedItems: 0,
        skippedItems: 0,
        cancelledItems: 0,
        createdAt: now,
        updatedAt: now,
    };
}

test("import assistant workbook review accepts a manual header row and checks the pasted request size", async ({ page }) => {
    let postCount = 0;
    let submittedHeaderRow: string | null = null;
    await page.route(`**/api/branches/${branchId}/import-sessions`, async route => {
        if (route.request().method() === "GET") return fulfillJson(route, []);
        postCount += 1;
        if (postCount > 1) {
            const multipart = route.request().postData() ?? "";
            submittedHeaderRow = /name="headerRow"\r?\n\r?\n8(?:\r?\n|--)/.test(multipart) ? "8" : null;
        }
        return fulfillJson(route, {
            error: "Select the worksheet and header row before importing.",
            code: "IMPORT_WORKBOOK_SELECTION_REQUIRED",
            workbook: {
                format: "XLSX",
                sheets: [{
                    name: "Students",
                    populatedRows: 20,
                    columnCount: 4,
                    suggestedHeaderRow: 1,
                    headerCandidates: [{ rowNumber: 1, values: ["Report title"], filledCells: 1 }],
                }],
            },
        }, 422);
    });

    await page.goto(`/branch/${branchId}/onboarding/import?mode=after&lang=en`);
    await expect(page.getByRole("heading", { name: "Import assistant" })).toBeVisible();

    await page.locator('input[type="file"]').setInputFiles({
        name: "students.xlsx",
        mimeType: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
        buffer: Buffer.from("browser-workbook-fixture"),
    });
    await page.getByRole("button", { name: "Prepare my records" }).click();

    await expect(page.getByRole("group", { name: "Choose worksheet headings" })).toBeVisible();
    const manualHeader = page.getByRole("spinbutton", { name: "Header row number" });
    await manualHeader.fill("8");
    await expect(manualHeader).toHaveValue("8");
    await expect(page.getByRole("button", { name: "Continue with selected worksheet" })).toBeEnabled();
    await page.getByRole("button", { name: "Continue with selected worksheet" }).click();
    await expect.poll(() => submittedHeaderRow).toBe("8");

    await page.getByRole("button", { name: "Paste table" }).click();
    const paste = page.getByRole("textbox", { name: /Paste rows with a header/i });
    await paste.evaluate(element => {
        const setter = Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, "value")?.set;
        setter?.call(element, "\\".repeat(2_240_000));
        element.dispatchEvent(new Event("input", { bubbles: true }));
    });
    await page.getByRole("button", { name: "Prepare my records" }).click();
    await expect(page.getByRole("alert").filter({ hasText: "exceed the 4.25 MiB request limit" })).toBeVisible();
    expect(postCount).toBe(2);
});

test("import review for a persisted PDF waiting state resumes after reload and requires confirmation", async ({ page }) => {
    let confirmed = false;
    await page.route(`**/api/branches/${branchId}/import-sessions`, async route => {
        if (route.request().method() === "GET") {
            return fulfillJson(route, [{
                id: "session_pdf",
                branchId,
                sourceType: "PDF",
                fileName: "register.pdf",
                status: "UPLOADED",
                isCurrentExperience: true,
                engineVersion: 2,
                goal: "FULL",
                draftRevision: 0,
                activeEvaluationRevision: null,
                archivedAt: null,
                updatedAt: now,
                summary: { totalRows: 1, readinessScore: 0 },
            }]);
        }
        return fulfillJson(route, {
            sessionId: "session_pdf",
            runId: "run_analysis",
            status: "WAITING_FOR_USER",
            requiresPdfConfirmation: true,
            extractionPreview: [{ "column_1: Name": "Asha" }],
        }, 202);
    });
    await page.route(`**/api/branches/${branchId}/import-sessions/session_pdf?**`, route => {
        const rowFilter = new URL(route.request().url()).searchParams.get("rowFilter") ?? "all";
        return fulfillJson(route, {
            engineVersion: 2, goal: "FULL", commits: [],
            id: "session_pdf",
            status: "UPLOADED",
            sourceType: "PDF",
            fileName: "register.pdf",
            draftRevision: 0,
            activeEvaluationRevision: null,
            sourceConfiguration: { experience: "GUIDED_SETUP_V2", pdfConfirmed: confirmed },
            extractionPreview: [{
                rowNumber: 2,
                rawData: { "column_1: Name": "Asha", "column_2: Phone": "9876543210" },
            }],
            mapping: null,
            questions: [],
            summary: { totalRows: 1, readyRows: 0, needsReviewRows: 0, warningRows: 0, blockedRows: 0, skippedRows: 0, attention: [] },
            // Real unanalysed PDF rows are PENDING, so an attention page is empty.
            rows: [],
            rowPage: {
                filter: rowFilter,
                issueCode: null,
                limit: 120,
                cursor: null,
                nextCursor: null,
                hasMore: false,
                totalRows: 1,
                filteredRows: 0,
                returnedRows: 0,
            },
            latestRun: analysisRun(confirmed ? "RUNNING" : "WAITING_FOR_USER"),
        });
    });
    await page.route(`**/api/branches/${branchId}/import-runs/run_analysis`, route => fulfillJson(route, analysisRun(confirmed ? "RUNNING" : "WAITING_FOR_USER")));
    await page.route(`**/api/branches/${branchId}/import-sessions/session_pdf/analyze`, async route => {
        expect(await route.request().postDataJSON()).toEqual({ confirmPdfExtraction: true });
        confirmed = true;
        return fulfillJson(route, { runId: "run_analysis", status: "RUNNING" }, 202);
    });

    await page.goto(`/branch/${branchId}/onboarding/import?mode=after&lang=en`);
    await page.locator('input[type="file"]').setInputFiles({ name: "register.pdf", mimeType: "application/pdf", buffer: Buffer.from("%PDF-browser") });
    await page.getByRole("button", { name: "Prepare my records" }).click();
    await expect(page.getByRole("heading", { name: "Review PDF extraction" })).toBeVisible();

    await page.reload();
    const resume = page.getByRole("button", { name: "Resume register.pdf" });
    await resume.focus();
    await page.keyboard.press("Enter");
    await expect(page.getByRole("heading", { name: "Check the extracted PDF rows before preparing records." })).toBeVisible();
    await expect(page.getByText(/column_1: Name: Asha/)).toBeVisible();
    const confirm = page.getByRole("button", { name: "Confirm PDF extraction and prepare" });
    expect(confirmed).toBe(false);
    await confirm.focus();
    await page.keyboard.press("Enter");
    await expect.poll(() => confirmed).toBe(true);
    await expect(page.getByText("Preparing your records...", { exact: true })).toBeVisible();
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1)).toBe(true);
});
