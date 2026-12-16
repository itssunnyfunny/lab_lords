"use client";

import { useEffect, useRef, useState } from "react";
import { ChevronRight } from "lucide-react";
import { appActionClassName } from "@/components/ui/AppButton";
import { AppButton, Dialog } from "@/components/ui";
import { AppSelect } from "@/components/ui/AppSelect";
import { ConfirmDialog } from "@/components/ui/ConfirmDialog";
import { formErrorBannerClass, formSuccessBannerClass } from "@/components/ui/formSurface";
import { SeatPicker } from "@/components/allocations/SeatPicker";
import { useTranslation } from "@/components/settings/LocalizedText";
import { FORM_LIMITS } from "@/lib/formValidation";
import { getBranchCapabilityDecision } from "@/lib/branchCapabilities";
import { intakeFieldKeys, reviewedContact, type ApplicationRow, type IntakeCommand, type IntakeDesk } from "@/lib/admissionIntake";
import { BasicRefreshNotice, useBasicDraft } from "@/components/basic/BasicDrafts";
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

export function AdmissionDesk({ access, onClose, onChanged, disabled }: Props & { onClose: () => void }) {
    const t = useTranslation();
    const [result, setResult] = useState<{ desk: IntakeDesk; cursor?: string } | null>(null);
    const [busy, setBusy] = useState(false), [error, setError] = useState(""), [message, setMessage] = useState("");
    useBasicDraft(false, busy);
    const [selectedId, select] = useState(""), [revision, reload] = useState(0);
    const [pages, setPages] = useState<string[]>([]);
    const feedback = useRef<HTMLParagraphElement>(null);
    const previousRow = useRef<HTMLButtonElement>(null);
    const [previousId, setPreviousId] = useState("");
    const cursor = pages.at(-1);
    // Keep the settings editor mounted across page loads, without exposing stale rows or actions.
    const desk = result?.cursor === cursor ? result?.desk : null;
    const link = result?.desk.link;
    const [linkAction, setLinkAction] = useState<"publish" | "revoke" | null>(null);
    const { branchId } = access;
    useEffect(() => {
        let active = true;
        requestDesk<IntakeDesk>(branchId, undefined, cursor).then(data => { if (active) setResult({ desk: data, cursor }); })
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
    useEffect(() => {
        if (error || message) feedback.current?.focus();
        else if (!active) previousRow.current?.focus();
    }, [active, error, message]);
    const linkLabel = desk?.link?.code ? "Replace intake link" : "Enable intake link";
    return <Dialog open title={t("QR applications")} density="compact" className="ui-admission-desk max-w-2xl" closeDisabled={busy} onClose={() => { if (!busy) onClose(); }}>
        <div className="space-y-4">
            <BasicRefreshNotice />
            {(error || message) && <p role={error ? "alert" : "status"} ref={feedback} tabIndex={-1}
                className={(error ? formErrorBannerClass : formSuccessBannerClass) + " p-3 text-sm"}>{t.owned(error || message)}</p>}
            <div className="flex flex-wrap items-center justify-between gap-3">
                {active ? <AppButton variant="secondary" disabled={busy} onClick={() => { setError(""); setMessage(""); select(""); }}>{t("All applications")}</AppButton>
                    : <p className="max-w-sm text-sm text-textSecondary">{t("Set up the form, share the poster and review each application before admission.")}</p>}
                {(!active || active.status === "NEEDS_SEAT") && <AppButton density="compact" variant="secondary" disabled={busy}
                    onClick={() => { setError(""); setMessage(""); reload(v => v + 1); }}>{t("Refresh")}</AppButton>}
            </div>
            {link && access.isOwner && <details hidden={!!active} className="rounded-lg border border-borderSubtle bg-app p-4 text-sm">
                <summary className="cursor-pointer font-semibold">{t("QR form settings")}</summary>
                {/* Publishing a link changes its revision without changing any fields. */}
                <IntakeFormSettings key={intakeFieldKeys.map(key => link.fields[key]).join("/")} saved={link.fields} branchName={access.branchName} locked={locked || !desk}
                    onSave={fields => void run({ action: "configure", revision: link.revision, fields })} />
            </details>}
            {!active && desk?.link && <details className="rounded-lg border border-borderSubtle bg-app p-4 text-sm"><summary className="cursor-pointer font-semibold">{t("Branch intake link")}</summary>
                {desk.link.code && <IntakePoster key={desk.link.code} code={desk.link.code} />}
                <div className="ui-admission-actions">
                    <AppButton disabled={locked} onClick={() => setLinkAction("publish")}>{t.owned(linkLabel)}</AppButton>
                    {desk.link.code && <AppButton variant="danger" disabled={locked} onClick={() => setLinkAction("revoke")}>{t("Revoke intake link")}</AppButton>}
                </div>
                {linkAction && <ConfirmDialog isOpen loading={busy} variant={linkAction === "revoke" ? "danger" : "warning"}
                    title={linkAction === "revoke" ? "Revoke intake link" : linkLabel}
                    description={desk.link.code ? "Existing QR posters will stop accepting applications." : "Anyone with the link can submit an application for desk review."}
                    onClose={() => setLinkAction(null)}
                    onConfirm={() => { if (!locked) void run({ action: linkAction, revision: desk.link!.revision }); }} />}
            </details>}
            {!desk && !error && <p role="status">{t("Loading…")}</p>}
            {desk && !desk.rows.length && <p>{t("No applications awaiting review or seating.")}</p>}
            {desk && !active && <ul className="space-y-2">{desk.rows.map(row => <li key={row.id}>
                <button type="button" className="ui-admission-row" ref={row.id === previousId ? previousRow : undefined}
                    onClick={() => { setPreviousId(row.id); select(row.id); setError(""); setMessage(""); }}>
                    <span>
                        <strong>{row.name || row.phone}</strong>
                        {row.name && row.phone && <span className="tabular-nums">{row.phone}</span>}
                        {row.preference && <span>{t("Preferred shift")} · {row.preference}</span>}
                    </span>
                    <span>{t.owned(row.status === "PENDING" ? "Review application" : "Choose a seat")}<ChevronRight size={16} aria-hidden="true" /></span>
                </button>
            </li>)}</ul>}
            {!active && desk && <div className="ui-admission-actions">
                {pages.length > 0 && <AppButton disabled={busy} onClick={() => setPages(p => p.slice(0, -1))}>{t("Previous")}</AppButton>}
                {desk.nextCursor && <AppButton disabled={busy} onClick={() => setPages(p => [...p, desk.nextCursor!])}>{t("Next")}</AppButton>}
            </div>}
            {desk && active && <ApplicationReview key={active.status === "NEEDS_SEAT" ? `${active.id}:seat:${revision}` : active.id}
                row={active} desk={desk} access={access} busy={busy} locked={locked} run={run}/>}
        </div>
    </Dialog>;
}

function ApplicationReview({ row, desk, access, busy, locked, run }: { row: ApplicationRow; desk: IntakeDesk; access: BranchAccess;
    busy: boolean; locked: boolean; run: (command: IntakeCommand) => Promise<void> }) {
    const t = useTranslation();
    const [name, setName] = useState(row.name), [phone, setPhone] = useState(row.phone ?? "");
    const [preference, setPreference] = useState(row.preference ?? ""), [contactError, setContactError] = useState(false);
    const [monthly, setMonthly] = useState(String(desk.defaultFee)), [fee, setFee] = useState(String(desk.defaultAdmissionFee));
    const [seating, setSeating] = useState<"" | "defer" | "choose">(""), [declining, setDeclining] = useState(false);
    const [shifts, setShifts] = useState<string[]>([]), [bundle, setBundle] = useState<string | undefined>(), [seat, setSeat] = useState<string | null>(null);
    const title = useRef<HTMLHeadingElement>(null);
    useEffect(() => { title.current?.focus(); }, []);
    const changed = row.status === "PENDING"
        ? name !== row.name || phone !== (row.phone ?? "") || preference !== (row.preference ?? "") ||
            monthly !== String(desk.defaultFee) || fee !== String(desk.defaultAdmissionFee) || !!seating
        : !!seat || shifts.length > 0;
    useBasicDraft(changed);
    return <section className="space-y-3" data-workspace-editor data-workspace-dirty={changed}><h2 ref={title} tabIndex={-1} className="text-lg font-semibold">{row.name || row.phone}</h2>
        {row.preference && <p>{t("Preferred shift")} · {row.preference}</p>}
        {row.status === "PENDING" ? <form className="space-y-3" data-workspace-dirty={changed} onSubmit={e => {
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
            <AppSelect label={t("Seating decision")} required value={seating} placeholder={t("Select an option")}
                onValueChange={value => setSeating(value as typeof seating)}
                options={[
                    { value: "defer", label: t("Admit without assigning a seat") },
                    ...(access.permissions.seat_allocation ? [{ value: "choose", label: t("Save admission, then choose a seat") }] : []),
                ]} />
            <div className="ui-admission-actions"><AppButton type="submit" variant="primary" disabled={locked || !seating}>{t("Approve admission")}</AppButton>
                <AppButton type="button" variant="secondary" disabled={locked} onClick={() => setDeclining(true)}>{t("Decline application")}</AppButton></div>
            {declining && <ConfirmDialog isOpen title="Decline application" variant="danger"
                description={<><strong className="block break-words">{row.name || row.phone}</strong>{t("Declining removes the submitted contact details.")}</>}
                loading={busy} onClose={() => setDeclining(false)}
                onConfirm={async () => { if (!locked) await run({ action: "decline", id: row.id }); setDeclining(false); }} />}
        </form> : access.permissions.seat_allocation ? <>
            <p>{t("Student and fees saved. Choose a seat for this student.")}</p>
            <SeatPicker branchId={access.branchId} studentId={row.studentId ?? undefined} selectedShiftIds={shifts} selectedMultiShiftId={bundle}
                selectedSeatId={seat} onSelectSeat={setSeat} onToggleShift={s => {
                    setSeat(null); setBundle(s.type === "MULTISHIFT" ? s.shiftId : undefined);
                    setShifts(s.type === "MULTISHIFT" ? s.componentShiftIds ?? [] : [s.shiftId]);
                }}/>
            <div className="ui-admission-actions"><AppButton variant="primary" disabled={locked || !seat || !shifts.length} onClick={() => seat && void run({
                action: "seat", id: row.id, seatId: seat, shiftIds: shifts, multiShiftId: bundle,
            })}>{t("Assign seat")}</AppButton>
            <AppButton disabled={locked} variant="secondary" onClick={() => void run({ action: "deferSeat", id: row.id })}>{t("Finish without assigning a seat")}</AppButton></div>
        </> : <p>{t("A staff member with seat allocation access can finish seating.")}</p>}
    </section>;
}
