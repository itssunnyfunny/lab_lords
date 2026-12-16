"use client";
import { accountBillingHref } from "@/lib/accountNavigation";

import { useEffect, useState, useSyncExternalStore, type ReactNode } from "react";
import { useUser } from "@clerk/nextjs";
import { Loader2 } from "lucide-react";
import { usePathname } from "next/navigation";
import { useTranslation } from "@/components/settings/LocalizedText";
import { AppShell } from "@/components/layout/AppShell";
import { BranchSidebar } from "@/components/layout/BranchSidebar";
import { BasicWorkspace, BasicSidebar } from "@/components/basic/BasicWorkspace";
import { useWorkspaceAccess } from "@/components/layout/BranchAccessProvider";
import { Dialog } from "@/components/ui/Dialog";
import { AppButton, appActionClassName } from "@/components/ui/AppButton";
import { ConfirmDialog } from "@/components/ui/ConfirmDialog";
import Link from "next/link";
import { BranchAccessProvider } from "@/components/layout/BranchAccessProvider";
import { BillingExperienceProvider } from "@/components/billing/BillingExperienceProvider";
import { BranchActivationGate } from "@/components/billing/BranchActivationGate";
import {
    LAST_ACTIVE_BRANCH_COOKIE,
    LAST_ACTIVE_BRANCH_COOKIE_MAX_AGE,
} from "@/lib/workspaceRouting";
import { WORKSPACE_NAVIGATION_REQUEST, type WorkspaceNavigationRequest } from "@/lib/workspaceNavigationGuard";
import { isApplicationDesignPilotPath } from "@/lib/applicationDesignPilot";
import { hasUnsavedDeskForm } from "@/lib/deskFormDraft";

export function BranchWorkspaceShell({ branchId, children }: { branchId: string; children: ReactNode }) {
    const { isLoaded, user } = useUser();
    const t = useTranslation();
    const pathname = usePathname();
    const designPilot = isApplicationDesignPilotPath(pathname);

    useEffect(() => {
        const secure = window.location.protocol === "https:" ? "; secure" : "";
        document.cookie = `${LAST_ACTIVE_BRANCH_COOKIE}=${encodeURIComponent(branchId)}; path=/; max-age=${LAST_ACTIVE_BRANCH_COOKIE_MAX_AGE}; samesite=lax${secure}`;
    }, [branchId]);

    // The preferences boundary resets on identity changes. Do not expose forms
    // before Clerk resolves the initial identity, or that reset can lose input.
    // This is a readiness gate only; server authorization remains authoritative.
    if (!isLoaded) return (
        <div data-app-design-pilot={designPilot ? "workspace" : undefined} role="status" aria-busy="true" className="flex min-h-screen items-center justify-center gap-3 bg-[color:var(--bg-app)] text-[color:var(--text-primary)]">
            <Loader2 aria-hidden="true" className="h-6 w-6 animate-spin motion-reduce:animate-none" />
            <span>{t("Loading workspaces")}</span>
        </div>
    );

    return (
        <BranchAccessProvider key={`${user?.id ?? "anonymous"}:${branchId}`} branchId={branchId}>
        <BillingExperienceProvider branchId={branchId}>
            <WorkspaceContent designPilot={designPilot}>{children}</WorkspaceContent>
        </BillingExperienceProvider>
        </BranchAccessProvider>
    );
}

function watchLocation(notify: () => void) {
    window.addEventListener("popstate", notify);
    window.addEventListener("hashchange", notify);
    return () => {
        window.removeEventListener("popstate", notify);
        window.removeEventListener("hashchange", notify);
    };
}

type WorkspaceDrafts = { path: string; editors: Element[] };

function hasWorkspaceDraft(drafts: WorkspaceDrafts | null, pathname: string) {
    // An editor may close, save in place or revert without another input event.
    return drafts?.path === pathname && drafts.editors.some(editor =>
        editor.isConnected && editor.getAttribute("data-workspace-dirty") !== "false"
    );
}

function WorkspaceContent({children,designPilot}:{children:ReactNode;designPilot:boolean}) {
    const workspace=useWorkspaceAccess(), t=useTranslation(), pathname=usePathname();
    const location = useSyncExternalStore(watchLocation, () => window.location.search + window.location.hash, () => "");
    const notice = new URLSearchParams(location.split("#")[0]).get("workspaceNotice") === "area-unavailable";
    const [fullDraft, setFullDraft] = useState<WorkspaceDrafts | null>(null);
    const [settingsDraft, setSettingsDraft] = useState({ dirty: false, pending: false });
    const [leave, setLeave] = useState<{ resume: () => void } | null>(null);
    const [confirmTransition,setConfirmTransition]=useState(false);
    // A live feature gate may remove an editor on downgrade. Preserve the
    // confirmation across that unmount, never the previous access snapshot.
    const [downgradePath, setDowngradePath] = useState<string | null>(null);
    const returningToBasic = workspace?.presentation === "simple" && (
        downgradePath === pathname || hasWorkspaceDraft(fullDraft, pathname) ||
        (pathname.endsWith("/settings") && (settingsDraft.dirty || settingsDraft.pending))
    );
    if (returningToBasic && downgradePath !== pathname) setDowngradePath(pathname);
    if (!returningToBasic && downgradePath !== null) setDowngradePath(null);
    if (fullDraft && (fullDraft.path !== pathname || workspace?.accessDenied)) setFullDraft(null);
    const [interaction,setInteraction]=useState({dirty:false,pending:false});
    const leavingBasic=workspace?.presentation==="full"&&(interaction.dirty||interaction.pending);
    const transitioning=leavingBasic||returningToBasic;
    if (!transitioning && confirmTransition) setConfirmTransition(false);
    const transitionPending = interaction.pending || settingsDraft.pending;
    const deskRoute = pathname?.split("/")[3] === "desk";
    const sharedImport = /^\/branch\/[^/]+\/onboarding\/import(?:\/|$)/.test(pathname ?? "");
    useEffect(() => {
        function settingsChanged(event: Event) {
            const detail = (event as CustomEvent<{ branchId: string; dirty: boolean; pending: boolean }>).detail;
            if (workspace?.branchId === detail.branchId) setSettingsDraft({ dirty: detail.dirty, pending: detail.pending });
        }
        window.addEventListener("branch-settings-draft", settingsChanged);
        return () => window.removeEventListener("branch-settings-draft", settingsChanged);
    }, [workspace?.branchId]);
    useEffect(() => {
        if (!deskRoute && (workspace?.presentation !== "full" || sharedImport || fullDraft?.path !== pathname || settingsDraft.dirty || settingsDraft.pending)) return;
        function protect(event: Event) {
            // Desk dialogs render into a body portal outside the workspace wrapper.
            const dirty = deskRoute ? hasUnsavedDeskForm(document) : hasWorkspaceDraft(fullDraft, pathname);
            if (!dirty) return;
            const resume = (event as CustomEvent<WorkspaceNavigationRequest>).detail?.resume;
            if (resume) {
                event.preventDefault();
                setLeave({ resume });
            }
        }
        window.addEventListener(WORKSPACE_NAVIGATION_REQUEST, protect);
        return () => window.removeEventListener(WORKSPACE_NAVIGATION_REQUEST, protect);
    }, [workspace?.presentation, deskRoute, sharedImport, fullDraft, pathname, settingsDraft]);
    if(!workspace?.access || !workspace.presentation) return <main data-app-design-pilot={designPilot ? "workspace" : undefined} role={workspace?.error ? "alert" : "status"} aria-busy={!workspace?.error} className="flex min-h-screen flex-col items-center justify-center gap-4 bg-[color:var(--bg-app)] px-6 text-center text-[color:var(--text-primary)]">
        {!workspace?.error && <Loader2 aria-hidden="true" className="h-6 w-6 animate-spin motion-reduce:animate-none" />}
        {workspace?.accessDenied && <h1 className="text-2xl font-semibold">{t("No access")}</h1>}
        <p>{t.owned(workspace?.error ?? "Loading workspace")}</p>
        {workspace?.error && <AppButton variant="primary" onClick={()=>void workspace.refresh()}>{t("Retry")}</AppButton>}
        {workspace?.access?.isOwner && <Link className={appActionClassName()} href={accountBillingHref(workspace.access.organizationId, workspace.access.branchId, pathname)}>{t("Billing")}</Link>}
    </main>;
    const simple = workspace.presentation === "simple";
    let surface: ReactNode;
    if (sharedImport || deskRoute) {
        surface = <div inert={!!workspace.error} data-shared-import-shell>
            <AppShell simpleWorkspace={simple} sidebar={simple ? <BasicSidebar access={workspace.access} area={sharedImport ? "imports" : pathname.split("/")[4]} /> : <BranchSidebar />} designPilot={designPilot}>
                <BranchActivationGate>{children}</BranchActivationGate>
            </AppShell>
        </div>;
    } else if (!returningToBasic && (simple || leavingBasic)) {
        surface = <BranchActivationGate>
            <BasicWorkspace access={workspace.access} blocked={!!workspace.error || transitioning} onInteractionState={setInteraction} />
        </BranchActivationGate>;
    } else {
        const area = pathname.split("/")[3] ?? "";
        surface = <div inert={transitioning || !!workspace.error}>
            <AppShell simpleWorkspace={simple} sidebar={simple ? <BasicSidebar access={workspace.access} area={area} /> : <BranchSidebar />} designPilot={designPilot}
                onContentInput={event => {
                    // Feature dialogs bubble through main even when portalled to body.
                    // Observe the edit after it reaches its field; header search is outside main.
                    // A read-only history filter may itself be inside a drawer.
                    if (!(event.target instanceof HTMLElement) || event.target.closest("[data-workspace-filter]")) return;
                    const editor = event.target.closest("form,[data-workspace-editor],[role=dialog]");
                    if (!editor) return;
                    // A second editor can open and close over an unsaved first editor.
                    setFullDraft(current => {
                        const editors = current?.path === pathname ? current.editors : [];
                        if (editors.includes(editor)) return current;
                        return { path: pathname, editors: [...editors.filter(node => node.isConnected), editor] };
                    });
                }}>
                {/* Keep the current page behind the confirmation, subject to its live access gates. */}
                <BranchActivationGate>{children}</BranchActivationGate>
            </AppShell>
        </div>;
    }
    return <>
        {notice && <p role="status" className="px-4 py-2 text-sm">{t.owned("The previous page is unavailable here. You are on the branch overview.")}</p>}
        {surface}
        <ConfirmDialog isOpen={!!leave} title="Unsaved changes" description="Your edits belong to this branch. Leave without saving?" confirmText="Leave branch" onClose={() => setLeave(null)} onConfirm={() => {
            const destination = leave;
            setFullDraft(null);
            setLeave(null);
            destination?.resume();
        }} />
        {transitioning&&<Dialog open overlayClassName={designPilot ? "app-design-pilot-overlay" : undefined} title={t.owned("Workspace access changed")} onClose={()=>{}} showCloseButton={false} dismissOnEscape={false} dismissOnBackdrop={false}><p>{t.owned("Finish the current operation before switching. Saved recovery requests will not be retried automatically.")}</p><AppButton variant="primary" disabled={transitionPending} onClick={()=>setConfirmTransition(true)}>{t.owned("Continue to the updated workspace")}</AppButton></Dialog>}
        <ConfirmDialog overlayClassName={designPilot ? "app-design-pilot-overlay" : undefined} isOpen={transitioning && confirmTransition} title="Workspace access changed" description="Continue with unsaved changes? Saved recovery requests remain available when you return." confirmText="Continue to the updated workspace" loading={transitionPending} onClose={()=>setConfirmTransition(false)} onConfirm={()=>{
            if (transitionPending) return;
            setConfirmTransition(false);
            setDowngradePath(null);
            setSettingsDraft({dirty:false,pending:false});
            setInteraction({dirty:false,pending:false});
            setFullDraft(null);
        }} />
        {workspace.error&&<Dialog open overlayClassName={designPilot ? "app-design-pilot-overlay" : undefined} title={t.owned("Access could not be refreshed")} onClose={()=>{}} showCloseButton={false} dismissOnEscape={false} dismissOnBackdrop={false}>
            <p>{t.owned("Access could not be refreshed. Your draft is still here. Retry before continuing.")}</p><AppButton variant="primary" onClick={()=>void workspace.refresh()}>{t("Retry")}</AppButton>
        </Dialog>}
    </>;
}
