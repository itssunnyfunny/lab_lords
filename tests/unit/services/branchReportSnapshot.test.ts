import { beforeEach, describe, expect, it, vi } from "vitest";
import { readReportSnapshot } from "@/services/branchReportSnapshot.service";

const { transaction, tx } = vi.hoisted(() => ({
    transaction: vi.fn(),
    tx: {
        branch: { findUnique: vi.fn() },
        seatAllocation: { groupBy: vi.fn() },
        student: { groupBy: vi.fn(), count: vi.fn() },
        payment: { aggregate: vi.fn() },
        feeCollection: { aggregate: vi.fn() },
        renewalFollowUp: { count: vi.fn() },
    },
}));
vi.mock("@/lib/prisma", () => ({ prisma: { $transaction: transaction } }));
vi.mock("@/services/accessPolicy.service", () => ({ AccessPolicy: {} }));

// 1 January at 00:15 in the organization calendar.
const asOf = new Date("2026-12-31T18:45:00Z");
const policy = { timezone: "Asia/Kolkata", paymentGraceDays: 2 };
const read = () => readReportSnapshot("branch", asOf, policy);
const empty = {
    _sum: { amount: null, collectedAmount: null, waivedAmount: null },
    _min: { dueDate: null }, _count: 0,
};

beforeEach(() => {
    vi.resetAllMocks();
    transaction.mockImplementation((fn: (client: typeof tx) => unknown) => fn(tx));
    tx.branch.findUnique.mockResolvedValue({ _count: { seats: 0 }, shifts: [] });
    tx.seatAllocation.groupBy.mockResolvedValue([]);
    tx.student.groupBy.mockResolvedValue([]);
    tx.student.count.mockResolvedValue(0);
    tx.payment.aggregate.mockResolvedValue(empty);
    tx.feeCollection.aggregate.mockResolvedValue({ _sum: { amount: null } });
    tx.renewalFollowUp.count.mockResolvedValue(0);
});

describe("branch report snapshot", () => {
    it("counts active students once and uses scoped shift slots from the same read transaction", async () => {
        tx.branch.findUnique.mockResolvedValue({ _count: { seats: 3 }, shifts: [
            { id: "s1", name: "Morning" }, { id: "s2", name: "Evening" },
        ] });
        tx.seatAllocation.groupBy.mockResolvedValue([{ shiftId: "s1", _count: 2 }, { shiftId: "s2", _count: 1 }]);
        tx.student.groupBy.mockResolvedValueOnce([{ status: "ACTIVE", _count: 4 }, { status: "INACTIVE", _count: 1 }]);
        tx.student.count.mockResolvedValue(2);

        const result = await read();
        expect(transaction).toHaveBeenCalledExactlyOnceWith(expect.any(Function), expect.objectContaining({ isolationLevel: "RepeatableRead" }));
        expect(tx.branch.findUnique).toHaveBeenCalledWith(expect.objectContaining({ where: { id: "branch" } }));
        const interval = { startDate: { lte: asOf }, OR: [{ endDate: null }, { endDate: { gt: asOf } }] };
        expect(tx.seatAllocation.groupBy).toHaveBeenCalledWith({
            by: ["shiftId"], where: { branchId: "branch", seat: { branchId: "branch" }, ...interval }, _count: true,
        });
        expect(tx.student.count).toHaveBeenCalledWith({ where: {
            branchId: "branch", status: "ACTIVE",
            seatAllocations: { none: { branchId: "branch", shift: { status: "ACTIVE" }, ...interval } },
        } });
        expect(result.students).toEqual({ active: 4, inactive: 1, unseated: 2 });
        expect(result.seats).toEqual({ capacity: 6, used: 3, shifts: [
            { name: "Evening", used: 1, capacity: 3 }, { name: "Morning", used: 2, capacity: 3 },
        ] });
    });

    it("separates remaining balances, people and periods using local grace and next-week boundaries", async () => {
        const due = { branchId: "branch", status: "DUE", amount: { gt: 0 } };
        const overdue = { ...due, dueDate: { lt: new Date("2026-12-29T18:30:00Z") } };
        const tomorrow = new Date("2027-01-01T18:30:00Z");
        const oldest = new Date("2026-12-26T18:30:00Z");
        const sums = (amount: number, collectedAmount: number, waivedAmount: number, count: number) => ({
            _sum: { amount, collectedAmount, waivedAmount }, _min: { dueDate: oldest }, _count: count,
        });
        tx.payment.aggregate
            .mockResolvedValueOnce(sums(5000, 800, 200, 4))
            .mockResolvedValueOnce(sums(3000, 700, 100, 3))
            .mockResolvedValueOnce(sums(1500, 400, 0, 1));
        tx.student.groupBy.mockResolvedValueOnce([{ status: "ACTIVE", _count: 4 }, { status: "INACTIVE", _count: 1 }])
            .mockResolvedValueOnce([{ status: "ACTIVE", _count: 1 }, { status: "INACTIVE", _count: 1 }]);
        tx.renewalFollowUp.count.mockResolvedValue(3);

        const result = await read();
        expect(tx.payment.aggregate.mock.calls.slice(0, 3).map(([args]) => args.where)).toEqual([
            { ...due, dueDate: { lt: tomorrow } }, overdue,
            { ...due, dueDate: { gte: tomorrow, lt: new Date("2027-01-08T18:30:00Z") } },
        ]);
        expect(tx.student.groupBy).toHaveBeenCalledWith({
            by: ["status"], where: { branchId: "branch", payments: { some: overdue } }, _count: true,
        });
        expect(result.fees).toEqual({
            outstanding: 4000, overdue: 2200, overdueFees: 3, overdueStudents: 2, activeOverdueStudents: 1,
            oldestDaysBeyondGrace: 3, upcoming: 1100, upcomingFees: 1,
        });
        expect(tx.renewalFollowUp.count).toHaveBeenCalledWith({ where: {
            branchId: "branch", completedAt: null, nextFollowUpAt: { lt: new Date("2027-01-02T00:00:00Z") },
        } });
        expect(result.followUpsDue).toBe(3);
    });

    it("counts nonvoid receipts and dated legacy cash in the new month and two completed local weeks", async () => {
        const ranges = [
            { gte: new Date("2026-12-31T18:30:00Z"), lte: asOf },
            { gte: new Date("2026-12-24T18:30:00Z"), lt: new Date("2026-12-31T18:30:00Z") },
            { gte: new Date("2026-12-17T18:30:00Z"), lt: new Date("2026-12-24T18:30:00Z") },
        ];
        for (const amount of [150, 300, 450]) tx.feeCollection.aggregate.mockResolvedValueOnce({ _sum: { amount } });
        tx.payment.aggregate.mockImplementation(({ where }) => where.paidAt ? { _sum: { amount: 100 } } : empty);
        const result = await read();
        expect(result.collections).toEqual({ month: 250, recent: 400, previous: 550 });
        for (const range of ranges) {
            expect(tx.feeCollection.aggregate).toHaveBeenCalledWith({
                where: { branchId: "branch", voidedAt: null, collectedAt: range }, _sum: { amount: true },
            });
            expect(tx.payment.aggregate).toHaveBeenCalledWith({
                where: {
                    branchId: "branch", status: "PAID", ledgerBacked: false, paidAt: range,
                    resolutionEvents: { none: { source: "IMPORT_EXECUTION" } },
                },
                _sum: { amount: true },
            });
        }
    });

    it("distinguishes an empty branch from a failed aggregate read", async () => {
        expect(await read()).toEqual({
            students: { active: 0, inactive: 0, unseated: 0 },
            seats: { capacity: 0, used: 0, shifts: [] },
            fees: {
                outstanding: 0, overdue: 0, overdueFees: 0, overdueStudents: 0, activeOverdueStudents: 0,
                oldestDaysBeyondGrace: 0, upcoming: 0, upcomingFees: 0,
            },
            collections: { month: 0, recent: 0, previous: 0 }, followUpsDue: 0,
        });
        tx.feeCollection.aggregate.mockRejectedValueOnce(new Error("unavailable"));
        await expect(read()).rejects.toThrow("unavailable");
    });
});
