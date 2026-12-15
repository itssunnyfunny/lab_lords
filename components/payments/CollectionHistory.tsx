"use client";
import { DateField } from "@/components/ui/DateField";
import { dashboardToday } from "@/lib/dashboardMath";
import { useTranslation } from "@/components/settings/LocalizedText";
import { useCallback, useEffect, useRef, useState } from "react";
import { AppButton, AppPanel, Dialog } from "@/components/ui";
import { StudentMark } from "@/components/ui/StudentMark";
import { Badge } from "@/components/ui/Badge";
import { formControlClass, formErrorBannerClass, formLabelClass } from "@/components/ui/formSurface";
import { pageGridCardClass, pageMutedTextClass, pageSubtleTextClass } from "@/components/ui/pageSurface";
import { useUserPreferences } from "@/components/settings/UserPreferencesApplier";
import { cn } from "@/lib/utils";
import { feeCollections } from "@/lib/api/feeCollections";
import type { FeeCollectionView } from "@/lib/feeCollections";
import { FeeReceipt } from "./FeeReceipt";
import { receiptCollectedAt } from "@/lib/feeReceiptDates";

export function CollectionHistory({ branchId, studentId, owner = false, refreshKey = 0, targetCollectionId }: {
    branchId: string; studentId?: string; owner?: boolean; refreshKey?: number; targetCollectionId?: string | null;
}) {
    const t = useTranslation();
    const { formatNumber, interfaceLanguage } = useUserPreferences();
    const [rows, setRows] = useState<FeeCollectionView[]>([]);
    const [search, setSearch] = useState("");
    const [month, setMonth] = useState("");
    const [cursor, setCursor] = useState<string | null>(null);
    const [error, setError] = useState("");
    const [loading, setLoading] = useState(false);
    const [selected, setSelected] = useState<FeeCollectionView | null>(null);
    const [targetError, setTargetError] = useState("");
    const [targetAttempt, setTargetAttempt] = useState(0);
    const [correction, setCorrection] = useState<FeeCollectionView | null>(null);
    const [correctionError, setCorrectionError] = useState("");
    const [reason, setReason] = useState("");
    const [voiding, setVoiding] = useState(false);
    const requestVersion = useRef(0);
    useEffect(() => {
        if (!targetCollectionId) return;
        let cancelled = false;
        feeCollections.get(branchId, targetCollectionId).then(receipt => { if (!cancelled) { setSelected(receipt); setTargetError(""); } }).catch(() => { if (!cancelled) setTargetError("Unable to retrieve the receipt. Retry View receipt; the collection remains recorded."); });
        return () => { cancelled = true; };
    }, [branchId, targetCollectionId, targetAttempt]);
    const load = useCallback(async (after?: string) => {
        const version = ++requestVersion.current;
        setLoading(true); setError("");
        try {
            const result = await feeCollections.list(branchId, { ...(studentId ? { studentId } : {}), search, month, ...(after ? { cursor: after } : {}) });
            if (version !== requestVersion.current) return;
            setRows(previous => after ? [...previous, ...result.items] : result.items); setCursor(result.nextCursor);
        } catch (err) { if (version === requestVersion.current) setError(err instanceof Error ? err.message : "Unable to load collection history"); }
        finally { if (version === requestVersion.current) setLoading(false); }
    }, [branchId, studentId, search, month]);
    useEffect(() => { const timer = setTimeout(() => void load(), 250); return () => clearTimeout(timer); }, [load, refreshKey]);
    useEffect(() => { const refresh = () => void load(); window.addEventListener("fee-collection-changed", refresh); return () => window.removeEventListener("fee-collection-changed", refresh); }, [load]);
    async function voidCollection() {
        if (!correction || voiding) return;
        setVoiding(true); setCorrectionError("");
        try {
            await feeCollections.void(branchId, correction.id, reason);
            setCorrection(null); setReason(""); await load(); window.dispatchEvent(new Event("fee-collection-changed"));
        } catch (err) { setCorrectionError(err instanceof Error ? err.message : "Correction could not be confirmed. Retry safely."); }
        finally { setVoiding(false); }
    }
    async function openReceipt(id: string) {
        try { setSelected(await feeCollections.get(branchId, id)); }
        catch { setError("Unable to retrieve the receipt. Retry View receipt; the collection remains recorded."); }
    }
    return <>
        {targetError && <div role="alert" className={cn("flex flex-wrap items-center gap-3 p-3 text-sm", formErrorBannerClass)}><span>{t.error(targetError)}</span><AppButton variant="secondary" density="compact" onClick={() => setTargetAttempt(current => current + 1)}>{t("Retry")}</AppButton></div>}
        <AppPanel className="ui-collection-history" density="compact" padding="none" title={t("Collections & receipts")}
            description={t("Each instalment has its own receipt. Historical and imported payments without a generated receipt remain in fee history.")}
            aria-busy={loading || undefined}>
            <div className="ui-record-toolbar" data-workspace-filter>
                <label className={cn("block min-w-0 flex-1 space-y-1 sm:min-w-64", formLabelClass)}>
                    {t("Search student, receipt or reference")}
                    <input type="search" className={`${formControlClass} min-h-11 w-full px-3`} value={search} maxLength={100} onChange={e => setSearch(e.target.value)} />
                </label>
                <DateField type="month" label={t("Collection month")} value={month} onValueChange={setMonth}
                    placeholder={t("All months")} aria-description={month ? undefined : t("All months")}
                    today={dashboardToday(new Date(), "Asia/Kolkata")} />
            </div>
            <div className="ui-record-results">
                <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
                    {error && <div role="alert" className={cn("col-span-full flex flex-wrap items-center gap-3 p-3 text-sm", formErrorBannerClass)}>
                        <span>{t.error(error)}</span><AppButton variant="secondary" density="compact" onClick={() => void load()}>{t("Retry")}</AppButton>
                    </div>}
                    {rows.map(row => <article key={row.id} className={cn(pageGridCardClass, "ui-record-card")}>
                        <div className="ui-record-card-identity">
                            <StudentMark name={row.snapshot.studentName} />
                            <div className="min-w-0 flex-1">
                                <p className="ui-record-card-name">{row.snapshot.studentName}</p>
                                <p className="ui-record-card-meta break-all">{row.receiptNumber}</p>
                            </div>
                            {row.voidedAt && <Badge variant="danger">{t("VOID")}</Badge>}
                        </div>
                        <div className="ui-record-card-context">
                            <span>{t("{toLocaleString2} · Recorded by {recordedBy}", { toLocaleString2: receiptCollectedAt(row.snapshot.collectedAt, interfaceLanguage), recordedBy: row.snapshot.recordedBy })}</span>
                        </div>
                        <div className="ui-record-card-summary">
                            <p className="ui-record-card-due">{formatNumber(row.amount, { style: "currency", currency: "INR", maximumFractionDigits: 0 })}</p>
                            <p className={pageMutedTextClass}>{t.owned(row.method.replaceAll("_", " "))}</p>
                            {row.reference && <p className={cn("mt-1 break-words", pageSubtleTextClass)}>{t("Reference:")} {row.reference}</p>}
                            <div className="mt-3 flex flex-wrap gap-2">
                                <AppButton variant="secondary" density="compact" onClick={() => void openReceipt(row.id)}>{t("View receipt")}</AppButton>
                                {owner && !row.voidedAt && <AppButton variant="quiet" density="compact" onClick={() => { setCorrection(row); setReason(""); setCorrectionError(""); }}>{t("Correct / void")}</AppButton>}
                            </div>
                        </div>
                    </article>)}
                    {loading && <p role="status" className={cn("col-span-full text-sm", pageMutedTextClass)}>{t("Loading collections…")}</p>}
                    {!loading && !error && rows.length === 0 && <p className={cn("col-span-full py-10 text-center text-sm", pageMutedTextClass)}>{t("No collections in this view.")}</p>}
                </div>
            </div>
            {cursor && <div className="ui-record-footer flex justify-center"><AppButton variant="secondary" density="compact" disabled={loading} onClick={() => void load(cursor)}>{t("Load more collections")}</AppButton></div>}
        </AppPanel>
        {selected && <Dialog open density="compact" title={t("Fee payment receipt")} onClose={() => setSelected(null)} className="max-w-2xl"><FeeReceipt branchId={branchId} collection={selected} /></Dialog>}
        {correction && <Dialog open density="compact" languagePlacement="header" title={t("Void mistaken collection")} onClose={() => setCorrection(null)} closeDisabled={voiding}
            className="ui-void-collection"
            description={t("This corrects the app record. It does not return cash or initiate a provider refund. The receipt and reason remain in history.")}
            footer={<>
                <AppButton variant="secondary" density="compact" disabled={voiding} onClick={() => setCorrection(null)}>{t("Cancel")}</AppButton>
                <AppButton variant="danger" density="compact" disabled={!reason.trim()} isLoading={voiding} onClick={() => void voidCollection()}>{t("Void collection")}</AppButton>
            </>}>
            <div className="ui-fee-review mb-3 space-y-1 text-sm [overflow-wrap:anywhere]">
                <p className="font-semibold">{correction.snapshot.studentName}</p>
                <p>{t("Receipt: {number}", { number: correction.receiptNumber })}</p>
                <p>{receiptCollectedAt(correction.snapshot.collectedAt, interfaceLanguage)} · {t.owned(correction.method.replaceAll("_", " "))}</p>
                <p className="text-lg font-semibold tabular-nums">{formatNumber(correction.amount, { style: "currency", currency: "INR", maximumFractionDigits: 0 })}</p>
            </div>
            <label className={cn("block space-y-1", formLabelClass)}>{t("Required reason")}
                <textarea className={`${formControlClass} min-h-24 w-full p-3`} required disabled={voiding} maxLength={1000} value={reason} onChange={e => setReason(e.target.value)} />
            </label>
            {correctionError && <p role="alert" className={cn("mt-3 p-3 text-sm", formErrorBannerClass)}>{t.error(correctionError)}</p>}
        </Dialog>}
    </>;
}
