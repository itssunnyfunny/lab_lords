import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { createTestWorld, createUser, createSaasSubscription, createStudent } from "@/tests/factories";
import { testPrisma as db, resetDatabase, disconnectDatabase } from "@/tests/setup/db";
import { SeatRepairService as Repairs } from "@/services/seatRepair.service";
import { SeatAllocationService } from "@/services/seatAllocation.service";
import { SeatService } from "@/services/seat.service";
async function setup() {
    const w = await createTestWorld();
    await createSaasSubscription({ organizationId: w.org.id, plan: "STANDARD" });
    const student = await createStudent({ branchId: w.branch.id });
    return { actor: w.user.id, b: w.branch.id, seat: w.seat, student, shift: w.shift };
}
describe("Seat repair status", () => {
    beforeEach(resetDatabase);
    afterAll(disconnectDatabase);
    it("keeps a physical desk off all shift maps while blocked and restores it after reopening", async () => {
        const { actor, b, seat, shift, student } = await setup();
        const block = { seatId: seat.id, operation: "block", revision: 0, reason: "Broken socket" };
        await Repairs.change(actor, b, block);
        await Repairs.change(actor, b, block);
        const map = await SeatService.getSeatMap(actor, b, shift.id);
        expect(map.seats[0]).toMatchObject({ repairReason: "Broken socket", occupied: false });
        expect(map.availableCount).toBe(0);
        await expect(SeatAllocationService.assignSeat(actor, seat.id, student.id, shift.id)).rejects.toThrow(
            /repair/,
        );
        await expect(
            Repairs.change((await createUser()).id, b, { seatId: seat.id, revision: 1, operation: "reopen" }),
        ).rejects.toThrow();
        await Repairs.change(actor, b, { seatId: seat.id, revision: 1, operation: "reopen" });
        expect((await SeatService.getSeatMap(actor, b, shift.id)).availableCount).toBe(1);
        expect(await db.seatRepairEvent.count({ where: { seatId: seat.id } })).toBe(2);
    });
    it("serializes a repair against a competing seat assignment", async () => {
        const { actor, b, seat, shift, student } = await setup();
        const results = await Promise.allSettled([
            Repairs.change(actor, b, { seatId: seat.id, operation: "block", revision: 0, reason: "Chair" }),
            SeatAllocationService.assignSeat(actor, seat.id, student.id, shift.id),
        ]);
        expect(results.filter((r) => r.status === "fulfilled")).toHaveLength(1);
        const current = await db.seat.findUniqueOrThrow({
            where: { id: seat.id },
            include: { seatAllocations: { where: { endDate: null } } },
        });
        expect(Boolean(current.repairReason) && current.seatAllocations.length > 0).toBe(false);
    });
});
