"use client";

import { usePathname } from "next/navigation";
import { useEffect } from "react";
import { useTranslation } from "@/components/settings/LocalizedText";
import type { MessageKey } from "@/lib/i18n";

const BRANCH_TITLES: Record<string, MessageKey> = {
    "": "Branch dashboard",
    students: "Students",
    seats: "Seats",
    shifts: "Shifts",
    allocations: "Seat allocations",
    payments: "Payments",
    overdue: "Overdue payments",
    analytics: "Branch analytics",
    staff: "Staff",
    settings: "Branch settings",
    setup: "Branch settings",
    fees: "Payments",
    attendance: "Attendance",
    tasks: "Tasks",
    reports: "Exports & Reports",
    renewals: "Renewals & dues",
    "follow-ups": "Follow-ups",
    "dashboard-settings": "Dashboard setup",
    onboarding: "Import students",
};

function titleForPath(pathname: string, basic: boolean): MessageKey {
    const parts = pathname.split("/").filter(Boolean);
    if (parts[0] === "branch") {
        if (parts[2] === "ai") return parts[3] === "messages" ? "Follow-ups" : "AI reports";
        if (parts[2] === "students" && parts[3]) return "Student details";
        if (parts[2] === "onboarding" && parts[3] === "import" && parts[4]) return "Import review";
        if (basic && parts[2] === "setup") return "Library setup";
        if (basic && parts[2] === "fees") return "Fees";
        return BRANCH_TITLES[parts[2] ?? ""] ?? "Branch workspace";
    }
    if (parts[0] === "org") {
        if (!parts[1]) return "Select workspace";
        if (parts[2] === "analytics") return "Organization analytics";
        if (parts[2] === "settings") return "Organization settings";
        if (parts[2] === "billing") return parts[3] === "processing" ? "Billing update" : "Account billing";
        return "Organization overview";
    }
    if (parts[0] === "account") {
        if (parts[1] === "billing") return parts[3] === "processing" ? "Billing update" : "Account billing";
        return parts[1] === "preferences" ? "Account preferences" : "Profile & security";
    }
    return "Workspaces";
}

export function RouteTitleUpdater({ basic = false }: { basic?: boolean }) {
    const pathname = usePathname() ?? "/app";
    const t = useTranslation();

    useEffect(() => {
        document.title = `${t(titleForPath(pathname, basic))} | Lab Lords`;
    }, [pathname, basic, t]);

    return null;
}
