import { Component, Suspense, useMemo, type ComponentType, type ReactNode } from "react";
import { createRoot } from "react-dom/client";
import { usePathname, useSearchParams } from "next/navigation";
import { BranchWorkspaceShell } from "@/components/layout/BranchWorkspaceShell";
import { OrganizationWorkspaceShell } from "@/components/layout/OrganizationWorkspaceShell";
import { UserPreferencesBoundary } from "@/components/settings/UserPreferencesBoundary";
import { PageLoadingSkeleton } from "@/components/ui";
import BranchDashboard from "@/app/branch/[branchId]/page";
import Students from "@/app/branch/[branchId]/students/page";
import StudentDetail from "@/app/branch/[branchId]/students/[studentId]/page";
import Staff from "@/app/branch/[branchId]/staff/page";
import Tasks from "@/app/branch/[branchId]/tasks/page";
import Settings from "@/app/branch/[branchId]/settings/page";
import DashboardSettings from "@/app/branch/[branchId]/dashboard-settings/page";
import FollowUps from "@/app/branch/[branchId]/follow-ups/page";
import Renewals from "@/app/branch/[branchId]/renewals/page";
import Overdue from "@/app/branch/[branchId]/overdue/page";
import Seats from "@/app/branch/[branchId]/seats/page";
import Allocations from "@/app/branch/[branchId]/allocations/page";
import Shifts from "@/app/branch/[branchId]/shifts/page";
import Payments from "@/app/branch/[branchId]/payments/page";
import Attendance from "@/app/branch/[branchId]/attendance/page";
import Reports from "@/app/branch/[branchId]/reports/page";
import Analytics from "@/app/branch/[branchId]/analytics/page";
import AiReports from "@/app/branch/[branchId]/ai/reports/page";
import ImportAssistant from "@/app/branch/[branchId]/onboarding/import/page";
import ImportSession from "@/app/branch/[branchId]/onboarding/import/[sessionId]/page";
import OrganizationDirectory from "@/app/org/page";
import OrgOverview from "@/app/org/[orgId]/page";
import OrgSettings from "@/app/org/[orgId]/settings/page";
import OrgAnalytics from "@/app/org/[orgId]/analytics/page";
import OrgBillingRedirect from "@/app/org/[orgId]/billing/page";
import Onboarding from "@/app/onboarding/page";
import { accountBillingDestination } from "@/lib/accountNavigation";
import { AccountReview, ReviewRedirect } from "./operations-review-account";
import { ReviewInvite, ReviewAuth } from "./operations-review-access";
import { useUser } from "./operations-review-identity";
import { reviewRouteParams } from "./operations-review-navigation";
import { ReviewNotice } from "./operations-review-notice";
import { ReviewPageIndex } from "./operations-review-index";
import { armReviewReadFailure } from "./operations-review-read-failure";
import { publicReviewRoute } from "./public-review-routes";
import "@/app/globals.css";

type Params = { branchId: string; sessionId: string; orgId: string };
const branchPages: Record<string, ComponentType<{ params: Promise<Params> }>> = {
    "": BranchDashboard, students: Students, seats: Seats, allocations: Allocations,
    shifts: Shifts, payments: Payments, fees: Payments, attendance: Attendance,
    reports: Reports, analytics: Analytics, "ai/reports": AiReports, "onboarding/import": ImportAssistant,
    "follow-ups": FollowUps, renewals: Renewals, overdue: Overdue,
    staff: Staff, tasks: Tasks, settings: Settings, setup: Settings, "dashboard-settings": DashboardSettings,
};
const orgPages: Record<string, ComponentType<{ params: Promise<Params> }>> = {
    "": OrgOverview, settings: OrgSettings, analytics: OrgAnalytics, billing: OrgBillingRedirect,
};

function MissingRoute() {
    return <div data-preview-not-found><ReviewNotice title="Page not found">This address does not match an application page in the preview.</ReviewNotice></div>;
}

class RouteError extends Component<{ children: ReactNode; route: string }, { failed: boolean; route: string }> {
    state = { failed: false, route: this.props.route };
    static getDerivedStateFromError() { return { failed: true }; }
    static getDerivedStateFromProps(props: { route: string }, state: { route: string }) {
        return props.route === state.route ? null : { failed: false, route: props.route };
    }
    render() {
        return this.state.failed
            ? <div data-preview-error><ReviewNotice title="This page could not be displayed">Return to the sample workspace or reload this page to try again.</ReviewNotice></div>
            : this.props.children;
    }
}

function ApplicationRoutes({ pathname, queryString, params, onboardingParams }: {
    pathname: string;
    queryString: string;
    params: Promise<Params>;
    onboardingParams: Promise<{ billingPlan?: string }>;
}) {
    const { isSignedIn } = useUser();
    const ids = reviewRouteParams(pathname);
    const [, family, , ...subpath] = pathname.split("/");
    const section = subpath.join("/");
    if (pathname === "/__review") return <ReviewPageIndex />;
    if (family === "sign-in" || family === "sign-up") return <ReviewAuth mode={family} />;
    if (family === "invite") return ids.token && !subpath.length ? <ReviewInvite key={ids.token} token={ids.token} /> : <MissingRoute />;

    const protectedRoute = ["branch", "org", "account", "app", "onboarding"].includes(family);
    if (!protectedRoute) return publicReviewRoute(pathname) ?? <MissingRoute />;
    if (!isSignedIn) return <ReviewRedirect href={"/sign-in?redirect_url=" + encodeURIComponent(pathname + window.location.search)} />;
    if (pathname === "/app") return <AccountReview />;
    if (pathname === "/onboarding") return <Onboarding searchParams={onboardingParams} />;
    if (pathname === "/account") return <ReviewRedirect href={"/account/profile" + queryString + window.location.hash} />;
    if (family === "account") {
        const known = /^\/account\/profile(?:\/.*)?$/.test(pathname)
            || pathname === "/account/billing" || pathname === "/account/preferences"
            || /^\/account\/billing\/[^/]+\/processing\/[^/]+$/.test(pathname);
        return known ? <AccountReview orgId={ids.orgId} changeId={ids.changeId} /> : <MissingRoute />;
    }
    if (pathname === "/org") return <OrganizationDirectory />;
    if (family === "org" && ids.orgId) {
        if (/^billing\/processing\/[^/]+$/.test(section)) {
            return <ReviewRedirect href={accountBillingDestination(pathname + queryString + window.location.hash)} />;
        }
        if (!Object.hasOwn(orgPages, section)) return <MissingRoute />;
        const Page = orgPages[section];
        return <OrganizationWorkspaceShell organizationId={ids.orgId}><Page params={params} /></OrganizationWorkspaceShell>;
    }
    if (family === "branch" && ids.branchId) {
        if (section === "ai/messages") return <ReviewRedirect href={"/branch/" + encodeURIComponent(ids.branchId) + "/follow-ups"} />;
        let page;
        if (Object.hasOwn(branchPages, section)) {
            const Page = branchPages[section];
            page = <Page params={params} />;
        } else if (/^students\/[^/]+$/.test(section)) {
            page = <StudentDetail />;
        } else if (/^onboarding\/import\/[^/]+$/.test(section)) {
            page = <ImportSession params={params} />;
        } else return <MissingRoute />;
        return <BranchWorkspaceShell branchId={ids.branchId}>{page}</BranchWorkspaceShell>;
    }
    return <MissingRoute />;
}

function ApplicationReview() {
    const pathname = usePathname().replace(/\/+$/, "") || "/";
    const query = useSearchParams();
    const queryString = query.size ? "?" + query.toString() : "";
    const params = useMemo(() => {
        const ids = reviewRouteParams(pathname);
        return Promise.resolve({ branchId: ids.branchId ?? "", sessionId: ids.sessionId ?? "", orgId: ids.orgId ?? "" });
    }, [pathname]);
    const plan = query.get("billingPlan");
    const onboardingParams = useMemo(() => Promise.resolve({ billingPlan: plan ?? undefined }), [plan]);
    return <UserPreferencesBoundary>
        <RouteError route={pathname + queryString}>
            <Suspense fallback={<PageLoadingSkeleton label="Loading page" variant="workspace" />}>
                <ApplicationRoutes pathname={pathname} params={params} queryString={queryString} onboardingParams={onboardingParams} />
            </Suspense>
        </RouteError>
    </UserPreferencesBoundary>;
}

armReviewReadFailure();
createRoot(document.getElementById("root")!).render(<ApplicationReview />);
