"use client";
import { useTranslation } from "@/components/settings/LocalizedText";

import { useState } from "react";
import { AppButton, AppPanel } from "@/components/ui";
import { ConfirmDialog } from "@/components/ui/ConfirmDialog";
import type { DataViewMode } from "@/components/tables/DataTable";
import {
    pageTableBodyDividerClass,
    pageTableHeadClass,
    pageTableRowClass,
} from "@/components/ui/pageSurface";
import { cn } from "@/lib/utils";
import { useUserPreferences } from "@/components/settings/UserPreferencesApplier";

interface Allocation {
    id: string;
    studentId: string;
    student: { name: string; status: string; monthlyFee?: number | null };
    seat: { id: string; label: string };
    shiftId: string;
    shift: { name: string; isReserved: boolean; startTime?: string | null; endTime?: string | null };
    startDate: string;
    endDate: string | null;
    multiShiftId?: string | null;
    multiShift?: { id: string; name: string } | null;
}

interface AllocationsTableProps {
    allocations: Allocation[];
    viewMode?: DataViewMode;
    onEndAllocation: (allocationIds: string | string[]) => Promise<void>;
    onUpdateAllocation?: (ids: string[], studentId: string, studentName: string, currentSeatId: string, currentFee: number | null, currentShiftIds: string[], currentMultiShiftId: string | null) => void;
    isEndedTab?: boolean;
    highlightedAllocationId?: string;
    showActions?: boolean;
    actionsEnabled?: boolean;
    actionsDisabledReason?: string;
}

interface GroupedAllocation {
    isMulti: boolean;
    id: string; // main key
    ids: string[]; // all ids
    studentId: string;
    student: { name: string; status: string; monthlyFee?: number | null };
    seat: { id: string; label: string };
    startDate: string;
    endDate: string | null;
    shifts: Allocation["shift"][];
    shiftIds: string[]; // for all shifts involved
    multiShiftId?: string | null;
    multiShiftName?: string; // for multi
}

export function AllocationsTable({
    allocations,
    viewMode = "table",
    onEndAllocation,
    onUpdateAllocation,
    isEndedTab = false,
    highlightedAllocationId,
    showActions = true,
    actionsEnabled = true,
    actionsDisabledReason,
}: AllocationsTableProps) {
    const t = useTranslation();
    const { formatDate } = useUserPreferences();
    const [endingIds, setEndingIds] = useState<string[] | null>(null);
    const [confirmIds, setConfirmIds] = useState<string[] | null>(null);

    const handleEndClick = (ids: string[]) => {
        if (!actionsEnabled) return;
        setConfirmIds(ids);
    };

    const confirmEnd = async () => {
        if (!confirmIds || confirmIds.length === 0) return;
        setEndingIds(confirmIds);
        try {
            await onEndAllocation(confirmIds);
            setConfirmIds(null);
        } finally {
            setEndingIds(null);
        }
    };

    const grouped = new Map<string, GroupedAllocation>();
    const result: GroupedAllocation[] = [];

    allocations.forEach(alloc => {
        if (alloc.multiShiftId || alloc.multiShift) {
            const msId = alloc.multiShiftId || alloc.multiShift?.id;
            const msName = alloc.multiShift?.name || t("Multi-shift");
            // Bundle siblings share one assignment period. Names and labels
            // are not identities, and ended periods must remain separate.
            const key = JSON.stringify([
                msId, alloc.studentId, alloc.seat.id, alloc.startDate, alloc.endDate,
            ]);
            if (grouped.has(key)) {
                const group = grouped.get(key)!;
                group.ids.push(alloc.id);
                group.shiftIds.push(alloc.shiftId);
                group.shifts.push(alloc.shift);
            } else {
                const group: GroupedAllocation = {
                    isMulti: true,
                    id: alloc.id,
                    ids: [alloc.id],
                    studentId: alloc.studentId,
                    student: alloc.student,
                    seat: alloc.seat,
                    startDate: alloc.startDate,
                    endDate: alloc.endDate,
                    shifts: [alloc.shift],
                    shiftIds: [alloc.shiftId],
                    multiShiftName: msName,
                    multiShiftId: msId,
                };
                grouped.set(key, group);
                result.push(group);
            }
        } else {
            result.push({
                isMulti: false,
                id: alloc.id,
                ids: [alloc.id],
                studentId: alloc.studentId,
                student: alloc.student,
                seat: alloc.seat,
                startDate: alloc.startDate,
                endDate: alloc.endDate,
                shifts: [alloc.shift],
                shiftIds: [alloc.shiftId],
            });
        }
    });

    // Sort: Active first, then by date desc
    const sorted = result.sort((a, b) => {
        const aActive = !a.endDate;
        const bActive = !b.endDate;
        if (aActive && !bActive) return -1;
        if (!aActive && bActive) return 1;
        return new Date(b.startDate).getTime() - new Date(a.startDate).getTime();
    });

    const renderShiftSummary = (alloc: GroupedAllocation) => (
        <div className="capacity-shift-lines">
            {alloc.isMulti && <strong>{alloc.multiShiftName}</strong>}
            <span className={alloc.isMulti ? "capacity-kind" : "sr-only"}>
                {alloc.isMulti ? t("Multi-shift assignment") : t("Primary assignment")}
            </span>
            {alloc.shifts.map((shift, index) => (
                <div key={alloc.shiftIds[index]} className="capacity-shift-window">
                    <span>{shift.name}</span>
                    {shift.startTime && shift.endTime && <span>{shift.startTime} – {shift.endTime}</span>}
                    {shift.isReserved && <span>{t("Reserved shift")}</span>}
                </div>
            ))}
        </div>
    );

    const renderAllocationStatus = (alloc: GroupedAllocation) => (
        <span className="capacity-state" data-status={alloc.endDate ? "ended" : "active"}>
            {alloc.endDate ? t("Ended") : t("Active")}
        </span>
    );

    const renderAllocationActions = (alloc: GroupedAllocation) => {
        if (isEndedTab || alloc.endDate || !showActions) return null;

        return (
            <div className="capacity-actions">
                {onUpdateAllocation && (
                    <AppButton
                        variant="secondary"
                        className="capacity-change"
                        size="sm"
                        disabled={!actionsEnabled}
                        onClick={() => onUpdateAllocation(alloc.ids, alloc.studentId, alloc.student.name, alloc.seat.id, alloc.student.monthlyFee ?? null, alloc.shiftIds, alloc.multiShiftId ?? null)}
                        title={actionsEnabled ? t("Change seat / shift") : actionsDisabledReason}
                    >
                        {t("Change")}</AppButton>
                )}
                <AppButton
                    variant="danger"
                    className="capacity-end"
                    size="sm"
                    onClick={() => handleEndClick(alloc.ids)}
                    isLoading={endingIds?.some(id => alloc.ids.includes(id))}
                    disabled={!actionsEnabled}
                    title={actionsEnabled ? undefined : actionsDisabledReason}
                >
                    {t("End")}</AppButton>
            </div>
        );
    };

    const allocationCards = (
        <div className="ui-allocation-cards capacity-allocations">
            {sorted.map((alloc) => {
                const actions = renderAllocationActions(alloc);

                return (
                    <div
                        key={alloc.id}
                        id={alloc.ids.includes(highlightedAllocationId ?? "") ? `allocation-record-${highlightedAllocationId}-card` : undefined}
                        tabIndex={alloc.ids.includes(highlightedAllocationId ?? "") ? -1 : undefined}
                        aria-current={alloc.ids.includes(highlightedAllocationId ?? "") ? "true" : undefined}
                        className={cn(
                            "ui-allocation-card ui-panel--compact capacity-allocation",
                            alloc.ids.includes(highlightedAllocationId ?? "") && "bg-[color:var(--ui-tone-info-bg)] outline outline-2 outline-[color:var(--ui-focus-ring)]"
                        )}
                    >
                        <div className="capacity-allocation-main">
                            <div className="capacity-seat-label">
                                <span>{t("Seat")}</span>
                                <strong>{alloc.seat.label}</strong>
                            </div>
                            <div className="capacity-allocation-identity">
                                <div className="capacity-identity">
                                    <h2>{alloc.student.name}</h2>
                                    {renderAllocationStatus(alloc)}
                                </div>
                                {renderShiftSummary(alloc)}
                            </div>
                        </div>
                        <div className="capacity-period">
                            <span>{t("Started")} <time dateTime={alloc.startDate}>{formatDate(alloc.startDate)}</time></span>
                            {alloc.endDate && <span>{t("Ended")} <time dateTime={alloc.endDate}>{formatDate(alloc.endDate)}</time></span>}
                        </div>
                        {actions}
                    </div>
                );
            })}

            {sorted.length === 0 && (
                <div className="col-span-full rounded-[var(--ui-table-radius)] border border-dashed border-[color:var(--ui-table-empty-border)] py-12 text-center text-[color:var(--ui-table-subtle)]">
                    {t("No allocations found.")}</div>
            )}
        </div>
    );

    const bundlesShown = sorted.filter(allocation => allocation.isMulti).length;
    const bundleSummary = bundlesShown > 0 ? (
        <p className="capacity-kind text-center">{t("Combined assignments shown")} <strong>{bundlesShown}</strong></p>
    ) : null;
    const confirmDialog = (
        <ConfirmDialog
            isOpen={!!confirmIds}
            onClose={() => setConfirmIds(null)}
            onConfirm={confirmEnd}
            title={t("End Seat Allocation")}
            description={confirmIds && confirmIds.length > 1 ? t("Are you sure you want to end this multi-shift allocation? All attached shifts will be freed.") : t("Are you sure you want to end this seat allocation? This will free the seat for future use.")}
            confirmText="End Allocation"
            variant="danger"
            loading={!!endingIds}
        />
    );

    if (viewMode === "grid") {
        return (
            <>
                {allocationCards}
                {bundleSummary}
                {confirmDialog}
            </>
        );
    }

    return (
        <>
            <div className="md:hidden">{allocationCards}</div>
            <AppPanel density="compact" padding="none" className="hidden md:block" aria-label={t("Loaded seat allocations")}>
            <div
                className="w-full overflow-x-auto"
                role="region"
                aria-label={t("Loaded seat allocations")}
                tabIndex={0}
            >
            <table className="ui-table--compact capacity-table capacity-allocation-table w-full text-left">
                <caption className="sr-only">{t("Loaded seat allocations")}</caption>
                <thead className={pageTableHeadClass}>
                    <tr className="text-[color:var(--ui-table-muted)]">
                        <th scope="col" className="px-6 py-4 font-medium">{t("Student")}</th>
                        <th scope="col" className="px-6 py-4 font-medium">{t("Seat")}</th>
                        <th scope="col" className="px-6 py-4 font-medium">{t("Shift")}</th>
                        <th scope="col" className="px-6 py-4 font-medium">{t("Start Date")}</th>
                        <th scope="col" className="px-6 py-4 font-medium">{t("Status")}</th>
                        {!isEndedTab && showActions && <th scope="col" className="px-6 py-4 font-medium">{t("Actions")}</th>}
                    </tr>
                </thead>
                <tbody className={pageTableBodyDividerClass}>
                    {sorted.map((alloc) => {
                        return (
                            <tr
                                key={alloc.id}
                                id={alloc.ids.includes(highlightedAllocationId ?? "") ? `allocation-record-${highlightedAllocationId}-row` : undefined}
                                tabIndex={alloc.ids.includes(highlightedAllocationId ?? "") ? -1 : undefined}
                                aria-current={alloc.ids.includes(highlightedAllocationId ?? "") ? "true" : undefined}
                                className={cn(
                                    "group",
                                    pageTableRowClass,
                                    alloc.ids.includes(highlightedAllocationId ?? "") && "bg-[color:var(--ui-tone-info-bg)] outline outline-2 outline-[color:var(--ui-focus-ring)]"
                                )}
                            >
                                <th scope="row" className="px-6 py-4 text-left font-medium text-[color:var(--ui-table-text)]">
                                    {alloc.student.name}
                                </th>
                                <td><strong className="capacity-table-seat">{alloc.seat.label}</strong></td>
                                <td>{renderShiftSummary(alloc)}</td>
                                <td><time dateTime={alloc.startDate}>{formatDate(alloc.startDate)}</time></td>
                                <td>
                                    {renderAllocationStatus(alloc)}
                                    {alloc.endDate && <time dateTime={alloc.endDate}>{formatDate(alloc.endDate)}</time>}
                                </td>
                                {!isEndedTab && showActions && <td>{renderAllocationActions(alloc)}</td>}
                            </tr>
                        );
                    })}
                    {sorted.length === 0 && (
                        <tr>
                            <td colSpan={isEndedTab || !showActions ? 5 : 6} className="px-6 py-8 text-center text-[color:var(--ui-table-subtle)]">
                                {t("No allocations found.")}</td>
                        </tr>
                    )}
                </tbody>
            </table>
            </div>
            </AppPanel>
            {bundleSummary}
            {confirmDialog}
        </>
    );
}
