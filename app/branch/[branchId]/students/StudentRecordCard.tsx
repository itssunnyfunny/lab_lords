"use client";
import type { ReactNode } from "react";
import { Armchair } from "lucide-react";
import type { StudentListItem } from "@/lib/api/students";
import { StudentMark } from "@/components/ui/StudentMark";
import { Badge } from "@/components/ui/Badge";
import { pageGridCardClass, pageGridCardHoverClass } from "@/components/ui/pageSurface";
import { useTranslation } from "@/components/settings/LocalizedText";
import { useUserPreferences } from "@/components/settings/UserPreferencesApplier";
import { cn } from "@/lib/utils";

export type StudentCardFinancials = { totalDue: number; totalPaid: number; totalWaived: number };
export type StudentRecordCardProps = {
    student: Pick<StudentListItem, "name" | "phone" | "status" | "monthlyFee" | "joinedAt" | "seatAllocations">;
    financials?: StudentCardFinancials;
    canViewPayments: boolean;
    actions?: ReactNode;
    onDetails: () => void;
    detailsLabel: string;
    detailsDisabled?: boolean;
    detailsReason?: string;
};

/** Feature-owned values and allocation pairs; no reads, commands or fee arithmetic. */
export function StudentRecordCard({ student, financials, canViewPayments, actions, onDetails, detailsLabel, detailsDisabled, detailsReason }: StudentRecordCardProps) {
    const t = useTranslation();
    const { formatNumber, formatDate } = useUserPreferences();
    const currency = (value: number) => formatNumber(value, { style: "currency", currency: "INR", maximumFractionDigits: 0 });
    const allocations = student.seatAllocations ?? [];
    return <article data-student-record-card className={cn(pageGridCardClass, pageGridCardHoverClass, "ui-record-card")}>
        <div className="ui-record-card-identity">
            <StudentMark name={student.name} />
            <div className="min-w-0 flex-1">
                <p className="ui-record-card-name"><button type="button" className="ui-record-card-details" onClick={onDetails} disabled={detailsDisabled} title={detailsReason} aria-label={`${t.owned(detailsLabel)} · ${student.name}`}>{student.name}</button></p>
                <div className="ui-record-card-meta">
                    <p>{student.phone || t("No phone")}</p>
                    <Badge variant={student.status === "ACTIVE" ? "success" : "default"}>{t(student.status === "ACTIVE" ? "Active" : "Inactive")}</Badge>
                </div>
            </div>
            {actions && <div className="ui-record-card-actions">{actions}</div>}
        </div>
        <div className="ui-record-card-context ui-student-context">
            <div className="ui-student-seats" role="group" aria-label={t("Seat & shift")}>
                <Armchair size={16} aria-hidden="true" />
                {allocations.length ? (
                    <ul>{allocations.map(allocation => (
                        <li key={allocation.id}>
                            <strong>{allocation.seat.label}</strong>
                            <span aria-hidden="true"> · </span>
                            <span>{allocation.multiShift ? `${allocation.multiShift.name} (${allocation.shift.name})` : allocation.shift.name}</span>
                        </li>
                    ))}</ul>
                ) : <p>{t("No seat assigned")}</p>}
            </div>
            <p className="ui-record-card-joined">{t("Joined")} <span>{formatDate(student.joinedAt)}</span></p>
        </div>
        <div className="ui-record-card-summary">
            {!canViewPayments ? <p>{t("No payment access")}</p> : !financials ? <p>{t("Fee summary")}: {t("Not recorded")}</p> : (
                <dl className="ui-student-amounts" aria-label={t("Fee summary")}>
                    <div className="ui-record-card-due" data-outstanding={financials.totalDue > 0}>
                        <dt>{t("Due")}: </dt><dd>{currency(financials.totalDue)}</dd>
                    </div>
                    <div>
                        <dt>{t("Paid")}: </dt><dd>{currency(financials.totalPaid)}</dd>
                    </div>
                    <div>
                        <dt>{t("Monthly fee")}: </dt>
                        <dd>{typeof student.monthlyFee === "number" ? currency(student.monthlyFee) : t("Not set")}</dd>
                    </div>
                    {financials.totalWaived > 0 && (
                        <div>
                            <dt>{t("Waived")}: </dt><dd>{currency(financials.totalWaived)}</dd>
                        </div>
                    )}
                </dl>
            )}
        </div>
    </article>;
}
