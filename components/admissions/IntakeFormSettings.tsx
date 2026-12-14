"use client";

import { useState } from "react";
import { AppButton } from "@/components/ui/AppButton";
import { useTranslation } from "@/components/settings/LocalizedText";
import { intakeFieldKeys, intakeFieldLabels, intakeFields, readApplicantFields, type IntakeFields } from "@/lib/admissionIntake";
import { IntakeApplicantFields, intakeControl } from "./IntakeApplicantFields";

export function IntakeFormSettings({ saved, branchName, locked, onSave }: {
    saved: IntakeFields; branchName: string; locked: boolean; onSave: (fields: IntakeFields) => void;
}) {
    const t = useTranslation();
    const [draft, setDraft] = useState(saved), [preview, setPreview] = useState(false);
    const [previewResult, setPreviewResult] = useState("");
    const valid = intakeFields.safeParse(draft).success;
    return <div className="mt-3 space-y-3">
            <p>{t("Choose what students fill in after scanning. Staff confirm the fees and seat at the desk.")}</p>
            {intakeFieldKeys.map(key => <label key={key} className="block">{t(intakeFieldLabels[key])}
                <select className={intakeControl} value={draft[key]} disabled={locked} onChange={e => {
                    setDraft({ ...draft, [key]: e.target.value as IntakeFields[typeof key] }); setPreviewResult("");
                }}>
                    <option value="required">{t("Student must fill")}</option>
                    <option value="optional">{t("Student may skip")}</option>
                    <option value="desk">{t("Staff fill at the desk")}</option>
                </select></label>)}
            {!valid && <p role="alert">{t("Require a name or mobile number so the desk can identify the applicant.")}</p>}
            <div className="flex flex-wrap gap-2">
                <AppButton disabled={locked || !valid || intakeFieldKeys.every(key => draft[key] === saved[key])}
                    onClick={() => onSave(draft)}>{t("Save form settings")}</AppButton>
                <AppButton variant="secondary" aria-expanded={preview} onClick={() => { setPreview(!preview); setPreviewResult(""); }}>
                    {t(preview ? "Close form preview" : "Preview student form")}</AppButton>
            </div>
            {preview && <form aria-label={t("Preview student form")} className="space-y-3 rounded-md border border-[var(--border-subtle)] p-3"
                onSubmit={event => {
                    event.preventDefault();
                    const checked = readApplicantFields(new FormData(event.currentTarget), draft);
                    setPreviewResult(checked.ok ? "Preview complete. No application was sent." : checked.error);
                }}>
                <h3 className="font-semibold">{t("Apply to join this library")} · {branchName}</h3>
                <IntakeApplicantFields fields={draft} t={t.owned} />
                <AppButton type="submit" disabled={!valid}>{t("Try preview")}</AppButton>
                {previewResult && <p role="status">{t.owned(previewResult)}</p>}
            </form>}
    </div>;
}
