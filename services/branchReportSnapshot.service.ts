import type { ReportSnapshot } from "@/ai/contracts/branchReport";
import { recordedCollections } from "@/analytics/recordedCollections";
import type { Prisma } from "@/app/generated/prisma/client";
import { dashboardDateOffset, dashboardDayStart, dashboardToday, paymentMonthBounds } from "@/lib/dashboardMath";
import { remainingFee } from "@/lib/feeBalance";
import { prisma } from "@/lib/prisma";
import { daysBeyondGrace, daysPastDue, overdueCutoffForDay, type PaymentOverduePolicy } from "@/lib/utils/paymentStatus";
import { SeatService } from "@/services/seat.service";

/** Read only after aiGenerate authorization. No student, receipt or contact records leave the database. */
export async function readReportSnapshot(
    branchId: string,
    asOf: Date,
    policy: PaymentOverduePolicy,
): Promise<ReportSnapshot> {
    const { timezone, paymentGraceDays } = policy;
    const today = dashboardToday(asOf, timezone);
    const start = (offset: number) => dashboardDayStart(dashboardDateOffset(today, offset), timezone);
    const tomorrow = start(1);
    const weekStart = start(-7);
    const overdueBefore = overdueCutoffForDay(policy, today);
    const due = { branchId, status: "DUE" as const, amount: { gt: 0 } };
    const pastGrace = { ...due, dueDate: { lt: overdueBefore } };

    return prisma.$transaction(async tx => {
        const balances = async (where: Prisma.PaymentWhereInput) => {
            const { _sum, _count, _min } = await tx.payment.aggregate({
                where, _sum: { amount: true, collectedAmount: true, waivedAmount: true },
                _count: true, _min: { dueDate: true },
            });
            return {
                amount: remainingFee({
                    amount: _sum.amount ?? 0,
                    collectedAmount: _sum.collectedAmount ?? 0,
                    waivedAmount: _sum.waivedAmount ?? 0,
                }),
                count: _count,
                oldest: _min.dueDate,
            };
        };
        const roster = (where: Prisma.StudentWhereInput) => tx.student.groupBy({
            by: ["status"], where, _count: true,
        });
        const [students, debtors, unseated, occupancy, outstanding, overdue, upcoming, month, recent, previous, followUpsDue] =
            await Promise.all([
                roster({ branchId }),
                // Count each student once, even with several unpaid periods or a MultiShift.
                roster({ branchId, payments: { some: pastGrace } }),
                tx.student.count({
                    where: {
                        branchId, status: "ACTIVE",
                        seatAllocations: { none: {
                            branchId, shift: { status: "ACTIVE" }, startDate: { lte: asOf },
                            OR: [{ endDate: null }, { endDate: { gt: asOf } }],
                        } },
                    },
                }),
                SeatService.generateOccupancySnapshot(branchId, asOf, tx),
                balances({ ...due, dueDate: { lt: tomorrow } }),
                balances(pastGrace),
                // Only recorded fees, never projected anniversaries or membership terms.
                balances({ ...due, dueDate: { gte: tomorrow, lt: start(8) } }),
                recordedCollections(tx, branchId, { gte: paymentMonthBounds(asOf, timezone).start, lte: asOf }),
                recordedCollections(tx, branchId, { gte: weekStart, lt: start(0) }),
                recordedCollections(tx, branchId, { gte: start(-14), lt: weekStart }),
                tx.renewalFollowUp.count({
                    where: {
                        branchId, completedAt: null,
                        // Contact dates are calendar labels stored at UTC midnight.
                        nextFollowUpAt: { lt: new Date(`${dashboardDateOffset(today, 1)}T00:00:00Z`) },
                    },
                }),
            ]);

        return {
            students: {
                active: students.find(row => row.status === "ACTIVE")?._count ?? 0,
                inactive: students.find(row => row.status === "INACTIVE")?._count ?? 0,
                unseated,
            },
            seats: {
                capacity: occupancy.totalShiftCapacity,
                used: occupancy.totalUsedSlots,
                shifts: occupancy.shifts
                    .sort((a, b) => a.shiftName.localeCompare(b.shiftName, "en-IN") || a.shiftId.localeCompare(b.shiftId))
                    .map(({ shiftName, used, capacity }) => ({ name: shiftName, used, capacity })),
            },
            fees: {
                outstanding: outstanding.amount,
                overdue: overdue.amount,
                overdueFees: overdue.count,
                overdueStudents: debtors.reduce((sum, row) => sum + row._count, 0),
                activeOverdueStudents: debtors.find(row => row.status === "ACTIVE")?._count ?? 0,
                oldestDaysBeyondGrace: overdue.oldest
                    ? daysBeyondGrace(daysPastDue(overdue.oldest, asOf, timezone), paymentGraceDays) : 0,
                upcoming: upcoming.amount,
                upcomingFees: upcoming.count,
            },
            collections: { month, recent, previous },
            followUpsDue,
        };
    }, { isolationLevel: "RepeatableRead", timeout: 30_000 });
}
