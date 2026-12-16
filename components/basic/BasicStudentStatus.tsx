"use client";
import { useState } from "react";
import { CircleAlert, UserRound } from "lucide-react";
import { BasicDialog } from "./BasicDialog";
import { useTranslation } from "@/components/settings/LocalizedText";
import { StudentRejoiningField } from "@/components/students/StudentRejoiningField";
import { validateStudentRejoiningDate } from "@/utils/studentRejoiningDate";

export function BasicStudentStatus({ name, status, pending, locked, error, onConfirm, onRecover, onClose, onDirtyChange }: {
    name: string; status: "ACTIVE" | "INACTIVE"; pending: boolean; locked: boolean; error: string;
    onDirtyChange: (dirty: boolean) => void;
    onConfirm: (rejoinedOn?: string) => void; onRecover?: () => void; onClose: () => void;
}) {
    const t = useTranslation();
    const inactive = status === "INACTIVE";
    const [date, setDate] = useState("");
    const rejoinedOn = validateStudentRejoiningDate(date);
    return <BasicDialog title={inactive ? "Mark student inactive" : "Reactivate student"} pending={pending} onClose={onClose}>
        <div className="bp-status-editor">
            <p className="bp-status-person"><UserRound size={20} aria-hidden="true" /><strong>{name}</strong></p>
            {inactive ? <>
                <p>{t.owned("Inactive means the student has left the branch. Future monthly fees stop when the student leaves.")}</p>
                <div className="bp-editor-caution">
                    <CircleAlert size={19} aria-hidden="true" />
                    <p>{t("Current seat allocations end. Unpaid fees remain collectible and receipts stay in the student record.")}</p>
                </div>
                <p className="bp-editor-help">{t("If an earned fee is missing, someone with permission to generate fees must confirm the departure. That fee will be added as unpaid.")}</p>
            </> : <>
                <p>{t("Confirm the date the student returned to start a new enrollment period.")}</p>
                <StudentRejoiningField value={date} onChange={value => {
                    setDate(value);
                    onDirtyChange(value !== "");
                }} disabled={pending || locked} />
            </>}
            {error && <p role="alert" className="bp-error">{t.error(error)}</p>}
            {onRecover && !pending && <button className="bp-button bp-button-secondary" onClick={onRecover}>{t.owned("Check saved operation")}</button>}
        </div>
        <footer className="bp-dialog-footer bp-editor-actions">
            <button className="bp-button bp-button-quiet" disabled={pending} onClick={onClose} data-dialog-initial-focus>{t("Cancel")}</button>
            <button className={inactive ? "bp-button bp-end-enrollment" : "bp-button bp-button-primary"} disabled={pending || locked || (!inactive && !rejoinedOn)} onClick={() => {
                if (inactive) onConfirm();
                else if (rejoinedOn) onConfirm(rejoinedOn);
            }}>{t.owned(pending ? "Saving…" : inactive ? "Mark inactive" : "Reactivate student")}</button>
        </footer>
    </BasicDialog>;
}
