import { useState } from "react";
import { createRoot } from "react-dom/client";
import { UserPreferencesProvider } from "@/components/settings/UserPreferencesApplier";
import { LanguageControls } from "@/components/settings/LanguageControls";
import { CollectFeeDialog } from "@/components/payments/CollectFeeDialog";
import { AttendanceContent } from "@/components/attendance/AttendanceContent";
import { RenewalsContent } from "@/components/renewals/RenewalsContent";
import { AddStudentDialog } from "@/app/branch/[branchId]/students/AddStudentDialog";
import type { BranchAccess } from "@/types";
import "@/app/globals.css";
import type { InterfaceLanguage } from "@/lib/i18n/language";

// Isolated component exercise. There is no Clerk bypass or database connection.
const access = { branchId: "localization", branchName: "Sample Library", organizationId: "org", isOwner: true,
    role: "OWNER", effectivePlan: "BASIC", entitlements: [],
    permissions: { students: true, manage_branch: true, view_payments: true, mark_payment_paid: true, seat_allocation: true },
} as unknown as BranchAccess;
// Recording attendance requires a full workspace. Keep the other fixtures on Basic.
const attendanceAccess: BranchAccess = { ...access, effectivePlan: "STANDARD" };
function Fixture() {
    const [user, setUser] = useState(() => sessionStorage.getItem("fixture-user") ?? "one");
    const [view, setView] = useState("renewals");
    const [publicLocale, setPublicLocale] = useState<InterfaceLanguage | undefined>();
    return <div className="dark min-h-screen bg-slate-950 p-4 text-slate-100">
        <div className="flex flex-wrap gap-4 p-3">
            <button onClick={() => { sessionStorage.setItem("fixture-user", user === "one" ? "two" : "one"); setUser(user === "one" ? "two" : "one"); }}>Switch fixture user</button>
            <button onClick={() => setView("collection")}>Collection fixture</button>
            <button onClick={() => setView("attendance")}>Attendance fixture</button>
            <button onClick={() => setView("renewals")}>Renewal fixture</button>
            <button onClick={() => setView("admission")}>Admission fixture</button>
            <button onClick={() => setPublicLocale("hi")}>Public Hindi fixture</button>
            <button onClick={() => setPublicLocale("hinglish")}>Public Hinglish fixture</button>
            <button onClick={() => setPublicLocale("en")}>Public English fixture</button>
            <button onClick={() => setPublicLocale(undefined)}>App language fixture</button>
        </div>
        <UserPreferencesProvider key={user} ownerKey={user} publicLocale={publicLocale}>
            <LanguageControls />
            {view === "collection" ? <CollectFeeDialog branchId="localization" studentId="student" onClose={() => setView("renewals")} onSaved={() => {}} />
                : view === "admission" ? <AddStudentDialog isOpen branchId="localization" allocationDecision={{ allowed: true, blocker: null, reason: null, recoveryHref: null }} onClose={() => setView("renewals")} onSuccess={() => setView("renewals")} />
                : view === "attendance" ? <AttendanceContent branchId="localization" access={attendanceAccess} />
                : <RenewalsContent branchId="localization" access={access} />}
        </UserPreferencesProvider>
    </div>;
}
createRoot(document.getElementById("root")!).render(<Fixture />);
