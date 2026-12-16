"use client";

import { useState } from "react";
import { useBasicDraft } from "@/components/basic/BasicDrafts";
import { AppButton } from "@/components/ui/AppButton";
import { AppSelect } from "@/components/ui/AppSelect";
import { useTranslation } from "@/components/settings/LocalizedText";
import { intakeFieldKeys, intakeFieldLabels, intakeFields, readApplicantFields, type IntakeFields } from "@/lib/admissionIntake";
import { IntakeApplicantFields } from "./IntakeApplicantFields";

export function IntakeFormSettings({ saved, branchName, locked, onSave }: {
    saved: IntakeFields; branchName: string; locked: boolean; onSave: (fields: IntakeFields) => void;
}) {
    const t = useTranslation();
    const [draft, setDraft] = useState(saved), [preview, setPreview] = useState(false);
    const [previewResult, setPreviewResult] = useState("");
    const valid = intakeFields.safeParse(draft).success;
    const changed = intakeFieldKeys.some(key => draft[key] !== saved[key]);
    useBasicDraft(changed);
    return <div className="mt-3 space-y-3" data-workspace-editor data-workspace-dirty={changed}>
            <p>{t("Choose what students fill in after scanning. Staff confirm the fees and seat at the desk.")}</p>
            {intakeFieldKeys.map(key => <AppSelect key={key} label={t(intakeFieldLabels[key])} value={draft[key]} disabled={locked}
                onValueChange={value => {
                    setDraft({ ...draft, [key]: value as IntakeFields[typeof key] }); setPreviewResult("");
                }}
                options={[
                    { value: "required", label: t("Student must fill") },
                    { value: "optional", label: t("Student may skip") },
                    { value: "desk", label: t("Staff fill at the desk") },
                ]} />)}
            {!valid && <p role="alert">{t("Require a name or mobile number so the desk can identify the applicant.")}</p>}
            <div className="ui-admission-actions">
                <AppButton disabled={locked || !valid || !changed}
                    onClick={() => onSave(draft)}>{t("Save form settings")}</AppButton>
                <AppButton variant="secondary" aria-expanded={preview} onClick={() => { setPreview(!preview); setPreviewResult(""); }}>
                    {t(preview ? "Close form preview" : "Preview student form")}</AppButton>
            </div>
            {preview && <form data-workspace-filter aria-label={t("Preview student form")} className="space-y-3 rounded-md border border-[var(--border-subtle)] p-3"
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
