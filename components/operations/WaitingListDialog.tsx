"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useId, useRef, useState } from "react";
import { Armchair } from "lucide-react";
import { SeatPicker } from "@/components/allocations/SeatPicker";
import { DeskField } from "./DeskForm";
import { useTranslation } from "@/components/settings/LocalizedText";
import { AppButton, Dialog, useToast } from "@/components/ui";
import { appActionClassName } from "@/components/ui/AppButton";
import { formErrorBannerClass } from "@/components/ui/formSurface";
import type { DeskResult } from "@/lib/deskActions";

type Eligibility = { state: "ready"; studentId: string } | { state: "offer"; today: string } | { state: "admission" | "unavailable" | "changed" };

export function WaitingListSeatDialog({ branchId, entryId, version, shiftId, name, phone, shiftName, currentOffer, today, saveOffer, prepare, confirm }: {
    branchId: string; entryId: string; version: number; shiftId: string; name: string; phone: string; shiftName: string; currentOffer: boolean; today: string;
    saveOffer: (data: FormData) => Promise<DeskResult>; prepare: (version: number) => Promise<Eligibility>;
    confirm: (version: number, seatId: string) => Promise<DeskResult>;
}) {
    const t = useTranslation();
    const toast = useToast();
    const router = useRouter();
    const formId = useId();
    const [open, setOpen] = useState(false);
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState("");
    const [eligibility, setEligibility] = useState<Eligibility | null>(null);
    const [seatId, setSeatId] = useState<string | null>(null);
    const [reviewVersion, setReviewVersion] = useState(version);
    const [mapVersion, setMapVersion] = useState(0);
    const attempt = useRef(0);
    const submitting = useRef(false);
    async function checkAdmission(expectedVersion: number) {
        const request = ++attempt.current;
        setError(""); setSeatId(null); setEligibility(null);
        try {
            const result = await prepare(expectedVersion);
            if (request === attempt.current) setEligibility(result);
        } catch {
            if (request === attempt.current) setEligibility({ state: "changed" });
        }
    }
    function show() {
        setReviewVersion(version); setSeatId(null); setError(""); setOpen(true);
        if (currentOffer) void checkAdmission(version);
        else setEligibility({ state: "offer", today });
    }
    function close() {
        if (!submitting.current) { ++attempt.current; setOpen(false); }
    }
    async function submit(form: FormData) {
        const offerStep = eligibility?.state === "offer";
        if (submitting.current || (!offerStep && (!seatId || eligibility?.state !== "ready"))) return;
        submitting.current = true; setBusy(true); setError("");
        try {
            if (offerStep) {
                form.set("id", entryId); form.set("version", String(reviewVersion));
                const result = await saveOffer(form);
                if (!result.ok) {
                    if (result.message === "The waiting list changed. Refresh before continuing.") setEligibility({ state: "changed" });
                    else setError(result.message);
                    return;
                }
                // A successful version-checked offer advances this entry by one revision.
                const offeredVersion = reviewVersion + 1;
                setReviewVersion(offeredVersion);
                await checkAdmission(offeredVersion);
                return;
            }
            if (!seatId) return;
            const result = await confirm(reviewVersion, seatId);
            if (result.ok) {
                setOpen(false);
                toast.show({ title: t.owned("Seat assigned"), tone: "success" });
            } else if (result.message === "Renew this offer before assigning a seat.") {
                await checkAdmission(reviewVersion);
            } else if (result.message === "The waiting list changed. Refresh before continuing.") {
                setEligibility({ state: "changed" });
            } else {
                setError(result.message); setSeatId(null); setMapVersion(n => n + 1);
            }
        } catch {
            setError("This change could not be saved. Refresh and check your access and the current record.");
        } finally { submitting.current = false; setBusy(false); }
    }
    return <>
        <AppButton density="compact" variant="primary" icon={Armchair} onClick={show}>{t.owned("Confirm a seat")}</AppButton>
        <Dialog open={open} title={t.owned("Confirm a seat")} description={name + " · " + shiftName} closeDisabled={busy} onClose={close} className="max-w-2xl ui-mobile-form ui-seat-flow ui-waiting-seat"
            footer={<><AppButton onClick={close} disabled={busy}>{t("Cancel")}</AppButton>
                {eligibility?.state === "offer" && <AppButton form={formId} type="submit" variant="primary" isLoading={busy}>{t.owned("Save offer and continue")}</AppButton>}
                {eligibility?.state === "ready" && <AppButton form={formId} type="submit" variant="primary" isLoading={busy} disabled={!seatId}>{t.owned("Assign seat")}</AppButton>}</>}>
            {open && <form id={formId} data-desk-mutation className="grid gap-4" onSubmit={e => { e.preventDefault(); void submit(new FormData(e.currentTarget)); }}>
                {error && <p role="alert" className={formErrorBannerClass + " p-3"}>{t.owned(error)}</p>}
                {!eligibility ? <p role="status">{t("Loading…")}</p>
                    : eligibility.state === "offer" ? <fieldset disabled={busy} className="grid min-w-0 gap-4">
                        <p>{t.owned("Record the offer and reply date before choosing a seat.")}</p>
                        <DeskField label="Reply by" name="until" type="date" today={eligibility.today} min={eligibility.today} defaultValue={eligibility.today} required />
                        <DeskField label="Contact outcome or reason for skipping ahead" name="note" maxLength={240} />
                    </fieldset>
                    : eligibility.state === "admission" ? <div className="grid justify-items-start gap-3">
                        <p>{t.owned("Admit the applicant first and verify the registered name and phone.")}</p>
                        <p className="ui-waiting-selected"><strong>{name}</strong> <span>{phone}</span></p>
                        <Link className={appActionClassName()} target="_blank" rel="noopener noreferrer" href={`/branch/${branchId}/students`}>{t.owned("Find or register student (new tab)")}</Link>
                        <AppButton onClick={() => void checkAdmission(reviewVersion)}>{t.owned("Check admission again")}</AppButton>
                    </div>
                    : eligibility.state === "changed" ? <div className="grid gap-3"><p className={formErrorBannerClass + " p-3"} role="alert">{t.owned("The waiting list changed. Refresh before continuing.")}</p>
                        <AppButton onClick={() => { close(); router.refresh(); }}>{t("Refresh")}</AppButton></div>
                    : eligibility.state === "unavailable" ? <p className={formErrorBannerClass + " p-3"} role="alert">{t.owned("Check the active shift and this student's existing allocations before confirming.")}</p>
                    : eligibility.state === "ready" && <fieldset className="min-w-0" disabled={busy} data-desk-dirty={seatId ? "" : undefined}><SeatPicker key={`${entryId}-${reviewVersion}-${mapVersion}`} branchId={branchId} studentId={eligibility.studentId}
                        selectedShiftIds={[shiftId]} selectedSeatId={seatId} onSelectSeat={setSeatId} onToggleShift={() => {}} seatOnly /></fieldset>}
            </form>}
        </Dialog>
    </>;
}
