import assert from "node:assert/strict";
import { chromium, expect } from "@playwright/test";
import { operationsPreviewAddresses, verifiedPreviewOrigin } from "../application-design-pilot/preview-server.mjs";

const origin = await verifiedPreviewOrigin("working", operationsPreviewAddresses().working, process.cwd());
const browser = await chromium.launch({ channel: "chrome", args: ["--renderer-process-limit=2"] });
let page;
try {
    const context = await browser.newContext({ viewport: { width: 1360, height: 900 }, reducedMotion: "reduce" });
    await context.route(url => url.protocol.startsWith("http") && url.origin !== origin, route => route.abort());
    page = await context.newPage();
    page.setDefaultTimeout(10000);
    const pageErrors = [];
    page.on("pageerror", error => { pageErrors.push(error.message); console.error("Browser error", error.message); });
    const goto = path => page.goto(origin + path, { waitUntil: "commit" });
    const button = name => page.getByRole("button", { name, exact: true });
    const heading = name => page.getByRole("heading", { name });
    const main = page.locator("main").last();
    const visibleRecord = name => main.getByText(name, { exact: true }).filter({ visible: true }).first();
    const navigationAllowed = () => page.evaluate(() => window.dispatchEvent(new CustomEvent(
        "lablords:before-workspace-navigation", { cancelable: true, detail: { resume: () => {} } }
    )));
    const branch = "/branch/pilot";
    const ok = description => console.log("PASS", description);

    await goto("/__review");
    await heading("Sample pages").waitFor({ timeout: 90000 });
    const fontResults = await page.evaluate(async () => {
        const samples = [
            ["Inter", "400", "Students"], ["Manrope", "600", "Payments"],
            ["Geist Mono", "400", "123"], ["Noto Sans Devanagari", "400", "उपस्थिति"],
            ["Playfair Display", "italic 600", "Welcome"],
        ];
        return Promise.all(samples.map(async ([family, style, sample]) => {
            const faces = await document.fonts.load(`${style} 16px "${family}"`, sample);
            return { family, loaded: faces.length > 0 && faces.every(face => face.status === "loaded") };
        }));
    });
    for (const { family, loaded } of fontResults) assert(loaded, `Missing application font: ${family}`);
    ok("The browser loads all five application fonts, including Devanagari and the italic display face");
    await page.getByRole("link", { name: "Review the 20 design changes" }).click();
    await expect(heading("20 changes in the working design")).toBeVisible();
    await expect(page.locator("main ol > li > a")).toHaveCount(20);
    await goto(branch + "/tasks");
    const languageLink = page.getByRole("link", { name: "Language", exact: true });
    await languageLink.click();
    await expect(page).toHaveURL(/\/account\/preferences\?.*#language$/);
    assert.equal(new URL(page.url()).searchParams.get("returnTo"), branch + "/tasks");
    await expect(page.getByText(/Interface and document languages save as soon as you choose them/)).toBeVisible();
    const screenLanguage = page.locator("#language select").first();
    await screenLanguage.selectOption("hi");
    await expect(page.locator("html")).toHaveAttribute("lang", "hi-IN");
    await page.reload({ waitUntil: "commit" });
    await expect(screenLanguage).toHaveValue("hi");
    ok("1–2 Desktop shortcut retains the workspace and language saves immediately across reload");

    await goto(branch + "/tasks");
    await expect(page).not.toHaveTitle("Tasks | Lab Lords");
    await expect(page).toHaveTitle(/[\u0900-\u097F]+.*Lab Lords/);
    await page.keyboard.press("Control+k");
    const search = page.locator('input[role="combobox"]:visible');
    await search.fill("zznomatch");
    await expect(page.getByText("“zznomatch” के लिए कोई परिणाम नहीं मिला।", { exact: true }).last()).toBeVisible();
    await expect(page.getByRole("status").filter({ hasText: "खोज के 0 परिणाम उपलब्ध हैं" }).last()).toBeAttached();
    await page.keyboard.press("Escape");
    await page.setViewportSize({ width: 390, height: 844 });
    await button("मौजूदा ब्रांच में खोजें").click();
    const mobileSearch = page.getByRole("dialog").getByRole("combobox");
    await mobileSearch.fill("");
    await expect(page.getByRole("dialog").getByRole("option").first()).toBeVisible();
    await mobileSearch.pressSequentially("zzmobile", { delay: 25 });
    await expect(mobileSearch).toHaveValue("zzmobile");
    await expect(page.getByRole("dialog").getByText("“zzmobile” के लिए कोई परिणाम नहीं मिला।")).toBeVisible();
    assert.equal(await navigationAllowed(), true);
    await page.keyboard.press("Escape");
    await goto("/account/preferences");
    await page.locator("#language select").first().selectOption("en");
    await expect(page.locator("html")).toHaveAttribute("lang", "en-IN");
    await goto(branch + "/tasks");
    await expect(page.getByRole("navigation", { name: "Daily navigation" }).getByRole("link", { name: "Fees" })).toHaveAttribute("href", /\/payments/);
    await button("More navigation").click();
    await expect(languageLink).toBeVisible();
    await goto(branch + "?plan=BASIC&legacy=1");
    await button("Open navigation").click();
    await expect(languageLink).toBeVisible();
    await expect(page.getByRole("dialog").getByRole("link", { name: "Fees", exact: true })).toBeVisible();
    ok("3–5 Mobile navigation on both plans, localized tab title and search on desktop and mobile");

    await page.setViewportSize({ width: 1360, height: 900 });
    await goto("/account/preferences?reviewFailure=account");
    await expect(page.getByRole("alert").filter({ hasText: "Unable to load account settings." })).toBeVisible();
    await button("Retry").click();
    await expect(page.getByLabel("Interface language", { exact: true })).toBeVisible();
    ok("6 Retry recovers Account Preferences without leaving the page");

    await goto(branch + "/students");
    const studentSearch = page.getByLabel("Search students by name or phone");
    await studentSearch.fill("Aarav");
    await expect(visibleRecord("Aarav Mehta")).toBeVisible();
    await button("Clear filters").click();
    await expect(studentSearch).toHaveValue("");
    await goto(branch + "/students?reviewFailure=students");
    await expect(heading("Student directory unavailable")).toBeVisible();
    await main.getByRole("button", { name: /retry|try again/i }).click();
    await expect(visibleRecord("Aarav Mehta")).toBeVisible();
    ok("7–8 Students clears an active filter with results and recovers a named directory error");

    await goto(branch + "/payments?month=2020-01&status=WAIVED");
    await expect(heading("No waived fees for January 2020")).toBeVisible();
    await button("This month").click();
    await expect(page.getByText("Current month", { exact: true })).toBeVisible();
    ok("9–10 Payments names the empty status and month and returns to the current month");

    await goto(branch + "/attendance");
    const attendanceRow = page.getByRole("article", { name: /^Attendance for / }).first();
    await expect(attendanceRow).toBeVisible();
    const firstName = await attendanceRow.getAttribute("aria-label");
    await button("Next page").click();
    await expect(attendanceRow).not.toHaveAttribute("aria-label", firstName);
    await button("Previous page").click();
    await expect(attendanceRow).toHaveAttribute("aria-label", firstName);
    await button("Open visits").click();
    await page.getByLabel("Attendance date", { exact: true }).fill("2020-01-15");
    await expect(heading("No open visits")).toBeVisible();
    await page.getByLabel("Search name or phone").fill("zzabsent");
    await expect(heading("No open visits match these filters")).toBeVisible();
    await button("Clear filters").click();
    await expect(page.getByLabel("Search name or phone")).toHaveValue("");
    ok("11–12 Attendance navigates back to the same records and explains empty open-visit results");

    await goto(branch + "/analytics");
    await expect(main.getByText(/^Last refreshed/)).toBeVisible();
    assert(Number.isFinite(Date.parse(await main.locator("time[datetime]").first().getAttribute("datetime"))));
    ok("13 Analytics displays the actual refresh time");

    await goto(branch + "/tasks");
    const taskSearch = page.getByLabel("Search tasks");
    await expect(taskSearch).toBeVisible();
    await expect(main.getByRole("button", { name: "Next page" })).toBeEnabled();
    const requests = [];
    const record = request => {
        const url = new URL(request.url());
        if (url.pathname === "/api/branches/pilot/dashboard/tasks") requests.push(url.searchParams);
    };
    page.on("request", record);
    await taskSearch.pressSequentially("zznomatch", { delay: 15 });
    await button("Clear filters").waitFor();
    assert.deepEqual(requests.filter(params => params.get("search")).map(params => params.get("search")), ["zznomatch"]);
    await button("Clear filters").click();
    await expect(taskSearch).toHaveValue("");
    const firstTask = "Review evening shift roster";
    await expect(visibleRecord(firstTask)).toBeVisible();
    await button("Next page").click();
    await expect(visibleRecord("Review tomorrow’s renewals")).toBeVisible();
    await button("Previous page").click();
    await expect(visibleRecord(firstTask)).toBeVisible();
    page.off("request", record);
    await button("Add task").click();
    const draft = page.getByRole("dialog").getByRole("textbox", { name: "Task", exact: true });
    await draft.fill("Check the desk roster");
    await expect(draft).toHaveValue("Check the desk roster");
    assert.equal(await navigationAllowed(), false);
    await page.getByRole("alertdialog", { name: "Unsaved changes" }).getByRole("button", { name: "Cancel" }).click();
    await expect(draft).toHaveValue("Check the desk roster");
    ok("14–16 Tasks sends one settled search, clears empty filters and returns to the first records");

    await goto(branch + "/reports");
    const start = page.getByLabel("From date", { exact: true });
    const end = page.getByLabel("Through date", { exact: true });
    await expect(start).toBeVisible();
    const toDate = await end.inputValue();
    const reportRequests = [];
    const watchReport = request => {
        const url = new URL(request.url());
        if (url.pathname.endsWith("/reports") && url.pathname.startsWith("/api/")) reportRequests.push(url.searchParams.get("from"));
    };
    page.on("request", watchReport);
    for (const value of ["", "2099-01-01", "2000-01-01"]) {
        await start.fill(value);
        await expect(main.locator('input[aria-invalid="true"]').first()).toBeVisible();
        assert.equal(reportRequests.includes(value), false);
    }
    await start.fill(toDate);
    await expect(main.locator('input[aria-invalid="true"]')).toHaveCount(0);
    await expect.poll(() => reportRequests.includes(toDate)).toBe(true);
    page.off("request", watchReport);
    ok("17 Reports blocks incomplete, reversed and overlong ranges, then fetches a valid range");

    await goto(branch + "/staff?reviewFailure=invites");
    await button("Invite staff").click();
    const drawer = page.getByRole("dialog");
    await expect(drawer.getByRole("button", { name: /retry/i })).toBeVisible();
    await expect(drawer.getByText("No active invite links.")).toHaveCount(0);
    await drawer.getByRole("button", { name: /retry/i }).click();
    const revoke = drawer.getByRole("button", { name: "Revoke", exact: true });
    await revoke.click();
    const confirm = page.locator('[role="dialog"], [role="alertdialog"]').filter({ has: page.getByRole("heading", { name: /revoke/i }) }).last();
    await expect(confirm).toContainText(/staff/i);
    await confirm.getByRole("button", { name: "Cancel", exact: true }).click();
    await expect(revoke).toBeVisible();
    await revoke.click();
    const deletion = page.waitForResponse(response => response.request().method() === "DELETE" && response.url().includes("/staff-invites/"));
    await confirm.getByRole("button", { name: /revoke/i }).click();
    assert((await deletion).ok());
    await expect(page.getByText("No active invite links.", { exact: true })).toBeVisible();
    ok("18–19 Staff retries failed invite reads, cancels revocation and confirms a sample revocation");

    await goto(branch + "/onboarding/import");
    await page.getByRole("button", { name: /show.*more/i }).click();
    const oldest = page.getByRole("button", { name: /Attendance register 2026-01/ });
    await oldest.click();
    await expect(page).toHaveURL(/\/archive-2026-01/);
    await expect(visibleRecord("Attendance register 2026-01.csv")).toBeVisible();
    await expect(main.getByRole("link", { name: "Start a new import" })).toBeVisible();
    ok("20 Recent imports expands beyond eight and opens the oldest available record");

    assert.deepEqual(pageErrors, []);
} catch (error) {
    if (page) console.error("Preview state", new URL(page.url()).pathname, (await page.locator("h1,h2,[role=alert],vite-error-overlay").allTextContents().catch(() => [])).join(" | ").slice(0,550));
    throw error;
} finally {
    await browser.close();
}
