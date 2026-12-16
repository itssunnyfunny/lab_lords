"use client";
import { CircleAlert } from "lucide-react";
import type { StudentListItem } from "@/lib/api/students";
import { useTranslation } from "@/components/settings/LocalizedText";
import { BasicDialog } from "./BasicDialog";
import { useBasicFormat } from "./BasicFees";
import type { BasicOperation } from "./useBasicOperation";
/** Matching records are review candidates, never evidence that this request committed. */
export function BasicAdmissionReview({ command, matches, onRecord, onFinish, onClose }: {
    command: BasicOperation; matches: StudentListItem[]; onRecord: (id: string) => void; onFinish: () => void; onClose: () => void;
}) {
    const t = useTranslation(), { money } = useBasicFormat();
    const fee = (amount: unknown) => typeof amount === "number" && Number.isFinite(amount) ? money(amount) : "—";
    return <BasicDialog title="Review uncertain admission" onClose={onClose}>
        <div className="bp-admission-review">
            <div className="bp-editor-caution" role="status">
                <CircleAlert size={19} aria-hidden="true" />
                <p>{t.owned("This admission is not confirmed. A matching student does not prove this request succeeded.")}</p>
            </div>
            <p className="bp-editor-help">{t.owned("Your original request and draft are saved. Nothing will be submitted again automatically.")}</p>
            <section className="bp-review-card" aria-label={t.owned("Original admission request")}>
                <h3>{t.owned("Original admission request")}</h3>
                <dl>
                    <div><dt>{t("Student name")}</dt><dd>{String(command.body.name ?? "—")}</dd></div>
                    <div><dt>{t("Mobile number")}</dt><dd>{String(command.body.phone ?? "—")}</dd></div>
                    <div><dt>{t("Monthly fee")}</dt><dd>{fee(command.body.monthlyFee)}</dd></div>
                    <div><dt>{t.owned("Admission fee")}</dt><dd>{fee(command.body.admissionFee)}</dd></div>
                </dl>
            </section>
            <h3>{t.owned("Matching students to review")}</h3>
            {matches.length ? matches.map(student => <div className="bp-review-card" key={student.id}>
                <div>
                    <strong>{student.name}</strong>
                    <p>{student.phone && student.phone + " · "}{t.owned(student.status)}</p>
                </div>
                <button className="bp-button bp-button-secondary" onClick={() => onRecord(student.id)}>{t.owned("Review student record")}</button>
            </div>) : <p>{t.owned("No matching student was found in this branch. The admission remains unconfirmed.")}</p>}
            <p className="bp-editor-help">{t.owned("Review the student and fee history before closing recovery. Closing it does not confirm or undo an admission; your draft remains saved.")}</p>
        </div>
        <footer className="bp-dialog-footer bp-editor-actions">
            <button className="bp-button bp-button-quiet" onClick={onClose} data-dialog-initial-focus>{t("Back")}</button>
            <button className="bp-button bp-button-secondary" onClick={onFinish}>{t.owned("Close recovery and keep draft")}</button>
        </footer>
    </BasicDialog>;
}
