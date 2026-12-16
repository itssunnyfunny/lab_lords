"use client";
import { receiptFeeLabel, studentFeeLabel } from "@/lib/studentFeeLabel";
import { useEffect, useLayoutEffect, useMemo, useRef, useState, type FormEvent } from "react";
import { Check, ChevronRight, Download, Search, X } from "lucide-react";
import { useTranslation } from "@/components/settings/LocalizedText";
import { useUserPreferences } from "@/components/settings/UserPreferencesApplier";
import { feeCollections } from "@/lib/api/feeCollections";
import { AppSelect } from "@/components/ui/AppSelect";
import type { StudentListItem } from "@/lib/api/students";
import type { PaymentListItem } from "@/lib/api/payments";
import type { FeeCollectionView } from "@/lib/feeCollections";
import { downloadFeeReceipt, feeReceiptFile } from "@/lib/feeReceiptPdf";
import { financialCalendarDate, receiptCollectedAt, receiptPeriodDate } from "@/lib/feeReceiptDates";
import { remainingFee, reviewFee } from "@/lib/feeBalance";
import { BasicDialog } from "./BasicDialog";
import { matchesStudentSearch } from "./studentSearch";
import { StudentMark } from "@/components/ui/StudentMark";

export function useBasicFormat() {
    const { formatNumber, formatDate, interfaceLanguage, timezone } = useUserPreferences();
    return { money: (amount: number) => formatNumber(amount, { style: "currency", currency: "INR", maximumFractionDigits: 0 }), date: formatDate, feeDate: (value: Date | string | number) => financialCalendarDate(value, interfaceLanguage, timezone) };
}

type HistoryProps = {
    branchId: string;
    studentId?: string;
    revision: number;
    onReceipt: (receipt: FeeCollectionView) => void;
};

type FeeAccount = {
    id: string;
    name: string;
    phone?: string | null;
    fees: PaymentListItem[];
    balance: number;
    oldest?: PaymentListItem;
    overdue: number;
};

function oldestFirst(a: PaymentListItem, b: PaymentListItem) {
    return new Date(a.dueDate).getTime() - new Date(b.dueDate).getTime() || a.id.localeCompare(b.id);
}

function feeLabel(fee: PaymentListItem, translate: (text: string) => string) {
    return fee.type === "LOCKER_RENT"
        ? receiptFeeLabel(fee.type, fee.lockerRental?.locker.label, translate)
        : translate(studentFeeLabel(fee.type));
}

function groupFees(fees: PaymentListItem[], students: StudentListItem[], fallbackName: string) {
    const roster = new Map(students.map(student => [student.id, student]));
    const accounts = new Map<string, FeeAccount>();
    for (const fee of fees) {
        const id = fee.studentId;
        let account = accounts.get(id);
        if (!account) {
            const student = roster.get(id);
            account = {
                id, name: fee.student?.name ?? student?.name ?? fallbackName, phone: fee.student?.phone ?? student?.phone,
                fees: [], balance: 0, overdue: 0,
            };
            accounts.set(id, account);
        }
        account.fees.push(fee);
        const due = remainingFee(fee);
        if (due > 0) {
            account.balance += due;
            if (fee.isOverdue) account.overdue += due;
            if (!account.oldest || oldestFirst(fee, account.oldest) < 0) account.oldest = fee;
        }
    }
    return Array.from(accounts.values()).sort((a, b) => {
        if (a.oldest && b.oldest) return oldestFirst(a.oldest, b.oldest);
        if (a.oldest || b.oldest) return a.oldest ? -1 : 1;
        return a.name.localeCompare(b.name);
    });
}

export function BasicFees({ fees, students, collectedThisMonth, disabled, onRecord, ...history }: HistoryProps & {
    fees: PaymentListItem[];
    students: StudentListItem[];
    collectedThisMonth?: number;
    disabled: boolean;
    onRecord: (studentId: string) => void;
}) {
    const t = useTranslation();
    const { money, feeDate } = useBasicFormat();
    const [query, setQuery] = useState("");
    const [filter, setFilter] = useState<"All" | "Due" | "Overdue">("All");
    const [limit, setLimit] = useState(50);
    const accounts = useMemo(() => groupFees(fees, students, t("Student")), [fees, students, t]);
    const matches = accounts.filter(matchesStudentSearch(query));
    const groups = {
        All: matches,
        Due: matches.filter(account => account.balance > 0),
        Overdue: matches.filter(account => account.overdue > 0),
    };
    const results = groups[filter];
    function search(value: string) {
        setQuery(value);
        setLimit(50);
    }

    return <>
        <section className="bp-fee-accounts">
            <div className="bp-fee-summary">
                <div><span>{t.owned("Left to collect")}</span><strong>{money(accounts.reduce((sum, item) => sum + item.balance, 0))}</strong></div>
                {collectedThisMonth != null && <div><span>{t.owned("Received this month")}</span><strong>{money(collectedThisMonth)}</strong></div>}
            </div>
            <div className="bp-list-panel">
                <div className="bp-roster-tools" data-workspace-filter="">
                    <div className="bp-search">
                        <Search size={18} aria-hidden="true" />
                        <input aria-label={t.owned("Search fees")} placeholder={t.owned("Name or phone")} value={query} onChange={event => search(event.target.value)} />
                        {query && <button type="button" aria-label={t("Clear search")} onClick={() => search("")}><X size={18} aria-hidden="true" /></button>}
                    </div>
                    <div className="bp-roster-filters" role="group" aria-label={t("Fee status")}>
                        {(["All", "Due", "Overdue"] as const).map(value =>
                            <button type="button" key={value} aria-pressed={filter === value} onClick={() => { setFilter(value); setLimit(50); }}>
                                {t(value)} <span>{groups[value].length}</span>
                            </button>
                        )}
                    </div>
                </div>
                {results.slice(0, limit).map(account =>
                    <article className="bp-fee-row" key={account.id}>
                        <div className="bp-account-person">
                            <StudentMark className="bp-avatar" name={account.name} />
                            <div><strong>{account.name}</strong>{account.phone && <small>{account.phone}</small>}</div>
                        </div>
                        {account.oldest ? <>
                            <div className="bp-account-balance">
                                <strong><span>{t.owned("Total due")}</span> {money(account.balance)}</strong>
                                <div>
                                    {account.overdue > 0 && <small className="bp-fee-overdue">
                                        {t("Overdue")} {money(account.overdue)}
                                    </small>}
                                    <small>{t.owned("Oldest due date")} · {feeDate(account.oldest.dueDate)}</small>
                                </div>
                            </div>
                            <button type="button" className="bp-button bp-button-secondary" disabled={disabled} onClick={() => onRecord(account.id)}>
                                {t.owned("Record payment")}
                            </button>
                        </> : <span className="bp-fee-status is-paid"><Check size={16} aria-hidden="true" />{t.owned("No outstanding dues")}</span>}
                        <FeeDetails fees={account.fees} />
                    </article>
                )}
                {!results.length && <p role="status" className="bp-empty">{accounts.length ? t("No fees in this view") : t.owned("No student fees are waiting for payment.")}</p>}
                {results.length > limit && <button type="button" className="bp-button bp-fee-more" onClick={() => setLimit(value => value + 50)}>{t("Load more")}</button>}
            </div>
        </section>
        <BasicHistory {...history} />
    </>;
}

export function FeeDetails({ fees }: { fees: PaymentListItem[] }) {
    const t = useTranslation();
    const { money, feeDate } = useBasicFormat();
    const [open, setOpen] = useState(false);
    if (!fees.length) return null;
    return <details className="bp-fee-ledger" onToggle={event => setOpen(event.currentTarget.open)}>
        <summary><ChevronRight size={17} aria-hidden="true" />{t.owned("Fee balances and waivers")}</summary>
        {open && [...fees].sort((a, b) => Number(!!remainingFee(b)) - Number(!!remainingFee(a)) || oldestFirst(a, b)).map(fee => {
            const paid = fee.ledgerBacked ? fee.collectedAmount : fee.status === "PAID" ? fee.amount : 0;
            const waived = fee.ledgerBacked ? fee.waivedAmount : fee.status === "WAIVED" ? fee.amount : 0;
            return <div className="bp-ledger-entry" key={fee.id}>
                <div>
                    <strong>{feeLabel(fee, t.owned)}</strong>
                    <div className="ui-fee-state">
                        <span>{t(fee.status === "DUE" ? "Due" : fee.status === "PAID" ? "Paid" : "Waived")}</span>
                        {fee.status === "DUE" && paid > 0 && <span>{t("Partially paid")}</span>}
                        {fee.isOverdue && <span>{t("Overdue")}</span>}
                    </div>
                    <small>{t("Due date")} · {feeDate(fee.dueDate)}</small>
                    {!fee.ledgerBacked && fee.status !== "DUE" && <small>{t("Historical record · no generated receipt")}</small>}
                    {fee.periodStart && fee.periodEnd && <small>{t("Fee period")} · {feeDate(fee.periodStart)} – {feeDate(fee.periodEnd)}</small>}
                </div>
                <dl>
                    <div><dt>{t.owned("Billed")}</dt><dd>{money(fee.amount)}</dd></div>
                    <div><dt>{t("Paid")}</dt><dd>{money(paid)}</dd></div>
                    <div><dt>{t("Waived")}</dt><dd>{money(waived)}</dd></div>
                    <div><dt>{t("Remaining due")}</dt><dd>{money(remainingFee(fee))}</dd></div>
                </dl>
            </div>;
        })}
    </details>;
}

type Method = "CASH" | "UPI" | "BANK_TRANSFER";
type PaymentDraft = { selected: Set<string>; amount: string | null; method: Method };
const selectionLimit = 100;

function methodLabel(value: string, translate: (text: string) => string) {
    if (value === "CASH") return translate("Cash");
    if (value === "BANK_TRANSFER") return translate("Bank transfer");
    return value;
}

export function BasicPaymentForm({ name, fees, pending, locked, error, onRecord, onClose, onDirtyChange, onRecover }: {
    name: string; fees: PaymentListItem[]; pending: boolean; locked: boolean; error: string;
    onRecord: (amount: number, method: Method, ids: string[]) => void;
    onClose: () => void; onDirtyChange: (dirty: boolean) => void; onRecover?: () => void;
}) {
    const t = useTranslation();
    const { money, feeDate } = useBasicFormat();
    const dues = fees.filter(fee => remainingFee(fee) > 0).sort(oldestFirst);
    const defaults = dues.slice(0, selectionLimit);
    // A background refresh may replace a selected fee, even if the total stays the same.
    // Keep the cashier's typed amount and review the current balances in allocation order.
    const balances = JSON.stringify(dues.map(reviewFee));
    const [reviewed, setReviewed] = useState(balances);
    const changed = balances !== reviewed;
    const [draft, setDraft] = useState<PaymentDraft>(() => ({
        selected: new Set(defaults.map(fee => fee.id)), amount: null, method: "CASH",
    }));
    const selected = dues.filter(fee => draft.selected.has(fee.id));
    const balance = selected.reduce((sum, fee) => sum + remainingFee(fee), 0);
    const outstanding = dues.reduce((sum, fee) => sum + remainingFee(fee), 0);
    // Only the suggested full payment follows the selection. Keep typed instalments intact.
    const amount = draft.amount ?? (balance ? String(balance) : "");
    const valid = Number.isSafeInteger(Number(amount)) && Number(amount) > 0 && Number(amount) <= Math.min(balance, 2147483647);
    const disabled = pending || locked;
    const phone = dues.find(fee => fee.student?.phone)?.student?.phone;

    function update(change: Partial<PaymentDraft>) {
        const next = { ...draft, ...change };
        setDraft(next);
        const defaultSelection = defaults.length === next.selected.size && defaults.every(fee => next.selected.has(fee.id));
        const defaultAmount = next.amount === null || next.amount === String(defaults.reduce((sum, fee) => sum + remainingFee(fee), 0));
        onDirtyChange(!defaultSelection || !defaultAmount || next.method !== "CASH");
    }
    function submit(event: FormEvent<HTMLFormElement>) {
        event.preventDefault();
        if (disabled || changed || !valid) return;
        onRecord(Number(amount), draft.method, selected.map(fee => fee.id));
    }

    return <BasicDialog title="Record a payment" onClose={onClose} pending={pending}>
        <form className="bp-payment-editor" onSubmit={submit}>
            <div className="bp-account-person">
                <StudentMark className="bp-avatar" name={name} />
                <div><strong>{name}</strong>{phone && <small>{phone}</small>}</div>
            </div>
            <fieldset disabled={disabled || dues.length === 0}>
                <legend>{t.owned("Amount left to pay")} <strong>{money(outstanding)}</strong></legend>
                <div className="bp-payment-choices">
                    {dues.map(fee => {
                        const checked = draft.selected.has(fee.id);
                        return <label key={fee.id}>
                            <input type="checkbox" checked={checked} disabled={!checked && selected.length >= selectionLimit}
                                onChange={() => {
                                    const ids = new Set(selected.map(item => item.id));
                                    if (checked) ids.delete(fee.id);
                                    else ids.add(fee.id);
                                    update({ selected: ids });
                                }} />
                            <span>
                                {feeLabel(fee, t.owned)}
                                <small>{fee.isOverdue ? t("Overdue") : t("Due")} · {feeDate(fee.dueDate)}</small>
                                {fee.type !== "ADMISSION" && fee.periodStart && fee.periodEnd &&
                                    <small>{feeDate(fee.periodStart)} – {feeDate(fee.periodEnd)}</small>}
                            </span>
                            <strong>{money(remainingFee(fee))}</strong>
                        </label>;
                    })}
                </div>
                {dues.length > 1 && <>
                    <p className="bp-payment-total">{t.owned("Selected dues")} <strong>{money(balance)}</strong></p>
                    <small>{dues.length > selectionLimit
                        ? t("Select up to 100 existing dues · oldest selected fee receives money first")
                        : t.owned("The oldest selected fee is paid first.")}</small>
                </>}
                <div className="bp-payment-fields">
                    <label>{t.owned("Amount received")}
                        <span className="bp-money-input"><span>₹</span>
                            <input name="amount" aria-label={t.owned("Amount received")} type="number" inputMode="numeric"
                                min="1" max={balance} step="1" value={amount} onChange={event => update({ amount: event.target.value })}
                                aria-invalid={!valid} required data-dialog-initial-focus />
                        </span>
                    </label>
                    <AppSelect label={t.owned("Received by")} name="method" disabled={disabled} value={draft.method}
                        options={["CASH", "UPI", "BANK_TRANSFER"].map(value => ({ value, label: methodLabel(value, t.owned) }))}
                        onValueChange={value => update({ method: value as Method })} />
                </div>
                <div aria-live="polite">
                    {!dues.length && !locked ? <p>{t.owned("No outstanding dues")}</p>
                        : !valid && !locked ? <p className="bp-error">{balance ? t("Enter a positive whole-rupee amount within the selected balance.") : t.owned("Choose at least one fee.")}</p>
                        : valid && <p className="bp-payment-total">{t.owned("Balance after payment")} <strong>{money(outstanding - Number(amount))}</strong></p>}
                </div>
                <small>{t.owned("Record money you have already received.")} {t.owned("A part payment is fine. We’ll keep track of the rest.")}</small>
            </fieldset>
            {!disabled && changed && dues.length > 0 && <>
                <p className="bp-warning" role="alert">{t("The unpaid fees changed. Review the current balance and confirm again.")}</p>
                <button type="button" className="bp-button bp-button-secondary" onClick={() => setReviewed(balances)}>
                    {t.owned("I reviewed the updated dues")}
                </button>
            </>}
            {error && <p role="alert" className="bp-error">{t.error(error)}</p>}
            {onRecover && !pending && <button type="button" className="bp-button bp-button-secondary" onClick={onRecover}>{t.owned("Check saved operation")}</button>}
            <footer className="bp-dialog-footer">
                <button className="bp-button bp-button-quiet" type="button" disabled={pending} onClick={onClose}>{t("Cancel")}</button>
                <button className="bp-button bp-button-primary" disabled={disabled || changed || !valid}><Check size={17} aria-hidden="true" />{t.owned(pending ? "Recording…" : "Record payment")}</button>
            </footer>
        </form>
    </BasicDialog>;
}

export function BasicReceipt({ branchId, receipt: initial, onClose }: { branchId: string; receipt: FeeCollectionView; onClose: () => void }) {
    const t = useTranslation();
    const { money } = useBasicFormat();
    const { documentLanguage, interfaceLanguage } = useUserPreferences();
    const [receipt, setReceipt] = useState(initial);
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState("");
    const snap = receipt.snapshot;
    // Closing the dialog or losing payment access must also cancel a late download.
    const downloadId = useRef(0);
    useLayoutEffect(() => () => { downloadId.current++; }, [branchId, initial.id]);

    async function download() {
        const id = ++downloadId.current;
        setBusy(true);
        setError("");
        try {
            const current = await feeCollections.get(branchId, receipt.id);
            if (id !== downloadId.current) return;
            setReceipt(current);
            const file = await feeReceiptFile(current, documentLanguage);
            if (id === downloadId.current) downloadFeeReceipt(file);
        } catch {
            if (id === downloadId.current) setError("Receipt action could not be completed. Your collection remains recorded. Retry the receipt action below.");
        } finally {
            if (id === downloadId.current) setBusy(false);
        }
    }

    return <BasicDialog title={receipt.voidedAt ? "Voided receipt" : "Fee receipt"} onClose={onClose}>
        <div className="bp-receipt bp-payment-receipt">
            {receipt.voidedAt && <div className="bp-warning">
                <strong>{t.owned("Voided receipt")} · {receiptCollectedAt(receipt.voidedAt, interfaceLanguage)}</strong>
                <div>{receipt.voidReason}</div>
            </div>}
            <div className="bp-collection-summary">
                <span>{t("Amount collected")}</span>
                <p className="bp-receipt-amount">{money(receipt.amount)}</p>
                <strong>{snap.studentName}</strong>
                <div>{snap.organizationName} · {snap.branchName}</div>
            </div>
            <dl>
                <div><dt>{t("Receipt")}</dt><dd>{receipt.receiptNumber}</dd></div>
                <div><dt>{t("Collection date")}</dt><dd>{receiptCollectedAt(snap.collectedAt, interfaceLanguage)}</dd></div>
                <div><dt>{t("Payment method")}</dt><dd>{methodLabel(receipt.method, t.owned)}</dd></div>
            </dl>
            <dl>
                {snap.allocations.map(row => <div key={row.paymentId}>
                    <dt>{row.type === "LOCKER_RENT" ? receiptFeeLabel(row.type, row.lockerLabel, t.owned) : t.owned(studentFeeLabel(row.type))}
                        <small>{receiptPeriodDate(row.periodStart, interfaceLanguage)} – {receiptPeriodDate(row.periodEnd, interfaceLanguage)}</small>
                    </dt>
                    <dd>{money(row.amount)}</dd>
                </div>)}
                <div><dt>{t.owned("Balance when recorded")}</dt><dd>{money(snap.remainingBalance)}</dd></div>
            </dl>
        </div>
        {error && <p role="alert" className="bp-error">{t.owned(error)}</p>}
        <footer className="bp-dialog-footer">
            <button disabled={busy} className="bp-button bp-button-secondary" onClick={() => void download()}><Download size={17} aria-hidden="true" />{t.owned("Download PDF")}</button>
            <button className="bp-button bp-button-primary" onClick={onClose}>{t("Done")}</button>
        </footer>
    </BasicDialog>;
}

export function BasicHistory({ branchId, studentId, revision, onReceipt }: HistoryProps) {
    // Each account and refresh starts with an empty list, even if its first request fails.
    return <HistoryList key={JSON.stringify([branchId, studentId, revision])} branchId={branchId} studentId={studentId} onReceipt={onReceipt} />;
}

function HistoryList({ branchId, studentId, onReceipt }: Omit<HistoryProps, "revision">) {
    const t = useTranslation();
    const { money } = useBasicFormat();
    const { interfaceLanguage } = useUserPreferences();
    const [items, setItems] = useState<FeeCollectionView[]>([]);
    const [cursor, setCursor] = useState<string | null>(null);
    const [request, setRequest] = useState<{ cursor?: string }>({});
    const [error, setError] = useState(false);
    const [loading, setLoading] = useState(true);

    useEffect(() => {
        let current = true;
        feeCollections.list(branchId, { ...(studentId ? { studentId } : {}), ...request })
            .then(page => {
                if (!current) return;
                setItems(previous => [...previous, ...page.items]);
                setCursor(page.nextCursor);
            })
            .catch(() => { if (current) setError(true); })
            .finally(() => { if (current) setLoading(false); });
        return () => { current = false; };
    }, [branchId, studentId, request]);

    return <section className="bp-history bp-collections">
        <h2>{t.owned("Payment history")}</h2>
        {items.map(item => <button type="button" className="bp-collection" key={item.id} onClick={() => onReceipt(item)}>
            <span>
                <strong>{item.snapshot.studentName}</strong>
                <small>{receiptCollectedAt(item.snapshot.collectedAt, interfaceLanguage)} · {methodLabel(item.method, t.owned)}</small>
                <small>{item.receiptNumber}</small>
            </span>
            <span className="bp-collection-action">
                <strong>{money(item.amount)}</strong>
                {item.voidedAt && <b>{t.owned("Voided")}</b>}
                <span>{t.owned("View receipt")}<ChevronRight size={16} aria-hidden="true" /></span>
            </span>
        </button>)}
        {loading && <p role="status">{t("Loading…")}</p>}
        {error && <p role="alert">{t.error("Unable to load payment history.")}</p>}
        {!loading && !error && !items.length && <p>{t.owned("No receipts recorded yet.")}</p>}
        {!loading && (error || cursor) && <button className="bp-button bp-fee-more" type="button" onClick={() => { setError(false); setLoading(true); setRequest(cursor ? { cursor } : {}); }}>
            {error ? t("Retry") : t("Load more")}
        </button>}
    </section>;
}
