"use client";

import { useEffect, useState } from "react";
import { appActionClassName } from "@/components/ui/AppButton";
import { AppButton, Dialog } from "@/components/ui";
import { SeatPicker } from "@/components/allocations/SeatPicker";
import { useTranslation } from "@/components/settings/LocalizedText";
import { FORM_LIMITS } from "@/lib/formValidation";
import { getBranchCapabilityDecision } from "@/lib/branchCapabilities";
import { reviewedContact, type ApplicationRow, type IntakeCommand, type IntakeDesk } from "@/lib/admissionIntake";
import { IntakeFormSettings } from "./IntakeFormSettings";
import { intakeControl } from "./IntakeApplicantFields";
import type { BranchAccess } from "@/types";

type Props = { access: BranchAccess; disabled?: boolean; onChanged: () => void };

async function requestDesk<T>(branchId: string, cmd?: IntakeCommand, cursor?: string): Promise<T> {
    const path = `/api/branches/${encodeURIComponent(branchId)}/admissions`;
    const res = await fetch(cursor ? path + "?cursor=" + encodeURIComponent(cursor) : path, cmd ? {
        method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(cmd), cache: "no-store",
    } : { cache: "no-store" });
    const result = await res.json();
    if (!res.ok) throw new Error(result.error || "Unable to load applications.");
    return result;
}

export function AdmissionDeskButton(props: Props) {
    const t = useTranslation(), [open, setOpen] = useState(false);
    return <><AppButton density="compact" variant="secondary" disabled={props.disabled} onClick={() => setOpen(true)}>{t("QR applications")}</AppButton>
        {open && <AdmissionDesk {...props} onClose={() => setOpen(false)} />}</>;
}

function IntakePoster({ code }: { code: string }) {
    const t = useTranslation(), [image, setImage] = useState("");
    const link = window.location.origin + "/join#" + code;
    useEffect(() => {
        let active = true;
        import("qrcode").then(qr => qr.toDataURL(link, { width: 512, margin: 4 })).then(src => {
            if (active) setImage(src);
        }).catch(() => { /* The shareable link remains available. */ });
        return () => { active = false; };
    }, [link]);
    return <div className="my-4 grid justify-items-start gap-3">{image && <a className="inline-block underline" href={image} download="library-admission-qr.png">
        {/* eslint-disable-next-line @next/next/no-img-element -- generated locally for printing */}
        <img alt={t("Branch admission QR")} src={image} width={150} height={150} />{t("Download QR")}</a>}
        <label className="block w-full min-w-0">{t("Branch intake link")}<input className={intakeControl} readOnly value={link} onFocus={e => e.target.select()} /></label>
        <a href={link} target="_blank" rel="noopener noreferrer" className={appActionClassName("primary")}>{t("Open student form")}</a></div>;
}

function AdmissionDesk({ access, onClose, onChanged, disabled }: Props & { onClose: () => void }) {
    const t = useTranslation(), [desk, setDesk] = useState<IntakeDesk | null>(null);
    const [busy, setBusy] = useState(false), [error, setError] = useState(""), [message, setMessage] = useState("");
    const [selectedId, select] = useState(""), [revision, reload] = useState(0);
    const [pages, setPages] = useState<string[]>([]);
    const cursor = pages.at(-1);
    const [linkAction, setLinkAction] = useState<"publish" | "revoke" | null>(null);
    const { branchId } = access;
    useEffect(() => {
        let active = true;
        requestDesk<IntakeDesk>(branchId, undefined, cursor).then(data => { if (active) setDesk(data); })
            .catch(() => { if (active) setError("Unable to load applications."); });
        return () => { active = false; };
    }, [branchId, revision, cursor]);
    async function run(cmd: IntakeCommand) {
        if (busy) return;
        setBusy(true); setError(""); setMessage("");
        try {
            const result = await requestDesk<{ status: string }>(branchId, cmd);
            setMessage(result.status === "NEEDS_SEAT" ? "Student and fees saved. Choose a seat for this student." : "Saved.");
            onChanged();
        } catch (e) { setError(cmd.action === "seat" ? "Seat assignment could not be confirmed. Refresh and choose an available seat for the saved student." :
            e instanceof Error ? e.message : "Unable to load applications."); }
        finally { setLinkAction(null); reload(v => v + 1); setBusy(false); }
    }
    const active = desk?.rows.find(row => row.id === selectedId);
    const locked = busy || !!disabled || !getBranchCapabilityDecision(access, "studentsManage").allowed;
    return <Dialog open title={t("QR applications")} density="compact" className="max-w-2xl" closeDisabled={busy} onClose={() => { if (!busy) onClose(); }}>
        <div className="space-y-4">
            {error && <p role="alert">{t.owned(error)}</p>}{message && <p role="status">{t.owned(message)}</p>}
            <div className="flex flex-wrap items-center justify-between gap-3">
                {active ? <AppButton variant="secondary" onClick={() => select("")}>{t("All applications")}</AppButton>
                    : <p className="max-w-sm text-sm text-textSecondary">{t("Set up the form, share the poster and review each application before admission.")}</p>}
                {(!active || active.status === "NEEDS_SEAT") && <AppButton density="compact" variant="secondary" disabled={busy}
                    onClick={() => { setError(""); reload(v => v + 1); }}>{t("Refresh")}</AppButton>}
            </div>
            {!active && desk?.link && access.isOwner && <details className="rounded-lg border border-borderSubtle bg-app p-4 text-sm">
                <summary className="cursor-pointer font-semibold">{t("QR form settings")}</summary>
                <IntakeFormSettings key={desk.link.revision} saved={desk.link.fields} branchName={access.branchName} locked={locked}
                    onSave={fields => void run({ action: "configure", revision: desk.link!.revision, fields })} />
            </details>}
            {!active && desk?.link && <details className="rounded-lg border border-borderSubtle bg-app p-4 text-sm"><summary className="cursor-pointer font-semibold">{t("Branch intake link")}</summary>
                {desk.link.code && <IntakePoster key={desk.link.code} code={desk.link.code} />}
                <div className="flex flex-wrap gap-2">
                    <AppButton disabled={locked} onClick={() => setLinkAction("publish")}>{t.owned(desk.link.code ? "Replace intake link" : "Enable intake link")}</AppButton>
                    {desk.link.code && <AppButton disabled={locked} onClick={() => setLinkAction("revoke")}>{t("Revoke intake link")}</AppButton>}
                </div>
                {linkAction && <div className="my-2"><p>{t.owned(desk.link.code ? "Existing QR posters will stop accepting applications." : "Anyone with the link can submit an application for desk review.")}</p>
                    <AppButton disabled={locked} onClick={() => void run({ action: linkAction, revision: desk.link!.revision })}>{t("Confirm")}</AppButton>
                    <AppButton variant="secondary" onClick={() => setLinkAction(null)}>{t("Cancel")}</AppButton></div>}
            </details>}
            {!desk && !error && <p role="status">{t("Loading…")}</p>}
            {desk && !desk.rows.length && <p>{t("No applications awaiting review or seating.")}</p>}
            {desk && !active && <ul className="space-y-2">{desk.rows.map(row => <li key={row.id}>
                <AppButton className="w-full !justify-between gap-2 text-left" variant="secondary" onClick={() => { select(row.id); setError(""); setMessage(""); }}><span className="min-w-0 break-words">{row.name || row.phone}</span> <span className="text-primary">{t.owned(row.status === "PENDING" ? "Review application" : "Choose a seat")} →</span></AppButton>
            </li>)}</ul>}
            {!active && desk && <div className="flex gap-2">
                {pages.length > 0 && <AppButton onClick={() => { setDesk(null); setPages(p => p.slice(0, -1)); }}>{t("Previous")}</AppButton>}
                {desk.nextCursor && <AppButton onClick={() => { setDesk(null); setPages(p => [...p, desk.nextCursor!]); }}>{t("Next")}</AppButton>}
            </div>}
            {desk && active && <ApplicationReview key={active.status === "NEEDS_SEAT" ? `${active.id}:seat:${revision}` : active.id}
                row={active} desk={desk} access={access} locked={locked} run={run}/>}
        </div>
    </Dialog>;
}

function ApplicationReview({ row, desk, access, locked, run }: { row: ApplicationRow; desk: IntakeDesk; access: BranchAccess;
    locked: boolean; run: (command: IntakeCommand) => Promise<void> }) {
    const t = useTranslation();
    const [name, setName] = useState(row.name), [phone, setPhone] = useState(row.phone ?? "");
    const [preference, setPreference] = useState(row.preference ?? ""), [contactError, setContactError] = useState(false);
    const [monthly, setMonthly] = useState(String(desk.defaultFee)), [fee, setFee] = useState(String(desk.defaultAdmissionFee));
    const [seating, setSeating] = useState<"" | "defer" | "choose">(""), [declining, setDeclining] = useState(false);
    const [shifts, setShifts] = useState<string[]>([]), [bundle, setBundle] = useState<string | undefined>(), [seat, setSeat] = useState<string | null>(null);
    return <section className="space-y-3"><h2 className="text-lg font-semibold">{row.name || row.phone}</h2>
        {row.preference && <p>{t("Preferred shift")} · {row.preference}</p>}
        {row.status === "PENDING" ? <form className="space-y-3" onSubmit={e => {
            e.preventDefault();
            const contact = reviewedContact.safeParse({ name, phone, preference });
            setContactError(!contact.success);
            if (contact.success && seating) void run({ action: "approve", id: row.id, contact: contact.data,
                monthlyFee: Number(monthly), admissionFee: Number(fee), seating });
        }}>
            <fieldset className="space-y-2"><legend className="font-semibold">{t("Complete student details")}</legend>
                <label className="block">{t("Student name")}<input className={intakeControl} name="name" required maxLength={FORM_LIMITS.nameMax} value={name} onChange={e => setName(e.target.value)} /></label>
                <label className="block">{t("Mobile number")}<input className={intakeControl} name="phone" required type="tel" maxLength={26} value={phone} onChange={e => setPhone(e.target.value)} /></label>
                <label className="block">{t("Preferred shift (optional)")}<input className={intakeControl} name="preference" maxLength={80} value={preference} onChange={e => setPreference(e.target.value)} /></label>
                {contactError && <p role="alert">{t("Complete the student name and a valid mobile number before admission.")}</p>}
            </fieldset>
            {phone === row.phone && row.possibleMatches.length > 0 && <p>{t("Existing students with this phone")} · {row.possibleMatches.join(", ")}</p>}
            <div className="grid gap-3 sm:grid-cols-2">
            <label className="block">{t("Monthly fee")} (₹) <input className={intakeControl} required type="number" min="0" max={FORM_LIMITS.moneyMax} step="1" value={monthly} onChange={e => setMonthly(e.target.value)} /></label>
            <label className="block">{t("Admission fee")} (₹) <input className={intakeControl} required type="number" min="0" max={FORM_LIMITS.moneyMax} step="1" value={fee} onChange={e => setFee(e.target.value)} /></label>
            </div>
            <label className="block">{t("Seating decision")} <select className={intakeControl} required value={seating} onChange={e => setSeating(e.target.value as typeof seating)}>
                <option value="">{t("Select an option")}</option><option value="defer">{t("Admit without assigning a seat")}</option>
                {access.permissions.seat_allocation && <option value="choose">{t("Save admission, then choose a seat")}</option>}
            </select></label>
            <div className="flex flex-wrap gap-2"><AppButton type="submit" variant="primary" disabled={locked || !seating}>{t("Approve admission")}</AppButton>
                <AppButton type="button" variant="secondary" disabled={locked} onClick={() => setDeclining(true)}>{t("Decline application")}</AppButton></div>
            {declining && <div><p>{t("Declining removes the submitted contact details.")}</p>
                <AppButton disabled={locked} type="button" onClick={() => void run({ action: "decline", id: row.id })}>{t("Confirm")}</AppButton>
                <AppButton type="button" variant="secondary" onClick={() => setDeclining(false)}>{t("Cancel")}</AppButton></div>}
        </form> : access.permissions.seat_allocation ? <>
            <p>{t("Student and fees saved. Choose a seat for this student.")}</p>
            <SeatPicker branchId={access.branchId} studentId={row.studentId ?? undefined} selectedShiftIds={shifts} selectedMultiShiftId={bundle}
                selectedSeatId={seat} onSelectSeat={setSeat} onToggleShift={s => {
                    setSeat(null); setBundle(s.type === "MULTISHIFT" ? s.shiftId : undefined);
                    setShifts(s.type === "MULTISHIFT" ? s.componentShiftIds ?? [] : [s.shiftId]);
                }}/>
            <AppButton disabled={locked || !seat || !shifts.length} onClick={() => seat && void run({
                action: "seat", id: row.id, seatId: seat, shiftIds: shifts, multiShiftId: bundle,
            })}>{t("Assign seat")}</AppButton>
            <AppButton disabled={locked} variant="secondary" onClick={() => void run({ action: "deferSeat", id: row.id })}>{t("Finish without assigning a seat")}</AppButton>
        </> : <p>{t("A staff member with seat allocation access can finish seating.")}</p>}
    </section>;
}
