"use client";

import { useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { Wrench } from "lucide-react";
import { useTranslation } from "@/components/settings/LocalizedText";
import { AppButton, Dialog } from "@/components/ui";
import { formControlClass } from "@/components/ui/formSurface";
import { changeSeatRepair } from "@/app/branch/[branchId]/seats/repair-action";

export function SeatRepairButton({ branchId, seatId, label, reason, revision, onChanged, iconOnly = false }: {
    branchId: string; seatId: string; label: string; reason?: string | null; revision: number; onChanged?: () => void | Promise<void>; iconOnly?: boolean;
}) {
    const t = useTranslation();
    const router = useRouter();
    const [open, setOpen] = useState(false);
    const [draft, setDraft] = useState("");
    const [pending, setPending] = useState(false);
    const [error, setError] = useState("");
    const submitting = useRef(false);
    const action = reason ? "Reopen seat" : "Mark under repair";
    async function save() {
        if (submitting.current) return;
        submitting.current = true;
        setPending(true);
        setError("");
        try {
            const result = await changeSeatRepair(branchId, { seatId, revision, operation: reason ? "reopen" : "block", reason: reason ? undefined : draft.trim() });
            if (result.ok) { setOpen(false); setDraft(""); }
            else setError(result.message);
            if (onChanged) await onChanged();
            else router.refresh();
        } catch {
            setError("This change could not be saved. Refresh and check your access and the current record.");
        } finally {
            submitting.current = false;
            setPending(false);
        }
    }
    return <div className="grid gap-2">
        <AppButton type="button" icon={Wrench} density="compact" variant="secondary" className={iconOnly ? "!size-11" : "!min-h-11"} isLoading={pending && !open}
            title={t.owned(action) + " · " + label} aria-label={iconOnly ? t.owned(action) + " · " + label : undefined}
            onClick={() => { setError(""); if (reason) void save(); else setOpen(true); }}>{iconOnly ? null : t.owned(action)}</AppButton>
        {error && !open && <p role="alert">{t.owned(error)}</p>}
        <Dialog open={open} title={t.owned("Mark under repair")} description={t("Seat {label}", { label })}
            closeDisabled={pending} onClose={() => { if (!pending) { setOpen(false); setError(""); } }} className="max-w-md">
            <form className="grid gap-4" onSubmit={event => { event.preventDefault(); void save(); }}>
                <label className="grid gap-1.5 text-sm">{t.owned("Repair reason")}
                    <input required maxLength={160} className={formControlClass} value={draft} onChange={e => setDraft(e.target.value)} /></label>
                <p className="text-sm text-[color:var(--text-secondary)]">{t.owned("This seat will be unavailable in every shift until reopened.")}</p>
                {error && <p role="alert">{t.owned(error)}</p>}
                <AppButton variant="primary" type="submit" isLoading={pending} disabled={!draft.trim()}>{t.owned("Mark under repair")}</AppButton>
            </form>
        </Dialog>
    </div>;
}
