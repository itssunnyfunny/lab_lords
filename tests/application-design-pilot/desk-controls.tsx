import { createRoot } from "react-dom/client";
import { CallbackPlan } from "@/components/operations/CallbackPlan";
import { DeskAction } from "@/components/operations/DeskAction";
import { DeskField } from "@/components/operations/DeskForm";
import { ToastProvider } from "@/components/ui";
import type { DeskResult } from "@/lib/deskActions";
import "@/app/globals.css";

// The server action is replaced only inside this synthetic browser fixture.
declare function saveDeskRecord(fields: Record<string, FormDataEntryValue>): Promise<DeskResult>;
const save = (form: FormData) => saveDeskRecord(Object.fromEntries(form));

createRoot(document.getElementById("root")!).render(
    <ToastProvider>
        <main data-app-design-pilot="workspace">
            <DeskAction label="Add expense" submit="Record paid expense" action={save}>
                <input type="hidden" name="id" value="sample-expense" />
                <DeskField label="Expense category" name="category" required>
                    <option value="rent">Rent</option>
                    <option value="repair">Repairs</option>
                </DeskField>
                <DeskField label="Paid on" name="paidOn" type="date" required
                    defaultValue="2026-12-10" today="2026-12-12" max="2026-12-12" />
            </DeskAction>
            <DeskAction label="Record callback" submit="Save callback" action={save}>
                <CallbackPlan date="2026-12-10" today="2026-12-12">{null}</CallbackPlan>
            </DeskAction>
            <DeskAction label="Join waiting list" submit="Save" action={save}>
                <DeskField label="Preferred shift" name="shiftId" defaultValue="" required>
                    <option value="" disabled>Choose a shift</option>
                    {Array.from({ length: 12 }, (_, i) =>
                        <option key={i} value={String(i)}>Study period {i + 1}</option>)}
                </DeskField>
            </DeskAction>
        </main>
    </ToastProvider>,
);
