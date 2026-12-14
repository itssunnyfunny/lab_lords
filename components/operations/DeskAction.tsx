"use client";

import { useId, useRef, useState, type FormEvent, type ReactNode } from "react";
import { useRouter } from "next/navigation";
import { useTranslation } from "@/components/settings/LocalizedText";
import { AppButton, Dialog, useToast, type AppButtonProps } from "@/components/ui";
import { ConfirmDialog } from "@/components/ui/ConfirmDialog";
import { formErrorBannerClass } from "@/components/ui/formSurface";
import { hasUnsavedDeskForm } from "@/lib/deskFormDraft";
import type { DeskResult } from "@/lib/deskActions";

type Props = {
    label: string;
    submit: string;
    children: ReactNode;
    action: (data: FormData) => Promise<DeskResult>;
    description?: ReactNode;
    variant?: AppButtonProps["variant"];
    success?: string;
    destination?: string;
    danger?: boolean;
    followPaidMonth?: boolean;
};

export function DeskAction({ label, submit, action, children, description, variant = "secondary", success,
    destination, danger, followPaidMonth }: Props) {
    const [open, setOpen] = useState(false);
    const [discard, setDiscard] = useState(false);
    const [pending, setPending] = useState(false);
    const [error, setError] = useState("");
    const busy = useRef(false);
    const content = useRef<HTMLDivElement>(null);
    const formId = useId();
    const t = useTranslation();
    const router = useRouter();
    const toast = useToast();

    function close() {
        if (busy.current) return;
        if (hasUnsavedDeskForm(content.current)) setDiscard(true);
        else setOpen(false);
    }

    async function save(event: FormEvent<HTMLFormElement>) {
        event.preventDefault();
        if (busy.current) return;
        const data = new FormData(event.currentTarget);
        busy.current = true;
        setPending(true);
        setError("");
        try {
            const result = await action(data);
            if (!result.ok) { setError(result.message); return; }
            setOpen(false);
            toast.show({ title: t.owned(success ?? result.message), tone: "success" });
            if (followPaidMonth) router.replace("?month=" + String(data.get("paidOn")).slice(0, 7));
            else if (destination) router.replace(destination);
        } catch {
            setError("This change could not be saved. Refresh and check your access and the current record.");
        } finally {
            busy.current = false;
            setPending(false);
        }
    }

    return <>
        <AppButton density="compact" variant={variant} onClick={() => { setOpen(true); setError(""); }}>
            {t.owned(label)}
        </AppButton>
        <Dialog open={open} title={t.owned(label)} description={description} onClose={close} closeDisabled={pending}
            className={danger ? "ui-desk-dialog max-w-lg" : "ui-desk-dialog ui-mobile-form max-w-lg"} footer={<>
                <AppButton disabled={pending} onClick={close}>{t("Cancel")}</AppButton>
                <AppButton form={formId} type="submit" variant={danger ? "danger" : "primary"} isLoading={pending}>
                    {t.owned(submit)}
                </AppButton>
            </>}>
            <div ref={content}>
                <form id={formId} data-desk-mutation onSubmit={save}>
                    <fieldset disabled={pending} className="grid min-w-0 gap-4">
                        {error && <p role="alert" className={formErrorBannerClass + " p-3 text-sm"}>{t.owned(error)}</p>}
                        {children}
                    </fieldset>
                </form>
            </div>
        </Dialog>
        <ConfirmDialog isOpen={discard} title={t.owned("Discard changes?")} description={t.owned("Unsaved changes will be lost.")}
            confirmText={t.owned("Discard changes")} variant="warning" onClose={() => setDiscard(false)}
            onConfirm={() => { setDiscard(false); setOpen(false); }} />
    </>;
}
