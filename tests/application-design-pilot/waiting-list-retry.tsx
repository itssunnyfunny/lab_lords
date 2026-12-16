import { createRoot } from "react-dom/client";
import { BranchWorkspaceShell } from "@/components/layout/BranchWorkspaceShell";
import { UserPreferencesBoundary } from "@/components/settings/UserPreferencesBoundary";
import { SeatRepairButton } from "@/components/operations/SeatRepairButton";
import { WaitingListSeatDialog } from "@/components/operations/WaitingListDialog";
import { DeskAction } from "@/components/operations/DeskAction";
import { WaitingApplicantFields } from "@/components/operations/WaitingApplicantFields";
import { ToastProvider } from "@/components/ui";
import type { DeskResult } from "@/lib/deskActions";
import "@/app/globals.css";

// Playwright supplies the server action result for each operator's tab.
declare function confirmWaitingSeat(version: number, seatId: string): Promise<DeskResult>;
declare function joinWaitingList(input: Record<string, FormDataEntryValue>): Promise<DeskResult>;

const params = new URLSearchParams(location.search);
const controls = location.pathname.endsWith("/seat-repairs") ?
    <SeatRepairButton branchId="pilot" seatId="seat-a" label="A1" revision={1} /> :
    params.has("applicant") ?
        <DeskAction label="Join waiting list" submit="Join waiting list" action={data => joinWaitingList(Object.fromEntries(data))}>
            <WaitingApplicantFields branchId="pilot" />
        </DeskAction> :
        <WaitingListSeatDialog branchId="pilot" entryId="entry" version={2} shiftId="morning"
            name="Test applicant" phone="" shiftName="Morning" currentOffer today="2026-12-14"
            saveOffer={async () => { throw new Error("An active offer must not be renewed."); }}
            prepare={async () => ({ state: "ready" as const, studentId: "student" })}
            confirm={confirmWaitingSeat} />;

createRoot(document.getElementById("root")!).render(params.has("workspace") ?
    <UserPreferencesBoundary><BranchWorkspaceShell branchId="pilot">{controls}</BranchWorkspaceShell></UserPreferencesBoundary> :
    <ToastProvider><main data-app-design-pilot="workspace">{controls}</main></ToastProvider>,
);
