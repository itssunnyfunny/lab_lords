"use client";
import { Armchair, ChevronRight, Search, Users, X } from "lucide-react";
import { useTranslation } from "@/components/settings/LocalizedText";
import { StudentMark } from "@/components/ui/StudentMark";
import { remainingFee } from "@/lib/feeBalance";
import { activeAllocations, type BasicData } from "./data";
import { useBasicFormat } from "./BasicFees";

const statuses = ["ALL", "ACTIVE", "INACTIVE"] as const;
export type RosterView = { status: typeof statuses[number]; query: string; limit: number };
export const initialRoster: RosterView = { status: "ALL", query: "", limit: 50 };

export function BasicRoster({ students, fees, showSeats, view, onView, onOpen }: {
    students: BasicData["students"];
    fees?: BasicData["payments"];
    showSeats: boolean;
    view: RosterView;
    onView: (view: RosterView) => void;
    onOpen: (id: string) => void;
}) {
    const t = useTranslation();
    const { money } = useBasicFormat();
    const query = view.query.trim().toLocaleLowerCase();
    const number = /^[+\d\s()-]+$/.test(query) ? query.replace(/\D/g, "").replace(/^91(?=\d{10}$)/, "") : "";
    const matches = students.filter(student => !query || student.name.toLocaleLowerCase().includes(query)
        || (number && student.phone?.replace(/\D/g, "").includes(number)));
    const visible = view.status === "ALL" ? matches : matches.filter(student => student.status === view.status);
    const balances = new Map<string, number>();
    for (const fee of fees ?? []) {
        balances.set(fee.studentId, (balances.get(fee.studentId) ?? 0) + remainingFee(fee));
    }
    return <div className="bp-list-panel bp-roster">
        <div className="bp-roster-tools" data-workspace-filter="">
            <div className="bp-search">
                <Search size={19} aria-hidden="true" />
                <input aria-label={t.owned("Search students")} placeholder={t.owned("Name or phone")}
                    value={view.query} onChange={event => onView({ ...view, query: event.target.value, limit: 50 })} />
                {view.query && <button type="button" aria-label={t("Clear search")}
                    onClick={() => onView({ ...view, query: "", limit: 50 })}><X size={18} aria-hidden="true" /></button>}
            </div>
            <div className="bp-roster-filters" role="group" aria-label={t("Student status")}>
                {statuses.map(status => <button type="button" key={status} aria-pressed={view.status === status}
                    onClick={() => onView({ ...view, status, limit: 50 })}>
                    {t(status === "ALL" ? "All" : status === "ACTIVE" ? "Active" : "Inactive")}
                    <span>{status === "ALL" ? matches.length : matches.filter(student => student.status === status).length}</span>
                </button>)}
            </div>
        </div>
        {visible.slice(0, view.limit).map(student => {
            const seats = activeAllocations(student);
            const due = balances.get(student.id) ?? 0;
            return <button type="button" className="bp-student-row" key={student.id} onClick={() => onOpen(student.id)}>
                <span className="bp-person">
                    <StudentMark className="bp-avatar" name={student.name} />
                    <span>
                        <strong>{student.name}</strong>
                        <small className="bp-person-meta">
                            <span className="bp-phone">{student.phone || t.owned("No mobile number")}</span>
                            <span className="bp-student-status" data-status={student.status}>
                                {t(student.status === "ACTIVE" ? "Active" : "Inactive")}
                            </span>
                        </small>
                    </span>
                </span>
                {showSeats && <span className="bp-roster-seat">
                    {seats.length ? seats.map(row => <small key={row.id}>
                        <Armchair size={16} aria-hidden="true" /> <span><b>{row.seat.label}</b> · {row.shift.name}</span>
                    </small>) : t("No seat assigned")}
                </span>}
                {fees && <span className={"bp-fee-status" + (!due ? " is-paid" : "")}>
                    {due ? money(due) + " " + t("Due") : t.owned("No outstanding dues")}
                </span>}
                <ChevronRight className="bp-row-chevron" size={18} aria-hidden="true" />
            </button>;
        })}
        {!visible.length && <div className="bp-empty" role="status"><Users size={28} aria-hidden="true" />
            <h2>{t.owned("No students found")}</h2>
            {view.status !== "ALL" || view.query ? <button type="button" className="bp-button bp-button-secondary"
                onClick={() => onView(initialRoster)}>{t("Clear filters")}</button> : <p>{t.owned("Try another name or add a student.")}</p>}
        </div>}
        {visible.length > view.limit && <button type="button" className="bp-button"
            onClick={() => onView({ ...view, limit: view.limit + 50 })}>{t("Load more")}</button>}
    </div>;
}
