import { createReviewSettings } from "../visual-consistency/operations-sample-data.mjs";
import { publicBillingPlans } from "../../lib/billingPlans";
import type { Page, Route } from "@playwright/test";

/** Synthetic responses for the real Settings pages. The Vite harness blocks all unhandled APIs. */
export async function installSettingsRouteFixture(page: Page) {
    const commands: Array<{ method: string; path: string; body: Record<string, unknown> }> = [];
    const { account, branch, org, billingOverview, operation } = createReviewSettings(publicBillingPlans());

    async function reply(route: Route, value: () => unknown, patch?: (body: Record<string, unknown>) => void) {
        const request = route.request();
        if (request.method() === "PATCH") {
            const body = request.postDataJSON() as Record<string, unknown>;
            commands.push({ method: "PATCH", path: new URL(request.url()).pathname, body });
            patch?.(body);
            return route.fulfill({ json: value() });
        }
        return route.fulfill({ json: value() });
    }

    await page.route("**/api/users/me", route => {
        if (route.request().method() === "GET") {
            const requestedLanguage = new URL(page.url()).searchParams.get("lang");
            const interfaceLanguage = requestedLanguage === "hi" || requestedLanguage === "hinglish" ? requestedLanguage : account.interfaceLanguage;
            return route.fulfill({ json: { ...account, interfaceLanguage } });
        }
        return reply(route, () => account, body => { Object.assign(account, body); });
    });
    await page.route("**/api/branches/pilot", route => reply(route, () => branch, body => { Object.assign(branch, body); }));
    await page.route("**/api/branches/pilot/billing", route => route.fulfill({ json: {
        organizationId: "org-pilot", branchStatus: "ACTIVE", inheritedPlan: "Standard", billingState: "Current",
        accessMode: "FULL", billingUrl: "/org/org-pilot/settings#billing",
    } }));
    await page.route("**/api/organizations/org-pilot", route => reply(route, () => org, body => { Object.assign(org, body); }));
    await page.route("**/api/organizations/org-pilot/billing?branchId=pilot", route => route.fulfill({ json: billingOverview }));
    await page.route("**/api/organizations/org-pilot/billing/mutations/change-pilot?branchId=pilot", route => route.fulfill({ json: {
        operation: new URL(page.url()).searchParams.get("outcome") === "declined"
            ? { ...operation, operationStatus: "DECLINED", message: "The provider did not confirm authorization." }
            : operation,
        processingUrl: "/org/org-pilot/billing/processing/change-pilot",
    } }));
    return { commands, org, billingOverview };
}
