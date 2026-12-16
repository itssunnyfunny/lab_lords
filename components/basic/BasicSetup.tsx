"use client";
import { useId, useRef, useState, type ChangeEvent, type FormEvent } from "react";
import { BookOpen, ChevronDown, Clock, Armchair } from "lucide-react";
import { FORM_LIMITS, validateOptionalTime, validateRequiredText } from "@/lib/formValidation";
import { validateSeatNumberingConfig } from "@/lib/seatNumbering";
import type { BasicData } from "./data";
import type { BasicOperation } from "./useBasicOperation";
import { useTranslation } from "@/components/settings/LocalizedText";

export function matchesBasicSetupUpdate({ url, method, body }: BasicOperation, data: BasicData) {
    // A create request has no returned ID after a lost response. A pre-existing
    // shift or seat is not proof that this request succeeded.
    if (method !== "PATCH") return false;
    const root = "/branches/" + data.branch.id;
    if (url === root) {
        const fields = Object.entries(body);
        return fields.length > 0 && fields.every(([key, value]) =>
            (key === "name" || key === "defaultFee" || key === "defaultAdmissionFee") && data.branch[key] === value);
    }
    const shift = data.shifts.find(item => url === root + "/shifts/" + item.id);
    if (!shift || body.startTime === undefined || body.endTime === undefined) return false;
    const name = validateRequiredText(body.name, "Shift name", 50);
    const start = validateOptionalTime(body.startTime, "Start time");
    const end = validateOptionalTime(body.endTime, "End time");
    return name.ok && name.value === shift.name && start.ok && start.value === shift.startTime
        && end.ok && end.value === shift.endTime;
}

// Each setup form saves to a different URL. Keep only its edited fields in the
// branch workspace so refreshing another card can still update untouched values.
export function useBasicSetupDrafts() {
    const [drafts, setDrafts] = useState<Record<string, Record<string, string>>>({});
    const dirtyRef = useRef(false);
    function update(url?: string, values?: Record<string, string>) {
        const next: typeof drafts = url ? { ...drafts } : {};
        if (url && values && Object.keys(values).length) next[url] = values;
        else if (url) delete next[url];
        // Confirmed link navigation resumes before React commits the cleared state.
        dirtyRef.current = Object.keys(next).length > 0;
        setDrafts(next);
    }
    function field(url: string, name: string, initial: string | number = "") {
        return { name, value: drafts[url]?.[name] ?? String(initial), onChange(event: ChangeEvent<HTMLInputElement>) {
            const values = { ...drafts[url] };
            if (event.currentTarget.value === String(initial)) delete values[name];
            else values[name] = event.currentTarget.value;
            update(url, values);
        } };
    }
    return { field, dirty: Object.keys(drafts).length > 0, dirtyRef, clear: (url?: string) => update(url) };
}

type SetupProps = {
    data: BasicData;
    disabled: boolean;
    onSave: (url: string, method: "POST" | "PATCH", body: Record<string, unknown>) => void;
    field: ReturnType<typeof useBasicSetupDrafts>["field"];
};

function ShiftEditor({ shift, url, field, disabled, onSave }: Omit<SetupProps, "data"> & {
    shift?: BasicData["shifts"][number]; url: string;
}) {
    const t = useTranslation(), id = useId();
    const name = field(url, "name", shift?.name ?? "");
    const start = field(url, "start", shift?.startTime ?? "");
    const end = field(url, "end", shift?.endTime ?? "");
    const incomplete = !!start.value !== !!end.value;
    const edited = shift && (name.value !== shift.name || start.value !== (shift.startTime ?? "") || end.value !== (shift.endTime ?? ""));
    const editor = <form onSubmit={event => {
        event.preventDefault();
        if (disabled || incomplete) return;
        onSave(url, shift ? "PATCH" : "POST", { name: name.value.trim(), startTime: start.value, endTime: end.value });
    }}>
        <fieldset className="bp-editor-fields" disabled={disabled}>
            {!shift && <legend>{t.owned("Add shift")}</legend>}
            <label className="bp-editor-field">{t.owned("Shift name")}
                <input {...name} required maxLength={50} pattern=".*\S.*" />
            </label>
            <div className="bp-editor-pair">
                <label className="bp-editor-field">{t("Start time")}
                    <input {...start} type="time" required={!!end.value} aria-describedby={id} />
                </label>
                <label className="bp-editor-field">{t("End time")}
                    <input {...end} type="time" required={!!start.value} aria-describedby={id} />
                </label>
            </div>
            <p id={id} className={incomplete ? "bp-error" : "bp-editor-help"} aria-live="polite">{incomplete
                ? t.owned("Enter both times or leave both blank.")
                : t.owned("Overnight shifts are supported. Leave both times empty for a full day. Overlapping shifts cannot be added.")}</p>
            <button className="bp-button bp-button-secondary">{shift ? t("Save changes") : t.owned("Add shift")}</button>
        </fieldset>
    </form>;

    if (!shift) return editor;
    return <details className="bp-shift-editor" aria-label={shift.name}>
        <summary>
            <span><strong>{shift.name}</strong>
                <span>{shift.startTime && shift.endTime ? shift.startTime + " – " + shift.endTime : t.owned("Full day")}</span>
            </span>
            <span>{edited ? t.owned("Unsaved changes") : t.owned(shift.status)}</span>
            <ChevronDown size={18} aria-hidden="true" />
        </summary>
        {editor}
    </details>;
}

function SeatRangeEditor({ url, field, disabled, onSave }: Omit<SetupProps, "data"> & { url: string }) {
    const t = useTranslation(), id = useId();
    const prefix = field(url, "prefix"), start = field(url, "start", 1), end = field(url, "end", 20);
    const first = Number(start.value), last = Number(end.value);
    const numbering = validateSeatNumberingConfig({ mode: "RANGE", ranges: [
        { prefix: prefix.value, start: first, end: last, padTo: 2, separator: "" },
    ] });
    const range = numbering.ok && numbering.value.mode === "RANGE" ? numbering.value.ranges[0] : null;
    const outOfRange = (value: number) => !Number.isInteger(value) || value < 1 || value > FORM_LIMITS.seatsMax;
    const invalidNumber = outOfRange(first) || outOfRange(last);
    const invalid = invalidNumber ? t.owned("Enter whole numbers from 1 to 5000.")
        : last < first ? t.owned("The last seat number cannot be lower than the first.")
        : !range ? t.owned("Start with a letter or number. Use only A–Z, 0–9, spaces and . _ / -") : "";
    const label = (value: number) => (range?.prefix ?? "") + String(value).padStart(2, "0");
    return <form className="bp-setup-panel" aria-label={t("Seats")} onSubmit={event => {
        event.preventDefault();
        if (disabled || invalid || !numbering.ok) return;
        onSave(url, "POST", { seatNumbering: numbering.value });
    }}>
        <h2><Armchair size={21} aria-hidden="true" />{t("Seats")}</h2>
        <fieldset className="bp-editor-fields" disabled={disabled}>
            <p className="bp-editor-help">{t.owned("Add seat numbers without removing existing seats or allocations.")}</p>
            <label className="bp-editor-field">{t.owned("Prefix (optional)")}
                <input {...prefix} maxLength={16} aria-describedby={id} aria-invalid={!invalidNumber && last >= first && !range} />
            </label>
            <div className="bp-editor-pair">
                <label className="bp-editor-field">{t.owned("First seat number")}
                    <input {...start} type="number" inputMode="numeric" min="1" max={FORM_LIMITS.seatsMax} required aria-describedby={id} aria-invalid={outOfRange(first)} />
                </label>
                <label className="bp-editor-field">{t.owned("Last seat number")}
                    <input {...end} type="number" inputMode="numeric" min="1" max={FORM_LIMITS.seatsMax} required aria-describedby={id} aria-invalid={outOfRange(last) || (!invalidNumber && last < first)} />
                </label>
            </div>
            <div id={id} aria-live="polite" className={invalid ? "bp-error" : "bp-seat-preview"}>
                {invalid || <><span>{t("Preview")}</span><strong>{label(first)}{first !== last && " – " + label(last)}</strong></>}
            </div>
            <button className="bp-button bp-button-secondary" disabled={!!invalid}>{t.owned("Add seats")}</button>
        </fieldset>
    </form>;
}

export function BasicSetup({ data, disabled, onSave, field }: SetupProps) {
    const t = useTranslation(), id = useId();
    const root = "/branches/" + data.branch.id;
    const shifts = root + "/shifts";
    const common = { field, disabled, onSave };
    function details(event: FormEvent<HTMLFormElement>) {
        event.preventDefault();
        if (disabled) return;
        const form = new FormData(event.currentTarget);
        onSave(root, "PATCH", { name: String(form.get("name")).trim(), defaultFee: Number(form.get("fee")), defaultAdmissionFee: Number(form.get("admission")) });
    }
    return <>
        <div className="bp-page-heading"><div><h1>{t.owned("Library setup")}</h1><p>{t.owned("Save each section separately.")}</p></div></div>
        <div className="bp-setup-grid">
            <form className="bp-setup-panel" aria-label={t.owned("Library details")} onSubmit={details}>
                <h2><BookOpen size={21} aria-hidden="true" />{t.owned("Library details")}</h2>
                <fieldset className="bp-editor-fields" disabled={disabled}>
                    <label className="bp-editor-field">{t.owned("Library name")}
                        <input {...field(root, "name", data.branch.name)} required maxLength={120} pattern=".*\S.*" aria-describedby={id + "-name"} />
                    </label>
                    <p id={id + "-name"} className="bp-editor-help">{t.owned("This is the name shown in your daily branch workspace. It does not rename the parent workspace.")}</p>
                    <div className="bp-editor-pair">
                        <label className="bp-editor-field">{t.owned("Default monthly fee")}
                            <span className="bp-money-input"><span aria-hidden="true">₹</span>
                                <input {...field(root, "fee", data.branch.defaultFee ?? 0)} type="number" inputMode="numeric" min="0" max="1000000" required aria-describedby={id + "-fees"} />
                            </span>
                        </label>
                        <label className="bp-editor-field">{t.owned("Admission fee")}
                            <span className="bp-money-input"><span aria-hidden="true">₹</span>
                                <input {...field(root, "admission", data.branch.defaultAdmissionFee ?? 0)} type="number" inputMode="numeric" min="0" max="1000000" required aria-describedby={id + "-fees"} />
                            </span>
                        </label>
                    </div>
                    <p id={id + "-fees"} className="bp-editor-help">{t.owned("Defaults are used for new students. Existing fees are preserved.")}</p>
                    <button className="bp-button bp-button-primary">{t.owned("Save setup")}</button>
                </fieldset>
            </form>
            <SeatRangeEditor {...common} url={root + "/seats/generate"} />
            <section className="bp-setup-panel bp-setup-shifts">
                <h2><Clock size={21} aria-hidden="true" />{t.owned("Your shifts")}</h2>
                <div className="bp-shift-list">
                    {data.shifts.map(shift => <ShiftEditor {...common} key={shift.id} shift={shift} url={shifts + "/" + shift.id} disabled={disabled || shift.status !== "ACTIVE"} />)}
                </div>
                <ShiftEditor {...common} url={shifts} />
            </section>
        </div>
    </>;
}
