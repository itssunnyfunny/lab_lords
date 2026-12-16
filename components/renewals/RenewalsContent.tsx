"use client";
import { DateField } from "@/components/ui/DateField";
import { useTranslation } from "@/components/settings/LocalizedText";

import { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { format } from "date-fns";
import { useUserPreferences } from "@/components/settings/UserPreferencesApplier";
import { AppButton, AppPanel, AppSelect, Dialog } from "@/components/ui";
import { appActionClassName } from "@/components/ui/AppButton";
import { RecordListPage, RecordListSurface, RecordListState } from "@/components/ui/RecordList";
import { Badge } from "@/components/ui/Badge";
import { formControlClass } from "@/components/ui/formSurface";
import { CollectFeeDialog } from "@/components/payments/CollectFeeDialog";
import { ApprovedPaymentReminderReview } from "@/components/whatsapp/ApprovedPaymentReminderReview";
import { getBranchCapabilityDecision } from "@/lib/branchCapabilities";
import { getOverdueStudentHref } from "@/lib/overdueQueue";
import { MANUAL_REMINDER_COPIED, paymentReminderDraft } from "@/lib/paymentReminderDraft";
import { renewals } from "@/lib/api/renewals";
import { notifyWorkspaceEdit } from "@/lib/workspaceNavigationGuard";
import { followUpOutcomes, renewalFilters, type FollowUpOutcome, type RenewalFilter,
    type RenewalPage, type RenewalRow } from "@/lib/renewals";
import type { BranchAccess } from "@/types";

export function RenewalsContent({ branchId, access }: { branchId: string; access: BranchAccess }) {
    const t = useTranslation();
    const searchParams = useSearchParams();
    const { formatDate, formatDateTime, formatNumber } = useUserPreferences();
    const money = (amount: number) => formatNumber(amount, { style: "currency", currency: "INR", maximumFractionDigits: 0 });
    const record = getBranchCapabilityDecision(access, "paymentsRecord");
    const send = getBranchCapabilityDecision(access, "whatsappSend");
    const [filter, setFilter] = useState<RenewalFilter>(() => renewalFilters.includes(searchParams.get("filter") as RenewalFilter) ? searchParams.get("filter") as RenewalFilter : "ALL");
    const [days, setDays] = useState<3 | 7>(7);
    const [search, setSearch] = useState(searchParams.get("search")?.slice(0, 100) ?? "");
    const [querySearch, setQuerySearch] = useState(searchParams.get("search")?.slice(0, 100) ?? "");
    const [page, setPage] = useState<RenewalPage | null>(null);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState<string | null>(null);
    const [notice, setNotice] = useState<string | null>(null);
    const requestId = useRef(0);
    const [collect, setCollect] = useState<RenewalRow | null>(null);
    const mutationBusy = useRef(false);
    const [editing, setEditing] = useState<RenewalRow | null>(null);
    const [reminder, setReminder] = useState<RenewalRow | null>(null);
    const requestedFilter = renewalFilters.includes(searchParams.get("filter") as RenewalFilter) ? searchParams.get("filter") as RenewalFilter : "ALL";
    const requestedSearch = searchParams.get("search")?.slice(0, 100) ?? "";
    const queryIdentity = JSON.stringify([requestedFilter, requestedSearch]);
    const [appliedQuery, setAppliedQuery] = useState(queryIdentity);
    if (!editing && !collect && !reminder && appliedQuery !== queryIdentity) {
        setAppliedQuery(queryIdentity);
        setFilter(requestedFilter); setSearch(requestedSearch); setQuerySearch(requestedSearch);
    }
    const labels: Record<RenewalFilter, string> = { ALL: "All fees", TODAY: "Due today",
        UPCOMING: t("Next {days} days", { days }), OUTSTANDING: "Outstanding dues", OVERDUE: "Overdue" };

    useEffect(() => {
        const timer = setTimeout(() => setQuerySearch(search.trim()), 300);
        return () => clearTimeout(timer);
    }, [search]);

    const load = useCallback(async (cursor?: string) => {
        const id = ++requestId.current;
        setLoading(true);
        setError(null);
        try {
            const result = await renewals.list(branchId, { filter, days, search: querySearch, limit: 25, cursor });
            if (id === requestId.current) setPage(result);
        } catch (err) {
            if (id === requestId.current) setError(err instanceof Error ? err.message : "Unable to load renewals.");
        } finally { if (id === requestId.current) setLoading(false); }
    }, [branchId, filter, days, querySearch]);
    useEffect(() => {
        const requestCounter = requestId;
        void load();
        return () => { requestCounter.current++; };
    }, [load]);
    // A returned collection/profile visit should refresh financial truth, including bfcache restores.
    useEffect(() => {
        const refresh = () => { if (!mutationBusy.current) void load(); };
        window.addEventListener("focus", refresh);
        window.addEventListener("pageshow", refresh);
        return () => { window.removeEventListener("focus", refresh); window.removeEventListener("pageshow", refresh); };
    }, [load]);

    return <RecordListPage className="ui-operations ui-renewals" title={t("Renewals & dues")} description={t("Upcoming fees, unpaid periods and your latest follow-ups.")}
        actions={<AppButton density="compact" variant="secondary" onClick={() => void load()} disabled={loading}>{t("Refresh")}</AppButton>}
        notices={<><p className="text-sm text-[color:var(--text-muted)]">{t("Expected fees are estimates, not confirmed debt. Fee dates do not indicate membership expiry.")}</p>
            {notice && <p role="status" className="text-sm">{t.owned(notice)}</p>}</>}
        overlays={<>
            {collect?.paymentId && <CollectFeeDialog key={collect.paymentId} branchId={branchId} studentId={collect.studentId}
                paymentId={collect.paymentId} onClose={() => setCollect(null)} onSaved={() => { setReminder(null); void load(); }} />}
            {editing && <FollowUpDialog key={editing.key} row={editing} branchId={branchId} onClose={() => setEditing(null)} onSaved={followUp => {
                requestId.current++;
                setLoading(false);
                setPage(current => current ? { ...current, items: current.items.map(row => row.key === editing.key ? { ...row, followUp } : row) } : current);
                setEditing(null); setNotice("Follow-up saved. The fee date is unchanged.");
            }} />}
            {reminder && <ReminderDialog key={reminder.key} row={reminder} branchId={branchId} canSend={send.allowed} blockedReason={send.reason ?? undefined}
                onClose={() => setReminder(null)} />}
        </>}>
            <dl className="ui-inline-summary" aria-label={t("Renewals & dues")}>
                <div><dt>{t("Outstanding recorded dues")}</dt><dd>{page ? money(page.outstandingAmount) : "—"}</dd></div>
                <div><dt>{t("Expected fees · today through next {days} days", { days })}</dt><dd>{page ? money(page.expectedAmount) : "—"}</dd></div>
            </dl>
            <RecordListSurface label={t("Renewals & dues")} busy={loading} toolbar={<div className="w-full space-y-3">
                <AppSelect containerClassName="sm:hidden" aria-label={t("Fee filters")} value={filter}
                    onValueChange={value => setFilter(value as RenewalFilter)}
                    options={renewalFilters.map(value => ({
                        value, label: t.owned(labels[value]) + (page ? ` (${page.counts[value]})` : ""),
                    }))} />
                <div className="hidden flex-wrap gap-2 sm:flex" aria-label={t("Fee filters")}>
                {renewalFilters.map(value => <AppButton density="compact" key={value} variant={filter === value ? "primary" : "secondary"}
                    aria-pressed={filter === value} onClick={() => setFilter(value)}>
                    {t.owned(labels[value])}{page ? ` (${page.counts[value]})` : ""}
                </AppButton>)}
                </div>
                <div className="ui-renewal-search grid gap-3 sm:grid-cols-[1fr_12rem]">
                <label className="space-y-1 text-sm">{t("Search by name or phone")}<input className={`${formControlClass} min-h-11 px-3 py-2`} type="search" maxLength={100} value={search}
                        onChange={event => setSearch(event.target.value)} placeholder={t("Student name or phone")} /></label>
                <AppSelect label={t("Upcoming window")} value={String(days)} onValueChange={value => setDays(value === "3" ? 3 : 7)}
                    options={[{ value: "3", label: t("Next 3 days") }, { value: "7", label: t("Next 7 days") }]} />
                </div>
                <details className="ui-context-help"><summary>{t.owned("How this list is ordered")}</summary><p>{t("Oldest fee date first. Counts reflect your search. An unpaid fee becomes overdue after the organization’s grace days have passed. Each period appears separately.")}</p></details>
            </div>} footer={page && !loading && !error && <div className="flex flex-wrap items-center justify-between gap-3">
                <p className="text-sm">{t("Showing {shown} of {total} periods", { shown: page.items.length, total: page.counts[filter] })}</p>
                <div className="flex gap-2"><AppButton density="compact" variant="secondary" onClick={() => void load()}>{t("First page")}</AppButton>
                    <AppButton density="compact" variant="secondary" disabled={!page.nextCursor} onClick={() => void load(page.nextCursor ?? undefined)}>{t("Next page")}</AppButton></div>
            </div>}>
            {loading ? <RecordListState kind="loading" title="Loading renewals & dues…" />
                : error ? <RecordListState kind="error" title="Something went wrong" description={t.error(error)} onRetry={() => void load()} />
                : page?.items.length === 0 ? <RecordListState kind="empty" title="No fees in this view" description="Try another filter or search." />
                : <div className="grid gap-3">{page?.items.map(row => <AppPanel density="compact" className="ui-renewal-card" key={row.key} title={row.studentName}
                    action={<Badge variant={row.expected ? "warning" : "cyan"}>{row.expected ? t("Expected fee") : t("Recorded due")}</Badge>}>
                    <div className="space-y-4">
                        <div className="ui-renewal-facts grid grid-cols-2 gap-3 text-sm lg:grid-cols-4">
                            <div><p className="text-[color:var(--text-muted)]">{t("Contact")}</p><p className="ui-phone">{row.phone || t.owned("No phone recorded")}</p>
                                {row.studentStatus !== "ACTIVE" && <p>{t("Inactive · existing debt")}</p>}</div>
                            <div><p className="text-[color:var(--text-muted)]">{row.type === "LOCKER_RENT" ? t("Locker rent") : row.type === "ADMISSION" ? t("Admission period") : t("Billing period")}</p>
                                <p>{formatDate(row.periodStart)} – {formatDate(row.periodEnd)}</p></div>
                            <div><p className="text-[color:var(--text-muted)]">{t("Fee date")}</p><p>{formatDate(row.dueDate)}</p></div>
                            <div className="lg:text-right"><p className="text-[color:var(--text-muted)]">{row.expected ? t("Expected amount") : t("Remaining due")}</p><p className="whitespace-nowrap text-lg font-semibold tabular-nums">{money(row.amount)}</p></div>
                        </div>
                        {row.allocations.length > 0 && <p className="text-sm">{t("Seat / shift: {allocations}", { allocations: row.allocations.map(a => `${a.seat} · ${a.shift}`).join(", ") })}</p>}
                        <div className="rounded-lg border border-[color:var(--ui-form-surface-border)] p-3 text-sm">
                            <p className="font-medium">{t.owned(followUpOutcomes[row.followUp?.outcome ?? "NOT_CONTACTED"])}</p>
                            {row.followUp && <><p className="whitespace-pre-wrap break-words">{row.followUp.note || t.owned("No note")}</p>
                                <p className="mt-2 text-[color:var(--text-muted)]">{t("Latest: {name} · {date}", { name: row.followUp.author?.name || t("Team member"), date: formatDateTime(row.followUp.updatedAt) })}</p></>}
                            <p className="mt-1">{t("Next follow-up: {date}", { date: row.followUp?.nextFollowUpAt ? formatDate(row.followUp.nextFollowUpAt) : t("Not scheduled") })}</p>
                        </div>
                        <div className="ui-renewal-actions flex flex-wrap gap-2">
                            {access.permissions.students && <Link className={appActionClassName("quiet")} href={getOverdueStudentHref(branchId, row.studentId)}>{t("Open student profile")}</Link>}
                            {row.paymentId && <AppButton density="compact" variant="primary" disabled={!record.allowed} title={record.reason ? t.error(record.reason) : undefined}
                                onClick={() => { setCollect(row); }}>{t("Collect fee")}</AppButton>}
                            <AppButton density="compact" variant="secondary" disabled={!record.allowed} title={record.reason ? t.error(record.reason) : undefined} onClick={() => setEditing(row)}>{t("Update follow-up")}</AppButton>
                            <AppButton density="compact" variant="secondary" onClick={() => setReminder(row)}>{t("Reminder options")}</AppButton>
                        </div>
                        {!record.allowed && <p className="text-xs text-[color:var(--text-muted)]">{t.error(record.reason)}</p>}
                    </div>
                </AppPanel>)}</div>}
            </RecordListSurface>
    </RecordListPage>;
}

function FollowUpDialog({ row, branchId, onClose, onSaved }: {
    row: RenewalRow; branchId: string; onClose: () => void; onSaved: (followUp: NonNullable<RenewalRow["followUp"]>) => void;
}) {
    const t = useTranslation();
    const initialNote = row.followUp?.note ?? "";
    const initialOutcome = row.followUp?.outcome ?? "NOT_CONTACTED";
    const initialDate = row.followUp?.nextFollowUpAt ? format(new Date(row.followUp.nextFollowUpAt), "yyyy-MM-dd") : "";
    const [note, setNote] = useState(initialNote);
    const [outcome, setOutcome] = useState<FollowUpOutcome>(initialOutcome);
    const [nextDate, setNextDate] = useState(initialDate);
    const hasChanges = note !== initialNote || outcome !== initialOutcome || nextDate !== initialDate;
    const [busy, setBusy] = useState(false);
    const saving = useRef(false);
    const [error, setError] = useState<string | null>(null);
    async function save() {
        if (saving.current) return;
        saving.current = true; setBusy(true); setError(null);
        try { onSaved(await renewals.saveFollowUp(branchId, { studentId: row.studentId, type: row.type,
            periodStart: row.periodStart, note, outcome, nextFollowUpAt: nextDate || null })); }
        catch (err) { setError(err instanceof Error ? err.message : "Unable to save follow-up."); }
        finally { saving.current = false; setBusy(false); }
    }
    return <Dialog density="compact" languagePlacement="header" className="ui-operations-editor" contentClassName="ui-operations-fields" overlayClassName="ui-record-edit-overlay" open onClose={onClose} closeDisabled={busy} title={t("Follow-up · {name}", { name: row.studentName })}
        description={t("Record the latest contact outcome. Scheduling a follow-up does not change the fee date.")}
        footer={<><AppButton density="compact" variant="quiet" onClick={onClose} disabled={busy}>{t("Cancel")}</AppButton><AppButton density="compact" variant="primary" onClick={() => void save()} isLoading={busy}>{t("Save follow-up")}</AppButton></>}>
        <div className="space-y-4" data-workspace-editor data-workspace-dirty={hasChanges}>
            {error && <p role="alert">{t.error(error)}</p>}
            <AppSelect label={t("Contact outcome")} value={outcome} disabled={busy} onValueChange={value => setOutcome(value as FollowUpOutcome)}
                options={Object.entries(followUpOutcomes).map(([value, label]) => ({ value, label: t.owned(label) }))} />
            <label className="block space-y-1 text-sm">{t("Follow-up note")}<textarea className={`${formControlClass} px-3 py-2`} rows={4} maxLength={2000} value={note}
                disabled={busy} onChange={event => setNote(event.target.value)} /></label>
            <DateField label={t("Next follow-up date")} value={nextDate} disabled={busy} onValueChange={setNextDate} />
            <AppButton variant="quiet" onClick={event => {
                setNextDate("");
                notifyWorkspaceEdit(event.currentTarget);
            }} disabled={busy || !nextDate}>{t("Clear follow-up date")}</AppButton>
        </div>
    </Dialog>;
}

function ReminderDialog({ row, branchId, canSend, blockedReason, onClose }: {
    row: RenewalRow; branchId: string; canSend: boolean; blockedReason?: string; onClose: () => void;
}) {
    const t = useTranslation();
    const { formatDate, formatNumber } = useUserPreferences();
    const [language, setLanguage] = useState<"EN" | "HI">("EN");
    const [notice, setNotice] = useState<string | null>(null);
    const text = paymentReminderDraft({ studentName: row.studentName, expected: row.expected, language,
        amount: formatNumber(row.amount, { style: "currency", currency: "INR", maximumFractionDigits: 0 }), date: formatDate(row.dueDate) });
    async function copy() {
        try { await navigator.clipboard.writeText(text); setNotice(MANUAL_REMINDER_COPIED); }
        catch { setNotice("Copy failed. Select the message text and copy it manually."); }
    }
    return <Dialog density="compact" languagePlacement="header" open onClose={onClose} title={t("Reminder · {name}", { name: row.studentName })} className="max-w-3xl ui-operations-editor">
        <div className="space-y-5">
            {row.paymentId && <ApprovedPaymentReminderReview branchId={branchId} paymentIds={[row.paymentId]} canSend={canSend} blockedReason={blockedReason} />}
            <AppPanel title={t("Manual reminder")} description={t("When automated delivery is unavailable, review and copy for your normal contact channel. Copying does not send a message.")}>
                <div className="space-y-3" data-workspace-filter>
                    {row.expected && <p className="text-sm">{t("This fee is expected. Automated payment reminders require an actual payment record.")}</p>}
                    <AppSelect label={t("Message language")} value={language} onValueChange={value => { setLanguage(value === "HI" ? "HI" : "EN"); setNotice(null); }}
                        options={[{ value: "EN", label: "English" }, { value: "HI", label: t("Hindi") }]} />
                    <p className="whitespace-pre-wrap rounded-lg border border-[color:var(--ui-form-surface-border)] p-3 text-sm">{text}</p>
                    <AppButton variant="secondary" onClick={() => void copy()}>{t("Copy reminder")}</AppButton>
                    {notice && <p role="status" className="text-sm">{t.owned(notice)}</p>}
                </div>
            </AppPanel>
        </div>
    </Dialog>;
}
