"use client";

import { useEffect, useState } from "react";
import { useTranslation } from "@/components/settings/LocalizedText";
import { formControlClass } from "@/components/ui/formSurface";
import { DeskField, DeskSelect } from "./DeskForm";

type Member = { id: string; name: string; phone: string | null };

export function WaitingApplicantFields({ branchId }: { branchId: string }) {
    const t = useTranslation();
    const [registered, setRegistered] = useState(false);
    const [query, setQuery] = useState("");
    const [rows, setRows] = useState<Member[]>([]);
    const [status, setStatus] = useState<"idle" | "loading" | "ready" | "error">("idle");
    const [member, setMember] = useState<Member | null>(null);
    useEffect(() => {
        if (!registered || member || query.trim().length < 2) return;
        const controller = new AbortController();
        const timeout = setTimeout(async () => {
            try {
                const params = new URLSearchParams({ q: query.trim(), status: "ACTIVE", limit: "8" });
                const res = await fetch(`/api/branches/${branchId}/students?${params}`, { signal: controller.signal });
                if (!res.ok) throw new Error();
                const data = await res.json();
                if (!controller.signal.aborted) { setRows(data.items); setStatus("ready"); }
            } catch { if (!controller.signal.aborted) setStatus("error"); }
        }, 250);
        return () => { clearTimeout(timeout); controller.abort(); };
    }, [branchId, registered, member, query]);
    return <>
        <fieldset className="ui-applicant-type"><legend>{t.owned("Applicant")}</legend>
            {[false, true].map(value => <label key={String(value)}>
                <input type="radio" name="applicantType" value={value ? "member" : "new"} checked={registered === value} onChange={() => setRegistered(value)} />
                {t.owned(value ? "Registered student" : "New applicant")}
            </label>)}</fieldset>
        {!registered ? <>
            <DeskField label="Student name" name="name" required />
            <DeskField label="Mobile number" name="phone" type="tel" required />
        </> : <>
            <label className="grid gap-1.5 text-sm">{t.owned("Search active students")}
                <input className={formControlClass} type="search" value={query} autoComplete="off"
                    onKeyDown={event => {
                        if (event.key === "Enter" && !event.nativeEvent.isComposing) event.preventDefault();
                    }} onChange={e => {
                    setQuery(e.target.value); setRows([]); setMember(null); setStatus(e.target.value.trim().length >= 2 ? "loading" : "idle");
                }} /></label>
            {member ? <p className="ui-waiting-selected" role="status"><strong>{member.name}</strong> <span>{member.phone}</span>
                <input type="hidden" name="name" value={member.name} /><input type="hidden" name="phone" value={member.phone ?? ""} /></p> :
                <DeskSelect label="Registered student" value="" required onValueChange={id => setMember(rows.find(row => row.id === id) ?? null)}>
                    <option value="" disabled>{t.owned("Choose a student")}</option>
                    {rows.map(row => <option key={row.id} value={row.id} disabled={!row.phone}>{row.name} · {row.phone}</option>)}
                </DeskSelect>}
            {!member && status === "loading" && <p role="status">{t("Loading…")}</p>}
            {!member && status === "ready" && !rows.length && <p role="status">{t.owned("No matching students.")}</p>}
            {!member && status === "error" && <p role="alert">{t.owned("Failed to load students")}</p>}
        </>}
    </>;
}
