"use client";

import { useRef, useState, type FormEvent, type ReactNode } from "react";
import { AppButton } from "@/components/ui/AppButton";
import { formControlClass, formLabelClass } from "@/components/ui/formSurface";
import { useTranslation } from "@/components/settings/LocalizedText";
import type { DeskResult } from "@/lib/deskActions";

export function DeskForm({ action, label, children }: {
    action: (form: FormData) => Promise<DeskResult>; label: string; children?: ReactNode;
}) {
    const t = useTranslation();
    const [result, setResult] = useState<DeskResult | null>(null), [pending, setPending] = useState(false);
    const submitting = useRef(false);
    async function submit(event: FormEvent<HTMLFormElement>) {
        event.preventDefault();
        if (submitting.current) return;
        const form = event.currentTarget;
        submitting.current = true; setPending(true); setResult(null);
        try {
            const saved = await action(new FormData(form));
            setResult(saved);
            if (saved.ok) form.reset();
        } catch {
            setResult({ ok: false, message: "This change could not be saved. Refresh and check your access and the current record." });
        } finally {
            submitting.current = false; setPending(false);
        }
    }
    return <form data-desk-mutation onSubmit={submit} className="grid gap-3 rounded-lg border p-4">
        {children}<div><AppButton type="submit" size="sm" variant="primary" disabled={pending}>{t.owned(pending ? "Saving..." : label)}</AppButton></div>
        {result && <p role={result.ok ? "status" : "alert"}>{t.owned(result.message)}</p>}
    </form>;
}

export function DeskField({ label, name, type = "text", required = false, defaultValue, maxLength = 100, placeholder,
    min, max, children }: { label: string; name: string; type?: string; required?: boolean; defaultValue?: string;
    placeholder?: string; maxLength?: number; min?: string; max?: string; children?: ReactNode }) {
    const t = useTranslation();
    const field = formControlClass + " min-h-11 w-full min-w-0 px-3 py-2";
    return <label className="grid min-w-0 gap-1.5 text-sm"><span className={formLabelClass}>{t.owned(label)}{required && <span aria-hidden="true"> *</span>}</span>{children ?
        <select className={field} name={name} required={required} defaultValue={defaultValue}>{children}</select> :
        <input className={field} name={name} type={type} required={required} defaultValue={defaultValue}
            placeholder={placeholder && t.owned(placeholder)} min={min} max={max} maxLength={maxLength} />}</label>;
}
