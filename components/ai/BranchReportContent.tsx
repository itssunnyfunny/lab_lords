import Link from "next/link";
import { ArrowRight, Sparkles } from "lucide-react";
import type { BranchAIResponse, Priority } from "@/ai/contracts/branchReport";
import { useTranslation } from "@/components/settings/LocalizedText";
import { useUserPreferences } from "@/components/settings/UserPreferencesApplier";
import { AppPanel } from "@/components/ui";
import { Badge } from "@/components/ui/Badge";
import { pageMutedTextClass, pageProgressTrackClass } from "@/components/ui/pageSurface";
import { dashboardDateOffset, dashboardToday } from "@/lib/dashboardMath";
import { financialCalendarDate, financialDateTime } from "@/lib/feeReceiptDates";
import { LANGUAGE_TAGS } from "@/lib/i18n/language";
import { cn } from "@/lib/utils";

function Meter({ label, value, amount, total, muted = false }: {
    label: string; value: string; amount: number; total: number; muted?: boolean;
}) {
    return <div className="report-meter">
        <div className="mb-1.5 flex flex-wrap items-baseline justify-between gap-x-2 text-sm">
            <span className={pageMutedTextClass}>{label}</span>
            <strong className="font-semibold tabular-nums">{value}</strong>
        </div>
        <div aria-hidden="true" className={pageProgressTrackClass}>
            <div className={cn("h-full rounded-full bg-[color:var(--ui-form-accent)]", muted && "opacity-50")}
                style={{ width: total ? Math.min(100, amount / total * 100) + "%" : "0%" }} />
        </div>
    </div>;
}

export function BranchReportContent({ data, canAllocate, documentMode = false }: {
    data: BranchAIResponse; canAllocate?: boolean; documentMode?: boolean;
}) {
    const t = useTranslation(documentMode ? "document" : "interface");
    const preferences = useUserPreferences();
    const language = documentMode ? preferences.documentLanguage : preferences.interfaceLanguage;
    const { snapshot, report, meta } = data;
    const { fees, students, seats, collections, followUpsDue } = snapshot;
    const { health, priorities, commentary } = report;
    const today = dashboardToday(new Date(meta.asOf), meta.timezone);
    const day = (offset: number) => financialCalendarDate(dashboardDateOffset(today, offset), language);
    const range = (from: number, to: number) => day(from) + " – " + day(to);
    const inr = new Intl.NumberFormat(LANGUAGE_TAGS[language], { style: "currency", currency: "INR", maximumFractionDigits: 0 });
    const money = (value: number) => inr.format(value);
    const base = "/branch/" + encodeURIComponent(meta.branchId);
    const unused = seats.capacity - seats.used;
    const difference = collections.recent - collections.previous;
    const maxWeek = Math.max(collections.previous, collections.recent);
    const review: Record<Priority, { title: string; detail: string; path: string }> = {
        OVERDUE: {
            title: t("Check {amount} in overdue fees", { amount: money(fees.overdue) }),
            detail: t("{fees} fee(s) across {students} student(s). The oldest is {days} day(s) past grace.",
                { fees: fees.overdueFees, students: fees.overdueStudents, days: fees.oldestDaysBeyondGrace }),
            path: "overdue",
        },
        FOLLOW_UPS: {
            title: t("Review {count} scheduled follow-up(s)", { count: followUpsDue }),
            detail: t("These are still open and due by today. Check the latest payment before contacting anyone."),
            path: "follow-ups?filter=DUE",
        },
        SEATING: {
            title: t("Check seating for {count} active student(s)", { count: students.unseated }),
            detail: !seats.capacity ? t("No shift slots are configured.")
                : unused ? t("No seat assigned. Check shift times and availability before assigning a seat.")
                : t("No seat assigned. All configured slots are in use."),
            path: canAllocate ? "allocations" : "analytics",
        },
        UPCOMING: {
            title: t("Plan for {count} upcoming fee(s)", { count: fees.upcomingFees }),
            detail: t("{amount} is already recorded for {range}. Projected renewals are excluded.",
                { amount: money(fees.upcoming), range: range(1, 7) }),
            path: "renewals?filter=UPCOMING",
        },
        SHIFT_MIX: {
            title: t("Compare shifts before offering a seat"),
            detail: t("One shift is full. Check availability in the other shifts."),
            path: canAllocate ? "seats" : "analytics",
        },
    };
    const metrics = [
        [t("Outstanding through today"), money(fees.outstanding)],
        [t("Overdue portion"), money(fees.overdue)],
        [t("Due in the next 7 days"), money(fees.upcoming)],
        [t("Collected this month"), money(collections.month)],
    ];
    const heading = documentMode && <header>
        <h1>{t("AI Branch Report")}</h1>
        <p>{meta.branchName} · {t("Data as of {date}", { date: financialDateTime(meta.asOf, language, meta.timezone) })}</p>
        {data.hasPendingChanges && <p>{t("There are newer records. Refresh to include them.")}</p>}
    </header>;

    if (health === "EMPTY") return <>
        {heading}
        <AppPanel density="compact" title={t("No activity yet")}>
            <p className={cn("text-sm", pageMutedTextClass)}>{t("Add students or record fees to see the first branch summary.")}</p>
        </AppPanel>
    </>;

    const status = health === "URGENT" ? t("High priority") : health === "REVIEW" ? t("Review today") : t("On track");
    const urgentReason = health !== "URGENT" ? null : fees.overdueFees > 5
        ? t("More than five fees are past your grace period.")
        : t("More than 30% of active students have overdue fees.");
    const mostRoom = seats.shifts.reduce<(typeof seats.shifts)[number] | null>((best, shift) =>
        !best || shift.capacity - shift.used > best.capacity - best.used ? shift : best, null);
    const fallback = mostRoom && unused && students.unseated
        ? t("{shift} has {count} unused slot(s). Check availability before assigning a seat.",
            { shift: mostRoom.name, count: mostRoom.capacity - mostRoom.used })
        : fees.overdueFees
            ? t("{amount} of the outstanding balance is past the grace period.", { amount: money(fees.overdue) })
            : t("No overdue fees are recorded. Check upcoming fees and shift capacity below.");
    const [first, ...others] = priorities;
    const wideAmounts = metrics.some(([, amount]) => amount.length > 8);

    function reviewItem(code: Priority, lead = false) {
        const item = review[code];
        const content = <div className="min-w-0 flex-1">
            <h3 className={cn("font-semibold leading-6", lead ? "text-lg" : "text-sm")}>{item.title}</h3>
            <p className={cn("mt-1 text-pretty text-sm leading-5", pageMutedTextClass)}>{item.detail}</p>
            {code === "OVERDUE" && students.active > 0 && <p className={cn("mt-1 text-pretty text-[13px] leading-5", pageMutedTextClass)}>
                {t("Active students with overdue fees · {count} of {total}", { count: fees.activeOverdueStudents, total: students.active })}
            </p>}
            {code === "OVERDUE" && urgentReason && <p className="mt-1 text-sm font-semibold text-[color:var(--ui-tone-danger-text)]">
                {urgentReason}
            </p>}
        </div>;
        if (documentMode) return content;
        return <Link href={base + "/" + item.path} className="flex items-start gap-3 rounded-[inherit] p-4 hover:bg-[color:var(--ui-form-muted-surface-bg)] focus-visible:outline-offset-[-3px]">
            {content}
            <span aria-hidden="true" className={cn("grid shrink-0 place-items-center",
                lead ? "size-9 rounded-full bg-[color:var(--ui-form-accent)] text-[color:var(--ui-button-primary-text)]"
                    : "mt-1 text-[color:var(--ui-form-accent)]")}>
                <ArrowRight size={18} />
            </span>
        </Link>;
    }

    return <div className="space-y-4 [overflow-wrap:anywhere]">
        {heading}
        <div className="report-grid grid gap-4 md:grid-cols-[1.2fr_1fr]">
            <AppPanel density="compact" padding="none">
                <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[color:var(--ui-panel-header-border)] px-4 py-3">
                    <h2 className="text-sm font-semibold">{t("What to review")}</h2>
                    <Badge variant={health === "URGENT" ? "danger" : health === "REVIEW" ? "warning" : "success"}>{status}</Badge>
                </div>
                {first ? reviewItem(first, true) : <p className="p-4 text-sm">{t("No overdue fees, scheduled follow-ups due or seating gaps to review.")}</p>}
            </AppPanel>
            <AppPanel density="compact" contentClassName="space-y-2">
                <h2 className="flex items-center gap-2 text-sm font-semibold text-[color:var(--ui-form-accent)]">
                    {commentary && !documentMode && <Sparkles size={16} aria-hidden="true" />}
                    {commentary ? t("AI perspective") : t("From branch records")}
                </h2>
                {commentary ? <div lang="en" className="space-y-1.5 text-sm leading-6">
                    <p>{commentary.observation}</p>
                    <p className="font-semibold">{commentary.question}</p>
                </div> : <p className="text-sm leading-6">{fallback}</p>}
                <p className={cn("text-xs leading-5", pageMutedTextClass)}>{commentary
                    ? t("AI uses fee, student and slot counts. Check its reading against your records.")
                    : t("AI commentary is unavailable. The figures and review list come from your records.")}</p>
            </AppPanel>
        </div>

        <AppPanel density="compact" padding="none">
            <div className={cn("report-metrics grid gap-px overflow-hidden rounded-t-[inherit] bg-[color:var(--ui-panel-border)]",
                wideAmounts ? "report-metrics-wide grid-cols-1 sm:grid-cols-2 xl:grid-cols-4" : "grid-cols-2 md:grid-cols-4")}>
                {metrics.map(([label, amount]) => <div key={label} className={cn("flex min-w-0 bg-[color:var(--ui-panel-bg)] px-3 py-3 sm:px-4",
                    wideAmounts ? "flex-wrap items-baseline gap-x-3 sm:flex-col sm:items-start" : "flex-col")}>
                    <p className={cn("flex-1 text-xs font-medium leading-5", pageMutedTextClass)}>{label}</p>
                    <strong className={cn("mt-1 block font-semibold tabular-nums tracking-tight",
                        wideAmounts ? "text-lg lg:text-xl" : "text-xl lg:text-2xl")}>{amount}</strong>
                </div>)}
            </div>
            <p className={cn("border-t border-[color:var(--ui-panel-border)] px-4 py-2 text-xs leading-5", pageMutedTextClass)}>
                {t("Outstanding includes overdue fees after {days} day(s) of grace. Only recorded balances are shown.", { days: meta.paymentGraceDays })}
            </p>
        </AppPanel>

        <div className={cn("report-grid grid items-start gap-4 md:grid-cols-[1.2fr_1fr]",
            others.length > 0 && !documentMode && "xl:grid-cols-[1.2fr_1fr_1fr]")}>
            {others.length > 0 && <AppPanel density="compact" title={t("Other checks")} padding="none">
                <ol className="divide-y divide-[color:var(--ui-panel-border)]">
                    {others.map(code => <li key={code}>{reviewItem(code)}</li>)}
                </ol>
            </AppPanel>}
            <div className={others.length ? cn("min-w-0 space-y-4", !documentMode && "xl:contents xl:space-y-0") : "contents"}>
                <AppPanel density="compact" title={t("Collections")} contentClassName="space-y-4">
                    <p className="text-sm font-medium">{difference === 0
                        ? maxWeek ? t("The two weeks were level.") : t("No collections recorded in either week.")
                        : difference > 0 ? t("{amount} more than the previous 7 days", { amount: money(difference) })
                            : t("{amount} less than the previous 7 days", { amount: money(-difference) })}</p>
                    <Meter label={range(-7, -1)} value={money(collections.recent)} amount={collections.recent} total={maxWeek} />
                    <Meter label={range(-14, -8)} value={money(collections.previous)} amount={collections.previous} total={maxWeek} muted />
                    <p className={cn("text-xs leading-5", pageMutedTextClass)}>{t("Money received in two complete weeks. Today is excluded.")}</p>
                </AppPanel>
                <AppPanel density="compact" title={t("Shift capacity")} contentClassName="space-y-4">
                    <p className="text-sm font-medium">{seats.capacity ? t("{used} of {capacity} slots in use · {unused} unused",
                        { used: seats.used, capacity: seats.capacity, unused }) : t("No shift slots are configured.")}</p>
                    {seats.shifts.map((shift, index) => <Meter key={index} label={shift.name} value={shift.used + " / " + shift.capacity}
                        amount={shift.used} total={shift.capacity} />)}
                    <p className={cn("text-xs leading-5", pageMutedTextClass)}>
                        {t("{active} active · {inactive} inactive · {unseated} active without a slot", students)}
                    </p>
                </AppPanel>
            </div>
        </div>
    </div>;
}
