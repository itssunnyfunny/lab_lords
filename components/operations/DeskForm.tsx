"use client";

import { useId, useLayoutEffect, useRef, useState, type FormEvent, type ReactNode } from "react";
import { AppButton } from "@/components/ui/AppButton";
import { AppSelect, type AppSelectOption } from "@/components/ui/AppSelect";
import { DateField } from "@/components/ui/DateField";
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

// The native control owns submission, validation and the original option for
// draft checks. Read its translated labels, including server-rendered children.
export function DeskSelect({ label, name, value, defaultValue, required, children, onValueChange }: {
    label: string; name?: string; value?: string; defaultValue?: string; required?: boolean;
    children: ReactNode; onValueChange?: (value: string) => void;
}) {
    const t = useTranslation();
    const id = useId();
    const native = useRef<HTMLSelectElement>(null);
    const [initial] = useState(defaultValue ?? value);
    const [selection, setSelection] = useState(initial ?? "");
    const [options, setOptions] = useState<AppSelectOption[]>([]);
    const [invalid, setInvalid] = useState(false);
    useLayoutEffect(() => {
        const field = native.current!;
        if (value !== undefined) field.value = value;
        setOptions(Array.from(field.options, item => ({
            value: item.value, label: item.label, disabled: item.disabled,
        })));
        setSelection(field.value);
    }, [children, value, t]);
    return <div className="min-w-0">
        <select ref={native} hidden name={name} required={required} defaultValue={initial}
            onInvalid={event => {
                event.preventDefault();
                setInvalid(true);
                if (native.current?.form?.querySelector("input:invalid,select:invalid,textarea:invalid") === native.current) {
                    document.getElementById(id)?.focus();
                }
            }}>{children}</select>
        <AppSelect id={id} label={<>{t.owned(label)}{required && <span aria-hidden="true"> *</span>}</>}
            labelClassName={formLabelClass} value={selection} options={options} required={required}
            error={invalid ? t("Select an option") : undefined}
            onValueChange={next => {
                native.current!.value = next;
                setInvalid(false);
                setSelection(next);
                onValueChange?.(next);
            }} />
    </div>;
}

export function DeskField({ label, name, type = "text", required = false, defaultValue, maxLength = 100, placeholder,
    min, max, children, today, hideLabel = false }: { label: string; name: string; type?: string; required?: boolean; defaultValue?: string;
    placeholder?: string; maxLength?: number; min?: string; max?: string; children?: ReactNode; today?: string; hideLabel?: boolean }) {
    const t = useTranslation();
    const id = useId();
    const [date, setDate] = useState(defaultValue ?? "");
    const [initial] = useState(date);
    if (children) return <DeskSelect {...{ label, name, required, defaultValue }}>{children}</DeskSelect>;
    if (type === "date" || type === "month") return <div className="grid min-w-0 gap-1.5">
        {!hideLabel && <label htmlFor={id} className={formLabelClass}>{t.owned(label)}{required && <span aria-hidden="true"> *</span>}</label>}
        <DateField {...{ id, name, type, required, min, max, today }} aria-label={t.owned(label)}
            data-desk-initial={initial} value={date} onValueChange={setDate} />
    </div>;
    const field = formControlClass + " min-h-11 w-full min-w-0 px-3 py-2";
    return <label className="grid min-w-0 gap-1.5 text-sm"><span className={formLabelClass}>{t.owned(label)}{required && <span aria-hidden="true"> *</span>}</span>
        <input className={field} name={name} type={type} required={required} defaultValue={defaultValue}
            placeholder={placeholder && t.owned(placeholder)} min={min} max={max} maxLength={maxLength} /></label>;
}
