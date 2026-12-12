import { describe, expect, it } from "vitest";
import { branchSwitchTarget } from "@/lib/basicNavigation";
import { translateOwnedText } from "@/lib/i18n";
import type { WorkspaceDirectoryBranch } from "@/types";

const from = "/branch/old/desk/expenses?month=2026-01&cashPage=3";
const destination = (plan: string, view: boolean, status = "ACTIVE") => ({
    href: "/branch/new", role: "STAFF", permissions: { view_payments: view }, entitlements: [],
    billing: { effectivePlan: plan, billingStatus: status },
}) as unknown as WorkspaceDirectoryBranch;

describe("expense register branch switching and labels", () => {
    it.each(["BASIC", "STANDARD", "PRO"])("opens the %s destination register and drops the old filters", plan => {
        expect(branchSwitchTarget(from, destination(plan, true))).toBe("/branch/new/desk/expenses");
        expect(branchSwitchTarget(from, destination(plan, false))).toBe("/branch/new?workspaceNotice=area-unavailable");
    });
    it("respects unavailable branches and never carries record IDs or unknown paths", () => {
        for (const status of ["ARCHIVED", "PENDING_ACTIVATION"]) {
            expect(branchSwitchTarget(from, destination("STANDARD", true, status))).toBe("/branch/new?workspaceNotice=area-unavailable");
        }
        expect(branchSwitchTarget("/branch/old/desk/expenses/private-id", destination("STANDARD", true))).toBe("/branch/new?workspaceNotice=area-unavailable");
    });
    it("localizes the filter, pager and export headings in both supported translations", () => {
        for (const label of ["Month", "Previous page", "Category", "Recorded by", "Monthly bills", "Review bill"]) {
            expect(translateOwnedText("hi", label)).not.toBe(label);
            expect(translateOwnedText("hinglish", label)).not.toBe(label);
        }
    });
});
