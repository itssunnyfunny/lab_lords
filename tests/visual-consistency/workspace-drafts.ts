import { expect, type Page } from "@playwright/test";
import { WORKSPACE_NAVIGATION_REQUEST } from "../../lib/workspaceNavigationGuard";

export function canLeaveBranch(page: Page) {
    return page.evaluate(type => window.dispatchEvent(new CustomEvent(type, {
        cancelable: true, detail: { resume: () => {} },
    })), WORKSPACE_NAVIGATION_REQUEST);
}

export async function stayWithDraft(page: Page) {
    expect(await canLeaveBranch(page)).toBe(false);
    const confirmation = page.getByRole("alertdialog", { name: "Unsaved changes" });
    await confirmation.getByRole("button", { name: "Cancel", exact: true }).click();
    await expect(confirmation).toHaveCount(0);
}

export async function openWorkspace(page: Page, area: string, initialPlan: "STANDARD" | "PRO" | "BASIC" = "STANDARD") {
    await page.context().route("**/*", route => new URL(route.request().url()).hostname === "127.0.0.1" ? route.continue() : route.abort());
    // Page-specific fixtures (such as the complete settings response) take precedence.
    await page.context().route("**/api/branches/pilot", route => route.request().method() === "GET" ? route.fulfill({ json: {
        id: "pilot", name: "Shanti Study Library", organizationId: "org-pilot", defaultFee: 1400, defaultAdmissionFee: 0,
    } }) : route.fallback());
    await page.route("**/api/branches/pilot/basic-overview", route => route.fulfill({ json: {
        branchId: "pilot", today: "2026-09-22", activeStudents: 3, money: { collectedThisMonth: 1900, pendingDues: 2400 },
    } }));
    await page.clock.install({ time: new Date("2026-09-22T06:30:00Z") });
    let plan: "STANDARD" | "PRO" | "BASIC" = initialPlan;
    const writes: string[] = [];
    page.on("request", request => {
        const { pathname } = new URL(request.url());
        if (request.method() !== "GET" && (pathname.startsWith("/api/branches/pilot/") || pathname.startsWith("/api/seat-allocations/"))) {
            writes.push(request.method() + " " + pathname);
        }
    });
    const access = "**/api/branches/pilot/access";
    await page.route(access, async route => {
        // The pilot derives both the branch and billing snapshots from the referring plan.
        const referer = new URL(route.request().headers().referer);
        referer.searchParams.set("plan", plan);
        const response = await route.fetch({ headers: { referer: referer.href }, maxRetries: 2 });
        await route.fulfill({ response });
    });
    await page.goto(`/branch/pilot/${area}?mode=after&lang=en&plan=${initialPlan}&legacy=1`);
    async function switchPlan(next: "BASIC" | "PRO") {
        plan = next;
        const refreshed = page.waitForResponse(access);
        // Advance the visible workspace's scheduled access poll without a reload.
        await page.clock.fastForward(30_001);
        expect(await (await refreshed).json()).toMatchObject({ effectivePlan: next });
    }
    return { writes, switchToBasic: () => switchPlan("BASIC"), switchToPro: () => switchPlan("PRO") };
}
