import { createRoot } from "react-dom/client";
import { WaitingListSeatDialog } from "@/components/operations/WaitingListDialog";
import { DeskAction } from "@/components/operations/DeskAction";
import { WaitingApplicantFields } from "@/components/operations/WaitingApplicantFields";
import { ToastProvider } from "@/components/ui";
import type { DeskResult } from "@/lib/deskActions";
import "@/app/globals.css";

// Playwright supplies the server action result for each operator's tab.
declare function confirmWaitingSeat(version: number, seatId: string): Promise<DeskResult>;
declare function joinWaitingList(input: Record<string, FormDataEntryValue>): Promise<DeskResult>;

createRoot(document.getElementById("root")!).render(
    <ToastProvider>
        <main data-app-design-pilot="workspace">
            {new URLSearchParams(location.search).has("applicant") ?
                <DeskAction label="Join waiting list" submit="Join waiting list" action={data => joinWaitingList(Object.fromEntries(data))}>
                    <WaitingApplicantFields branchId="pilot" />
                </DeskAction> :
            <WaitingListSeatDialog branchId="pilot" entryId="entry" version={2} shiftId="morning"
                name="Test applicant" phone="" shiftName="Morning" currentOffer today="2026-12-14"
                saveOffer={async () => { throw new Error("An active offer must not be renewed."); }}
                prepare={async () => ({ state: "ready" as const, studentId: "student" })}
                confirm={confirmWaitingSeat} />}
        </main>
    </ToastProvider>,
);
