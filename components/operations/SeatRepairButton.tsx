"use client";

import { useId, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { Wrench } from "lucide-react";
import { BasicRefreshNotice, useBasicDraft } from "@/components/basic/BasicDrafts";
import { useTranslation } from "@/components/settings/LocalizedText";
import { AppButton, Dialog } from "@/components/ui";
import { formControlClass, formErrorBannerClass, formLabelClass } from "@/components/ui/formSurface";
import { changeSeatRepair } from "@/app/branch/[branchId]/seats/repair-action";

export function SeatRepairButton({ branchId, seatId, label, reason, revision, onChanged, iconOnly = false, disabled = false }: {
    disabled?: boolean;
    branchId: string; seatId: string; label: string; reason?: string | null; revision: number; onChanged?: () => void | Promise<void>; iconOnly?: boolean;
}) {
    const t = useTranslation();
    const formId = useId();
    const router = useRouter();
    const [open, setOpen] = useState(false);
    const [draft, setDraft] = useState("");
    const [pending, setPending] = useState(false);
    const [error, setError] = useState("");
    const submitting = useRef(false);
    useBasicDraft(open && !!draft, pending);
    const action = reason ? "Reopen seat" : "Mark under repair";
    async function save() {
        if (disabled || submitting.current) return;
        submitting.current = true;
        setPending(true);
        setError("");
        try {
            const result = await changeSeatRepair(branchId, { seatId, revision, operation: reason ? "reopen" : "block", reason: reason ? undefined : draft.trim() });
            if (result.ok) { setOpen(false); setDraft(""); }
            else {
                setError(result.message);
                // Refreshing the map unmounts this editor. Keep the rejected
                // reason and error visible until staff close it or retry.
                if (open) return;
            }
            if (onChanged) await onChanged();
            else router.refresh();
        } catch {
            setError("This change could not be saved. Refresh and check your access and the current record.");
        } finally {
            submitting.current = false;
            setPending(false);
        }
    }
    function close() {
        if (submitting.current) return;
        setOpen(false); setDraft(""); setError("");
        if (error) {
            if (onChanged) void Promise.resolve().then(onChanged).catch(() => router.refresh());
            else router.refresh();
        }
    }
    return <div className="ui-repair-control grid min-w-0 gap-2">
        <AppButton type="button" icon={Wrench} density="compact" variant="secondary" className={iconOnly ? "!size-11" : "!min-h-11"} isLoading={pending && !open} disabled={disabled}
            title={t.owned(action) + " · " + label} aria-label={iconOnly ? t.owned(action) + " · " + label : undefined}
            onClick={() => { setError(""); if (reason) void save(); else setOpen(true); }}>{iconOnly ? null : t.owned(action)}</AppButton>
        {error && !open && <p role="alert" className={formErrorBannerClass + " p-2 text-sm"}>{t.owned(error)}</p>}
        <Dialog open={open} title={t.owned("Mark under repair")} description={t("Seat {label}", { label })}
            closeDisabled={pending} onClose={close} className="max-w-md ui-mobile-form ui-seat-repair"
            footer={<>
                <AppButton onClick={close} disabled={pending}>{t("Cancel")}</AppButton>
                <AppButton variant="primary" form={formId} type="submit" isLoading={pending} disabled={disabled || !draft.trim()}>{t.owned("Mark under repair")}</AppButton>
            </>}>
            <form id={formId} data-desk-mutation data-workspace-dirty={!!draft} className="grid gap-4" onSubmit={event => { event.preventDefault(); void save(); }}>
                <BasicRefreshNotice />
                <label className="grid min-w-0 gap-1.5"><span className={formLabelClass}>{t.owned("Repair reason")}</span>
                    <textarea required rows={3} maxLength={160} disabled={pending} data-desk-initial="" className={formControlClass + " min-h-24 resize-y px-3 py-2"} value={draft} onChange={e => setDraft(e.target.value)} /></label>
                <p className="text-sm text-[color:var(--text-secondary)]">{t.owned("This seat will be unavailable in every shift until reopened.")}</p>
                {error && <p role="alert" className={formErrorBannerClass + " p-3 text-sm"}>{t.owned(error)}</p>}
            </form>
        </Dialog>
    </div>;
}
