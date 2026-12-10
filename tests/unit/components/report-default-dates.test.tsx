import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, describe, expect, it, vi } from "vitest";
import { ReportsContent } from "@/components/dashboard-features/ReportsContent";
import { buildOwnerPermissions } from "@/services/branchActionPolicy";

describe("branch report date filters", () => {
    afterEach(() => vi.useRealTimers());

    it.each([
        ["Asia/Kolkata", "2026-12-31T18:30:00Z", "2027-01-01", "2027-01-01"],
        ["America/New_York", "2027-01-01T02:00:00Z", "2026-12-01", "2026-12-31"],
    ])("opens month to date in %s", (timezone, now, from, through) => {
        vi.useFakeTimers();
        vi.setSystemTime(new Date(now));
        const html = renderToStaticMarkup(<ReportsContent branchId="branch" access={{
            branchId: "branch",
            branchName: "Library",
            organizationId: "org",
            isOwner: true,
            role: "OWNER",
            permissions: buildOwnerPermissions(),
            effectivePlan: "STANDARD",
            entitlements: [],
            timezone,
        }} />);
        const dates = (html.match(/<input\b[^>]*>/g) ?? [])
            .filter(input => input.includes('type="date"'))
            .map(input => input.match(/\bvalue="([^"]+)"/)?.[1]);
        expect(dates).toEqual([from, through]);
    });
});
