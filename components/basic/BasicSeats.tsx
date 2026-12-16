"use client";
import { useEffect, useState, type Ref } from "react";
import { Wrench } from "lucide-react";
import { SeatRepairButton } from "@/components/operations/SeatRepairButton";
import type { Shift } from "@/app/generated/prisma/browser";
import { useTranslation } from "@/components/settings/LocalizedText";
import { basicRequest } from "./useBasicOperation";
import { seatLabel, type SeatMap } from "./data";
export type BasicSeatChoice = Pick<SeatMap["seats"][number], "seatId" | "label">;

export function BasicSeatMap({ branchId, shifts, shiftId, selected, sourceIds, multiShiftId, revision, onShift, onSeat, onAvailability, onRepairChanged, repairDisabled, activeShiftRef }: {
    onRepairChanged?: () => void;
    repairDisabled?: boolean;
    activeShiftRef?: Ref<HTMLButtonElement>;
    onAvailability?: (summary:{available:number;total:number;shift:string}|null)=>void; branchId: string; shifts: Shift[]; shiftId: string; selected: string; sourceIds: string; multiShiftId?: string; revision: number; onShift: (id: string) => void; onSeat: (choice: BasicSeatChoice | null) => void;
}) {
    const t = useTranslation(), [map,setMap] = useState<SeatMap | null>(null), [error,setError] = useState(""), [loading,setLoading] = useState(false), [retry,setRetry] = useState(0);
    const canRepair = !!onRepairChanged && !sourceIds;
    useEffect(() => {
        if (!shiftId) return;
        const controller = new AbortController();
        queueMicrotask(()=>{if(!controller.signal.aborted){setLoading(true);setMap(null);setError("");onAvailability?.(null);}});
        const params = new URLSearchParams(); if(sourceIds) params.set("excludeAllocationIds",sourceIds); if(multiShiftId) params.set("multiShiftId",multiShiftId); if(canRepair) params.set("repairState","1"); const query = "?"+params;
        basicRequest<SeatMap>("/branches/" + branchId + "/shifts/" + shiftId + "/seat-map" + query, { signal: controller.signal })
            .then(value => { if (!controller.signal.aborted) {setMap(value);onAvailability?.({available:value.availableCount,total:value.totalSeats,shift:shiftId});} }).catch(() => { if(!controller.signal.aborted) setError("Seat availability could not be loaded."); })
            .finally(() => { if(!controller.signal.aborted) setLoading(false); });
        return () => controller.abort();
    }, [branchId,shiftId,sourceIds,multiShiftId,revision,retry,onAvailability,canRepair]);
    useEffect(() => {
        if (selected && map?.seats.some(seat => seat.seatId === selected && seat.repairReason)) onSeat(null);
    }, [selected, map, onSeat]);
    return <section className="bp-seat-panel" aria-label={t.owned("Seat availability")}>
        <header><h2>{t.owned("Seat availability")}</h2></header>
        <div className="bp-shifts" role="group" aria-label={t.owned("Choose a shift")}>{shifts.filter(s => s.status === "ACTIVE").map(s => <button key={s.id} ref={s.id === shiftId ? activeShiftRef : undefined} aria-pressed={s.id === shiftId} onClick={() => onShift(s.id)}><strong>{s.name}</strong><small>{s.startTime ?? "00:00"} – {s.endTime ?? "24:00"}</small></button>)}</div>
        {!shifts.some(s => s.status === "ACTIVE") && <p className="bp-empty">{t.owned("Add a shift in Library setup to view available seats.")}</p>}
        {loading && <p className="bp-empty" role="status">{t("Loading…")}</p>}
        {error && <div className="bp-empty" role="alert"><p>{t.error(error)}</p><button className="bp-button" onClick={() => setRetry(v=>v+1)}>{t("Retry")}</button></div>}
        {!loading && map && <><div className="bp-seat-grid" role="group" aria-label={t("Seats")}
            style={canRepair ? { gridTemplateColumns: "repeat(auto-fill, minmax(min(100%, 7rem), 1fr))" } : undefined}>{map.seats.map(seat => {
            const unavailable = seat.occupied || Boolean(seat.repairReason);
            const status = seat.repairReason ? "Under repair" : seat.occupied ? "Occupied" : "Available";
            const selection = <button key={seat.seatId} className={unavailable ? "is-occupied" : seat.seatId === selected ? "is-selected" : ""} disabled={unavailable}
                title={seat.repairReason || undefined} aria-pressed={!unavailable && seat.seatId === selected}
                aria-label={t.owned("Seat") + " " + seatLabel(seat.label) + ", " + t.owned(status)} onClick={() => onSeat({ seatId: seat.seatId, label: seatLabel(seat.label) })}>
                {seatLabel(seat.label)}{seat.repairReason && <Wrench size={12} aria-hidden="true" />}</button>;
            if (!canRepair || seat.repairRevision === undefined || seat.hasActiveAllocation !== false) return selection;
            return <div key={seat.seatId} className="grid grid-cols-[minmax(0,1fr)_2.75rem] items-center gap-1">
                {selection}
                <SeatRepairButton seatId={seat.seatId} branchId={branchId} label={seat.label} reason={seat.repairReason} revision={seat.repairRevision}
                    onChanged={onRepairChanged} disabled={repairDisabled} iconOnly />
            </div>;
        })}</div>
            {!map.seats.length && <p className="bp-empty">{t.owned("No seats configured")}</p>}
            <div className="bp-legend"><span><i className="is-occupied" />{t.owned("Occupied")}</span><span><i />{t.owned("Available")}</span><span><i className="is-selected" />{t.owned("Selected")}</span>{map.seats.some(seat => seat.repairReason) && <span><Wrench size={12} />{t("Under repair")}</span>}</div>
            <p className="bp-seat-hint">{t.owned("Available seats")}: {map.availableCount} / {map.totalSeats}<span>{t.owned("Choose a seat to see its details.")}</span></p></>}
    </section>;
}
