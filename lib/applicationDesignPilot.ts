const SELECTED_BRANCH_SEGMENTS = new Set(["students", "staff", "seats", "lockers", "follow-ups", "tasks", "reports", "dashboard-settings", "settings", "setup", "renewals", "overdue", "allocations", "shifts", "payments", "fees", "attendance", "analytics"]);

const DESK_PAGES = new Set(["enquiries", "waiting-list", "seat-repairs", "expenses"]);

/**
 * Selected application routes adopted so far. Keep the public surface and
 * authentication routes outside this boundary.
 * Collection owns its overlay scope separately because it can open elsewhere.
 */
export function isApplicationDesignPilotPath(pathname: string | null | undefined) {
    const segments = pathname?.split("/").filter(Boolean) ?? [];
    if (segments[0] !== "branch" || !segments[1]) return false;
    if (segments.length === 2) return true;
    if (segments.length === 3) return SELECTED_BRANCH_SEGMENTS.has(segments[2]);
    if (segments.length === 4 && segments[2] === "desk") return DESK_PAGES.has(segments[3]);
    if (segments.length === 4 && segments[2] === "students") return true;
    if (segments.length === 4 && segments[2] === "ai" && segments[3] === "reports") return true;
    return segments[2] === "onboarding" && segments[3] === "import" && (segments.length === 4 || segments.length === 5);
}

/** Selected authenticated routes, including entry and organization surfaces. */
export function isSelectedApplicationSurfacePath(pathname: string | null | undefined) {
    if (isApplicationDesignPilotPath(pathname)) return true;
    const segments = pathname?.split("/").filter(Boolean) ?? [];
    if (segments.length === 1) return ["app", "account", "org", "onboarding"].includes(segments[0]);
    if (segments[0] === "account") return segments[1] === "profile" || (segments.length === 2 && ["preferences", "billing"].includes(segments[1])) || (segments.length === 5 && segments[1] === "billing" && segments[3] === "processing");
    if (segments[0] === "invite") return segments.length === 2;
    if (segments[0] !== "org" || !segments[1]) return false;
    if (segments.length === 2) return true;
    if (segments.length === 3) return ["analytics", "settings", "billing"].includes(segments[2]);
    return segments.length === 5 && segments[2] === "billing" && segments[3] === "processing";
}
