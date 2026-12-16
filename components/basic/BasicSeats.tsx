"use client";

import { useEffect, useState, type Ref } from "react";
import { Ban, Check, UserRound, Wrench } from "lucide-react";
import { SeatRepairButton } from "@/components/operations/SeatRepairButton";
import type { Shift } from "@/app/generated/prisma/browser";
import { useTranslation } from "@/components/settings/LocalizedText";
import { formControlClass } from "@/components/ui/formSurface";
import { basicRequest } from "./useBasicOperation";
import { seatLabel, type SeatMap } from "./data";

type MapSeat = SeatMap["seats"][number];
export type BasicSeatChoice = Pick<MapSeat, "seatId" | "label"> & { shiftId: string };

const available = (seat: MapSeat) => !seat.occupied && !seat.repairReason;
const repairable = (seat: MapSeat): seat is MapSeat & { repairRevision: number } =>
    seat.hasActiveAllocation === false && seat.repairRevision !== undefined;

export function BasicSeatMap({
    branchId, shifts, shiftId, selected, sourceIds, multiShiftId, revision, onShift, onSeat,
    onAvailability, onRepairChanged, repairDisabled, activeShiftRef, locked, lockShift,
}: {
    branchId: string;
    shifts: Shift[];
    shiftId: string;
    selected: string;
    sourceIds: string;
    multiShiftId?: string;
    revision: number;
    onShift: (id: string) => void;
    onSeat: (choice: BasicSeatChoice | null) => void;
    onAvailability?: (summary: { available: number; total: number; shift: string } | null) => void;
    onRepairChanged?: () => void;
    repairDisabled?: boolean;
    activeShiftRef?: Ref<HTMLButtonElement>;
    locked?: boolean;
    lockShift?: boolean;
}) {
    const t = useTranslation();
    const [result, setResult] = useState<{ request: string; map: SeatMap | null }>();
    const [retry, setRetry] = useState(0);
    const [query, setQuery] = useState("");
    const [availableOnly, setAvailableOnly] = useState(false);
    const [repairsOpen, setRepairsOpen] = useState(false);
    const activeShifts = shifts.filter(shift => shift.status === "ACTIVE");
    const canRepair = !!onRepairChanged && !sourceIds;
    const params = new URLSearchParams();
    if (sourceIds) params.set("excludeAllocationIds", sourceIds);
    if (multiShiftId) params.set("multiShiftId", multiShiftId);
    if (canRepair) params.set("repairState", "1");
    const url = activeShifts.some(shift => shift.id === shiftId)
        ? `/branches/${branchId}/shifts/${shiftId}/seat-map?${params}` : "";
    // Never offer a previous shift's or allocation's seats while a new request is in flight.
    const request = `${url}:${revision}:${retry}`;
    const map = result?.request === request ? result.map : undefined;

    useEffect(() => {
        const controller = new AbortController();
        queueMicrotask(() => {
            if (controller.signal.aborted) return;
            setResult(undefined);
            onAvailability?.(null);
        });
        if (url) {
            basicRequest<SeatMap>(url, { signal: controller.signal }).then(value => {
                if (controller.signal.aborted) return;
                setResult({ request, map: value });
                onAvailability?.({ available: value.availableCount, total: value.totalSeats, shift: shiftId });
            }).catch(() => {
                if (!controller.signal.aborted) setResult({ request, map: null });
            });
        }
        return () => controller.abort();
    }, [request, url, shiftId, onAvailability]);

    const chosen = map?.seats.find(seat => seat.seatId === selected);
    useEffect(() => {
        if (!locked && selected && map && (!chosen || !available(chosen))) onSeat(null);
    }, [selected, map, chosen, locked, onSeat]);

    const searchable = !!map && map.seats.length > 15;
    const term = query.trim().toLowerCase();
    const seats = map?.seats ?? [];
    const matches = searchable ? seats.filter(seat =>
        (!availableOnly || available(seat)) && seatLabel(seat.label).toLowerCase().includes(term)
    ) : seats;
    const hasRepairs = canRepair && seats.some(repairable);
    const showRepairs = hasRepairs && (!searchable || repairsOpen);

    return <section className="bp-seat-panel" aria-label={t.owned("Seat availability")}>
        <header>
            <h2>{t.owned("Seat availability")}</h2>
            {map && <span className="bp-map-count" role="status">
                {t.owned("Available seats")} <strong>{map.availableCount} / {map.totalSeats}</strong>
            </span>}
        </header>
        {activeShifts.length ? <div className="bp-shifts" role="group" aria-label={t.owned("Choose a shift")}>
            {activeShifts.map(shift => {
                const current = shift.id === shiftId;
                return <button type="button" key={shift.id} ref={current ? activeShiftRef : undefined}
                    aria-pressed={current} disabled={!current && lockShift} onClick={() => onShift(shift.id)}>
                    <strong>{current && <Check size={16} aria-hidden="true" />}{shift.name}</strong>
                    <small>{shift.startTime ?? "00:00"} – {shift.endTime ?? "24:00"}</small>
                </button>;
            })}
        </div> : <p className="bp-empty">{t.owned("Add a shift in Library setup to view available seats.")}</p>}
        {url && map === undefined && <p className="bp-empty" role="status">{t("Loading…")}</p>}
        {map === null && <div className="bp-empty" role="alert">
            <p>{t.error("Seat availability could not be loaded.")}</p>
            <button type="button" className="bp-button" onClick={() => setRetry(value => value + 1)}>{t("Retry")}</button>
        </div>}
        {map && !seats.length && <p className="bp-empty">{t.owned("No seats configured")}</p>}
        {searchable && <div className="ui-seat-find" data-workspace-filter>
            <input type="search" aria-label={t("Search seats")} placeholder={t("Search seats")}
                className={formControlClass} autoComplete="off" value={query} disabled={repairDisabled}
                onChange={event => setQuery(event.target.value)}
                onKeyDown={event => {
                    if (event.key === "Escape" && query) { event.preventDefault(); setQuery(""); }
                }} />
            <button type="button" aria-pressed={availableOnly} disabled={repairDisabled}
                onClick={() => setAvailableOnly(value => !value)}>{t("Available only")}</button>
            {hasRepairs && <button type="button" aria-pressed={repairsOpen} disabled={repairDisabled}
                onClick={() => { if (!repairsOpen) setAvailableOnly(false); setRepairsOpen(!repairsOpen); }}>
                <Wrench size={16} aria-hidden="true" />{t.owned("Seat repairs")}
            </button>}
            {chosen && !matches.includes(chosen) && <strong role="status">
                {t("Seat {label}", { label: seatLabel(chosen.label) })} · {t("Selected")}
            </strong>}
            {!matches.length && <>
                <p role="status">{t("No seats match this view")}</p>
                <button type="button" disabled={repairDisabled} onClick={() => { setQuery(""); setAvailableOnly(false); }}>
                    {t("Clear filters")}
                </button>
            </>}
        </div>}
        {matches.length > 0 && <>
            <div className="bp-map-key">
                <span><UserRound size={15} aria-hidden="true" />{t("Occupied")}</span>
                {seats.some(seat => seat.repairReason) && <span><Ban size={15} aria-hidden="true" />{t("Under repair")}</span>}
                {(!locked || chosen) && <span><Check size={15} aria-hidden="true" />{t("Selected")}</span>}
                {showRepairs && <span><Wrench size={15} aria-hidden="true" />{t.owned("Mark under repair")}</span>}
            </div>
            <div className="bp-seat-grid" role="group" aria-label={t("Seats")} data-repairs={showRepairs}>
                {matches.map(seat => {
                    const label = seatLabel(seat.label);
                    const pressed = seat.seatId === selected && available(seat);
                    const status = seat.repairReason ? "Under repair" : seat.occupied ? "Occupied" : "Available";
                    const Icon = seat.repairReason ? Ban : seat.occupied ? UserRound : pressed ? Check : null;
                    const selection = <button type="button" key={seat.seatId}
                        className={seat.repairReason ? "is-repair" : seat.occupied ? "is-occupied" : pressed ? "is-selected" : ""}
                        disabled={locked || !available(seat)} title={seat.repairReason || undefined} aria-pressed={pressed}
                        aria-label={t.owned("Seat") + " " + label + ", " + t.owned(status)}
                        onClick={() => onSeat(pressed ? null : { seatId: seat.seatId, label, shiftId })}>
                        {Icon && <Icon size={15} aria-hidden="true" />}{label}
                    </button>;
                    if (!showRepairs || !repairable(seat)) return selection;
                    return <div key={seat.seatId} className="bp-seat-tools" role="group"
                        aria-label={t("Seat {label}", { label })} data-blocked={!!seat.repairReason}>
                        {selection}
                        {seat.repairReason && <span>{seat.repairReason}</span>}
                        <SeatRepairButton seatId={seat.seatId} branchId={branchId} label={seat.label} reason={seat.repairReason}
                            revision={seat.repairRevision} onChanged={onRepairChanged} disabled={repairDisabled} iconOnly={!seat.repairReason} />
                    </div>;
                })}
            </div>
        </>}
    </section>;
}
