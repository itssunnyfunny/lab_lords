import { afterAll, beforeEach, expect, it } from "vitest";
import { readReportSnapshot } from "@/services/branchReportSnapshot.service";
import { createAllocation, createPayment, createStudent, createTestWorld } from "@/tests/factories";
import { disconnectDatabase, resetDatabase, testPrisma } from "@/tests/setup/db";

beforeEach(resetDatabase);
afterAll(disconnectDatabase);

it("keeps the report scoped to one branch, counting people separately from fees at local day boundaries", async () => {
    const local = await createTestWorld();
    const other = await createTestWorld({ shiftName: "Other shift" });
    for (const { branch, seat, shift } of [local, other]) {
        const student = await createStudent({ branchId: branch.id, joinedAt: new Date("2026-01-10") });
        await createAllocation({ studentId: student.id, seatId: seat.id, shiftId: shift.id, startDate: student.joinedAt });
        const fee = (month: number, amount: number, paidAt?: string) => {
            const dueDate = new Date(Date.UTC(2026, month - 1, 10));
            return createPayment({
                branchId: branch.id, studentId: student.id, amount,
                periodStart: new Date(Date.UTC(2026, month - 2, 10)), periodEnd: dueDate, dueDate,
                status: paidAt ? "PAID" : "DUE", paidAt: paidAt ? new Date(paidAt) : null,
            });
        };
        await fee(8, 200, "2026-12-04T18:29:59Z");
        await fee(9, 300, "2026-12-04T18:30:00Z");
        const oldest = await fee(10, 500);
        await fee(11, 600);
        await fee(12, 700); // Still in grace on 12 December.
        await testPrisma.renewalFollowUp.create({ data: {
            branchId: branch.id, studentId: student.id, type: oldest.type, periodStart: oldest.periodStart,
            nextFollowUpAt: new Date("2026-12-12"),
        } });
    }
    const unseated = await createStudent({ branchId: local.branch.id, joinedAt: new Date("2026-01-19") });
    await createPayment({
        branchId: local.branch.id, studentId: unseated.id, amount: 900,
        periodStart: new Date("2026-11-19"), periodEnd: new Date("2026-12-19"), dueDate: new Date("2026-12-19"),
    });

    const snapshot = await readReportSnapshot(local.branch.id, new Date("2026-12-11T19:00:00Z"), {
        timezone: "Asia/Kolkata", paymentGraceDays: 2,
    });
    expect(snapshot).toEqual({
        students: { active: 2, inactive: 0, unseated: 1 },
        seats: { capacity: 1, used: 1, shifts: [{ name: "Morning", used: 1, capacity: 1 }] },
        fees: {
            outstanding: 1800, overdue: 1100, overdueFees: 2, overdueStudents: 1, activeOverdueStudents: 1,
            oldestDaysBeyondGrace: 61, upcoming: 900, upcomingFees: 1,
        },
        collections: { month: 500, recent: 300, previous: 200 },
        followUpsDue: 1,
    });
});
