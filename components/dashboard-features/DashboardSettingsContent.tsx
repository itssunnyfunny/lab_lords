"use client";
import { DateField } from "@/components/ui/DateField";
import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { AppButton, AppPanel, AppSelect } from "@/components/ui";
import { RecordListPage, RecordListState } from "@/components/ui/RecordList";
import { DataTable } from "@/components/tables/DataTable";
import { pageGridCardClass } from "@/components/ui/pageSurface";
import { useTranslation } from "@/components/settings/LocalizedText";
import { useUserPreferences } from "@/components/settings/UserPreferencesApplier";
import { getBranchCapabilityDecision } from "@/lib/branchCapabilities";
import type { DashboardOverview, DashboardTerm } from "@/lib/dashboardContracts";
import type { DashboardExpectation } from "@/lib/dashboardSetup";
import type { BranchAccess } from "@/types";
import { dashboardRequest, inputClass, ResourceError, useDashboardResource } from "./shared";
import { SetupPager, useDashboardSetup } from "./setupPaging";
import { AttendanceGaps } from "./AttendanceGaps";
import { MembershipTermActions } from "./MembershipTermActions";
const weekdays = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];
const setupSections = [["utilization", "Utilization review"], ["expectations", "Attendance expectations"], ["terms", "Membership terms"]] as const;
export function DashboardSettingsContent({ branchId, access }: { branchId: string; access: BranchAccess }) {
    const t = useTranslation(); const write = getBranchCapabilityDecision(access, "settingsManage");
    const query = useSearchParams(); const router = useRouter();
    const availableSections = setupSections.filter(([key]) => key === "utilization"
        ? access.permissions.seat_allocation || access.permissions.manage_branch
        : access.permissions.students);
    const section = availableSections.find(([key]) => key === query.get("section"))?.[0] ?? availableSections[0]?.[0];
    function selectSection(value: typeof setupSections[number][0]) {
        const nextQuery = new URLSearchParams(query.toString());
        nextQuery.set("section", value);
        router.replace(`/branch/${encodeURIComponent(branchId)}/dashboard-settings?${nextQuery.toString()}`, { scroll: false });
    }
    const overview = useDashboardResource<DashboardOverview>(`/api/branches/${branchId}/dashboard`);
    const seating = overview.data?.seating;
    return <RecordListPage className="ui-dashboard-setup" title={t("Dashboard setup")} description={t("Choose attendance expectations, record membership terms and set an advisory utilization threshold. These settings do not change fees or student status.")}>
        <AppPanel density="compact" padding="none"><nav className="flex flex-wrap gap-2 p-3" aria-label={t("Dashboard setup")}>{availableSections.map(([value, label]) => <AppButton key={value} density="compact" variant={section === value ? "primary" : "secondary"} aria-pressed={section === value} onClick={() => selectSection(value)}>{t.owned(label)}</AppButton>)}</nav></AppPanel>
        {overview.loading && !overview.data && <RecordListState kind="loading" title={t("Loading…")} />}
        <ResourceError error={overview.error} retry={() => void overview.reload()} />
        {section === "utilization" && <><AppPanel density="compact" title={t("Utilization review")} description={t("Review available slots before changing allocations. Low utilization is advisory.")}>
            {seating?.data && <><p className="mb-3 text-2xl font-semibold">{seating.data.occupied} / {seating.data.capacity} <span className="text-sm font-normal">{t.owned("shift slots")}</span></p><DataTable fitWidth density="compact" caption={t.owned("Shift slots")} data={seating.data.rows} columns={[{ header: t.owned("Shift"), accessor: row => row.name, rowHeader: true }, { header: t.owned("Allocated / capacity"), accessor: row => { const cell = row.cells.at(-1); return `${cell?.occupied ?? "—"} / ${cell?.capacity ?? "—"}`; } }]} /></>}
            {access.permissions.seat_allocation && <Link className="inline-flex min-h-11 items-center text-sm underline" href={`/branch/${branchId}/seats`}>{t("Open seat map")}</Link>}
        </AppPanel>{access.permissions.manage_branch && <Threshold branchId={branchId} writable={write.allowed} />}</>}
        {section === "expectations" && access.permissions.students && <><AttendanceGaps branchId={branchId} />{access.permissions.manage_branch ? <Expectations key={`${branchId}:${query.get("studentId") ?? ""}`} branchId={branchId} writable={write.allowed} initialStudentId={query.get("studentId") ?? ""} /> : <p className="text-sm">{t("Ask a branch manager to change these settings.")}</p>}</>}
        {section === "terms" && access.permissions.students && <Terms key={`${branchId}:${query.get("studentId") ?? ""}`} branchId={branchId} writable={write.allowed} initialStudentId={query.get("studentId") ?? ""} />}
        {!write.allowed && <p className="text-sm">{t.error(write.reason)}</p>}
    </RecordListPage>;
}
function Threshold({ branchId, writable }: { branchId: string; writable: boolean }) {
    const t = useTranslation();
    const settings = useDashboardResource<{ utilizationThreshold: number }>(`/api/branches/${branchId}/dashboard/settings`);
    const [threshold, setThreshold] = useState<string | null>(null); const [busy, setBusy] = useState(false); const [error, setError] = useState<string | null>(null); const [saved, setSaved] = useState(false);
    const hasChanges = threshold !== null && threshold !== String(settings.data?.utilizationThreshold ?? "");
    async function save() { setBusy(true); setError(null); setSaved(false); try { await dashboardRequest(`/api/branches/${branchId}/dashboard/settings`, "POST", { utilizationThreshold: Number(threshold ?? settings.data?.utilizationThreshold ?? 30) }); await settings.reload(); setThreshold(null); setSaved(true); } catch (error) { setError(error instanceof Error ? error.message : "Something went wrong. Try again."); } finally { setBusy(false); } }
    return <AppPanel density="compact" title={t("Low utilization threshold")} description={t("The dashboard compares allocated seat-shift slots with all available seat-shift slots. No automatic reallocation occurs.")}><div className="flex flex-wrap items-end gap-3" data-workspace-editor data-workspace-dirty={hasChanges} onInput={() => setSaved(false)}><label className="text-sm">{t("Threshold (%)")}<input type="number" min={1} max={100} className={inputClass} value={threshold ?? settings.data?.utilizationThreshold ?? ""} onChange={event => setThreshold(event.target.value)} disabled={!writable || busy} /></label><AppButton density="compact" disabled={!writable || settings.loading} isLoading={busy} onClick={() => void save()}>{t("Save threshold")}</AppButton></div><ResourceError error={error || settings.error} />{saved && <p role="status" className="mt-3 text-sm">{t("Saved")}</p>}</AppPanel>;
}
function Expectations({ branchId, writable, initialStudentId }: { branchId: string; writable: boolean; initialStudentId?: string }) {
    const t = useTranslation(); const resource = useDashboardSetup<DashboardExpectation>(branchId, "expectations", initialStudentId);
    const { studentId } = resource;
    const [draftDays, setDays] = useState<number[] | null>(null); const [draftTime, setTime] = useState<string | null>(null); const [draftEnabled, setEnabled] = useState<boolean | null>(null); const [busy, setBusy] = useState(false); const [error, setError] = useState<string | null>(null); const [saved, setSaved] = useState(false);
    const existing = resource.data?.selectedItem;
    const initialDays = existing?.weekdays ?? [1, 2, 3, 4, 5, 6];
    const days = draftDays ?? initialDays;
    const time = draftTime ?? existing?.expectedBy ?? "09:00"; const enabled = draftEnabled ?? existing?.enabled ?? true;
    const hasChanges = days.length !== initialDays.length || days.some(day => !initialDays.includes(day))
        || time !== (existing?.expectedBy ?? "09:00") || enabled !== (existing?.enabled ?? true);
    function resetDraft() { setDays(null); setTime(null); setEnabled(null); }
    function select(id: string) { if (busy) return; resource.select(id); setSaved(false); resetDraft(); }
    async function save() { if (busy) return; setBusy(true); setError(null); setSaved(false); try { await dashboardRequest(`/api/branches/${branchId}/dashboard/expectations`, "POST", { studentId, weekdays: days, expectedBy: time, enabled }); await resource.reload(); resetDraft(); setSaved(true); } catch (error) { setError(error instanceof Error ? error.message : "Something went wrong. Try again."); } finally { setBusy(false); } }
    return <AppPanel density="compact" title={t("Attendance expectations")} description={t("Configure only agreed attendance days. A gap appears after the expected time in the branch timezone, without marking anyone absent.")}><div className="space-y-4" data-workspace-editor data-workspace-dirty={hasChanges} onInput={() => setSaved(false)}><ResourceError error={resource.error || error} retry={() => void resource.reload()} />
        <div className="grid gap-3 sm:grid-cols-2"><AppSelect label={t("Student")} value={studentId} onValueChange={select} disabled={busy || resource.loading} options={[{ value: "", label: t("Choose student") }, ...resource.students.map(student => ({ value: student.id, label: student.name }))]} /><label className="text-sm">{t("Expected by")}<input type="time" className={inputClass} value={time} disabled={!writable || busy || resource.loading} onChange={event => setTime(event.target.value)} /></label></div>
        {(resource.data || resource.studentsPage.index > 0) && <SetupPager label={t("Students")} count={resource.data?.students.length ?? 0} total={resource.data?.studentTotal ?? null} page={resource.studentsPage} disabled={busy} />}
        <fieldset><legend className="mb-2 text-sm">{t("Expected days")}</legend><div className="flex flex-wrap gap-3">{weekdays.map((day, i) => <label key={day} className="flex min-h-11 items-center gap-2 text-sm"><input type="checkbox" checked={days.includes(i)} disabled={!writable || busy || resource.loading} onChange={event => setDays(event.target.checked ? [...days, i].sort() : days.filter(value => value !== i))} />{t.owned(day)}</label>)}</div></fieldset>
        <label className="flex min-h-11 items-center gap-2 text-sm"><input type="checkbox" checked={enabled} disabled={!writable || busy || resource.loading} onChange={event => setEnabled(event.target.checked)} />{t("Expectation enabled")}</label>
        <AppButton density="compact" onClick={() => void save()} isLoading={busy} disabled={!writable || resource.loading || Boolean(resource.error) || !resource.data?.selectedStudent || !days.length}>{t("Save expectation")}</AppButton>{saved && <p role="status" className="text-sm">{t("Saved")}</p>}
        {resource.loading && !resource.data ? <RecordListState kind="loading" title={t("Loading…")} /> : <DataTable density="compact" caption={t.owned("Attendance expectations")} data={(resource.data?.items ?? []).map(item => ({ ...item, id: item.studentId }))} columns={[
            { header: t.owned("Student"), accessor: item => item.studentName, rowHeader: true },
            { header: t.owned("Expected days"), accessor: item => item.weekdays.map(day => t.owned(weekdays[day])).join(", ") },
            { header: t.owned("Expected by"), accessor: item => item.expectedBy },
            { header: t.owned("Status"), accessor: item => t.owned(item.enabled ? "Enabled" : "Disabled") },
        ]} actions={item => <AppButton density="compact" variant="secondary" disabled={!writable || busy} onClick={() => select(item.studentId)}>{t("Edit")}</AppButton>} renderGridCard={item => <article className={`${pageGridCardClass} ui-record-card`}><p className="ui-record-card-name break-words">{item.studentName}</p><p className="ui-record-card-context">{item.weekdays.map(day => t.owned(weekdays[day])).join(", ")}</p><div className="ui-record-card-summary"><strong>{t.owned(item.enabled ? "Enabled" : "Disabled")}</strong><p className="ui-record-card-joined">{t("Expected by")}: {item.expectedBy}</p></div><AppButton density="compact" variant="secondary" disabled={!writable || busy} onClick={() => select(item.studentId)}>{t("Edit")}</AppButton></article>} />}
        {(resource.data || resource.recordsPage.index > 0) && <SetupPager label={t("Attendance expectations")} count={resource.data?.items.length ?? 0} total={resource.data?.total ?? null} page={resource.recordsPage} disabled={busy} />}
        {resource.data?.items.length === 0 && <p className="text-sm">{t("Attendance expectations are not configured.")}</p>}
    </div></AppPanel>;
}
function termStatusLabel(status: DashboardTerm["status"]) {
    return status === "VOIDED" ? "Voided" : status === "CANCELLED" ? "Membership cancelled" : "Recorded";
}
function Terms({ branchId, writable, initialStudentId }: { branchId: string; writable: boolean; initialStudentId?: string }) {
    const t = useTranslation(); const { formatDate } = useUserPreferences(); const resource = useDashboardSetup<DashboardTerm>(branchId, "terms", initialStudentId);
    const query = useSearchParams();
    const { studentId } = resource;
    const [draftLabel, setLabel] = useState<string | null>(null); const [draftStart, setStart] = useState<string | null>(null); const [endDate, setEnd] = useState(""); const [busy, setBusy] = useState(false); const [error, setError] = useState<string | null>(null); const [saved, setSaved] = useState(false);
    const existing = resource.data?.selectedItem;
    const label = draftLabel ?? existing?.label ?? "";
    const initialStart = existing ? new Date(Date.parse(existing.endDate.slice(0, 10)) + 86_400_000).toISOString().slice(0, 10) : "";
    const startDate = draftStart ?? initialStart;
    const hasChanges = label !== (existing?.label ?? "") || startDate !== initialStart || endDate !== "";
    function resetDraft() { setLabel(null); setStart(null); setEnd(""); }
    function select(id: string) { if (busy) return; resource.select(id); setSaved(false); resetDraft(); }
    useEffect(() => {
        const target = query.get("studentId"); if (!target || !resource.data) return;
        const frame = requestAnimationFrame(() => Array.from(document.querySelectorAll<HTMLElement>("[data-membership-student]")).find(element => element.dataset.membershipStudent === target)?.scrollIntoView({ block: "nearest" }));
        return () => cancelAnimationFrame(frame);
    }, [query, resource.data]);
    async function save() { if (busy) return; setBusy(true); setError(null); setSaved(false); try { await dashboardRequest(`/api/branches/${branchId}/dashboard/terms`, "POST", { studentId, label, startDate, endDate }); await resource.reload(); resetDraft(); setSaved(true); } catch (error) { setError(error instanceof Error ? error.message : "Something went wrong. Try again."); } finally { setBusy(false); } }
    return <AppPanel density="compact" title={t("Membership terms")} description={t("Record agreed membership dates for renewal reminders. They are separate from monthly anniversary billing and never deactivate a student.")}><div className="space-y-4"><ResourceError error={resource.error || error} retry={() => void resource.reload()} />
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4" data-workspace-editor data-workspace-dirty={hasChanges} onInput={() => setSaved(false)}><AppSelect label={t("Student")} value={studentId} onValueChange={select} disabled={busy || resource.loading} options={[{ value: "", label: t("Choose student") }, ...resource.students.map(student => ({ value: student.id, label: student.name }))]} /><label className="text-sm">{t("Membership label")}<input className={inputClass} maxLength={80} value={label} disabled={!writable || busy || resource.loading} onChange={event => setLabel(event.target.value)} /></label><DateField label={t("Start date")} value={startDate} disabled={!writable || busy || resource.loading} onValueChange={setStart} /><DateField label={t("End date")} value={endDate} min={startDate || undefined} disabled={!writable || busy || resource.loading} onValueChange={setEnd} /></div>
        {(resource.data || resource.studentsPage.index > 0) && <SetupPager label={t("Students")} count={resource.data?.students.length ?? 0} total={resource.data?.studentTotal ?? null} page={resource.studentsPage} disabled={busy} />}
        <AppButton density="compact" onClick={() => void save()} isLoading={busy} disabled={!writable || resource.loading || Boolean(resource.error) || !resource.data?.selectedStudent || !label.trim() || !startDate || !endDate || endDate < startDate}>{t("Save membership term")}</AppButton>{saved && <p role="status" className="text-sm">{t("Saved")}</p>}
        {resource.loading && !resource.data ? <RecordListState kind="loading" title={t("Loading…")} /> : <DataTable density="compact" caption={t.owned("Membership terms")} data={resource.data?.items ?? []} columns={[
            { header: t.owned("Student"), accessor: item => item.studentName, rowHeader: true },
            { header: t.owned("Membership label"), accessor: item => item.label },
            { header: t.owned("Start date"), accessor: item => formatDate(item.startDate) },
            { header: t.owned("End date"), accessor: item => formatDate(item.endDate) },
            { header: t.owned("Status"), accessor: item => t(termStatusLabel(item.status)) },
        ]} getRowAttributes={item => ({ "data-membership-student": item.studentId, className: query.get("studentId") === item.studentId ? "bg-[color:var(--ui-tone-success-subtle)]" : undefined })} actions={item => <div className="flex flex-wrap gap-2"><AppButton density="compact" variant="secondary" disabled={!writable || busy || item.status !== "ACTIVE"} onClick={() => select(item.studentId)}>{t("Renew term")}</AppButton><MembershipTermActions branchId={branchId} term={item} writable={writable} onSaved={resource.reload} /></div>} renderGridCard={item => <article className={`${pageGridCardClass} ui-record-card`}><p className="ui-record-card-name break-words">{item.studentName}</p><p className="ui-record-card-context">{item.label} · {t(termStatusLabel(item.status))}</p><div className="ui-record-card-summary"><strong>{formatDate(item.endDate)}</strong><p className="ui-record-card-joined">{t("Start date")}: {formatDate(item.startDate)}</p></div><div className="flex flex-wrap gap-2"><AppButton density="compact" variant="secondary" disabled={!writable || busy || item.status !== "ACTIVE"} onClick={() => select(item.studentId)}>{t("Renew term")}</AppButton><MembershipTermActions branchId={branchId} term={item} writable={writable} onSaved={resource.reload} /></div></article>} />}
        {(resource.data || resource.recordsPage.index > 0) && <SetupPager label={t("Membership terms")} count={resource.data?.items.length ?? 0} total={resource.data?.total ?? null} page={resource.recordsPage} disabled={busy} />}
        {resource.data?.items.length === 0 && <p className="text-sm">{t("Membership terms are not configured.")}</p>}
    </div></AppPanel>;
}
