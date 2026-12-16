"use client";
import { useId, useState, type FormEvent } from "react";
import { ArrowRight } from "lucide-react";
import type { StudentListItem } from "@/lib/api/students";
import { FORM_LIMITS, validateRequiredPhone } from "@/lib/formValidation";
import { BasicDialog } from "./BasicDialog";
import { useTranslation } from "@/components/settings/LocalizedText";

export type StudentInput = { name: string; phone?: string; monthlyFee?: number; admissionFee?: number };
type Fields = { name: string; phone: string; fee: string; admission: string };
const keys = ["name", "phone", "fee", "admission"] as const;

function restoreDraft(key: string, defaults: Fields, editing: boolean): Partial<Fields> {
    try {
        const stored = JSON.parse(sessionStorage.getItem(key) ?? "null");
        const restored: Partial<Fields> = {};
        for (const field of keys) {
            if (editing && (field === "admission" || stored?.[field] === defaults[field])) continue;
            if (typeof stored?.[field] === "string") restored[field] = stored[field];
        }
        return restored;
    } catch {
        return {};
    }
}

export function BasicStudentForm({ student, defaultFee, admissionFee, canAssign, pending, locked, error, onSave, onClose, scope, onDirtyChange, onRecover }: {
    student?: StudentListItem; defaultFee: number; admissionFee: number; canAssign: boolean; pending: boolean; locked: boolean; error: string;
    onSave: (input: StudentInput, chooseSeat: boolean) => void; onClose: () => void; scope: string; onDirtyChange: (dirty: boolean) => void; onRecover?: () => void;
}) {
    const t = useTranslation(), id = useId();
    const draftKey = "basic-student-draft:v1:" + scope + ":" + (student?.id ?? "new");
    const defaults = { name: student?.name ?? "", phone: student?.phone ?? "", fee: String(student?.monthlyFee ?? defaultFee), admission: String(admissionFee) };
    const [initial] = useState(() => restoreDraft(draftKey, defaults, !!student));
    const restored = keys.some(key => initial[key] !== undefined && initial[key] !== defaults[key]);
    const [edits, setEdits] = useState(initial);
    const fields = { ...defaults, ...edits };
    const [submitted, setSubmitted] = useState(false);
    const chooseSeat = !student && canAssign;
    const phoneRequired = !student || student.phone !== null;
    const phone = fields.phone.trim();
    const phoneChanged = phone !== defaults.phone.trim();
    const invalidPhone = (!student || phoneChanged) && (phoneRequired || !!phone) && !validateRequiredPhone(phone).ok;
    const amountError = t.owned("Enter a whole amount from ₹0 to ₹1,00,00,000.");
    function validFee(value: string) {
        return /^\d+$/.test(value) && Number(value) <= FORM_LIMITS.moneyMax;
    }
    const errors = {
        name: !fields.name.trim() ? t("{field} is required.", { field: t("Student name") }) : "",
        phone: invalidPhone ? t("Enter a valid Indian mobile number.") : "",
        fee: !validFee(fields.fee) ? amountError : "",
        admission: !student && !validFee(fields.admission) ? amountError : "",
    };
    function field(name: keyof Fields) {
        return {
            id: id + name, name, value: fields[name],
            "aria-invalid": submitted && !!errors[name],
            "aria-describedby": [submitted && errors[name] && id + name + "-error", (name === "fee" || name === "admission") && id + name + "-help"].filter(Boolean).join(" ") || undefined,
            onChange(event: React.ChangeEvent<HTMLInputElement>) {
                const next = { ...fields, [name]: event.currentTarget.value };
                // An edit overlays only changed fields. Restoring a name must not
                // replace a newer phone or convert a refreshed linked fee to manual.
                const draft: Partial<Fields> = { ...next };
                if (student) {
                    for (const key of keys) if (key === "admission" || next[key] === defaults[key]) delete draft[key];
                }
                setEdits(draft);
                // A restored draft has already survived a confirmed close. Only new edits need another prompt.
                const changed = keys.some(key => next[key] !== defaults[key]);
                onDirtyChange(changed && keys.some(key => next[key] !== (initial[key] ?? defaults[key])));
                try {
                    if (changed) sessionStorage.setItem(draftKey, JSON.stringify(draft));
                    else sessionStorage.removeItem(draftKey);
                } catch { /* The navigation guard still protects this form. */ }
            },
        };
    }
    function feedback(name: keyof Fields) {
        return submitted && errors[name] && <p className="bp-error" id={id + name + "-error"}>{errors[name]}</p>;
    }
    function submit(event: FormEvent<HTMLFormElement>) {
        event.preventDefault();
        if (locked || pending) return;
        setSubmitted(true);
        const invalid = keys.find(key => errors[key]);
        if (invalid) {
            event.currentTarget.querySelector<HTMLInputElement>(`input[name="${invalid}"]`)?.focus();
            return;
        }
        const monthlyFee = Number(fields.fee);
        onSave({
            name: fields.name.trim(),
            ...(phone && phoneChanged ? { phone } : {}),
            ...(!student || monthlyFee !== student.monthlyFee ? { monthlyFee } : {}),
            ...(!student ? { admissionFee: Number(fields.admission) } : {}),
        }, chooseSeat && (event.nativeEvent as SubmitEvent).submitter?.getAttribute("value") === "seat");
    }
    return <BasicDialog title={student ? "Edit student" : "Add a student"} onClose={onClose} pending={pending}>
        <form className="bp-student-editor" onSubmit={submit} noValidate>
            {restored && <p className="bp-draft-note" role="status">{t.owned("Draft restored")}</p>}
            <fieldset disabled={pending || locked} className="bp-editor-fields">
                <div className="bp-editor-field">
                    <label htmlFor={id + "name"}>{t("Student name")}</label>
                    <input {...field("name")} autoComplete="off" required maxLength={FORM_LIMITS.nameMax} data-dialog-initial-focus />
                    {feedback("name")}
                </div>
                <div className="bp-editor-field">
                    <label htmlFor={id + "phone"}>{t("Mobile number")}{!phoneRequired && <small> ({t("Optional")})</small>}</label>
                    <input {...field("phone")} type="tel" autoComplete="off" inputMode="tel" required={phoneRequired} placeholder="+91 98765 43210" />
                    {feedback("phone")}
                </div>
                <div className="bp-editor-pair bp-editor-fees">
                    {(["fee", "admission"] as const).map(name => student && name === "admission" ? null :
                        <div key={name} className="bp-editor-field">
                            <label htmlFor={id + name}>{name === "fee" ? t("Monthly fee") : t.owned("Admission fee")}</label>
                            <div className="bp-money-input">
                                <span aria-hidden="true">₹</span>
                                <input {...field(name)} type="number" inputMode="numeric" min="0" step="1" max={FORM_LIMITS.moneyMax} required />
                            </div>
                            {feedback(name)}
                            <p id={id + name + "-help"} className="bp-editor-help">{name === "fee"
                                ? t.owned("Monthly fees start one month after joining. Changes apply to future dues.")
                                : t.owned("A one-time fee, due when the student joins.")}</p>
                        </div>)}
                </div>
            </fieldset>
            {error && <p role="alert" className="bp-error">{t.error(error)}</p>}
            {onRecover && !pending && <button type="button" className="bp-button bp-button-secondary" onClick={onRecover}>{t.owned("Check saved operation")}</button>}
            <footer className="bp-dialog-footer bp-editor-actions">
                {chooseSeat
                    ? <button type="submit" className="bp-button bp-button-secondary" disabled={pending || locked} value="later">{t.owned("Save without a seat")}</button>
                    : <button type="button" className="bp-button bp-button-quiet" disabled={pending} onClick={onClose}>{t("Cancel")}</button>}
                <button className="bp-button bp-button-primary" type="submit" disabled={pending || locked} value={chooseSeat ? "seat" : "save"}>
                    {t.owned(pending ? "Saving…" : student ? "Save changes" : chooseSeat ? "Save & choose seat" : "Save")}
                    {chooseSeat && !pending && <ArrowRight size={17} aria-hidden="true" />}
                </button>
            </footer>
        </form>
    </BasicDialog>;
}
