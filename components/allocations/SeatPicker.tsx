"use client";
import { LocalizedError } from "@/components/settings/LocalizedText";
import { useTranslation } from "@/components/settings/LocalizedText";

import { useEffect, useState } from "react";
import { CheckCircle2, Lock, Check, Layers, Wrench } from "lucide-react";
import { cn } from "@/lib/utils";
import { SkeletonBlock } from "@/components/ui";
import { Badge } from "@/components/ui/Badge";
import { formControlClass, formErrorBannerClass } from "@/components/ui/formSurface";
import {
    pickerCheckBoxClass,
    pickerChoiceCardBaseClass,
    pickerChoiceCardDisabledClass,
    pickerChoiceCardIdleClass,
    pickerChoiceCardSelectedClass,
    pickerDividerClass,
    pickerGroupLabelClass,
    pickerHintClass,
    pickerProgressTrackClass,
    pickerSeatAvailableClass,
    pickerSeatButtonBaseClass,
    pickerSeatCurrentClass,
    pickerSeatOccupiedClass,
    pickerSeatSelectedClass,
    pickerSectionLabelClass,
    pickerTooltipClass,
    pickerWarningHintClass,
} from "@/components/ui/pickerSurface";

// ─── Shared Types ─────────────────────────────────────────────────────────────

export interface ShiftCapacity {
    type: "PRIMARY" | "MULTISHIFT";
    shiftId: string;          // For PRIMARY: shift DB id; For MULTISHIFT: multiShift DB id
    multiShiftId?: string;    // Only set for MULTISHIFT
    name: string;
    startTime: string | null;
    endTime: string | null;
    price: number;
    isReserved: boolean;
    totalSeats: number;
    used: number;
    available: number;
    occupancyPercent: number;
    isFull: boolean;
    studentAlreadyAllocated: boolean;
    componentShiftIds?: string[];
    componentShiftNames?: string[];
}

export interface SeatCell {
    seatId: string;
    label: string;
    occupied: boolean;
    occupiedBy: string | null;
    repairReason?: string | null;
}

// Use the same choices as the picker. A bundle expands to primary IDs, some
// of which can stay selected when the user switches back to individual shifts.
export function shiftSelectionLabel(shifts: ShiftCapacity[], ids: string[], multiId: string | null) {
    const bundle = multiId && shifts.find(s => s.type === "MULTISHIFT" && s.shiftId === multiId);
    if (bundle) return bundle.name;
    const names = new Map(shifts.filter(s => s.type === "PRIMARY").map(s => [s.shiftId, s.name]));
    return ids.map(id => names.get(id)).filter(Boolean).join(", ");
}

export interface SeatMapData {
    shiftId: string;
    shiftName: string;
    isReserved: boolean;
    totalSeats: number;
    occupiedCount: number;
    availableCount: number;
    seats: SeatCell[];
}

// ─── Helpers ──────────────────────────────────────────────────────────────────

function capacityBarColor(pct: number, isFull: boolean) {
    if (isFull) return "bg-[color:var(--ui-tone-danger-progress)]";
    if (pct >= 70) return "bg-[color:var(--ui-tone-warning-progress)]";
    return "bg-[color:var(--ui-tone-success-progress)]";
}

function capacityTextColor(pct: number, isFull: boolean) {
    if (isFull) return "text-[color:var(--ui-tone-danger-text)]";
    if (pct >= 70) return "text-[color:var(--ui-tone-warning-text)]";
    return "text-[color:var(--ui-tone-success-text)]";
}

function formatTime(t: string | null) {
    if (!t) return "";
    const [h, m] = t.split(":").map(Number);
    const suffix = h < 12 ? "AM" : "PM";
    const hh = h % 12 || 12;
    return `${hh}:${String(m).padStart(2, "0")} ${suffix}`;
}

function ShiftPickerSkeleton() {
    const t = useTranslation();
    return (
        <div role="status" aria-live="polite" className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <span className="sr-only">{t("Loading shifts")}</span>
            {Array.from({ length: 4 }, (_, index) => (
                <div key={index} className="space-y-3 rounded-[var(--ui-radius-control)] border border-[color:var(--ui-form-surface-border)] bg-[color:var(--ui-form-surface-bg)] p-3.5">
                    <div className="flex items-start justify-between gap-3">
                        <div className="space-y-2">
                            <SkeletonBlock className="h-3 w-20 rounded-full" />
                            <SkeletonBlock className="h-4 w-28" />
                            <SkeletonBlock className="h-3 w-24" />
                        </div>
                        <SkeletonBlock className="h-5 w-16 rounded-full" />
                    </div>
                    <SkeletonBlock className="h-1.5 w-full rounded-full" />
                </div>
            ))}
        </div>
    );
}

function SeatPickerSkeleton() {
    const t = useTranslation();
    return (
        <div role="status" aria-live="polite" className="grid grid-cols-5 gap-2 sm:grid-cols-6 lg:grid-cols-7">
            <span className="sr-only">{t("Loading seats")}</span>
            {Array.from({ length: 14 }, (_, index) => (
                <SkeletonBlock key={index} className="aspect-square w-full" />
            ))}
        </div>
    );
}

// ─── Component ────────────────────────────────────────────────────────────────

interface SeatPickerProps {
    branchId: string;
    studentId?: string;
    selectedShiftIds: string[];
    selectedMultiShiftId?: string | null;
    selectedSeatId: string | null;
    onToggleShift: (shift: ShiftCapacity) => void;
    onShiftsLoaded?: (shifts: ShiftCapacity[]) => void;
    onSelectSeat: (seatId: string | null) => void;
    /** Allocation IDs to exclude from occupancy checks — used for update/change flows */
    excludeAllocationIds?: string[];
    /** Seat ID of the student's current allocation — shown with a special "Current" indicator */
    currentSeatId?: string;
    /** A saved admission keeps its persisted fee/shift choice; seats may still change. */
    shiftsLocked?: boolean;
    /** An offered shift is fixed by the queue entry and identified in the parent dialog. */
    seatOnly?: boolean;
}

export function SeatPicker({
    branchId,
    studentId,
    selectedShiftIds,
    selectedMultiShiftId,
    selectedSeatId,
    onToggleShift,
    onShiftsLoaded,
    onSelectSeat,
    excludeAllocationIds,
    currentSeatId,
    shiftsLocked = false,
    seatOnly = false,
}: SeatPickerProps) {
    const t = useTranslation();
    const [shifts, setShifts] = useState<ShiftCapacity[]>([]);
    const [shiftsLoading, setShiftsLoading] = useState(false);
    const [shiftsError, setShiftsError] = useState<string | null>(null);

    // The seat map is always fetched for the FIRST selected primary shift.
    // For multi-shifts, selectedShiftIds contains the expanded component IDs,
    // so primaryShiftId is the first component shift ID.
    const primaryShiftId = selectedShiftIds[0] ?? null;
    const excludeAllocationIdsKey = excludeAllocationIds?.join(",") ?? "";
    const [seatMap, setSeatMap] = useState<SeatMapData | null>(null);
    const [seatMapLoading, setSeatMapLoading] = useState(false);
    const [seatMapError, setSeatMapError] = useState<string | null>(null);

    // 1. Fetch capacity cards (includes multi-shifts)
    useEffect(() => {
        if (seatOnly) return;
        let active = true;
        queueMicrotask(() => {
            if (!active) return;
            setShiftsLoading(true);
            setShiftsError(null);
        });
        let url = `/api/branches/${branchId}/shifts/capacity`;
        const capacityParams = new URLSearchParams();
        if (studentId) capacityParams.set("studentId", studentId);
        if (excludeAllocationIdsKey) capacityParams.set("excludeAllocationIds", excludeAllocationIdsKey);
        const capacityQuery = capacityParams.toString();
        if (capacityQuery) url += `?${capacityQuery}`;

        fetch(url)
            .then(r => {
                if (!r.ok) throw new Error("Failed to load shifts");
                return r.json();
            })
            .then((choices: ShiftCapacity[]) => {
                if (!active) return;
                setShifts(choices);
                onShiftsLoaded?.(choices);
            })
            .catch(e => { if (active) setShiftsError(e.message); })
            .finally(() => { if (active) setShiftsLoading(false); });
        return () => { active = false; };
    }, [branchId, studentId, excludeAllocationIdsKey, seatOnly, onShiftsLoaded]);

    // 2. Fetch seat grid when shift selection changes.
    //
    //    MULTI-SHIFT: selectedMultiShiftId is set (the MultiShift DB id).
    //      → URL: /shifts/{firstComponentId}/seat-map?multiShiftId={msId}
    //      → Server checks ALL component shifts; seat is occupied if taken in ANY of them.
    //
    //    PRIMARY: selectedMultiShiftId is null.
    //      → URL: /shifts/{shiftId}/seat-map
    //      → Server checks single shift (+ time-overlap logic).
    useEffect(() => {
        if (!primaryShiftId) {
            queueMicrotask(() => setSeatMap(null));
            return;
        }
        let current = true;
        queueMicrotask(() => {
            if (!current) return;
            setSeatMap(null);
            setSeatMapLoading(true);
            setSeatMapError(null);
        });

        const seatMapParams = new URLSearchParams();
        if (selectedMultiShiftId) seatMapParams.set("multiShiftId", selectedMultiShiftId);
        if (excludeAllocationIdsKey) seatMapParams.set("excludeAllocationIds", excludeAllocationIdsKey);
        const seatMapQuery = seatMapParams.toString();
        const seatMapUrl = `/api/branches/${branchId}/shifts/${primaryShiftId}/seat-map${seatMapQuery ? `?${seatMapQuery}` : ""}`;

        fetch(seatMapUrl)
            .then(r => {
                if (!r.ok) throw new Error("Failed to load seat map");
                return r.json();
            })
            .then(data => { if (current) setSeatMap(data); })
            .catch(e => { if (current) setSeatMapError(e.message); })
            .finally(() => { if (current) setSeatMapLoading(false); });
        return () => { current = false; };
    }, [branchId, primaryShiftId, selectedMultiShiftId, excludeAllocationIdsKey]);

    useEffect(() => {
        if (!seatMap || !selectedSeatId) return;
        const selectedSeat = seatMap.seats.find(seat => seat.seatId === selectedSeatId);
        if (!selectedSeat || selectedSeat.occupied || selectedSeat.repairReason) {
            onSelectSeat(null);
        }
    }, [onSelectSeat, seatMap, selectedSeatId]);

    const selectedCount = selectedShiftIds.length;
    const repairCount = seatMap?.seats.filter(seat => seat.repairReason).length ?? 0;

    // Separate primary and multi-shift items
    const primaryShifts = shifts.filter(s => s.type === "PRIMARY");
    const multiShifts = shifts.filter(s => s.type === "MULTISHIFT");

    return (
        <div className="ui-seat-picker space-y-6">
            {/* Step 1: Shifts */}
            {!seatOnly && <div className="space-y-3">
                <div className="ui-seat-step flex items-center justify-between">
                    <p className={pickerSectionLabelClass}>
                        {t("Select shift(s)")}</p>
                    {selectedCount > 0 && (
                        <span className="text-xs font-medium text-[color:var(--ui-badge-cyan-text)]">{t("{selectedCount} shift(s) selected", { selectedCount: selectedCount })}</span>
                    )}
                </div>

                {shiftsLoading && (
                    <ShiftPickerSkeleton />
                )}

                {shiftsError && (
                    <div className={cn("p-3 text-sm", formErrorBannerClass)}>
                        <LocalizedError error={shiftsError} />
                    </div>
                )}

                {!shiftsLoading && !shiftsError && (
                    <div className="space-y-4">
                        {/* Primary Shifts */}
                        {primaryShifts.length > 0 && (
                            <div className="space-y-2">
                                <p className={cn("ui-shift-kind", pickerGroupLabelClass)}>
                                    <span className="inline-block h-2 w-2 rounded-full bg-[color:var(--ui-badge-cyan-text)]" />
                                    {t("Primary shifts")}</p>
                                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                                    {primaryShifts.map(shift => (
                                        <ShiftCard
                                            key={shift.shiftId}
                                            shift={shift}
                                            isSelected={selectedShiftIds.includes(shift.shiftId)}
                                            onToggle={onToggleShift}
                                            locked={shiftsLocked}
                                        />
                                    ))}
                                </div>
                            </div>
                        )}

                        {/* Multi-Shifts */}
                        {multiShifts.length > 0 && (
                            <div className="space-y-2">
                                <p className={cn("ui-shift-kind", pickerGroupLabelClass)}>
                                    <span className="inline-block h-2 w-2 rounded-full bg-[color:var(--ui-badge-purple-text)]" />
                                    {t("Multi-shifts")}</p>
                                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                                    {multiShifts.map(shift => (
                                        <ShiftCard
                                            key={shift.shiftId}
                                            shift={shift}
                                            isSelected={selectedMultiShiftId === shift.shiftId}
                                            onToggle={onToggleShift}
                                            locked={shiftsLocked}
                                        />
                                    ))}
                                </div>
                            </div>
                        )}
                    </div>
                )}

                {/* Hint: only show the "first shift only" caveat for manual multi-primary selections */}
                {selectedCount > 1 && !selectedMultiShiftId && (
                    <p className={pickerHintClass}>
                        {t("Seat availability is shown for the first selected shift. The same seat will be booked across all selected shifts.")}</p>
                )}
                {selectedMultiShiftId && (
                    <p className={pickerWarningHintClass}>
                        {t("Showing seats free across all component shifts. A seat is available only if it is unoccupied in every shift of this multi-shift.")}
                    </p>
                )}
            </div>}

            {/* Step 2: Seats (only if at least one shift is selected) */}
            {primaryShiftId && (
                <div className={cn("space-y-4 pt-2 ui-dialog-enter", pickerDividerClass)}>
                    <div className="ui-seat-step flex items-center justify-between">
                        <p className={pickerSectionLabelClass}>
                            {t("Select a seat")}</p>
                        {seatMap && (
                            <div className="flex flex-wrap justify-end gap-x-3 text-xs text-[color:var(--text-secondary)]">
                                <span>{seatMap.availableCount} {t("free")}</span>
                                <span>{seatMap.occupiedCount} {t("taken")}</span>
                                {repairCount > 0 && <span className="inline-flex items-center gap-1">
                                    <Wrench size={13} aria-hidden="true" />{repairCount} {t("Under repair")}
                                </span>}
                            </div>
                        )}
                    </div>

                    {seatMapLoading && (
                        <SeatPickerSkeleton />
                    )}

                    {seatMapError && (
                        <div className={cn("p-3 text-sm", formErrorBannerClass)}>
                            <LocalizedError error={seatMapError} />
                        </div>
                    )}

                    {!seatMapLoading && !seatMapError && seatMap && (
                        <SeatChoices
                            key={JSON.stringify([branchId, studentId, selectedShiftIds, selectedMultiShiftId])}
                            seatOnly={seatOnly}
                            seats={seatMap.seats}
                            currentSeatId={currentSeatId}
                            selectedSeatId={selectedSeatId}
                            onSelectSeat={onSelectSeat}
                        />
                    )}
                </div>
            )}
        </div>
    );
}

// Button choices don't emit input like native controls. Notify the editor
// only for user choices, never for filtering or an availability refresh.
function notifySelection(button: HTMLButtonElement) {
    button.dispatchEvent(new Event("input", { bubbles: true }));
}

// A large map needs a quick way to find a label. Keep the complete map in
// SeatPicker for availability checks, even if a filter hides a seat.
function SeatChoices({
    seats, selectedSeatId, currentSeatId, onSelectSeat, seatOnly,
}: Pick<SeatPickerProps, "selectedSeatId" | "currentSeatId" | "onSelectSeat" | "seatOnly"> & { seats: SeatCell[] }) {
    const t = useTranslation();
    const [hoveredSeat, setHoveredSeat] = useState<string | null>(null);
    const [query, setQuery] = useState("");
    const [availableOnly, setAvailableOnly] = useState(false);
    const searchable = seats.length > 15;
    const term = query.trim().toLowerCase();
    const selected = seats.find(seat => seat.seatId === selectedSeatId);
    const matches = searchable ? seats.filter(seat =>
        (!availableOnly || (!seat.occupied && !seat.repairReason)) && seat.label.toLowerCase().includes(term)
    ) : seats;

    return <>
        {searchable && <div className="ui-seat-find" data-workspace-filter>
            <input type="search" aria-label={t("Search seats")} placeholder={t("Search seats")}
                className={formControlClass} value={query} autoComplete="off"
                onChange={event => setQuery(event.target.value)}
                onKeyDown={event => {
                    if (event.key === "Enter") event.preventDefault();
                    if (event.key === "Escape" && query) {
                        event.preventDefault();
                        setQuery("");
                    }
                }} />
            <button type="button" aria-pressed={availableOnly} onClick={() => setAvailableOnly(value => !value)}>
                {t("Available only")}
            </button>
            {selected && <strong role="status">{t("Seat {label}", { label: selected.label })} · {t("Selected")}</strong>}
            {!matches.length && <p role="status">{t("No seats match this view")}</p>}
        </div>}
        <div className="ui-seat-choices grid grid-cols-5 gap-2 sm:grid-cols-6 lg:grid-cols-7" role="group" aria-label={t("Select a seat")}>
            {matches.map(seat => {
                const isSelected = selectedSeatId === seat.seatId;
                const isHovered = hoveredSeat === seat.seatId;
                const isCurrent = currentSeatId === seat.seatId;

                return (
                    <div key={seat.seatId} className="relative group">
                        <button
                            type="button"
                            disabled={seat.occupied || Boolean(seat.repairReason)}
                            title={seat.repairReason ? `${t("Under repair")} · ${seat.repairReason}` : undefined}
                            aria-pressed={isSelected}
                            aria-label={[
                                seatOnly ? seat.label : t("Seat {label}", { label: seat.label }),
                                isCurrent && t("current"),
                                seat.repairReason ? t("Under repair") : seat.occupied && t("Occupied"),
                            ].filter(Boolean).join(", ")}
                            onClick={event => {
                                onSelectSeat(isSelected ? null : seat.seatId);
                                notifySelection(event.currentTarget);
                            }}
                            onMouseEnter={() => setHoveredSeat(seat.seatId)}
                            onMouseLeave={() => setHoveredSeat(null)}
                            className={cn(
                                pickerSeatButtonBaseClass,
                                (seat.occupied || seat.repairReason)
                                    ? pickerSeatOccupiedClass
                                    : isSelected
                                        ? pickerSeatSelectedClass
                                        : isCurrent
                                            ? pickerSeatCurrentClass
                                            : pickerSeatAvailableClass
                            )}
                        >
                            {isSelected && <CheckCircle2 size={14} aria-hidden="true" />}
                            <span className={cn("ui-seat-choice-label truncate px-1 leading-none", isSelected && !seatOnly && "sm:hidden")}>{seat.label}</span>
                            {seat.repairReason && <Wrench size={12} aria-hidden="true" />}
                            {isCurrent && !isSelected && (
                                <span className="text-[8px] font-bold uppercase leading-none tracking-wide">
                                    {t("current")}</span>
                            )}
                        </button>

                        {/* Tooltip */}
                        {seat.occupied && isHovered && seat.occupiedBy && (
                            <div className={pickerTooltipClass}>
                                {seat.occupiedBy}
                            </div>
                        )}
                        {/* Current seat tooltip */}
                        {isCurrent && !isSelected && isHovered && (
                            <div className={pickerTooltipClass}>
                                {t("Currently assigned")}</div>
                        )}
                    </div>
                );
            })}
        </div>
    </>;
}

// ─── Shift Card ────────────────────────────────────────────────────────────────

function ShiftCard({
    shift,
    isSelected,
    onToggle,
    locked = false,
}: {
    shift: ShiftCapacity;
    isSelected: boolean;
    onToggle: (s: ShiftCapacity) => void;
    locked?: boolean;
}) {
    const t = useTranslation();
    const blocked = locked || shift.isFull || shift.studentAlreadyAllocated;
    const pct = shift.occupancyPercent;
    const isMulti = shift.type === "MULTISHIFT";

    return (
        <button
            type="button"
            disabled={blocked}
            className={cn(
                "ui-shift-choice",
                pickerChoiceCardBaseClass,
                blocked
                    ? pickerChoiceCardDisabledClass
                    : isSelected
                        ? isMulti
                            ? "cursor-pointer border-[color:var(--ui-badge-purple-border)] bg-[color:var(--ui-badge-purple-bg)] text-[color:var(--ui-badge-purple-text)]"
                            : pickerChoiceCardSelectedClass
                        : pickerChoiceCardIdleClass
            )}
            aria-pressed={isSelected}
            onClick={event => {
                if (blocked) return;
                onToggle(shift);
                notifySelection(event.currentTarget);
            }}
        >
            {/* Checkmark */}
            {!blocked && (
                <span className={cn(
                    pickerCheckBoxClass,
                    isSelected
                        ? isMulti
                            ? "border-[color:var(--ui-badge-purple-border)] bg-[color:var(--ui-badge-purple-text)] text-[color:var(--bg-app)]"
                            : "border-[color:var(--ui-badge-cyan-border)] bg-[color:var(--ui-badge-cyan-text)] text-[color:var(--bg-app)]"
                        : "border-[color:var(--ui-form-input-border)] bg-[color:var(--ui-form-input-bg)]"
                )}>
                    {isSelected && <Check size={10} strokeWidth={3} />}
                </span>
            )}

            {/* Type badge */}
            <div className="mb-1 pr-6">
                <div className="ui-shift-choice-badge flex items-center gap-1.5 mb-0.5">
                    {isMulti ? (
                        <Badge variant="purple" className="gap-1">
                            <Layers size={11} aria-hidden="true" /> {t("MULTI-SHIFT")}</Badge>
                    ) : (
                        <Badge variant="cyan">{t("PRIMARY")}</Badge>
                    )}
                </div>

                <div className="ui-shift-choice-info flex items-start justify-between">
                    <div>
                        <p className={cn("text-sm font-medium", isSelected ? undefined : "text-[color:var(--text-primary)]")}>
                            {shift.name}
                        </p>
                        {isMulti && shift.componentShiftNames && (
                            <p className="mt-0.5 text-[11px] text-[color:var(--text-muted)]">
                                {shift.componentShiftNames.join(" + ")}
                            </p>
                        )}
                        {!isMulti && (shift.startTime || shift.endTime) && (
                            <p className="mt-0.5 text-[11px] text-[color:var(--text-muted)]">
                                {formatTime(shift.startTime)} - {formatTime(shift.endTime)}
                            </p>
                        )}
                    </div>
                    <div className="text-right flex-shrink-0 ml-4">
                        {shift.studentAlreadyAllocated ? (
                            <span className="inline-flex items-center gap-1 rounded-full border border-[color:var(--ui-badge-cyan-border)] bg-[color:var(--ui-badge-cyan-bg)] px-1.5 py-0.5 text-[10px] text-[color:var(--ui-badge-cyan-text)]">
                                <Lock size={10} />  {t("Allocated")}</span>
                        ) : shift.isFull ? (
                            <span className="text-xs font-medium text-[color:var(--ui-tone-danger-text)]">{t("Full")}</span>
                        ) : (
                            <span className={cn("text-xs font-medium", capacityTextColor(pct, shift.isFull))}>{t("{available} / {totalSeats} free", { available: shift.available, totalSeats: shift.totalSeats })}</span>
                        )}
                    </div>
                </div>
            </div>

            {/* Capacity bar */}
            <div className={pickerProgressTrackClass}>
                <div
                    className={cn("h-full rounded-full transition-all", capacityBarColor(pct, shift.isFull))}
                    style={{ width: `${Math.min(100, pct)}%` }}
                />
            </div>
        </button>
    );
}
