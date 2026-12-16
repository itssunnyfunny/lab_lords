"use client";

import { useCallback, useEffect, useId, useRef, useState } from "react";
import { useParams } from "next/navigation";
import { AlertCircle, Download, Printer, RefreshCw } from "lucide-react";
import { reportResponseSchema, type BranchAIResponse } from "@/ai/contracts/branchReport";
import { BranchReportContent } from "@/components/ai/BranchReportContent";
import { downloadReport, reportDocumentStyles } from "@/components/ai/reportDocument";
import { BranchAccessGuard } from "@/components/auth/BranchAccessGuard";
import { useLanguagePreference } from "@/components/settings/useLanguagePreference";
import { useTranslation } from "@/components/settings/LocalizedText";
import { useUserPreferences } from "@/components/settings/UserPreferencesApplier";
import { AppButton, AppPanel, AppSelect, Dialog, ErrorState, PageLoadingSkeleton, PageShell } from "@/components/ui";
import { getBranchCapabilityDecision } from "@/lib/branchCapabilities";
import { BRANCH_PAGE_ACCESS } from "@/lib/branchPageAccess";
import { financialDateTime } from "@/lib/feeReceiptDates";
import { LANGUAGE_OPTIONS, LANGUAGE_TAGS, type InterfaceLanguage } from "@/lib/i18n/language";

export default function AIReportsPage() {
    const t = useTranslation();
    const { branchId } = useParams<{ branchId: string }>();
    const { ownerKey } = useUserPreferences();
    return (
        <BranchAccessGuard branchId={branchId} permission={BRANCH_PAGE_ACCESS.aiReports} feature="AI_REPORTS">
            {access => {
                const decision = getBranchCapabilityDecision(access, "aiGenerate");
                return decision.allowed ? (
                    <ReportPage key={ownerKey + "/" + branchId} branchId={branchId} canAllocate={access.permissions.seat_allocation} />
                ) : (
                    <ErrorState title={t("Report generation unavailable")} description={decision.reason} restricted
                        action={decision.recoveryHref ? (
                            <a href={decision.recoveryHref} className="inline-flex min-h-11 items-center font-semibold underline">
                                {t("Review billing")}
                            </a>
                        ) : undefined}
                    />
                );
            }}
        </BranchAccessGuard>
    );
}

type Failure = "busy" | "limited" | "unavailable" | "denied" | "disabled";

function DocumentDialog({ onClose, onDownload }: { onClose: () => void; onDownload: () => void }) {
    const t = useTranslation();
    const { preferences, save, busy, result } = useLanguagePreference();
    const pickerId = useId();
    const [draft, setDraft] = useState<InterfaceLanguage | null>(null);
    const choice = draft ?? preferences.documentLanguage;
    const unsaved = choice !== preferences.documentLanguage;
    const failed = unsaved && !busy && result && result !== "Saved";
    async function choose(value: InterfaceLanguage) {
        if (value === preferences.documentLanguage) {
            setDraft(null);
            return;
        }
        setDraft(value);
        if (await save("documentLanguage", value)) setDraft(null);
    }
    useEffect(() => {
        if (busy || !result) return;
        const picker = document.getElementById(pickerId);
        if (document.activeElement === document.body || document.activeElement === picker?.closest('[role="dialog"]')) {
            picker?.focus();
        }
    }, [busy, result, pickerId]);
    return <Dialog open onClose={onClose} density="compact" closeDisabled={busy}
        title={t("Download or print")} className="max-w-md"
        description={t("This language is saved for reports and receipts. AI comments stay in English.")}>
        <div className="space-y-4">
            <AppSelect id={pickerId} label={t("Document language")} className="text-base sm:text-sm"
                value={choice} options={LANGUAGE_OPTIONS} disabled={busy}
                onValueChange={value => choose(value as InterfaceLanguage)} />
            {failed ? <div className="flex flex-wrap items-center justify-between gap-2 text-sm">
                <p role="alert">{t(result)}</p>
                <AppButton density="compact" className="min-h-11" onClick={() => choose(choice)}>{t("Try again")}</AppButton>
            </div> : (busy || result === "Saved") && <p className="text-sm" role="status">{busy ? t("Saving…") : t("Saved")}</p>}
            <div className="flex flex-wrap-reverse gap-2">
                <AppButton density="compact" className="min-h-11 grow" icon={Printer}
                    disabled={busy || unsaved} onClick={() => window.print()}>{t("Print report")}</AppButton>
                <AppButton density="compact" className="min-h-11 grow" variant="primary" icon={Download}
                    disabled={busy || unsaved} onClick={onDownload}>{t("Download HTML")}</AppButton>
            </div>
        </div>
    </Dialog>;
}

function ReportPage({ branchId, canAllocate }: { branchId: string; canAllocate: boolean }) {
    const t = useTranslation();
    const { interfaceLanguage, documentLanguage } = useUserPreferences();
    const [data, setData] = useState<BranchAIResponse | null>(null);
    const [exportOpen, setExportOpen] = useState(false);
    const [loading, setLoading] = useState(true);
    const [failure, setFailure] = useState<Failure | null>(null);
    const [retryAt, setRetryAt] = useState<number | null>(null);
    const heading = useRef<HTMLHeadingElement>(null);
    const active = useRef<AbortController | null>(null);
    const paper = useRef<HTMLElement>(null);

    const refresh = useCallback(async () => {
        if (active.current && !active.current.signal.aborted) return;
        const request = new AbortController();
        active.current = request;
        setLoading(true);
        setFailure(null);
        try {
            const response = await fetch("/api/ai/branch/" + encodeURIComponent(branchId), {
                signal: request.signal, cache: "no-store",
            });
            if (request.signal.aborted) return;
            if (!response.ok) {
                if ([401, 403, 404].includes(response.status)) {
                    const reason = response.status === 403 ? await response.json().catch(() => null) : null;
                    if (request.signal.aborted) return;
                    setData(null);
                    setFailure(reason?.code === "AI_DISABLED" ? "disabled" : "denied");
                } else {
                    const seconds = Number(response.headers.get("Retry-After"));
                    if (seconds > 0) setRetryAt(Date.now() + seconds * 1000);
                    setFailure(response.status === 409 ? "busy" : response.status === 429 ? "limited" : "unavailable");
                }
                return;
            }
            const result = reportResponseSchema.parse(await response.json());
            if (request.signal.aborted) return;
            if (result.meta.branchId !== branchId) {
                setData(null);
                setFailure("unavailable");
                return;
            }
            setData(result);
            const next = Date.parse(result.nextAllowedCallAt);
            setRetryAt(next > Date.now() ? next : null);
        } catch {
            if (!request.signal.aborted) setFailure("unavailable");
        } finally {
            if (!request.signal.aborted) {
                active.current = null;
                setLoading(false);
            }
        }
    }, [branchId]);

    useEffect(() => {
        void refresh();
        return () => active.current?.abort();
    }, [refresh]);
    useEffect(() => {
        if (!retryAt) return;
        const timeout = window.setTimeout(() => setRetryAt(null), Math.max(0, retryAt - Date.now()));
        return () => window.clearTimeout(timeout);
    }, [retryAt]);

    // A failed initial load or a denied refresh can remove the focused control.
    const hadAction = useRef(false);
    useEffect(() => {
        if (loading) return;
        if (hadAction.current && document.activeElement === document.body) heading.current?.focus();
        hadAction.current = true;
    }, [loading]);

    if (loading && !data) return <PageLoadingSkeleton label={t("Loading AI branch report")} variant="ai" maxWidth="content" />;

    const retry = retryAt ? t("Refresh after {time}", {
        time: financialDateTime(retryAt, interfaceLanguage, data?.meta.timezone),
    }) : null;
    const errors = {
        busy: t("A report is being prepared. Try again shortly."),
        limited: t("Too many report requests. Please wait before trying again."),
        unavailable: t("The AI report could not be loaded right now."),
        denied: t("Report generation unavailable"),
        disabled: t("AI reports are unavailable while AI is off for this branch."),
    };

    return <>
        <div className="ai-report-screen">
            <PageShell maxWidth="content" className="ui-record-page ui-operations">
                <header className="ui-record-header">
                    <div className="min-w-0 [overflow-wrap:anywhere]">
                        <h1 ref={heading} tabIndex={-1}>{t("AI Branch Report")}</h1>
                        {data && <p className="ui-record-description">
                            <span className="block sm:inline">{data.meta.branchName}</span>
                            <span className="hidden sm:inline"> · </span>
                            {t("Data as of {date}", {
                                date: financialDateTime(data.meta.asOf, interfaceLanguage, data.meta.timezone),
                            })}
                        </p>}
                    </div>
                    {data && <div className="ui-record-actions items-center">
                        <AppButton density="compact" className="min-h-11" icon={RefreshCw} onClick={refresh}
                            disabled={!!retryAt} isLoading={loading}>{failure ? t("Try again") : t("Refresh")}</AppButton>
                        <AppButton density="compact" className="min-h-11" icon={Download} aria-haspopup="dialog"
                            disabled={loading} onClick={() => setExportOpen(true)}>{t("Download or print")}</AppButton>
                    </div>}
                </header>
                {failure && <AppPanel density="compact" role="alert" contentClassName="flex items-start gap-3">
                    <AlertCircle aria-hidden="true" className="mt-0.5 size-5 shrink-0 text-[color:var(--ui-tone-danger-text)]" />
                    <div className="space-y-1 text-sm leading-5">
                        <h2 className="font-semibold">{data ? t("Refresh failed") : t("Report unavailable")}</h2>
                        <p>{errors[failure]} {data && t("Showing the last saved report.")}</p>
                        {!data && <AppButton density="compact" className="mt-2 min-h-11" icon={RefreshCw}
                            disabled={!!retryAt} onClick={refresh}>{t("Try again")}</AppButton>}
                    </div>
                </AppPanel>}
                {(retry || data?.hasPendingChanges) && <p role="status" className="text-sm leading-5 text-[color:var(--text-secondary)]">
                    {data?.hasPendingChanges && <strong>{t("There are newer records. Refresh to include them.")} </strong>}
                    {retry}
                </p>}
                {data && <BranchReportContent data={data} canAllocate={canAllocate} />}
            </PageShell>
        </div>
        {data && <>
            {exportOpen && <DocumentDialog onClose={() => setExportOpen(false)}
                onDownload={() => paper.current && downloadReport(paper.current, data.meta, documentLanguage)} />}
            <style>{reportDocumentStyles}</style>
            <article ref={paper} lang={LANGUAGE_TAGS[documentLanguage]} className="ai-report-print-root">
                <BranchReportContent data={data} documentMode />
            </article>
        </>}
    </>;
}
