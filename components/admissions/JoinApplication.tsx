"use client";

import { useEffect, useState, type FormEvent } from "react";
import { translateOwnedText } from "@/lib/i18n";
import { LANGUAGE_OPTIONS, normalizeLanguage, type InterfaceLanguage } from "@/lib/i18n/language";
import { intakeFields, readApplicantFields, type IntakeFields } from "@/lib/admissionIntake";
import { IntakeApplicantFields } from "./IntakeApplicantFields";
import { AppPanel } from "@/components/ui/AppPanel";
import { AppButton } from "@/components/ui/AppButton";

export function JoinApplication() {
    const [language, setLanguage] = useState<InterfaceLanguage>("en");
    const [busy, setBusy] = useState(false), [sent, setSent] = useState(false), [error, setError] = useState("");
    const [key, setKey] = useState("");
    const [branch, setBranch] = useState<{ name: string; code: string; fields: IntakeFields; revision: number } | null | undefined>(undefined);
    useEffect(() => {
        const controller = new AbortController();
        const code = window.location.hash.slice(1);
        if (!/^[A-Za-z0-9_-]{43}$/.test(code)) {
            queueMicrotask(() => { if (!controller.signal.aborted) setBranch(null); });
        } else {
            fetch("/api/join/branch", { method: "POST", signal: controller.signal,
                headers: { "Content-Type": "application/json" }, body: JSON.stringify({ code }) })
                .then(async res => res.ok ? await res.json() : null)
                .then(data => {
                    if (controller.signal.aborted) return;
                    const fields = intakeFields.safeParse(data?.fields);
                    setBranch(fields.success && typeof data?.branchName === "string"
                        ? { name: data.branchName, code, fields: fields.data, revision: data.revision } : null);
                })
                .catch(() => { if (!controller.signal.aborted) setBranch(null); });
        }
        return () => controller.abort();
    }, []);
    const t = (s: string) => translateOwnedText(language, s);
    async function submit(event: FormEvent<HTMLFormElement>) {
        event.preventDefault();
        if (busy) return;
        const form = new FormData(event.currentTarget);
        if (!branch) { setError("Scan the branch QR or ask the desk for its current link."); return; }
        const checked = readApplicantFields(form, branch.fields);
        if (!checked.ok) { setError(checked.error); return; }
        const requestKey = key || crypto.randomUUID();
        setKey(requestKey); setError(""); setBusy(true);
        try {
            const response = await fetch("/api/join", { method: "POST", headers: { "Content-Type": "application/json" },
                body: JSON.stringify({ code: branch.code, requestKey, revision: branch.revision, ...checked.values }) });
            if (!response.ok) {
                setError(response.status === 409 ? "The branch updated its form. Reload it before submitting."
                    : response.status === 429 ? "The desk is busy. Please try again later." : "Could not submit. Please try again.");
                return;
            }
            setSent(true);
        } catch { setError("Could not submit. Please try again."); }
        finally { setBusy(false); }
    }
    return <main data-app-design-pilot="workspace" className="min-h-dvh bg-app px-4 py-6 text-textPrimary sm:py-12">
      <div className="mx-auto max-w-lg">
        <AppPanel density="compact" contentClassName="grid gap-5 p-2">
        <div className="flex flex-wrap items-center justify-between gap-3">
        <strong className="text-lg text-primary">Lab Lords</strong>
        <label className="block text-sm">{t("Language")} <select className="ml-2 min-h-10 rounded-lg border border-borderSubtle bg-surface p-2" value={language} onChange={e => setLanguage(normalizeLanguage(e.target.value))}>
            {LANGUAGE_OPTIONS.map(item => <option key={item.value} value={item.value}>{item.label}</option>)}</select></label></div>
        <h1 className="text-2xl font-semibold tracking-tight">{t("Apply to join this library")}</h1>
        {branch && <h2 className="text-base font-semibold text-primary">{branch.name}</h2>}
        {branch === undefined ? <p role="status">{t("Loading…")}</p>
        : branch === null ? <p role="status">{t("Scan the branch QR or ask the desk for its current link.")}</p>
        : sent ? <p role="status">{t("If this intake link is active, the desk will review your application. Contact the branch to confirm your seat and fee.")}</p>
        : <form onSubmit={submit} className="space-y-4">
            <p className="text-sm text-textSecondary">{t("The branch uses these details to review your application. Staff confirm the seat and fees separately.")}</p>
            <IntakeApplicantFields fields={branch.fields} t={t} />
            {error && <p role="alert">{t(error)}</p>}
            {error === "The branch updated its form. Reload it before submitting." &&
                <AppButton type="button" variant="secondary" onClick={() => window.location.reload()}>{t("Reload form")}</AppButton>}
            <AppButton type="submit" variant="primary" className="w-full" isLoading={busy}>{t("Submit application")}</AppButton>
        </form>}
        </AppPanel>
      </div>
    </main>;
}
