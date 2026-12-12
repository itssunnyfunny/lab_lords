import { useEffect, useState } from "react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { AccountBilling } from "@/components/account/AccountBilling";
import { AccountSidebar } from "@/components/account/AccountSidebar";
import { PersonalSettings } from "@/components/account/PersonalSettings";
import { ProfileSecurity } from "@/components/account/ProfileSecurity";
import { AppShell } from "@/components/layout/AppShell";
import BillingProcessingContent from "@/components/billing/BillingProcessingContent";
import { accountBillingContext } from "@/lib/accountNavigation";
import { getSafeRedirectPath } from "@/lib/safeRedirect";
import type { WorkspaceDirectory } from "@/types";
import { ReviewNotice } from "./operations-review-notice";

export function ReviewRedirect({ href }: { href: string }) {
    const router = useRouter();
    useEffect(() => { router.replace(href); }, [href, router]);
    return <p role="status">Opening page…</p>;
}

export function AccountReview({ orgId, changeId }: { orgId?: string; changeId?: string }) {
    const path = usePathname();
    const query = useSearchParams();
    const [directory, setDirectory] = useState<WorkspaceDirectory | null>(null);
    const [failed, setFailed] = useState(false);
    useEffect(() => {
        const controller = new AbortController();
        const load = () => {
            void fetch("/api/workspaces", { signal: controller.signal }).then(async response => {
                if (!response.ok) throw new Error("Workspace directory unavailable");
                const data: WorkspaceDirectory = await response.json();
                if (!controller.signal.aborted) { setDirectory(data); setFailed(false); }
            }).catch(() => { if (!controller.signal.aborted) setFailed(true); });
        };
        load();
        window.addEventListener("workspace-directory-changed", load);
        return () => { controller.abort(); window.removeEventListener("workspace-directory-changed", load); };
    }, []);
    if (failed) return <div data-preview-error><ReviewNotice title="Workspace unavailable">The sample workspace directory could not be loaded.</ReviewNotice></div>;
    if (!directory) return <p role="status">Loading workspace…</p>;
    if (path === "/app") return <ReviewRedirect href={getSafeRedirectPath(directory.defaultHref, "/org")} />;

    const branchId = query.get("branchId");
    const selected = accountBillingContext(directory.organizations, {
        organizationId: orgId ?? query.get("organizationId"), branchId, returnTo: query.get("returnTo"),
    });
    let content;
    if (path === "/account/preferences") content = <PersonalSettings section="preferences" />;
    else if (path.startsWith("/account/profile")) content = <ProfileSecurity />;
    else if (!selected || (changeId && !branchId)) content = <div data-preview-limitation="billing-context"><ReviewNotice title="Billing context unavailable">Choose an organization and branch from the sample workspace to review billing.</ReviewNotice></div>;
    else if (orgId && changeId && branchId) content = <BillingProcessingContent key={path + branchId} orgId={orgId} changeId={changeId} branchId={branchId} returnTo={query.get("returnTo") ?? undefined} />;
    else content = <AccountBilling organizations={directory.organizations} organizationId={selected.organization.id} branchId={selected.branch?.id} />;
    return <AppShell designPilot sidebar={<AccountSidebar directory={directory} />}>{content}</AppShell>;
}
