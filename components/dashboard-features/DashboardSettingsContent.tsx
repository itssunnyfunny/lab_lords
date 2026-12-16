"use client";
import { DateField } from "@/components/ui/DateField";
import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { AppButton, AppPanel, AppSelect } from "@/components/ui";
import { ConfirmDialog } from "@/components/ui/ConfirmDialog";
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
    const [saving, setSaving] = useState(false);
    const [dirty, setDirty] = useState(false);
    const [discard, setDiscard] = useState<{ scope: string; proceed: () => void } | null>(null);
    const scope = JSON.stringify([branchId, section, query.get("studentId")]);
    if (discard && discard.scope !== scope) setDiscard(null);
    function requestChange(proceed: () => void) {
        if (saving) return;
        if (dirty) setDiscard({ scope, proceed });
        else proceed();
    }
    const editorProps = { branchId, writable: write.allowed, onSaving: setSaving, onDirty: setDirty, requestChange };
    function selectSection(value: typeof setupSections[number][0]) {
        if (saving || value === section) return;
        const nextQuery = new URLSearchParams(query.toString());
        nextQuery.set("section", value);
        requestChange(() => router.replace(`/branch/${encodeURIComponent(branchId)}/dashboard-settings?${nextQuery.toString()}`, { scroll: false }));
    }
    const overview = useDashboardResource<DashboardOverview>(`/api/branches/${branchId}/dashboard`);
    const seating = overview.data?.seating;
    return <RecordListPage className="ui-dashboard-setup" title={t("Dashboard setup")} description={t("Choose attendance expectations, record membership terms and set an advisory utilization threshold. These settings do not change fees or student status.")}>
        <AppPanel density="compact" padding="none"><nav className="flex flex-wrap gap-2 p-3" aria-label={t("Dashboard setup")}>{availableSections.map(([value, label]) => <AppButton key={value} density="compact" variant={section === value ? "primary" : "secondary"} aria-pressed={section === value} disabled={saving} onClick={() => selectSection(value)}>{t.owned(label)}</AppButton>)}</nav></AppPanel>
        {overview.loading && !overview.data && <RecordListState kind="loading" title={t("Loading…")} />}
        <ResourceError error={overview.error} retry={() => void overview.reload()} />
        {section === "utilization" && <><AppPanel density="compact" title={t("Utilization review")} description={t("Review available slots before changing allocations. Low utilization is advisory.")}>
            {seating?.data && <><p className="mb-3 text-2xl font-semibold">{seating.data.occupied} / {seating.data.capacity} <span className="text-sm font-normal">{t.owned("shift slots")}</span></p><DataTable fitWidth density="compact" caption={t.owned("Shift slots")} data={seating.data.rows} columns={[{ header: t.owned("Shift"), accessor: row => row.name, rowHeader: true }, { header: t.owned("Allocated / capacity"), accessor: row => { const cell = row.cells.at(-1); return `${cell?.occupied ?? "—"} / ${cell?.capacity ?? "—"}`; } }]} /></>}
            {access.permissions.seat_allocation && <Link className="inline-flex min-h-11 items-center text-sm underline" href={`/branch/${branchId}/seats`}>{t("Open seat map")}</Link>}
        </AppPanel>{access.permissions.manage_branch && <Threshold {...editorProps} />}</>}
        {section === "expectations" && access.permissions.students && <><AttendanceGaps branchId={branchId} />{access.permissions.manage_branch ? <Expectations key={`${branchId}:${query.get("studentId") ?? ""}`} {...editorProps} initialStudentId={query.get("studentId") ?? ""} /> : <p className="text-sm">{t("Ask a branch manager to change these settings.")}</p>}</>}
        {section === "terms" && access.permissions.students && <Terms key={`${branchId}:${query.get("studentId") ?? ""}`} {...editorProps} initialStudentId={query.get("studentId") ?? ""} />}
        {!write.allowed && <p className="text-sm">{t.error(write.reason)}</p>}
        <ConfirmDialog isOpen={!!discard} title="Discard changes?" description="Unsaved changes will be lost."
            confirmText="Discard changes" variant="warning" onClose={() => setDiscard(null)}
            onConfirm={() => {
                if (!discard || discard.scope !== scope || saving) return;
                setDiscard(null);
                discard.proceed();
            }} />
    </RecordListPage>;
}
type SetupEditorProps = {
    branchId: string;
    writable: boolean;
    onSaving: (saving: boolean) => void;
    onDirty: (dirty: boolean) => void;
    requestChange: (proceed: () => void) => void;
    initialStudentId?: string;
};

// A successful write and the read that follows it have separate outcomes.
// Keep the confirmed values locked until the server supplies a fresh baseline.
function useSetupSave(
    resource: { loading: boolean; error: string | null; tryReload: () => Promise<boolean> },
    resetDraft: () => void,
    { onSaving, onDirty }: SetupEditorProps,
    hasChanges: boolean,
) {
    const [phase, setPhase] = useState<"idle" | "saving" | "checking" | "saved">("idle");
    const [writeError, setWriteError] = useState<string | null>(null);
    const checking = phase === "checking";
    const busy = phase === "saving" || (checking && resource.loading);
    const locked = busy || checking || resource.loading || !!resource.error;
    const dirty = hasChanges && !checking;
    useEffect(() => { onDirty(dirty); }, [dirty, onDirty]);

    async function refresh(afterSave: boolean) {
        const verified = await resource.tryReload();
        if (verified && afterSave) {
            resetDraft();
            setPhase("saved");
        }
    }

    async function submit<T extends object>(url: string, body: T, acknowledge: (result: Partial<T>) => void) {
        if (locked) return;
        setWriteError(null);
        setPhase("saving");
        onSaving(true);
        try {
            const result = await dashboardRequest<Partial<T>>(url, "POST", body);
            acknowledge(result);
            setPhase("checking");
            await refresh(true);
        } catch (error) {
            setWriteError(error instanceof Error ? error.message : "Something went wrong. Try again.");
            setPhase("idle");
        } finally {
            onSaving(false);
        }
    }

    function edited() {
        if (!locked) { setPhase("idle"); setWriteError(null); }
    }
    const error = checking && resource.error ? "Saved. Retry to load the latest records." : resource.error || writeError;
    const retry = resource.error ? () => void refresh(checking) : undefined;
    return { submit, edited, busy, locked, checking, error, retry, saved: phase === "saved" && !resource.error };
}

function Threshold(props: SetupEditorProps) {
    const { branchId, writable } = props;
    const t = useTranslation();
    const settings = useDashboardResource<{ utilizationThreshold: number }>(`/api/branches/${branchId}/dashboard/settings`);
    const [threshold, setThreshold] = useState<string | null>(null);
    const hasChanges = threshold !== null && threshold !== String(settings.data?.utilizationThreshold ?? "");
    const editor = useSetupSave(settings, () => setThreshold(null), props, hasChanges);
    function save() {
        if (!writable || !settings.data) return;
        const utilizationThreshold = Number(threshold ?? settings.data.utilizationThreshold);
        return editor.submit(`/api/branches/${branchId}/dashboard/settings`, { utilizationThreshold }, result => {
            setThreshold(String(result.utilizationThreshold ?? utilizationThreshold));
        });
    }
    return <AppPanel density="compact" title={t("Low utilization threshold")} description={t("The dashboard compares allocated seat-shift slots with all available seat-shift slots. No automatic reallocation occurs.")}><div className="flex flex-wrap items-end gap-3" data-workspace-editor data-workspace-dirty={hasChanges && !editor.checking} onInput={editor.edited}><label className="text-sm">{t("Threshold (%)")}<input type="number" min={1} max={100} className={inputClass} value={threshold ?? settings.data?.utilizationThreshold ?? ""} onChange={event => setThreshold(event.target.value)} disabled={!writable || editor.locked} /></label><AppButton density="compact" disabled={!writable || editor.locked || !settings.data} isLoading={editor.busy} onClick={() => void save()}>{t("Save threshold")}</AppButton></div><ResourceError error={editor.error} retry={editor.retry} />{editor.saved && <p role="status" className="mt-3 text-sm">{t("Saved")}</p>}</AppPanel>;
}
function Expectations(props: SetupEditorProps) {
    const { branchId, writable, initialStudentId, requestChange } = props;
    const t = useTranslation(); const resource = useDashboardSetup<DashboardExpectation>(branchId, "expectations", initialStudentId);
    const { studentId } = resource;
    const [draftDays, setDays] = useState<number[] | null>(null); const [draftTime, setTime] = useState<string | null>(null); const [draftEnabled, setEnabled] = useState<boolean | null>(null);
    const existing = resource.data?.selectedItem;
    const initialDays = existing?.weekdays ?? [1, 2, 3, 4, 5, 6];
    const days = draftDays ?? initialDays;
    const time = draftTime ?? existing?.expectedBy ?? "09:00"; const enabled = draftEnabled ?? existing?.enabled ?? true;
    const hasChanges = days.length !== initialDays.length || days.some(day => !initialDays.includes(day))
        || time !== (existing?.expectedBy ?? "09:00") || enabled !== (existing?.enabled ?? true);
    function resetDraft() { setDays(null); setTime(null); setEnabled(null); }
    const editor = useSetupSave(resource, resetDraft, props, hasChanges);
    function select(id: string) {
        if (editor.locked || id === studentId) return;
        requestChange(() => {
            resource.select(id);
            editor.edited();
            resetDraft();
        });
    }
    function save() {
        if (!writable || !resource.data?.selectedStudent) return;
        return editor.submit(`/api/branches/${branchId}/dashboard/expectations`, { studentId, weekdays: days, expectedBy: time, enabled }, result => {
            setDays(result.weekdays ?? days);
            setTime(result.expectedBy ?? time);
            setEnabled(result.enabled ?? enabled);
        });
    }
    return <AppPanel density="compact" title={t("Attendance expectations")} description={t("Configure only agreed attendance days. A gap appears after the expected time in the branch timezone, without marking anyone absent.")}><div className="space-y-4" data-workspace-editor data-workspace-dirty={hasChanges && !editor.checking} onInput={editor.edited}><ResourceError error={editor.error} retry={editor.retry} />
        <div className="grid gap-3 sm:grid-cols-2"><AppSelect label={t("Student")} value={studentId} onValueChange={select} disabled={editor.locked} options={[{ value: "", label: t("Choose student") }, ...resource.students.map(student => ({ value: student.id, label: student.name }))]} /><label className="text-sm">{t("Expected by")}<input type="time" className={inputClass} value={time} disabled={!writable || editor.locked} onChange={event => setTime(event.target.value)} /></label></div>
        {(resource.data || resource.studentsPage.index > 0) && <SetupPager label={t("Students")} count={resource.data?.students.length ?? 0} total={resource.data?.studentTotal ?? null} page={resource.studentsPage} disabled={editor.busy || editor.checking} />}
        <fieldset><legend className="mb-2 text-sm">{t("Expected days")}</legend><div className="flex flex-wrap gap-3">{weekdays.map((day, i) => <label key={day} className="flex min-h-11 items-center gap-2 text-sm"><input type="checkbox" checked={days.includes(i)} disabled={!writable || editor.locked} onChange={event => setDays(event.target.checked ? [...days, i].sort() : days.filter(value => value !== i))} />{t.owned(day)}</label>)}</div></fieldset>
        <label className="flex min-h-11 items-center gap-2 text-sm"><input type="checkbox" checked={enabled} disabled={!writable || editor.locked} onChange={event => setEnabled(event.target.checked)} />{t("Expectation enabled")}</label>
        <AppButton density="compact" onClick={() => void save()} isLoading={editor.busy} disabled={!writable || editor.locked || !resource.data?.selectedStudent || !days.length}>{t("Save expectation")}</AppButton>{editor.saved && <p role="status" className="text-sm">{t("Saved")}</p>}
        {resource.loading && !resource.data ? <RecordListState kind="loading" title={t("Loading…")} /> : <DataTable density="compact" caption={t.owned("Attendance expectations")} data={(resource.data?.items ?? []).map(item => ({ ...item, id: item.studentId }))} columns={[
            { header: t.owned("Student"), accessor: item => item.studentName, rowHeader: true },
            { header: t.owned("Expected days"), accessor: item => item.weekdays.map(day => t.owned(weekdays[day])).join(", ") },
            { header: t.owned("Expected by"), accessor: item => item.expectedBy },
            { header: t.owned("Status"), accessor: item => t.owned(item.enabled ? "Enabled" : "Disabled") },
        ]} actions={item => <AppButton density="compact" variant="secondary" disabled={!writable || editor.locked} onClick={() => select(item.studentId)}>{t("Edit")}</AppButton>} renderGridCard={item => <article className={`${pageGridCardClass} ui-record-card`}><p className="ui-record-card-name break-words">{item.studentName}</p><p className="ui-record-card-context">{item.weekdays.map(day => t.owned(weekdays[day])).join(", ")}</p><div className="ui-record-card-summary"><strong>{t.owned(item.enabled ? "Enabled" : "Disabled")}</strong><p className="ui-record-card-joined">{t("Expected by")}: {item.expectedBy}</p></div><AppButton density="compact" variant="secondary" disabled={!writable || editor.locked} onClick={() => select(item.studentId)}>{t("Edit")}</AppButton></article>} />}
        {(resource.data || resource.recordsPage.index > 0) && <SetupPager label={t("Attendance expectations")} count={resource.data?.items.length ?? 0} total={resource.data?.total ?? null} page={resource.recordsPage} disabled={editor.busy || editor.checking} />}
        {resource.data?.items.length === 0 && <p className="text-sm">{t("Attendance expectations are not configured.")}</p>}
    </div></AppPanel>;
}
function termStatusLabel(status: DashboardTerm["status"]) {
    return status === "VOIDED" ? "Voided" : status === "CANCELLED" ? "Membership cancelled" : "Recorded";
}
function Terms(props: SetupEditorProps) {
    const { branchId, writable, initialStudentId, requestChange } = props;
    const t = useTranslation(); const { formatDate } = useUserPreferences(); const resource = useDashboardSetup<DashboardTerm>(branchId, "terms", initialStudentId);
    const query = useSearchParams();
    const { studentId } = resource;
    const [draftLabel, setLabel] = useState<string | null>(null); const [draftStart, setStart] = useState<string | null>(null); const [endDate, setEnd] = useState("");
    const existing = resource.data?.selectedItem;
    const label = draftLabel ?? existing?.label ?? "";
    const initialStart = existing ? new Date(Date.parse(existing.endDate.slice(0, 10)) + 86_400_000).toISOString().slice(0, 10) : "";
    const startDate = draftStart ?? initialStart;
    const hasChanges = label !== (existing?.label ?? "") || startDate !== initialStart || endDate !== "";
    function resetDraft() { setLabel(null); setStart(null); setEnd(""); }
    const editor = useSetupSave(resource, resetDraft, props, hasChanges);
    function select(id: string) {
        if (editor.locked || id === studentId) return;
        requestChange(() => {
            resource.select(id);
            editor.edited();
            resetDraft();
        });
    }
    useEffect(() => {
        const target = query.get("studentId"); if (!target || !resource.data) return;
        const frame = requestAnimationFrame(() => Array.from(document.querySelectorAll<HTMLElement>("[data-membership-student]")).find(element => element.dataset.membershipStudent === target)?.scrollIntoView({ block: "nearest" }));
        return () => cancelAnimationFrame(frame);
    }, [query, resource.data]);
    function save() {
        if (!writable || !resource.data?.selectedStudent) return;
        return editor.submit(`/api/branches/${branchId}/dashboard/terms`, { studentId, label, startDate, endDate }, result => {
            setLabel(result.label ?? label);
            setStart(result.startDate?.slice(0, 10) ?? startDate);
            setEnd(result.endDate?.slice(0, 10) ?? endDate);
        });
    }
    return <AppPanel density="compact" title={t("Membership terms")} description={t("Record agreed membership dates for renewal reminders. They are separate from monthly anniversary billing and never deactivate a student.")}><div className="space-y-4"><ResourceError error={editor.error} retry={editor.retry} />
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4" data-workspace-editor data-workspace-dirty={hasChanges && !editor.checking} onInput={editor.edited}><AppSelect label={t("Student")} value={studentId} onValueChange={select} disabled={editor.locked} options={[{ value: "", label: t("Choose student") }, ...resource.students.map(student => ({ value: student.id, label: student.name }))]} /><label className="text-sm">{t("Membership label")}<input className={inputClass} maxLength={80} value={label} disabled={!writable || editor.locked} onChange={event => setLabel(event.target.value)} /></label><DateField label={t("Start date")} value={startDate} disabled={!writable || editor.locked} onValueChange={setStart} /><DateField label={t("End date")} value={endDate} min={startDate || undefined} disabled={!writable || editor.locked} onValueChange={setEnd} /></div>
        {(resource.data || resource.studentsPage.index > 0) && <SetupPager label={t("Students")} count={resource.data?.students.length ?? 0} total={resource.data?.studentTotal ?? null} page={resource.studentsPage} disabled={editor.busy || editor.checking} />}
        <AppButton density="compact" onClick={() => void save()} isLoading={editor.busy} disabled={!writable || editor.locked || !resource.data?.selectedStudent || !label.trim() || !startDate || !endDate || endDate < startDate}>{t("Save membership term")}</AppButton>{editor.saved && <p role="status" className="text-sm">{t("Saved")}</p>}
        {resource.loading && !resource.data ? <RecordListState kind="loading" title={t("Loading…")} /> : <DataTable density="compact" caption={t.owned("Membership terms")} data={resource.data?.items ?? []} columns={[
            { header: t.owned("Student"), accessor: item => item.studentName, rowHeader: true },
            { header: t.owned("Membership label"), accessor: item => item.label },
            { header: t.owned("Start date"), accessor: item => formatDate(item.startDate) },
            { header: t.owned("End date"), accessor: item => formatDate(item.endDate) },
            { header: t.owned("Status"), accessor: item => t(termStatusLabel(item.status)) },
        ]} getRowAttributes={item => ({ "data-membership-student": item.studentId, className: query.get("studentId") === item.studentId ? "bg-[color:var(--ui-tone-success-subtle)]" : undefined })} actions={item => <div className="flex flex-wrap gap-2"><AppButton density="compact" variant="secondary" disabled={!writable || editor.locked || item.status !== "ACTIVE"} onClick={() => select(item.studentId)}>{t("Renew term")}</AppButton><MembershipTermActions branchId={branchId} term={item} writable={writable && !editor.locked} onSaved={resource.reload} /></div>} renderGridCard={item => <article className={`${pageGridCardClass} ui-record-card`}><p className="ui-record-card-name break-words">{item.studentName}</p><p className="ui-record-card-context">{item.label} · {t(termStatusLabel(item.status))}</p><div className="ui-record-card-summary"><strong>{formatDate(item.endDate)}</strong><p className="ui-record-card-joined">{t("Start date")}: {formatDate(item.startDate)}</p></div><div className="flex flex-wrap gap-2"><AppButton density="compact" variant="secondary" disabled={!writable || editor.locked || item.status !== "ACTIVE"} onClick={() => select(item.studentId)}>{t("Renew term")}</AppButton><MembershipTermActions branchId={branchId} term={item} writable={writable && !editor.locked} onSaved={resource.reload} /></div></article>} />}
        {(resource.data || resource.recordsPage.index > 0) && <SetupPager label={t("Membership terms")} count={resource.data?.items.length ?? 0} total={resource.data?.total ?? null} page={resource.recordsPage} disabled={editor.busy || editor.checking} />}
        {resource.data?.items.length === 0 && <p className="text-sm">{t("Membership terms are not configured.")}</p>}
    </div></AppPanel>;
}
