import { randomUUID } from "node:crypto";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ChevronLeft, ChevronRight, Download } from "lucide-react";
import { deskMutation, deskViewer } from "@/lib/deskActions";
import { deskPage } from "@/lib/deskInput";
import { DeskField } from "@/components/operations/DeskForm";
import { DeskAction } from "@/components/operations/DeskAction";
import { translateOwnedText } from "@/lib/i18n";
import { LANGUAGE_TAGS } from "@/lib/i18n/language";
import { financialCalendarDate } from "@/lib/feeReceiptDates";
import { dashboardDateOffset } from "@/lib/dashboardMath";
import { FORM_LIMITS } from "@/lib/formValidation";
import { AppButton, appActionClassName } from "@/components/ui/AppButton";
import { Badge } from "@/components/ui/Badge";
import { AppPanel } from "@/components/ui/AppPanel";
import { RecordListPage, RecordListState, RecordListSurface } from "@/components/ui/RecordList";
import { BranchExpenseService, expenseCategories } from "@/services/branchExpense.service";

type Query = { month?: string; page?: string; source?: string; cashPage?: string; billPage?: string };

export default async function ExpenseRegister({ params, searchParams }: {
    params: Promise<{ branchId: string }>; searchParams: Promise<Query>;
}) {
    const { branchId } = await params;
    const { user, access } = await deskViewer(branchId);
    if (!access.permissions.view_payments) notFound();
    const query = await searchParams;
    const page = deskPage(query.page);
    const cashPage = deskPage(query.cashPage);
    const billPage = deskPage(query.billPage);
    const source = query.source === "receipts" || query.source === "legacy" ? query.source : undefined;
    const month = query.month && /^\d{4}-(0[1-9]|1[0-2])$/.test(query.month) ? query.month : undefined;
    const result = await BranchExpenseService.report(user.id, branchId, month, page, false, source, cashPage, billPage);
    const t = (text: string) => translateOwnedText(result.interfaceLanguage, text);
    const locale = LANGUAGE_TAGS[result.interfaceLanguage];
    const money = new Intl.NumberFormat(locale, { style: "currency", currency: "INR", maximumFractionDigits: 0 });
    const monthLabel = new Intl.DateTimeFormat(locale, { month: "long", year: "numeric", timeZone: "UTC" });
    const period = monthLabel.format(new Date(result.month + "-01"));
    const current = result.today.slice(0, 7);
    const canRecord = access.canWrite && access.permissions.manage_branch;
    const lastPaidDate = result.month === current ? result.today : dashboardDateOffset(result.nextMonth + "-01", -1);
    const dateLabel = (day: Date) => financialCalendarDate(day.toISOString().slice(0, 10), result.interfaceLanguage);
    const url = "?month=" + result.month;
    const billsUrl = url + "&billPage=";
    const details = url + "&page=" + page + "&source=";
    const metrics = [
        { label: "Student fees collected", amount: result.collected },
        { label: "Paid expenses", amount: result.paid },
        { label: "Cash surplus from recorded activity", amount: result.surplus },
    ];

    async function add(form: FormData) {
        "use server";
        return deskMutation(branchId, "expenses", actor => BranchExpenseService.record(actor, branchId, Object.fromEntries(form)));
    }
    async function reverse(form: FormData) {
        "use server";
        return deskMutation(branchId, "expenses", actor => BranchExpenseService.reverse(actor, branchId, Object.fromEntries(form)));
    }

    return <RecordListPage eyebrow={t("Fees")} title={t("Branch expenses")}
        description={t("Compare fees received with bills paid in the selected month. Reversed entries are excluded.")}
        actions={<>
            {canRecord && <DeskAction label="Add expense" key={result.month}
                action={add} submit="Record paid expense" variant="primary" followPaidMonth
                description={t("Record a bill you have already paid. This does not send money.")}>
                <input type="hidden" name="id" value={randomUUID()} />
                <DeskField name="category" label="Expense category" required>
                    {expenseCategories.map(category => <option key={category} value={category}>{t(category)}</option>)}
                </DeskField>
                <div className="grid gap-4 sm:grid-cols-2">
                    <DeskField name="amount" label="Paid amount (₹)" type="number" min="1" max={String(FORM_LIMITS.moneyMax)} required />
                    <DeskField name="paidOn" label="Paid on" type="date"
                        defaultValue={result.month === current ? result.today : ""} max={result.today} required />
                </div>
                <DeskField name="note" label="Note" maxLength={240} />
            </DeskAction>}
            <a className={appActionClassName()} href={"/api/branches/" + branchId + "/expenses/export" + url}>
                <Download size={15} aria-hidden="true" />{t("Download expense CSV")}
            </a>
            <Link className={appActionClassName("quiet")} href={"/branch/" + branchId + "/payments"}>{t("Payments")}</Link>
        </>}>
        <AppPanel density="compact" contentClassName="grid gap-4" title={
            <span className="flex flex-wrap items-center gap-2">
                <Link className={appActionClassName()} href={"?month=" + result.previousMonth} aria-label={t("Previous month")}>
                    <ChevronLeft size={16} aria-hidden />
                </Link>
                <span>{period}</span>
                {result.month < current && <Link className={appActionClassName()} href={"?month=" + result.nextMonth} aria-label={t("Next month")}>
                    <ChevronRight size={16} aria-hidden />
                </Link>}
                {result.month !== current && <Link className={appActionClassName("quiet")} href={"?month=" + current}>{t("This month")}</Link>}
            </span>
        } action={
            <form className="flex flex-wrap items-center gap-2">
                <input type="month" name="month" key={result.month} aria-label={t("Month")} defaultValue={result.month} max={current}
                    className="min-h-11 max-w-full rounded-lg border border-borderSubtle bg-surface px-3 text-sm" required />
                <AppButton type="submit" density="compact">{t("Show month")}</AppButton>
            </form>}>
            <dl className="grid gap-2 sm:grid-cols-3">
                {metrics.map(({ label, amount }, index) => <div key={label}
                    className="flex flex-wrap items-center justify-between gap-2 rounded-lg bg-app p-4 sm:grid sm:content-between">
                    <dt className="text-sm text-textSecondary">{t(label)}</dt>
                    <dd className={`text-xl font-semibold tabular-nums ${index === 2 ? amount < 0 ? "text-danger" : "text-primary" : ""}`}>
                        {money.format(amount)}
                    </dd>
                </div>)}
            </dl>
            <div className="flex flex-wrap items-center gap-1.5">
                {(["receipts", "legacy"] as const).map(kind => <Link key={kind}
                    className={appActionClassName(source === kind ? "primary" : "secondary")}
                    href={source === kind ? url + "&page=" + page : details + kind} aria-expanded={source === kind}>
                    {t(kind === "receipts" ? "Fee receipts" : "Dated historical payments")}
                </Link>)}
            </div>
            {source && <section aria-label={t("Student fees collected")} className="grid gap-2 text-sm">
                <h2 className="font-semibold">{t(source === "receipts" ? "Fee receipts" : "Dated historical payments")}</h2>
                {!result.cashRows.length && <p>{t("No payments in this view.")}</p>}
                <ul className="divide-y divide-borderSubtle">{result.cashRows.map((row, index) =>
                    <li key={index} className="flex flex-wrap justify-between gap-2 py-2">
                        <span>{financialCalendarDate(row.at, result.interfaceLanguage, result.timezone)} · {row.reference}</span>
                        <strong>{money.format(row.amount)}</strong>
                    </li>)}</ul>
                <div className="flex gap-3">
                    {cashPage > 1 && <Link className={appActionClassName()} href={details + source + "&cashPage=" + (cashPage - 1)}>{t("Previous page")}</Link>}
                    {result.moreCash && <Link className={appActionClassName()} href={details + source + "&cashPage=" + (cashPage + 1)}>{t("Next page")}</Link>}
                </div>
            </section>}
        </AppPanel>
        {canRecord && result.month <= current && <AppPanel id="monthly-bills" density="compact" title={t("Monthly bills")}
            description={result.bills.length ? translateOwnedText(result.interfaceLanguage,
                "Reuse a bill from {month}. Only record it after you have paid it.",
                { month: monthLabel.format(new Date(result.previousMonth + "-01")) }) : undefined}
            contentClassName="divide-y divide-borderSubtle py-1">
            {!result.bills.length && <p className="py-3 text-sm text-textSecondary">
                {t(billPage > 1 ? "No more bills." : "No paid bills from the previous month. Add an expense to reuse it next month.")}
            </p>}
            {result.bills.map(bill => {
                const paid = bill.recorded;
                const warning = !paid && bill.similar;
                return <article key={bill.id} className="grid min-w-0 grid-cols-[1fr_auto] items-center gap-3 py-3 text-sm sm:grid-cols-[1fr_auto_auto]">
                    <div className="grid min-w-0 gap-1">
                        <h3 className="font-semibold">{t(bill.category)}</h3>
                        <p className="break-words text-xs text-textSecondary">{dateLabel(bill.paidOn)}{bill.note && " · " + bill.note}</p>
                        {warning && <p className="text-xs text-textSecondary">{t("A similar expense is already in the register. Check before recording another.")}</p>}
                    </div>
                    <strong className="tabular-nums">{money.format(bill.amount)}</strong>
                    <div className="col-span-2 sm:col-span-1 sm:justify-self-end">
                        {paid ? paid.reversedAt ? <Badge>{t("Reversed")}</Badge> :
                            <Badge variant="success">{t("Recorded")} · {money.format(paid.amount)} · {dateLabel(paid.paidOn)}</Badge>
                            : <DeskAction label="Review bill" submit="Record paid expense" action={add}
                                description={t(bill.category) + " · " + period}
                                destination={billsUrl + billPage + "#monthly-bills"}>
                                <input type="hidden" name="sourceId" value={bill.id} />
                                <p className="text-sm text-textSecondary">{t("Check the new amount, date and note. No money will be sent.")}</p>
                                {warning && <p className="text-sm font-medium">{t("A similar expense is already in the register. Check before recording another.")}</p>}
                                <div className="grid gap-4 sm:grid-cols-2">
                                    <DeskField name="amount" label="Paid amount (₹)" type="number" min="1" max={String(FORM_LIMITS.moneyMax)}
                                        defaultValue={String(bill.amount)} required />
                                    <DeskField name="paidOn" label="Paid on" type="date" min={result.month + "-01"} max={lastPaidDate}
                                        defaultValue={result.month === current ? result.today : ""} required />
                                </div>
                                <DeskField name="note" label="Note" maxLength={240} defaultValue={bill.note} />
                            </DeskAction>}
                    </div>
                </article>;
            })}
            {(billPage > 1 || result.moreBills) && <nav aria-label={t("Monthly bills")} className="flex gap-3 py-3">
                {billPage > 1 && <Link className={appActionClassName()} href={billsUrl + (billPage - 1) + "#monthly-bills"}>{t("Previous page")}</Link>}
                {result.moreBills && <Link className={appActionClassName()} href={billsUrl + (billPage + 1) + "#monthly-bills"}>{t("Next page")}</Link>}
            </nav>}
        </AppPanel>}
        <RecordListSurface label={t("Branch expenses")} toolbar={<h2 className="font-semibold">{t("Expense register")} · {period}</h2>}
            footer={(page > 1 || result.more) && <nav aria-label={t("Expense register pages")} className="flex gap-3">
                {page > 1 && <Link className={appActionClassName()} href={url + "&page=" + (page - 1)}>{t("Previous page")}</Link>}
                {result.more && <Link className={appActionClassName()} href={url + "&page=" + (page + 1)}>{t("Next page")}</Link>}
            </nav>}>
            {!result.rows.length && <RecordListState kind="empty" title="No expenses recorded this month." />}
            <div className="divide-y divide-borderSubtle">
                {result.rows.map(row => {
                    const date = dateLabel(row.paidOn);
                    return <article key={row.id} className="grid items-center gap-3 px-2 py-4 sm:grid-cols-[1fr_auto_9rem]">
                        <div className="grid min-w-0 gap-1 text-sm">
                            <h3 className="flex flex-wrap items-center gap-2 font-semibold">{t(row.category)}
                                {row.reversedAt && <Badge>{t("Reversed")}</Badge>}
                            </h3>
                            <p className="text-xs text-textSecondary">{date} · {row.actor.name ?? t("Branch staff")}</p>
                            {row.note && <p className="break-words">{row.note}</p>}
                            {row.reversedAt && <p className="break-words text-textSecondary">{t("Reversed")} · {row.reversal?.name} · {row.reason}</p>}
                        </div>
                        <strong className={"tabular-nums " + (row.reversedAt ? "text-textSecondary line-through" : "")}>{money.format(row.amount)}</strong>
                        <div className="sm:justify-self-end">
                            {!row.reversedAt && access.canWrite && access.isOwner && <DeskAction label="Reverse entry" variant="quiet"
                                action={reverse} submit="Confirm reversal" danger description={t(row.category) + " · " + money.format(row.amount) + " · " + date}>
                                <p className="text-sm">{t("This removes the amount from the monthly total and keeps the original entry for reference.")}</p>
                                <input type="hidden" name="id" value={row.id} />
                                <DeskField name="reason" label="Reason" maxLength={240} required />
                            </DeskAction>}
                        </div>
                    </article>;
                })}
            </div>
        </RecordListSurface>
    </RecordListPage>;
}
