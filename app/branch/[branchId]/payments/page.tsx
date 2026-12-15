"use client";
import Link from "next/link";
import { appActionClassName } from "@/components/ui/AppButton";
import { useTranslation } from "@/components/settings/LocalizedText";

import { DataTable } from "@/components/tables/DataTable";
import { ViewToggle } from "@/components/tables/ViewToggle";
import { Badge } from "@/components/ui/Badge";
import { AppButton, useToast } from "@/components/ui";
import { StudentMark } from "@/components/ui/StudentMark";
import { ConfirmDialog } from "@/components/ui/ConfirmDialog";
import { RecordListPage, RecordListSurface, RecordListState } from "@/components/ui/RecordList";
import { RowActionsMenu } from "@/components/ui/RowActionsMenu";
import {
    formWarningBannerClass,
} from "@/components/ui/formSurface";
import {
    pageCountBadgeClass,
    pageFilterShellClass,
    pageGridCardClass,
    pageGridCardHoverClass,
    pageMutedTextClass,
    pageSubtleTextClass,
} from "@/components/ui/pageSurface";
import { CollectFeeDialog } from "@/components/payments/CollectFeeDialog";
import { PaymentCollectionPicker } from "@/components/payments/PaymentCollectionPicker";
import { CollectionHistory } from "@/components/payments/CollectionHistory";
import { remainingFee } from "@/lib/feeBalance";
import { receiptFeeLabel } from "@/lib/studentFeeLabel";
import { PaymentAuditLog } from "@/components/payments/PaymentAuditLog";
import { BranchAccessGuard } from "@/components/auth/BranchAccessGuard";
import { Check, ChevronLeft, ChevronRight, History, Ban, MoreHorizontal } from "lucide-react";
import { useCallback, useEffect, useRef, useState, use } from "react";
import { payments, type PaymentListItem } from "@/lib/api/payments";
import { dashboardToday } from "@/lib/dashboardMath";
import { attendanceTimezone } from "@/lib/attendance";
import { useSearchParams } from "next/navigation";
import { cn } from "@/lib/utils";
import { BRANCH_PAGE_ACCESS } from "@/lib/branchPageAccess";
import { getAnyPermissionHelpText } from "@/lib/permissionMessages";
import { useDataViewMode } from "@/hooks/useDataViewMode";
import { getBranchCapabilityDecision } from "@/lib/branchCapabilities";
import type { CapabilityDecision } from "@/types";
import { useUserPreferences } from "@/components/settings/UserPreferencesApplier";
import { financialCalendarDate } from "@/lib/feeReceiptDates";

type PaymentRow = PaymentListItem;

type PaymentTab = "DUE" | "PAID" | "WAIVED";

const emptyPaymentTitles = {
    DUE: "No fees due for {month}",
    PAID: "No paid fees for {month}",
    WAIVED: "No waived fees for {month}",
} as const;

export default function PaymentsPage({ params }: { params: Promise<{ branchId: string }> }) {
    const { branchId } = use(params);

    return (
        <BranchAccessGuard branchId={branchId} permission={BRANCH_PAGE_ACCESS.payments}>
            {access => {
                const recordDecision = getBranchCapabilityDecision(access, "paymentsRecord");
                const waiveDecision = getBranchCapabilityDecision(access, "paymentsWaive");
                const generateDecision = getBranchCapabilityDecision(access, "paymentsGenerate");
                return (
                    <PaymentsContent
                        key={branchId}
                        branchId={branchId}
                        owner={access.isOwner}
                        timezone={attendanceTimezone(access.timezone)}
                        recordDecision={recordDecision}
                        waiveDecision={waiveDecision}
                        generateDecision={generateDecision}
                    />
                );
            }}
        </BranchAccessGuard>
    );
}

function PaymentsContent({
    branchId,
    recordDecision,
    owner,
    timezone,
    waiveDecision,
    generateDecision,
}: {
    branchId: string;
    owner: boolean;
    timezone: string;
    recordDecision: CapabilityDecision;
    waiveDecision: CapabilityDecision;
    generateDecision: CapabilityDecision;
}) {
    const t = useTranslation();
    const toast = useToast();
    const { formatDate, formatNumber, interfaceLanguage } = useUserPreferences();
    const searchParams = useSearchParams();
    const targetPaymentId = searchParams.get("paymentId");
    const targetStatus = searchParams.get("status");
    const targetMonth = searchParams.get("month");
    const generationRequested = searchParams.get("generate") === "1";
    const collectionRequested = searchParams.get("action") === "collect";
    const [pickerClosed, setPickerClosed] = useState(false);
    const [pickerRequested, setPickerRequested] = useState(false);
    const paymentActionHelpText = getAnyPermissionHelpText(["mark_payment_paid", "waive_payments"]);
    const canMarkPaid = recordDecision.allowed;
    const canWaivePayments = waiveDecision.allowed;
    const canGeneratePayments = generateDecision.allowed;
    const generateBlockedReason = generateDecision.allowed ? null : generateDecision.reason;
    const showRecordAction = recordDecision.allowed || recordDecision.blocker !== "permission";
    const showWaiveAction = waiveDecision.allowed || waiveDecision.blocker !== "permission";
    const showGenerateAction = generateDecision.allowed || generateDecision.blocker !== "permission";

    const requestedMonth = targetMonth && /^\d{4}-(0[1-9]|1[0-2])$/.test(targetMonth) ? targetMonth : null;
    const [selectedMonth, setSelectedMonth] = useState(requestedMonth);
    const monthHeading = useRef<HTMLDivElement>(null);
    const currentMonth = dashboardToday(new Date(), timezone).slice(0, 7);
    const monthStr = selectedMonth ?? currentMonth;
    const monthLabel = formatDate(`${monthStr}-01T00:00:00Z`, { month: "long", year: "numeric", timeZone: "UTC" });
    const [activeTab, setActiveTab] = useState<PaymentTab>(() => (
        targetStatus === "PAID" || targetStatus === "WAIVED" ? targetStatus : "DUE"
    ));
    const [viewMode, setViewMode] = useDataViewMode();

    const [data, setData] = useState<PaymentRow[]>([]);
    const [paymentTotals, setPaymentTotals] = useState<Record<PaymentTab, number>>({
        DUE: 0,
        PAID: 0,
        WAIVED: 0,
    });
    const [nextPaymentCursor, setNextPaymentCursor] = useState<string | null>(null);
    const [loading, setLoading] = useState(true);
    const [loadingMore, setLoadingMore] = useState(false);
    const [error, setError] = useState<string | null>(null);

    const [paymentToMark, setPaymentToMark] = useState<string | null>(null);
    const [collectStudentId, setCollectStudentId] = useState<string | null>(null);

    const [paymentToWaive, setPaymentToWaive] = useState<string | null>(null);
    const waiverRow = canWaivePayments && paymentToWaive ? data.find(row => row.id === paymentToWaive) : undefined;
    const [waiving, setWaiving] = useState(false);

    const [auditLog, setAuditLog] = useState<{ paymentId: string; studentName: string } | null>(null);
    const [generating, setGenerating] = useState(false);
    const [generationMessage, setGenerationMessage] = useState<{ tone: "success" | "error"; text: string } | null>(null);
    const requestVersion = useRef(0);
    const activeQuery = useRef<string | null>(null);
    const pagination = useRef<{ cursor: string | null; pending: boolean }>({ cursor: null, pending: false });
    const queryKey = JSON.stringify([branchId, monthStr, activeTab, targetPaymentId, targetStatus]);

    const loadPayments = useCallback(async (cursor?: string, append = false) => {
        // Delayed mutation callbacks can still hold a loader for a previous view.
        if (activeQuery.current !== queryKey) return;
        if (append && (!cursor || pagination.current.pending || cursor !== pagination.current.cursor)) return;
        const version = ++requestVersion.current;
        const isCurrent = () => version === requestVersion.current && activeQuery.current === queryKey;
        pagination.current = { cursor: append ? cursor! : null, pending: true };
        if (append) setLoadingMore(true);
        else {
            setLoading(true);
            setLoadingMore(false);
        }

        try {
            const options = { status: activeTab, month: monthStr };

            if (append) {
                const page = await payments.list(branchId, { ...options, cursor, limit: 50 });
                if (!isCurrent()) return;
                pagination.current.cursor = page.nextCursor;
                setData(previous => [...previous, ...page.items]);
                setNextPaymentCursor(page.nextCursor);
                setPaymentTotals(previous => ({ ...previous, [activeTab]: page.total }));
            } else {
                const shouldResolveDeepLink = Boolean(
                    targetPaymentId && (!targetStatus || targetStatus === activeTab)
                );
                const currentPagePromise = shouldResolveDeepLink
                    ? payments.listAll(branchId, options).then(items => ({
                        items,
                        nextCursor: null,
                        total: items.length,
                    }))
                    : payments.list(branchId, { ...options, limit: 50 });
                const countPromises = (["DUE", "PAID", "WAIVED"] as const)
                    .filter(status => status !== activeTab)
                    .map(status => payments.list(branchId, { status, month: monthStr, limit: 1 })
                        .then(page => [status, page.total] as const));
                const [page, otherCounts] = await Promise.all([
                    currentPagePromise,
                    Promise.all(countPromises),
                ]);
                if (!isCurrent()) return;
                const totals: Record<PaymentTab, number> = {
                    DUE: 0,
                    PAID: 0,
                    WAIVED: 0,
                    ...Object.fromEntries(otherCounts),
                    [activeTab]: page.total,
                };

                pagination.current.cursor = page.nextCursor;
                setData(page.items);
                setNextPaymentCursor(page.nextCursor);
                setPaymentTotals(totals);
            }
            setError(null);
        } catch (loadError: unknown) {
            if (!isCurrent()) return;
            console.error("Failed to load payments", loadError);
            if (append) {
                toast.show({
                    title: "More payments could not be loaded",
                    description: loadError instanceof Error ? loadError.message : "Try again.",
                    tone: "error",
                });
            } else {
                setError("Failed to load payments.");
            }
        } finally {
            if (isCurrent()) {
                pagination.current.pending = false;
                if (append) setLoadingMore(false);
                else setLoading(false);
            }
        }
    }, [activeTab, branchId, monthStr, queryKey, targetPaymentId, targetStatus, toast]);

    useEffect(() => {
        activeQuery.current = queryKey;
        void loadPayments();
        return () => {
            activeQuery.current = null;
        };
    }, [loadPayments, queryKey]);

    useEffect(() => {
        if (requestedMonth) setSelectedMonth(requestedMonth);
        if (targetStatus === "DUE" || targetStatus === "PAID" || targetStatus === "WAIVED") {
            setActiveTab(targetStatus);
        }
    }, [requestedMonth, targetStatus]);

    useEffect(() => {
        if (loading || !targetPaymentId) return;
        const candidates = [
            document.getElementById(`payment-grid-${targetPaymentId}`),
            document.getElementById(`payment-table-${targetPaymentId}`),
        ].filter((candidate): candidate is HTMLElement => Boolean(candidate));
        const target = candidates.find(candidate => (
            candidate.getClientRects().length > 0
            && window.getComputedStyle(candidate).visibility !== "hidden"
        ));
        if (!target) return;
        const focusFrame = window.requestAnimationFrame(() => {
            const reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
            target.scrollIntoView({ behavior: reduceMotion ? "auto" : "smooth", block: "center" });
            target.focus({ preventScroll: true });
        });
        return () => window.cancelAnimationFrame(focusFrame);
    }, [activeTab, data, loading, targetPaymentId]);

    useEffect(() => {
        const refresh = () => void loadPayments();
        window.addEventListener("fee-collection-changed", refresh);
        window.addEventListener("focus", refresh);
        return () => { window.removeEventListener("fee-collection-changed", refresh); window.removeEventListener("focus", refresh); };
    }, [loadPayments]);

    const generateMissingPayments = async () => {
        setGenerating(true);
        setGenerationMessage(null);
        try {
            const response = await fetch(`/api/branches/${branchId}/payments/generate`, {
                method: "POST",
                cache: "no-store",
            });
            const result = await response.json() as { generatedCount?: number; error?: string };
            if (!response.ok) throw new Error(result.error || "Payment generation failed");
            const generatedCount = result.generatedCount ?? 0;
            setGenerationMessage({
                tone: "success",
                text: generatedCount > 0
                    ? `Generated ${generatedCount} missing payment${generatedCount === 1 ? "" : "s"}.`
                    : "Payment schedule is already up to date.",
            });
            await loadPayments();
        } catch (error) {
            setGenerationMessage({
                tone: "error",
                text: error instanceof Error ? error.message : "Payment generation failed.",
            });
        } finally {
            setGenerating(false);
        }
    };

    const handleMonthChange = (direction: "prev" | "next") => {
        setSelectedMonth(previous => {
            const month = new Date(`${previous ?? currentMonth}-01T00:00:00Z`);
            month.setUTCMonth(month.getUTCMonth() + (direction === "prev" ? -1 : 1));
            return month.toISOString().slice(0, 7);
        });
    };

    const handleMarkPaid = (id: string) => {
        setCollectStudentId(data.find(p => p.id === id)?.studentId ?? null);
        setPaymentToMark(id);
    };

    const confirmWaive = async () => {
        if (!paymentToWaive) return;
        setWaiving(true);
        try {
            await payments.markAsWaived(paymentToWaive);
            await loadPayments();
            setPaymentToWaive(null);
            toast.show({ title: "Payment waived", tone: "success" });
        } catch (error) {
            toast.show({
                title: "Payment was not waived",
                description: error instanceof Error ? error.message : "Try again. The due remains active.",
                tone: "error",
                persistent: true,
            });
        } finally {
            setWaiving(false);
        }
    };

    // Filter data based on active tab
    const filteredData = data;
    const dueCount = paymentTotals.DUE;
    const paidCount = paymentTotals.PAID;
    const waivedCount = paymentTotals.WAIVED;

    const formatPaymentAmount = (amount: number) =>
        formatNumber(amount, {
            style: "currency",
            currency: "INR",
            maximumFractionDigits: 0,
        });

    const renderLockerRent = (item: PaymentRow) => item.type === "LOCKER_RENT" && (
        <p className="text-sm font-medium [overflow-wrap:anywhere]">
            {receiptFeeLabel(item.type, item.lockerRental?.locker.label, t.owned)}
        </p>
    );

    const renderDueDate = (item: PaymentRow) => <div className="space-y-1 text-sm">
        {renderLockerRent(item)}
        <p>{financialCalendarDate(item.dueDate, interfaceLanguage, timezone)}</p>
        {item.periodStart && item.periodEnd && <p className={cn("text-xs", pageMutedTextClass)}>{t("Fee period")}: {financialCalendarDate(item.periodStart, interfaceLanguage, timezone)} – {financialCalendarDate(item.periodEnd, interfaceLanguage, timezone)}</p>}
    </div>;

    const renderPaymentStatus = (item: PaymentRow, showCollected = false) => <div className="ui-fee-state" role="group" aria-label={t("Fee status")}>
        <Badge variant={item.status === "PAID" ? "success" : item.status === "DUE" ? "warning" : "purple"}>{t.owned({ DUE: "Due", PAID: "Paid", WAIVED: "Waived" }[item.status])}</Badge>
        {item.collectedAmount > 0 && item.status === "DUE" && (showCollected
            ? <span className="ui-fee-partial">{t("Partially paid")} · <strong>{formatPaymentAmount(item.collectedAmount)}</strong></span>
            : <Badge variant="warning">{t("Partially paid")}</Badge>)}
        {item.isOverdue && <Badge variant="danger">{t("OVERDUE")}</Badge>}
    </div>;

    const renderFeeBreakdown = (item: PaymentRow) => item.ledgerBacked ? (
        <details className="text-xs">
            <summary className="cursor-pointer py-1">{t("Fee breakdown")}</summary>
            <dl className="ui-fee-breakdown">
                <div><dt>{t("Fee amount")}</dt><dd>{formatPaymentAmount(item.amount)}</dd></div>
                <div><dt>{t("Collected amount")}</dt><dd>{formatPaymentAmount(item.collectedAmount)}</dd></div>
                <div><dt>{t("Waived amount")}</dt><dd>{formatPaymentAmount(item.waivedAmount)}</dd></div>
                <div><dt>{t("Remaining due")}</dt><dd>{formatPaymentAmount(remainingFee(item))}</dd></div>
            </dl>
        </details>
    ) : item.status !== "DUE" ? <p className={cn("text-xs", pageMutedTextClass)}>{t("Historical record · no generated receipt")}</p> : null;

    const renderFeeAmounts = (item: PaymentRow) => <div className="space-y-1">
        <p className={cn("text-xs", pageMutedTextClass)}>{t(item.status === "DUE" ? "Remaining due" : "Fee amount")}</p>
        <p className="whitespace-nowrap font-semibold tabular-nums">{formatPaymentAmount(item.status === "DUE" ? remainingFee(item) : item.amount)}</p>
        {renderFeeBreakdown(item)}
    </div>;

    const renderPaymentMethod = (item: PaymentRow) => {
        const m = item.paymentMethod ?? null;
        if (!m) return <span className={cn("text-xs", pageMutedTextClass)}>—</span>;
        const label = { CASH: "Cash", UPI: "UPI", BANK_TRANSFER: "Bank Transfer" }[m];
        return <span className={cn("text-xs font-medium", pageMutedTextClass)}>{t.owned(label)}</span>;
    };

    const renderPaymentActions = (item: PaymentRow) => (
        <div className="flex flex-wrap items-center justify-end gap-2">
            {(item.status === "PAID" || item.status === "WAIVED") && (
                <AppButton
                    variant="quiet"
                    size="sm"
                    density="compact"
                    icon={History}
                    className={cn("text-xs", pageSubtleTextClass)}
                    onClick={() =>
                        setAuditLog({
                            paymentId: item.id,
                            studentName: item.student?.name || "Unknown",
                        })
                    }
                >
                    {t("History")}</AppButton>
            )}

            {item.status === "DUE" && (showRecordAction || showWaiveAction) && (
                <>
                    {showRecordAction && (
                        <AppButton
                            variant="secondary"
                            size="sm"
                            density="compact"
                            icon={Check}
                            className="text-xs"
                            disabled={!canMarkPaid}
                            title={recordDecision.allowed ? undefined : recordDecision.reason}
                            onClick={() => handleMarkPaid(item.id)}
                        >
                            {t("Collect fee")}</AppButton>
                    )}

                    {showWaiveAction && (
                        <RowDropdown
                            onWaive={() => setPaymentToWaive(item.id)}
                            disabled={!canWaivePayments}
                            reason={waiveDecision.allowed ? undefined : waiveDecision.reason}
                        />
                    )}
                </>
            )}

            {item.status === "DUE" && !showRecordAction && !showWaiveAction && (
                <span className={cn("max-w-[180px] text-right text-xs leading-5", pageSubtleTextClass)} title={paymentActionHelpText}>
                    {paymentActionHelpText}
                </span>
            )}
        </div>
    );

    return (
        <RecordListPage
            className="ui-payment-history"
            title={t("Payment history")}
            description={t("Recorded fees by due month. Collections and receipts stay in payment history.")}
            actions={<>
                {showRecordAction && <AppButton density="compact" variant="primary" disabled={!recordDecision.allowed} title={recordDecision.reason ?? undefined} onClick={() => { setPickerClosed(false); setPickerRequested(true); }}>{t("Record payment")}</AppButton>}
                <Link className={cn(appActionClassName(), showGenerateAction && "ui-expenses-direct")} href={`/branch/${branchId}/desk/expenses`}>{t.owned("Branch expenses")}</Link>
                {showGenerateAction && (
                    <details className="ui-secondary-tools" open={generationRequested || undefined}><summary>{t.owned("Fee tools")}</summary><div>
                    <Link className={cn(appActionClassName(), "ui-expenses-in-tools")} href={`/branch/${branchId}/desk/expenses`}>{t.owned("Branch expenses")}</Link>
                    <AppButton
                        variant="secondary"
                        density="compact"
                        isLoading={generating}
                        autoFocus={generationRequested}
                        disabled={!canGeneratePayments}
                        title={generateDecision.allowed ? undefined : generateDecision.reason}
                        onClick={() => void generateMissingPayments()}
                    >
                        {t("Generate missing dues")}</AppButton></div></details>
                )}
                <div className={cn("ui-fee-month flex items-center justify-between gap-2 p-1.5 sm:gap-3", pageFilterShellClass)}>
                    <AppButton variant="quiet" size="icon" onClick={() => handleMonthChange("prev")} aria-label={t("Previous month")}>
                        <ChevronLeft className="h-4 w-4" />
                    </AppButton>
                    <div className="ui-fee-month-label text-center">
                        <div ref={monthHeading} tabIndex={-1} aria-live="polite" className="font-semibold text-[color:var(--text-primary)]">{monthLabel}</div>
                        {monthStr === currentMonth ? (
                            <div className="text-xs font-medium text-[color:var(--ui-form-accent)]">{t("Current month")}</div>
                        ) : (
                            <AppButton density="compact" variant="quiet" onClick={() => {
                                setSelectedMonth(null);
                                monthHeading.current?.focus({ preventScroll: true });
                            }}>{t("This month")}</AppButton>
                        )}
                    </div>
                    <AppButton variant="quiet" size="icon" onClick={() => handleMonthChange("next")} aria-label={t("Next month")}>
                        <ChevronRight className="h-4 w-4" />
                    </AppButton>
                </div>
            </>}
            notices={<>
                {generationRequested && !canGeneratePayments && generateBlockedReason && (
                <div role="alert" className={cn("px-4 py-3 text-sm", formWarningBannerClass)}>
                    {generateBlockedReason}
                </div>
                )}
                {generationMessage && (
                <div
                    role={generationMessage.tone === "error" ? "alert" : "status"}
                    className={cn(
                        "rounded-[var(--ui-radius-control)] border px-4 py-3 text-sm",
                        generationMessage.tone === "error"
                            ? "border-[color:var(--ui-badge-danger-border)] bg-[color:var(--ui-badge-danger-bg)] text-[color:var(--ui-badge-danger-text)]"
                            : "border-[color:var(--ui-badge-success-border)] bg-[color:var(--ui-badge-success-bg)] text-[color:var(--ui-badge-success-text)]"
                    )}
                >
                    {generationMessage.text}
                </div>
                )}
            </>}
        >
            <RecordListSurface label={t("Payments")} busy={loading}
                toolbar={<>
                <div className="ui-fee-tabs flex max-w-full items-center gap-2 overflow-x-auto">
                    <PaymentTabButton
                        label={t("Due")}
                        count={dueCount}
                        active={activeTab === "DUE"}
                        tone="warning"
                        onClick={() => setActiveTab("DUE")}
                    />
                    <PaymentTabButton
                        label={t("Paid")}
                        count={paidCount}
                        active={activeTab === "PAID"}
                        tone="success"
                        onClick={() => setActiveTab("PAID")}
                    />
                    <PaymentTabButton
                        label={t("Waived")}
                        count={waivedCount}
                        active={activeTab === "WAIVED"}
                        tone="neutral"
                        onClick={() => setActiveTab("WAIVED")}
                    />
                </div>

                <ViewToggle value={viewMode} onChange={setViewMode} className="hidden lg:inline-flex" />
                </>}
                footer={!loading && !error && data.length > 0 ? (
                    <div className="flex flex-col items-center gap-2 text-center" aria-live="polite">
                        <p id="payments-pagination-status" className="text-sm">{t("Showing {count} of {value} {toLowerCase} payments", { count: data.length, value: paymentTotals[activeTab], toLowerCase: activeTab.toLowerCase() })}</p>
                        {nextPaymentCursor && <AppButton variant="secondary" density="compact" isLoading={loadingMore}
                            aria-describedby="payments-pagination-status"
                            onClick={() => void loadPayments(nextPaymentCursor, true)}>
                            {t("Load more payments")}</AppButton>}
                    </div>
                ) : undefined}
            >
            {loading ? <RecordListState kind="loading" title="Loading payment history" />
            : error ? <RecordListState kind="error" title="Something went wrong" description={t.error(error)} onRetry={() => void loadPayments()} />
            : !filteredData.length ? <RecordListState kind="empty" title={t(emptyPaymentTitles[activeTab], { month: monthLabel })} />
            : (
                <DataTable
                    density="compact"
                    caption="Payments"
                    gridClassName="ui-payment-grid"
                    data={filteredData}
                    getRowAttributes={(item, view) => ({
                        id: `payment-${view}-${item.id}`,
                        tabIndex: -1,
                        "aria-label": item.id === targetPaymentId
                            ? `${item.student?.name || "Payment"}, selected search result`
                            : undefined,
                        "aria-current": item.id === targetPaymentId ? "true" : undefined,
                        className: item.id === targetPaymentId
                            ? "rounded-[var(--ui-radius-control)] bg-[color:var(--ui-tone-info-bg)] outline outline-2 outline-[color:var(--ui-focus-ring)]"
                            : undefined,
                    })}
                    viewMode={viewMode}
                    renderGridCard={(item, actions) => (
                        <article data-payment-record-card data-fee-status={item.status} className={cn(pageGridCardClass, pageGridCardHoverClass, "ui-record-card")}>
                            <div className="ui-record-card-identity">
                                <StudentMark name={item.student?.name ?? ""} />
                                <div className="min-w-0 flex-1">
                                    <p className="ui-record-card-name">{item.student?.name || t("Student")}</p>
                                    <p className="ui-record-card-meta"><span className="ui-phone">{item.student?.phone || t("No phone")}</span></p>
                                </div>
                                <span className="ui-fee-reference font-mono">#{item.id.slice(-6)}</span>
                            </div>
                            {renderPaymentStatus(item, true)}
                            {renderLockerRent(item)}
                            <dl className="ui-fee-facts">
                                <div className="ui-fee-amount">
                                    <dt>{t(item.status === "DUE" ? "Remaining due" : "Fee amount")}</dt>
                                    <dd>{formatPaymentAmount(item.status === "DUE" ? remainingFee(item) : item.amount)}</dd>
                                </div>
                                <div className="ui-fee-date">
                                    <dt>{t("Due date")}</dt>
                                    <dd>{financialCalendarDate(item.dueDate, interfaceLanguage, timezone)}</dd>
                                </div>
                                {item.ledgerBacked && item.status === "WAIVED" && item.collectedAmount > 0 && <>
                                    <div className="ui-fee-line"><dt>{t("Collected amount")}</dt><dd>{formatPaymentAmount(item.collectedAmount)}</dd></div>
                                    <div className="ui-fee-line"><dt>{t("Waived amount")}</dt><dd>{formatPaymentAmount(item.waivedAmount)}</dd></div>
                                </>}
                                {item.periodStart && item.periodEnd && (
                                    <div className="ui-fee-line">
                                        <dt>{t("Fee period")}</dt>
                                        <dd>{financialCalendarDate(item.periodStart, interfaceLanguage, timezone)} – {financialCalendarDate(item.periodEnd, interfaceLanguage, timezone)}</dd>
                                    </div>
                                )}
                                {item.paymentMethod && <div className="ui-fee-line"><dt>{t("Method")}</dt><dd>{renderPaymentMethod(item)}</dd></div>}
                            </dl>
                            <div className="ui-record-card-summary ui-fee-controls">
                                {renderFeeBreakdown(item)}
                                <div className="ui-record-card-actions">{actions?.(item)}</div>
                            </div>
                        </article>
                    )}
                    columns={[
                        {
                            header: "Student",
                            className: "min-w-[180px]",
                            rowHeader: true,
                            accessor: (item) => (
                                <div>
                                    <div className="font-medium text-[color:var(--text-primary)]">{item.student?.name || "Unknown"}</div>
                                    <div className={cn("whitespace-nowrap text-xs", pageMutedTextClass)}>{item.student?.phone}</div>
                                    <div className={cn("font-mono text-xs", pageSubtleTextClass)}>#{item.id.slice(-6)}</div>
                                </div>
                            )
                        },
                        {
                            header: "Due Date",
                            accessor: renderDueDate
                        },
                        {
                            header: "Amount",
                            className: "text-right tabular-nums",
                            accessor: renderFeeAmounts
                        },
                        {
                            header: "Status",
                            accessor: renderPaymentStatus
                        },
                        {
                            header: "Method",
                            accessor: renderPaymentMethod
                        },
                    ]}
                    actions={renderPaymentActions}
                />
            )}
            </RecordListSurface>

            {(collectionRequested || pickerRequested) && !pickerClosed && recordDecision.allowed && <PaymentCollectionPicker branchId={branchId} onClose={() => setPickerClosed(true)} onSelect={(studentId, paymentId) => { setPickerClosed(true); setCollectStudentId(studentId); setPaymentToMark(paymentId); }} />}
            {paymentToMark && collectStudentId && <CollectFeeDialog
                key={paymentToMark} branchId={branchId} studentId={collectStudentId}
                paymentId={paymentToMark} onClose={() => setPaymentToMark(null)} onSaved={() => { void loadPayments(); }} />}
            <CollectionHistory key={`${branchId}:${searchParams.get("collectionId") ?? "all"}`} branchId={branchId} owner={owner} targetCollectionId={searchParams.get("collectionId")} />

            <ConfirmDialog
                isOpen={!!paymentToWaive}
                onClose={() => setPaymentToWaive(null)}
                onConfirm={confirmWaive}
                title={t("Waive Payment")}
                className="ui-waive-payment"
                description={<>
                    {waiverRow && <div className="ui-fee-review mb-3 space-y-1 [overflow-wrap:anywhere]">
                        {waiverRow.student?.name && <p className="font-semibold">{waiverRow.student.name}</p>}
                        {renderLockerRent(waiverRow)}
                        <p>{t("Due: {formatDate}", { formatDate: financialCalendarDate(waiverRow.dueDate, interfaceLanguage, timezone) })}</p>
                        <p className="font-semibold tabular-nums">{t("Remaining due")} · {formatPaymentAmount(remainingFee(waiverRow))}</p>
                    </div>}
                    <p>{t("Forgive the remaining debt. Existing collections and receipts remain in history. A fully collected fee has no remaining debt to waive.")}</p>
                </>}
                confirmText="Yes, Waive"
                loading={waiving}
                variant="warning"
            />

            <PaymentAuditLog
                isOpen={!!auditLog}
                onClose={() => setAuditLog(null)}
                paymentId={auditLog?.paymentId ?? ""}
                studentName={auditLog?.studentName ?? ""}
            />
        </RecordListPage>
    );
}

function RowDropdown({ onWaive, disabled, reason }: { onWaive: () => void; disabled?: boolean; reason?: string }) {
    return (
        <RowActionsMenu
            buttonIcon={MoreHorizontal}
            buttonClassName="hover:bg-[color:var(--ui-form-surface-hover-bg)]"
            menuWidthClassName="w-40"
            actions={[
                {
                    label: "Waive Payment",
                    icon: Ban,
                    variant: "warning",
                    onClick: onWaive,
                    disabled,
                    description: reason,
                },
            ]}
        />
    );
}

// ─── Collect fee Dialog ─────────────────────────────────────────────────────────

function PaymentTabButton({
    label,
    count,
    active,
    tone,
    onClick,
}: {
    label: string;
    count: number;
    active: boolean;
    tone: "warning" | "success" | "neutral";
    onClick: () => void;
}) {
    const activeClass = {
        warning: "border-[color:var(--ui-badge-warning-border)] bg-[color:var(--ui-badge-warning-bg)] text-[color:var(--ui-badge-warning-text)]",
        success: "border-[color:var(--ui-badge-success-border)] bg-[color:var(--ui-badge-success-bg)] text-[color:var(--ui-badge-success-text)]",
        neutral: "border-[color:var(--ui-badge-purple-border)] bg-[color:var(--ui-badge-purple-bg)] text-[color:var(--ui-badge-purple-text)]",
    }[tone];

    const dotClass = {
        warning: "bg-[color:var(--ui-tone-warning-progress)]",
        success: "bg-[color:var(--ui-tone-success-progress)]",
        neutral: "bg-[color:var(--ui-badge-purple-text)]",
    }[tone];

    return (
        <button
            type="button"
            onClick={onClick}
            aria-current={active ? "page" : undefined}
            className={cn(
                "inline-flex min-h-11 cursor-pointer items-center gap-2 whitespace-nowrap rounded-[var(--ui-radius-control)] border px-3 py-2 text-sm font-medium transition-colors lg:min-h-10",
                active
                    ? activeClass
                    : "border-transparent text-[color:var(--text-secondary)] hover:border-[color:var(--ui-form-surface-border)] hover:bg-[color:var(--ui-form-surface-hover-bg)] hover:text-[color:var(--text-primary)]"
            )}
        >
            {active && <span aria-hidden="true" className={cn("h-1.5 w-1.5 rounded-full", dotClass)} />}
            {label}
            {count > 0 && <span className={pageCountBadgeClass}>{count}</span>}
        </button>
    );
}
