"use client";

import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { KeyRound, Plus } from "lucide-react";
import { use, useRef, useState, type FormEvent } from "react";
import { BranchAccessGuard, BranchNoAccess } from "@/components/auth/BranchAccessGuard";
import { dashboardRequest, inputClass, ResourceError, useDashboardResource } from "@/components/dashboard-features/shared";
import { CollectFeeDialog } from "@/components/payments/CollectFeeDialog";
import { AppButton, Dialog, Drawer, useToast } from "@/components/ui";
import { Badge } from "@/components/ui/Badge";
import { DateField } from "@/components/ui/DateField";
import { appActionClassName } from "@/components/ui/AppButton";
import { RecordListPage, RecordListState, RecordListSurface } from "@/components/ui/RecordList";
import { useTranslation } from "@/components/settings/LocalizedText";
import { formatPreferenceDate, useUserPreferences } from "@/components/settings/UserPreferencesApplier";
import { getBranchCapabilityDecision, hasBranchCapability } from "@/lib/branchCapabilities";
import type { LockerCommand, LockerHistoryRow, LockerInventory, LockerPage, LockerRow, LockerStudent } from "@/lib/lockers";
import { notifyWorkspaceEdit } from "@/lib/workspaceNavigationGuard";
import type { BranchAccess } from "@/types";

export default function LockersPage({ params }: { params: Promise<{ branchId: string }> }) {
    const { branchId } = use(params);
    const studentId = useSearchParams().get("studentId") || "";
    return <BranchAccessGuard branchId={branchId} permission={["seat_allocation", "students"]}>{access => {
        const decision = getBranchCapabilityDecision(access, "lockersView");
        return decision.allowed ? <Inventory key={branchId + ":" + studentId} {...{ branchId, access, studentId }} />
            : <BranchNoAccess branchId={branchId} description={decision.reason ?? undefined} />;
    }}</BranchAccessGuard>;
}

function Pages({ cursor, next, change }: { cursor: string; next?: string | null; change: (id: string) => void }) {
    const t = useTranslation();
    if (!cursor && !next) return null;
    return <div className="flex gap-2">
        {cursor && <AppButton density="compact" onClick={() => change("")}>{t("First page")}</AppButton>}
        {next && <AppButton density="compact" onClick={() => change(next)}>{t("Next page")}</AppButton>}
    </div>;
}

function Person({ student }: { student: LockerStudent }) {
    const t = useTranslation();
    return <span className="ui-locker-person grid min-w-0 gap-1 break-words text-sm">
        <strong>{student.name}</strong>
        <span className="text-xs text-textSecondary">
            {student.seatAllocations.map(a => a.seat.label + " · " + a.shift.name).join(", ") || t.owned("No seat assigned")}
            {" · "}{t.owned("Student ID")} …{student.id.slice(-6)}
        </span>
    </span>;
}

type Mode = "history" | "issue" | "return";
type Status = "" | "available" | "issued";

function Inventory({ branchId, access, studentId }: { branchId: string; access: BranchAccess; studentId: string }) {
    const t = useTranslation();
    const toast = useToast();
    const root = "/branch/" + branchId;
    const base = "/api/branches/" + encodeURIComponent(branchId) + "/lockers";
    const [search, setSearch] = useState("");
    const [cursor, setCursor] = useState("");
    const [status, setStatus] = useState<Status>("");
    const [adding, setAdding] = useState(false);
    const [selected, setSelected] = useState<{ locker: LockerRow; mode: Mode } | null>(null);
    const [error, setError] = useState("");
    const [saving, setSaving] = useState(false);
    const busy = useRef(false);
    const query = new URLSearchParams({ search, ...(studentId && { studentId }), ...(cursor && { after: cursor }), ...(status && { status }) });
    const inventory = useDashboardResource<LockerInventory>(base + "?" + query);
    const { data } = inventory;
    const student = data?.student;
    const canIssue = hasBranchCapability(access, "lockersIssue");
    const canAssign = canIssue && (!studentId || student?.status === "ACTIVE");
    const filters = [
        ["", "All", data?.total],
        ["available", "Available", data?.available],
        ["issued", "Issued", data ? data.total - data.available : undefined],
    ] as const;
    function open(locker: LockerRow, mode: Mode) {
        setError(""); setSelected({ locker, mode });
    }
    async function save(command: LockerCommand) {
        if (busy.current) return;
        busy.current = true;
        setSaving(true); setError("");
        try {
            await dashboardRequest(base, "POST", command);
            if (command.action === "create") {
                setSearch(command.label.trim()); setStatus(""); setCursor(""); setAdding(false);
            }
            setSelected(null);
            toast.show({ title: t.owned(command.action === "issue" ? "Locker issued" : command.action === "return" ? "Key returned" : "Locker saved"), tone: "success" });
            await inventory.reload();
        } catch (e) { setError(e instanceof Error ? e.message : "Invalid locker request."); }
        finally { busy.current = false; setSaving(false); }
    }
    return <RecordListPage className="ui-lockers" eyebrow={t.owned("Seats & shifts")} title={t("Lockers")}
        description={t.owned("Choose a locker, hand the key to a student and record its return. Rent is optional.")}
        actions={<>
            {hasBranchCapability(access, "lockersCreate") && <AppButton density="compact" icon={Plus} variant="primary"
                onClick={() => { setError(""); setAdding(true); }}>{t("Add locker")}</AppButton>}
            <Link className={appActionClassName()} href={root + "/seats"}>{t.owned("Seats & Maps")}</Link>
            <Link className={appActionClassName()} href={root + "/students"}>{t.owned("Students")}</Link>
        </>}>
        {studentId && <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-borderSubtle bg-surface p-4">
            {student && <><Person student={student} /><p className="text-sm">{t.owned(canAssign
                ? "Showing this student’s keys and available lockers." : "Showing this student’s keys and available lockers. New assignments are unavailable.")}</p></>}
            <Link className={appActionClassName()} href={root + "/lockers"}>{t.owned("All lockers")}</Link>
        </div>}
        <RecordListSurface label={t("Locker inventory")} busy={inventory.loading}
            toolbar={<>
                <input type="search" className={inputClass + " max-w-sm"} maxLength={100} value={search}
                    aria-label={t("Find a locker")} placeholder={t.owned("Find by locker, student or seat")}
                    onChange={event => { setCursor(""); setSearch(event.target.value); }} />
                <div className="ui-locker-filters">{filters.map(([value, label, count]) =>
                    <AppButton key={value} aria-pressed={value === status} variant={value === status ? "primary" : "quiet"} density="compact"
                        onClick={() => { setStatus(value); setCursor(""); }}>{t.owned(label)} {count ?? ""}</AppButton>)}</div>
            </>} footer={(cursor || data?.next) && <Pages cursor={cursor} next={data?.next} change={setCursor} />}>
            <ResourceError error={inventory.error} retry={inventory.reload} />
            {inventory.loading && !data && <RecordListState kind="loading" title="Loading…" />}
            {data && !data.items.length && <RecordListState kind="empty" title="No lockers found."
                action={(search || status || cursor) && <AppButton onClick={() => { setStatus(""); setSearch(""); setCursor(""); }}>{t.owned("Clear filters")}</AppButton>} />}
            <div className="ui-locker-grid">
                {data?.items.map(locker => {
                    const rental = locker.rentals[0];
                    return <article key={locker.id} className="ui-panel--compact ui-record-card ui-locker-card">
                        <header className="flex flex-wrap items-center justify-between gap-2">
                            <h2 className="flex min-w-0 items-center gap-2 text-base font-semibold">
                                <KeyRound size={17} className="shrink-0 text-primary" aria-hidden="true" />
                                <span className="break-all">{locker.label}</span>
                            </h2>
                            <Badge variant={rental ? "default" : "success"}>{t.owned(rental ? "Issued" : "Available")}</Badge>
                        </header>
                        {rental ? <Link href={root + "/students/" + rental.student.id} className="hover:underline">
                            <Person student={rental.student} /></Link> : <p className="text-sm text-textSecondary">{t.owned("Key at the desk")}</p>}
                        <div className="ui-locker-actions">
                            {rental && canIssue && <AppButton density="compact" onClick={() => open(locker, "return")}>{t("Record key return")}</AppButton>}
                            {!rental && canAssign && <AppButton variant="primary" density="compact" onClick={() => open(locker, "issue")}>{t("Issue locker")}</AppButton>}
                            <AppButton density="compact" variant="quiet" onClick={() => open(locker, "history")}>{t("View locker")}</AppButton>
                        </div>
                    </article>;
                })}
            </div>
        </RecordListSurface>
        {adding && <Dialog open title={t("Add locker")} closeDisabled={saving} onClose={() => !busy.current && setAdding(false)} className="ui-desk-dialog max-w-md">
            <form className="grid gap-4" onSubmit={event => {
                event.preventDefault();
                void save({ action: "create", label: String(new FormData(event.currentTarget).get("label")) });
            }}>
                <label className="grid gap-2 text-sm">{t("Locker number")}<input className={inputClass} name="label" required maxLength={40} /></label>
                <ResourceError error={error} />
                <AppButton type="submit" variant="primary" isLoading={saving}>{t("Add locker")}</AppButton>
            </form>
        </Dialog>}
        {selected && <Drawer open className="ui-desk-dialog ui-locker-drawer" title={selected.locker.label} onClose={() => !busy.current && setSelected(null)} closeDisabled={saving}>
            <div className="grid gap-4">
                <ResourceError error={error} />
                {selected.mode === "issue" && <IssueLocker {...{ base, saving, save }} locker={selected.locker} student={student}
                    canCharge={hasBranchCapability(access, "paymentsGenerate")} />}
                {selected.mode === "return" && <>
                    <Person student={selected.locker.rentals[0].student} />
                    <p>{t.owned("Confirm you have the key. This makes the locker available again and leaves any fees unchanged.")}</p>
                    <AppButton variant="primary" isLoading={saving} onClick={() => save({ action: "return", lockerId: selected.locker.id,
                        rentalId: selected.locker.rentals[0].id })}>{t.owned("Confirm key return")}</AppButton>
                </>}
                {selected.mode === "history" && <>
                    {selected.locker.rentals[0] && <Person student={selected.locker.rentals[0].student} />}
                    {canIssue && (selected.locker.rentals[0] || canAssign) && <AppButton variant="primary"
                        onClick={() => open(selected.locker, selected.locker.rentals[0] ? "return" : "issue")}>
                        {t.owned(selected.locker.rentals[0] ? "Record key return" : "Issue locker")}
                    </AppButton>}
                    <RentalHistory {...{ branchId, base, access }} locker={selected.locker} />
                </>}
            </div>
        </Drawer>}
    </RecordListPage>;
}

function IssueLocker({ base, locker, student, canCharge, saving, save }: {
    base: string; locker: LockerRow; student?: LockerStudent | null; canCharge: boolean;
    saving: boolean; save: (command: LockerCommand) => Promise<void>;
}) {
    const t = useTranslation();
    const preferences = useUserPreferences();
    const { formatNumber } = preferences;
    const [chosen, setChosen] = useState<LockerStudent | null>(student ?? null);
    const [review, setReview] = useState<Extract<LockerCommand, { action: "issue" }> | null>(null);
    const [paid, setPaid] = useState(false);
    const [amount, setAmount] = useState("");
    const [through, setThrough] = useState("");
    function prepare(event: FormEvent<HTMLFormElement>) {
        event.preventDefault();
        if (!chosen || review || saving) return;
        notifyWorkspaceEdit(event.currentTarget);
        setReview({ action: "issue", key: crypto.randomUUID(), studentId: chosen.id, lockerId: locker.id,
            charge: paid && canCharge ? { amount: Number(amount), through } : null });
    }
    const fields = !chosen ? <StudentPicker base={base} select={setChosen} /> : review ? <>
        <h2 className="text-lg font-semibold">{t.owned("Review key handover")}</h2>
        <Person student={chosen} />
        {review.charge ? <>
            <dl className="ui-locker-charge">
                <div><dt>{t("Locker rent")}</dt><dd>₹{formatNumber(review.charge.amount)}</dd></div>
                <div><dt>{t("Charge through date")}</dt><dd><time dateTime={review.charge.through}>
                    {formatPreferenceDate(review.charge.through, { ...preferences, timezone: "UTC" })}
                </time></dd></div>
            </dl>
            <p className="text-sm">{t.owned("This will add a due to the student’s fees.")}</p>
        </> : <p className="rounded-lg bg-app p-3">{t.owned("No rental fee")}</p>}
        <div className="ui-locker-actions">
            <AppButton disabled={saving} onClick={() => setReview(null)}>{t.owned("Back")}</AppButton>
            <AppButton variant="primary" isLoading={saving} onClick={() => save(review)}>{t.owned("Confirm key handover")}</AppButton>
        </div>
    </> : <>
        <h2 className="text-lg font-semibold">{t("Issue locker")}</h2>
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg bg-app p-3">
            <Person student={chosen} />
            {!student && <AppButton density="compact" onClick={() => setChosen(null)}>{t.owned("Change student")}</AppButton>}
        </div>
        {canCharge && <label className="ui-locker-charge-toggle flex items-center gap-2 text-sm">
            <input type="checkbox" checked={paid} onChange={event => setPaid(event.target.checked)} />
            {t.owned("Add a one-time rental fee")}
        </label>}
        {paid && canCharge && <>
            <label className="grid gap-1 text-sm">{t("Locker rent")} (₹)
                <input className={inputClass} type="number" min="1" required max="2147483647" step="1"
                    value={amount} onChange={event => setAmount(event.target.value)} /></label>
            <DateField label={t("Charge through date")} required value={through} onValueChange={setThrough} />
        </>}
        <AppButton type="submit" variant="primary">{t.owned("Review key handover")}</AppButton>
    </>;
    // The same draft spans review, Back and changing students while rent details are retained.
    const hasChanges = chosen?.id !== student?.id || paid || !!amount || !!through || !!review;
    return <form data-workspace-editor data-workspace-dirty={hasChanges} className="grid gap-4" onSubmit={prepare}>{fields}</form>;
}

function StudentPicker({ base, select }: { base: string; select: (student: LockerStudent) => void }) {
    const t = useTranslation();
    const [search, setSearch] = useState("");
    const [cursor, setCursor] = useState("");
    const query = new URLSearchParams({ view: "students", search, ...(cursor && { after: cursor }) });
    const people = useDashboardResource<LockerPage<LockerStudent>>(base + "?" + query);
    return <>
        <label className="grid gap-2 text-sm font-medium">{t.owned("Find a student by name or seat")}
            <input type="search" data-workspace-filter className={inputClass} value={search} maxLength={100}
                onChange={event => { setSearch(event.target.value); setCursor(""); }} /></label>
        <ResourceError error={people.error} retry={people.reload} />
        {people.loading && <p role="status">{t.owned("Loading…")}</p>}
        {people.data?.items.length === 0 && <p>{t.owned("No active students found.")}</p>}
        <ul className="divide-y divide-borderSubtle">
            {people.data?.items.map(item => <li key={item.id}>
                <button className="flex w-full items-center justify-between gap-3 rounded-lg p-3 text-left hover:bg-app"
                    type="button" onClick={event => {
                        select(item);
                        notifyWorkspaceEdit(event.currentTarget);
                    }}>
                    <Person student={item} /><span className="text-sm font-semibold text-primary">{t.owned("Select")}</span>
                </button>
            </li>)}
        </ul>
        <Pages cursor={cursor} next={people.data?.next} change={setCursor} />
    </>;
}

function RentalHistory({ base, branchId, access, locker }: { base: string; branchId: string; access: BranchAccess; locker: LockerRow }) {
    const t = useTranslation();
    const { formatDate, formatNumber } = useUserPreferences();
    const [cursor, setCursor] = useState("");
    const [collect, setCollect] = useState<{ studentId: string; paymentId: string } | null>(null);
    const query = new URLSearchParams({ view: "history", lockerId: locker.id, ...(cursor && { after: cursor }) });
    const history = useDashboardResource<LockerPage<LockerHistoryRow>>(base + "?" + query);
    return <div className="grid gap-2 text-sm">
        <h3 className="font-semibold">{t("Rental history")}</h3>
        <ResourceError error={history.error} retry={history.reload} />
        {history.loading && <p role="status">{t.owned("Loading…")}</p>}
        {history.data?.items.length === 0 && <p>{t("No rental history.")}</p>}
        <ul className="divide-y">{history.data?.items.map(row => <li key={row.id} className="space-y-1 py-3">
            <strong>{row.student.name}</strong>
            <p>{t("Issued")} · {formatDate(row.issuedAt)} · {row.issuedBy.name}</p>
            {row.returnedAt && <p>{t("Returned")} · {formatDate(row.returnedAt)} · {row.returnedBy?.name}</p>}
            {row.payment && <><dl className="ui-locker-charge">
                <div><dt>{t("Locker rent")}</dt><dd>₹{formatNumber(row.payment.amount)}</dd></div>
                <div><dt>{t("Charge through date")}</dt><dd>{formatDate(row.payment.periodEnd)}</dd></div>
                <div><dt>{t("Remaining due")}</dt><dd>₹{formatNumber(row.payment.remaining)}</dd></div>
            </dl>
                {row.payment.remaining > 0 && hasBranchCapability(access, "paymentsRecord") && <AppButton onClick={() => setCollect({ studentId: row.student.id, paymentId: row.payment!.id })}>{t("Collect fee")}</AppButton>}</>}
        </li>)}</ul><Pages cursor={cursor} next={history.data?.next} change={setCursor} />
        {collect && <CollectFeeDialog branchId={branchId} {...collect} onSaved={() => { void history.reload(); }} onClose={() => setCollect(null)} />}
    </div>;
}
