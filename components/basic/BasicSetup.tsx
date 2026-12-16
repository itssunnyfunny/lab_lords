"use client";
import { useRef, useState, type ChangeEvent, type FormEvent } from "react";
import type { BasicData } from "./data";
import { useTranslation } from "@/components/settings/LocalizedText";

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

export function BasicSetup({ data, disabled, onSave, field }: {
    data: BasicData; disabled: boolean; onSave: (url: string, method: "POST" | "PATCH", body: Record<string,unknown>) => void;
    field: ReturnType<typeof useBasicSetupDrafts>["field"];
}) {
    const t = useTranslation(), root = "/branches/" + data.branch.id;
    const seats = root + "/seats/generate", shifts = root + "/shifts";
    function details(event: FormEvent<HTMLFormElement>) {
        event.preventDefault(); const form = new FormData(event.currentTarget);
        onSave(root, "PATCH", { name: String(form.get("name")).trim(), defaultFee: Number(form.get("fee")), defaultAdmissionFee: Number(form.get("admission")) });
    }
    return <>
        <div className="bp-page-heading"><div><h1>{t.owned("Library setup")}</h1><p>{t.owned("A few essentials. You’re ready to go.")}</p></div></div>
        <form className="bp-setup-card" onSubmit={details}><fieldset className="bp-form-fields" disabled={disabled}>
            <label>{t.owned("Library name")}<input {...field(root, "name", data.branch.name)} required maxLength={120} /></label>
            <p className="bp-subtle">{t.owned("This is the name shown in your daily branch workspace. It does not rename the parent workspace.")}</p>
            <div className="bp-form-pair"><label>{t.owned("Default monthly fee")}<input {...field(root, "fee", data.branch.defaultFee ?? 0)} type="number" min="0" max="1000000" required /></label>
                <label>{t.owned("Admission fee")}<input {...field(root, "admission", data.branch.defaultAdmissionFee ?? 0)} type="number" min="0" max="1000000" required /></label></div>
            <p className="bp-subtle">{t.owned("Defaults are used for new students. Existing fees are preserved.")}</p>
            <button className="bp-button bp-button-primary">{t.owned("Save setup")}</button>
        </fieldset></form>
        <section className="bp-setup-card"><h2>{t("Seats")}</h2>
            <form onSubmit={e => { e.preventDefault(); const values=new FormData(e.currentTarget); onSave(seats,"POST",{seatNumbering:{mode:"RANGE",ranges:[{prefix:String(values.get("prefix")??"").trim(),start:Number(values.get("start")),end:Number(values.get("end")),padTo:2,separator:""}]}}); }}>
                <fieldset className="bp-form-fields" disabled={disabled}><p>{t.owned("Add seat numbers without removing existing seats or allocations.")}</p>
                    <div className="bp-form-pair"><label>{t.owned("Prefix (optional)")}<input {...field(seats, "prefix")} maxLength={16} /></label><label>{t.owned("From")}<input {...field(seats, "start", 1)} type="number" min="1" max="10000" required /></label><label>{t.owned("To")}<input {...field(seats, "end", 20)} type="number" min="1" max="10000" required /></label></div>
                    <button className="bp-button bp-button-secondary">{t.owned("Add seats")}</button>
                </fieldset>
            </form>
        </section>
        <section className="bp-setup-card"><h2>{t.owned("Your shifts")}</h2>
            {data.shifts.map(shift => {
                const url = shifts + "/" + shift.id;
                return <form key={shift.id} onSubmit={e => { e.preventDefault(); const values=new FormData(e.currentTarget); onSave(url,"PATCH",{name:String(values.get("name")),startTime:String(values.get("start")),endTime:String(values.get("end"))}); }}>
                <fieldset className="bp-form-fields" disabled={disabled || shift.status !== "ACTIVE"}><legend>{shift.name} · {t.owned(shift.status)}</legend>
                    <label>{t.owned("Shift name")}<input {...field(url, "name", shift.name)} required maxLength={50} /></label>
                    <div className="bp-form-pair"><label>{t.owned("From")}<input {...field(url, "start", shift.startTime ?? "")} type="time" /></label><label>{t.owned("To")}<input {...field(url, "end", shift.endTime ?? "")} type="time" /></label></div>
                    <button className="bp-button bp-button-secondary">{t("Save changes")}</button>
                </fieldset>
                </form>;
            })}
            <form onSubmit={e => { e.preventDefault(); const values=new FormData(e.currentTarget); onSave(shifts,"POST",{name:String(values.get("name")),startTime:String(values.get("start")),endTime:String(values.get("end"))}); }}>
                <fieldset className="bp-form-fields" disabled={disabled}><legend>{t.owned("Add shift")}</legend>
                    <label>{t.owned("Shift name")}<input {...field(shifts, "name")} required maxLength={50} /></label>
                    <div className="bp-form-pair"><label>{t.owned("From")}<input {...field(shifts, "start")} type="time" /></label><label>{t.owned("To")}<input {...field(shifts, "end")} type="time" /></label></div>
                    <p className="bp-subtle">{t.owned("Overnight shifts are supported. Leave both times empty for a full day. Overlapping shifts cannot be added.")}</p>
                    <button className="bp-button bp-button-secondary">{t.owned("Add shift")}</button>
                </fieldset>
            </form>
        </section>
    </>;
}
