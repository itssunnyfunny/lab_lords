"use client";
import { DateField } from "@/components/ui/DateField";
import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { AppButton, AppSelect } from "@/components/ui";
import { appActionClassName } from "@/components/ui/AppButton";
import { RecordListPage, RecordListSurface, RecordListState } from "@/components/ui/RecordList";
import { formControlClass, formErrorBannerClass, formLabelClass } from "@/components/ui/formSurface";
import { pageMutedTextClass } from "@/components/ui/pageSurface";
import { useTranslation } from "@/components/settings/LocalizedText";
import { useUserPreferences } from "@/components/settings/UserPreferencesApplier";
import { reportQuerySchema, type BranchReport } from "@/lib/branchReports";
import type { BranchAccess } from "@/types";
import { cn } from "@/lib/utils";
import { financialCalendarDate } from "@/lib/feeReceiptDates";
import { dashboardToday } from "@/lib/dashboardMath";
import { useDashboardResource } from "./shared";

export function ReportsContent({ branchId, access }: { branchId: string; access: BranchAccess }) {
    const t = useTranslation();
    const { documentLanguage, formatNumber } = useUserPreferences();
    const [kind, setKind] = useState(access.permissions.view_payments ? "fees" : "students");
    const today = dashboardToday(new Date(), access.timezone ?? "Asia/Kolkata");
    const [through, setThrough] = useState(today);
    const [from, setFrom] = useState(() => `${through.slice(0, 7)}-01`);
    const [status, setStatus] = useState("ALL");
    const [search, setSearch] = useState("");
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState<string | null>(null);
    const controller = useRef<AbortController | null>(null);
    useEffect(() => () => controller.current?.abort(), []);

    const params = new URLSearchParams({ kind, from, through, status, search });
    let dateError = "";
    if (!from || !through) dateError = t("Choose a start and end date.");
    else if (through < from) dateError = t("The end date must be on or after the start date.");
    else if (!reportQuerySchema.safeParse({ from, through }).success) dateError = t("Choose a date range of 93 days or less.");
    // Language changes refresh document headers while preserving all active filters.
    const resource = useDashboardResource<BranchReport>(dateError ? null : `/api/branches/${branchId}/reports?${params}&format=json`);
    useEffect(() => { void resource.reload(); }, [documentLanguage]); // eslint-disable-line react-hooks/exhaustive-deps
    // Fee report numeric cells are whole-rupee amounts; translated headers are display-only.
    const amountColumns = new Set(kind === "fees" ? resource.data?.columns.flatMap((_, index) => resource.data?.rows.some(row => typeof row[index] === "number") ? [index] : []) : []);
    // Stable report column positions, independent of translated headings.
    const dateColumns = new Set(kind === "fees" ? [2, 3, 4] : kind === "students" ? [2] : [1]);
    const kinds = [
        ...(access.permissions.view_payments ? [{ value: "fees", label: t("Fee ledger") }] : []),
        ...(access.permissions.students ? [{ value: "students", label: t("Student admissions") }, { value: "attendance", label: t("Attendance marks") }] : []),
    ];
    const statuses = kind === "fees" ? ["DUE", "PAID", "WAIVED"] : kind === "students" ? ["ACTIVE", "INACTIVE"] : ["PRESENT", "ABSENT"];

    async function download() {
        if (busy || dateError) return;
        setBusy(true);
        setError(null);
        const request = new AbortController();
        controller.current = request;
        try {
            const response = await fetch(`/api/branches/${branchId}/reports?${params}&format=csv`, { cache: "no-store", signal: request.signal });
            if (!response.ok) {
                const result = await response.json();
                throw new Error(result.error);
            }
            const url = URL.createObjectURL(await response.blob());
            const anchor = document.createElement("a");
            anchor.href = url;
            anchor.download = `lab-lords-${kind}-${from}-${through}.csv`;
            anchor.click();
            window.setTimeout(() => URL.revokeObjectURL(url), 1000);
        } catch (downloadError) {
            if (!request.signal.aborted) setError(downloadError instanceof Error ? downloadError.message : "Something went wrong. Try again.");
        } finally {
            if (!request.signal.aborted) setBusy(false);
        }
    }

    return <RecordListPage className="ui-operations ui-report-preview" title={t("Exports & Reports")}
        description={t.owned("Choose a report, check the preview, then download.")}
        actions={access.permissions.analytics ? <Link className={appActionClassName("secondary")} href={`/branch/${branchId}/analytics`}>{t("Analytics")}</Link> : undefined}
        notices={!dateError && error && <div role="alert" className={cn("flex flex-wrap items-center gap-3 p-3 text-sm", formErrorBannerClass)}>
            <span>{t.error(error)}</span><AppButton variant="secondary" density="compact" onClick={() => void download()}>{t("Retry")}</AppButton>
        </div>}>
        <RecordListSurface label={t("Report preview")} busy={resource.loading}
            toolbar={<div className="w-full space-y-3">
                <div className="ui-report-filters grid grid-cols-2 gap-3 xl:grid-cols-5">
                    <AppSelect label={t("Report")} value={kind} onValueChange={value => { setKind(value); setStatus("ALL"); }} options={kinds} />
                    <AppSelect label={t("Status")} value={status} onValueChange={setStatus}
                        options={[{ value: "ALL", label: t("All") }, ...statuses.map(value => ({ value, label: t.owned(value) }))]} />
                    <div className="col-span-2 grid min-w-0 grid-cols-1 gap-2 min-[390px]:grid-cols-2 sm:gap-3">
                        <DateField label={t("From date")} value={from} today={today} onValueChange={setFrom} required
                            aria-invalid={Boolean(dateError) || undefined} aria-describedby={dateError ? "report-date-error" : undefined} />
                        <DateField label={t("Through date")} value={through} today={today} onValueChange={setThrough} required
                            aria-invalid={Boolean(dateError) || undefined} aria-describedby={dateError ? "report-date-error" : undefined} />
                        {dateError && <p role="alert" id="report-date-error" className="col-span-full text-sm text-[color:var(--ui-tone-danger-text)]">{dateError}</p>}
                    </div>
                    <label className={cn("col-span-full block space-y-1 xl:col-span-1", formLabelClass)}>{t("Student name")}
                        <input type="search" className={`${formControlClass} min-h-11 w-full px-3`} maxLength={100} value={search} onChange={event => setSearch(event.target.value)} />
                    </label>
                </div>
                <p className="text-xs text-[color:var(--text-secondary)]">{!dateError && t("Choose a date range of 93 days or less.")} {t.owned(kind === "fees" ? "Fee dates · amounts in ₹" : kind === "students" ? "Joining dates" : "Recorded attendance dates")}</p>
            </div>}
            footer={!resource.loading && !resource.error && resource.data ? <div className="flex flex-wrap items-center justify-between gap-3">
                <span className="text-sm">{t("{count} matching rows", { count: resource.data.count })} · {t("Preview: first {count} rows", {count:Math.min(50,resource.data.count)})}</span>
                <AppButton variant="primary" density="compact" onClick={() => void download()} isLoading={busy}>{t("Download CSV")}</AppButton>
            </div> : undefined}>
            {dateError ? null : resource.loading ? <RecordListState kind="loading" title="Loading…" />
                : resource.error ? <RecordListState kind="error" title="Something went wrong" description={t.error(resource.error)} onRetry={() => void resource.reload()} />
                : !resource.data?.count ? <RecordListState kind="empty" title="No records match these filters." />
                : <div role="region" aria-label={t("Report preview")} tabIndex={0}
                    className="ui-table--compact w-full overflow-x-auto border border-[color:var(--ui-table-border)] bg-[color:var(--ui-table-bg)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[color:var(--ui-focus-ring)]">
                    <table className="w-full min-w-[44rem] text-left text-sm">
                        <caption className="sr-only">{t("Report preview")}</caption>
                        <thead className="bg-[color:var(--ui-table-head-bg)] text-[color:var(--ui-table-muted)]">
                            <tr>{resource.data.columns.map((column, index) => <th key={`${column}-${index}`} scope="col" className={cn(amountColumns.has(index) && "text-right tabular-nums", dateColumns.has(index) && "ui-financial-date")}>{column}{amountColumns.has(index) ? " (₹)" : ""}</th>)}</tr>
                        </thead>
                        <tbody className="divide-y divide-[color:var(--ui-table-divider)]">
                            {resource.data.rows.slice(0, 50).map((row, index) => <tr key={index}>
                                {row.map((cell, column) => column === 0
                                    ? <th key={column} scope="row" className="text-[color:var(--ui-table-text)]">{cell}</th>
                                    : <td key={column} className={cn("text-[color:var(--ui-table-text)]", amountColumns.has(column) && "text-right whitespace-nowrap tabular-nums", dateColumns.has(column) && "ui-financial-date")}>{amountColumns.has(column) && typeof cell === "number" ? formatNumber(cell, { style:"currency",currency:"INR",maximumFractionDigits:2 }) : dateColumns.has(column) && typeof cell === "string" && cell ? financialCalendarDate(cell, documentLanguage) : cell}</td>)}</tr>)}
                        </tbody>
                    </table>
                </div>}
        </RecordListSurface>
        <details className="ui-context-help"><summary>{t.owned("About this report")}</summary>
                <p className={cn("text-sm", pageMutedTextClass)}>{t.owned(kind === "fees"
                    ? "Dates filter fee dates. Amounts are in whole rupees; balances include recorded collections and waivers."
                    : kind === "students"
                        ? "Dates filter joining dates. Only names, status and joining dates are exported."
                        : "Dates filter recorded attendance marks. Visits and unmarked students are not included.")}</p>
                <p className={cn("text-xs", pageMutedTextClass)}>{t("The preview shows the first 50 rows. The download includes every matching row within the limit.")}</p>
                <p className={cn("text-xs", pageMutedTextClass)}>{t("Choose up to 93 days. Larger than 10,000 rows requires narrower filters. No phone numbers or private notes are exported.")}</p>
        </details>
    </RecordListPage>;
}
