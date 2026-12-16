"use client";

import { useEffect, useRef, useState, type FormEvent } from "react";
import { translateOwnedText } from "@/lib/i18n";
import { LANGUAGE_OPTIONS, LANGUAGE_TAGS, normalizeLanguage, type InterfaceLanguage } from "@/lib/i18n/language";
import { changedApplication, changedIntakeForm, intakeFields, readApplicantFields, type IntakeFields } from "@/lib/admissionIntake";
import { IntakeApplicantFields } from "./IntakeApplicantFields";
import { AppPanel } from "@/components/ui/AppPanel";
import { AppButton } from "@/components/ui/AppButton";
import { formControlClass, formErrorBannerClass, formSuccessBannerClass, formWarningBannerClass } from "@/components/ui/formSurface";

export function JoinApplication() {
    const [language, setLanguage] = useState<InterfaceLanguage>("en");
    const [busy, setBusy] = useState(false), [sent, setSent] = useState(false), [error, setError] = useState("");
    const [retryBody, setRetryBody] = useState<string | null>(null);
    const submitting = useRef(false);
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
        if (submitting.current || sent || error === changedApplication || error === changedIntakeForm) return;
        if (!branch) { setError("Scan the branch QR or ask the desk for its current link."); return; }
        // Keep the key and answers together in memory. A lost response may follow a successful write.
        let body = retryBody;
        if (!body) {
            const checked = readApplicantFields(new FormData(event.currentTarget), branch.fields);
            if (!checked.ok) { setError(checked.error); return; }
            body = JSON.stringify({ code: branch.code, requestKey: crypto.randomUUID(), revision: branch.revision, ...checked.values });
        }
        submitting.current = true;
        setError(""); setBusy(true);
        try {
            const response = await fetch("/api/join", { method: "POST", headers: { "Content-Type": "application/json" }, body });
            if (response.status === 409) {
                const result = await response.json();
                setError(result?.error === changedIntakeForm ? changedIntakeForm : changedApplication);
                return;
            }
            if (response.status === 400 || response.status === 429) {
                setError(response.status === 429 ? "The desk is busy. Please try again later." : "Check the form values and try again.");
                return;
            }
            if (response.status !== 202 || (await response.json())?.received !== true) {
                setRetryBody(body);
                return;
            }
            setRetryBody(null);
            setSent(true);
        } catch {
            setRetryBody(body);
        } finally {
            submitting.current = false;
            setBusy(false);
        }
    }
    const blocked = error === changedApplication || error === changedIntakeForm;
    return <main data-app-design-pilot="workspace" lang={LANGUAGE_TAGS[language]} className="ui-join-application min-h-dvh bg-app px-3 py-4 text-textPrimary sm:py-12">
      <div className="mx-auto max-w-lg">
        <AppPanel density="compact" contentClassName="grid min-w-0 gap-4 sm:gap-5 sm:p-2">
        <div className="flex flex-wrap items-center justify-between gap-2">
        <strong className="text-lg text-primary">Lab Lords</strong>
        <label className="text-sm"><span className="sr-only">{t("Language")}</span>
            <select className={formControlClass + " min-h-11 px-3 py-2"} value={language} onChange={e => setLanguage(normalizeLanguage(e.target.value))}>
                {LANGUAGE_OPTIONS.map(item => <option key={item.value} lang={LANGUAGE_TAGS[item.value]} value={item.value}>{item.label}</option>)}
            </select>
        </label></div>
        <header className="grid gap-1">
            <h1 className="text-2xl font-semibold tracking-tight">{t("Apply to join this library")}</h1>
            {branch && <h2 className="text-base font-semibold text-primary">{branch.name}</h2>}
        </header>
        {branch === undefined ? <p role="status">{t("Loading…")}</p>
        : branch === null ? <p role="status">{t("Scan the branch QR or ask the desk for its current link.")}</p>
        : sent ? <p role="status" className={formSuccessBannerClass + " p-3"}>{t("If this intake link is active, the desk will review your application. Contact the branch to confirm your seat and fee.")}</p>
        : <form onSubmit={submit} className="space-y-4">
            <p className="text-sm text-textSecondary">{t("The branch uses these details to review your application. Staff confirm the seat and fees separately.")}</p>
            <IntakeApplicantFields fields={branch.fields} t={t} readOnly={busy || !!retryBody || blocked} />
            {error && <p role="alert" className={formErrorBannerClass + " p-3"}>{t(error)}</p>}
            {retryBody && !blocked && <p role="alert" className={formWarningBannerClass + " p-3"}>{t("We couldn't confirm receipt. Retry with the same details. For corrections, contact the desk.")}</p>}
            {error === changedIntakeForm &&
                <AppButton type="button" variant="secondary" onClick={() => window.location.reload()}>{t("Reload form")}</AppButton>}
            {!blocked && <AppButton type="submit" variant="primary" className="w-full" isLoading={busy}>
                {t(retryBody ? "Retry same application" : "Submit application")}
            </AppButton>}
        </form>}
        </AppPanel>
      </div>
    </main>;
}
