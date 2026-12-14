import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { randomUUID } from "node:crypto";
import { createTestWorld, createUser, createStaff, createSaasSubscription, createStudent, createSeat } from "@/tests/factories";
import { testPrisma as db, resetDatabase, disconnectDatabase } from "@/tests/setup/db";
import { ShiftWaitlistService as Queue } from "@/services/shiftWaitlist.service";
import { SeatAllocationService } from "@/services/seatAllocation.service";
async function setup() {
    const w = await createTestWorld();
    await createSaasSubscription({ organizationId: w.org.id, plan: "STANDARD" });
    return { actor: w.user.id, b: w.branch.id, shift: w.shift, seat: w.seat };
}
describe("Shift waiting list", () => {
    beforeEach(resetDatabase);
    afterAll(disconnectDatabase);
    it("seats consecutive applicants independently, including a waiting prospect admitted after the first assignment", async () => {
        const { actor, b, shift, seat } = await setup();
        const secondSeat = await createSeat({ branchId: b, label: "W-02" });
        const entry = (name: string, phone: string) => ({ id: randomUUID(), shiftId: shift.id, name, phone, alternatives: "" });
        const first = entry("First Member", "9800008101");
        const next = entry("Waiting Applicant", "9800008102");
        const other = entry("Other Member", "9800008103");
        const firstMember = await createStudent({ branchId: b, name: first.name, phone: first.phone });
        const otherMember = await createStudent({ branchId: b, name: other.name, phone: other.phone });
        for (const applicant of [first, next, other]) await Queue.join(actor, b, applicant);
        const recordOffer = (id: string) => Queue.offer(actor, b, { id, version: 1, until: "2090-12-31", note: "Applicant contacted at the desk." });
        await recordOffer(first.id);
        await recordOffer(other.id);
        await Queue.seat(actor, b, { id: first.id, version: 2, seatId: seat.id });
        const remaining = await Queue.list(actor, b, shift.id, false, 1);
        expect(remaining.rows.map(r => [r.id, r.status, r.version])).toEqual(expect.arrayContaining([[next.id, "WAITING", 1], [other.id, "OFFERED", 2]]));
        await expect(Queue.offeredStudent(actor, b, { id: other.id, version: 2 })).resolves.toEqual({ state: "ready", studentId: otherMember.id });
        await expect(Queue.seat(actor, b, { id: next.id, version: 1, seatId: secondSeat.id })).rejects.toThrow(/waiting list changed/);
        await recordOffer(next.id);
        await expect(Queue.offeredStudent(actor, b, { id: next.id, version: 2 })).resolves.toEqual({ state: "admission" });
        const admitted = await createStudent({ branchId: b, name: next.name, phone: next.phone });
        await expect(Queue.offeredStudent(actor, b, { id: next.id, version: 2 })).resolves.toEqual({ state: "ready", studentId: admitted.id });
        await expect(Queue.seat(actor, b, { id: next.id, version: 2, seatId: seat.id })).rejects.toThrow("The requested seat is unavailable for this shift.");
        expect(await db.shiftWaitlistEntry.findFirst({ where: { id: next.id, branchId: b } })).toMatchObject({ status: "OFFERED", version: 2 });
        await Queue.seat(actor, b, { id: next.id, version: 2, seatId: secondSeat.id });
        expect((await Queue.list(actor, b, shift.id, false, 1)).rows.map(r => r.id)).toEqual([other.id]);
        expect(await db.seatAllocation.count({ where: { branchId: b, studentId: { in: [firstMember.id, admitted.id] }, endDate: null } })).toBe(2);
    });
    it("rejects a competing seat choice while allowing a retry of the winning confirmation", async () => {
        const { actor, b, shift, seat } = await setup();
        const manager = await createUser();
        await createStaff({ userId: manager.id, branchId: b, role: "MANAGER" });
        const other = await createSeat({ branchId: b, label: "W-02" });
        const entry = { id: randomUUID(), name: "Waiting Member", phone: "9800008105", shiftId: shift.id, alternatives: "" };
        const student = await createStudent({ branchId: b, name: entry.name, phone: entry.phone });
        await Queue.join(actor, b, entry);
        await Queue.offer(actor, b, { id: entry.id, version: 1, until: "2090-12-31", note: "" });
        const offer = { id: entry.id, version: 2 };
        for (const user of [actor, manager.id]) {
            await expect(Queue.offeredStudent(user, b, offer)).resolves.toEqual({ state: "ready", studentId: student.id });
        }

        const winner = { ...offer, seatId: seat.id };
        await Queue.seat(actor, b, winner);
        const changed = "The waiting list changed. Refresh before continuing.";
        await expect(Queue.seat(manager.id, b, { ...offer, seatId: other.id })).rejects.toThrow(changed);
        await expect(Queue.seat(actor, b, { ...offer, seatLabel: other.label })).rejects.toThrow(changed);
        await expect(Queue.seat(actor, b, { ...winner, version: 1 })).rejects.toThrow(changed);
        await expect(Queue.seat(actor, b, winner)).resolves.toBeUndefined();
        await expect(Queue.seat(actor, b, { ...offer, seatLabel: seat.label })).resolves.toBeUndefined();
        await expect(Queue.join(actor, b, entry)).resolves.toBeUndefined();
        await expect(Queue.join(actor, b, { ...entry, name: "Another applicant" })).rejects.toThrow(changed);
        expect(await db.seatAllocation.findMany({
            where: { branchId: b, studentId: student.id, shiftId: shift.id },
            select: { seatId: true, endDate: true },
        })).toEqual([{ seatId: seat.id, endDate: null }]);
        expect(await db.shiftWaitlistEntry.findFirst({ where: { id: entry.id, branchId: b } }))
            .toMatchObject({ status: "SEATED", actorId: actor, studentId: student.id, version: 3 });
    });
    it("does not confuse a later move back to the same seat with the original allocation", async () => {
        const { actor, b, shift, seat } = await setup();
        const other = await createSeat({ branchId: b, label: "W-02" });
        const entry = { id: randomUUID(), name: "Moved Member", phone: "9800008106", shiftId: shift.id, alternatives: "" };
        const student = await createStudent({ branchId: b, name: entry.name, phone: entry.phone });
        await Queue.join(actor, b, entry);
        await Queue.offer(actor, b, { id: entry.id, version: 1, until: "2090-12-31", note: "" });
        const command = { id: entry.id, version: 2, seatId: seat.id };
        await Queue.seat(actor, b, command);
        const active = { branchId: b, shiftId: shift.id, studentId: student.id, endDate: null };
        const original = await db.seatAllocation.findFirstOrThrow({ where: active });
        const [moved] = await SeatAllocationService.updateAllocation(actor, [original.id], other.id, student.id, [shift.id]);
        await expect(Queue.seat(actor, b, { ...command, seatId: other.id })).rejects.toThrow(/waiting list changed/);
        const [back] = await SeatAllocationService.updateAllocation(actor, [moved.id], seat.id, student.id, [shift.id]);
        await expect(Queue.seat(actor, b, command)).rejects.toThrow(/waiting list changed/);
        expect(await db.seatAllocation.findMany({ where: active, select: { id: true } })).toEqual([{ id: back.id }]);
    });
    it("routes an expired offer back to renewal before showing available seats", async () => {
        const { actor, b, shift, seat } = await setup();
        const applicant = { id: randomUUID(), name: "Expired Applicant", phone: "9800008104", shiftId: shift.id, alternatives: "" };
        await Queue.join(actor, b, applicant);
        await Queue.offer(actor, b, { id: applicant.id, version: 1, until: "2090-12-31", note: "" });
        await db.shiftWaitlistEntry.update({ where: { id: applicant.id }, data: { offerUntil: "2000-01-01" } });
        const command = { id: applicant.id, version: 2 };
        expect(await Queue.offeredStudent(actor, b, command)).toMatchObject({ state: "offer" });
        await expect(Queue.seat(actor, b, { ...command, seatId: seat.id })).rejects.toThrow(/Renew this offer/);
    });
    it("deduplicates retried entries, preserves priority and requires an explanation for skipping", async () => {
        const { actor, b, shift } = await setup();
        const input = {
            id: randomUUID(),
            shiftId: shift.id,
            name: "First Applicant",
            phone: "9876543210",
            alternatives: "Evening",
        };
        await Queue.join(actor, b, input);
        await Queue.join(actor, b, input);
        await expect(Queue.join(actor, b, { ...input, id: randomUUID() })).rejects.toThrow(/already waiting/);
        const second = { ...input, id: randomUUID(), name: "Second Applicant" };
        await Queue.join(actor, b, second);
        const offer = { id: second.id, version: 1, until: "2090-12-31", note: "" };
        await expect(Queue.offer(actor, b, offer)).rejects.toThrow(/skipped/);
        await Queue.offer(actor, b, { ...offer, note: "First applicant requested next month." });
        expect(await db.seatAllocation.count()).toBe(0);
        await expect(Queue.close(actor, b, { id: second.id, version: 1, note: "stale" })).rejects.toThrow();
        expect((await Queue.list(actor, b, shift.id, false, 1)).rows.map((r) => r.id)).toEqual([
            input.id,
            second.id,
        ]);
    });
    it("only confirms a matching admitted student at a real free seat once", async () => {
        const { actor, b, seat, shift } = await setup();
        const r = {
            id: randomUUID(),
            name: "Local Student",
            phone: "9876543211",
            shiftId: shift.id,
            alternatives: "",
        };
        await Queue.join(actor, b, r);
        await Queue.offer(actor, b, { id: r.id, version: 1, until: "2090-12-31", note: "Called" });
        const confirmation = { id: r.id, version: 2, seatId: seat.id };
        await expect(Queue.offeredStudent(actor, b, confirmation)).resolves.toEqual({ state: "admission" });
        await expect(Queue.seat(actor, b, confirmation)).rejects.toThrow(/Admit/);
        const student = await createStudent({ branchId: b, name: r.name, phone: r.phone });
        await expect(Queue.offeredStudent(actor, b, confirmation)).resolves.toEqual({ state: "ready", studentId: student.id });
        const other = await createTestWorld();
        await expect(Queue.seat(actor, b, { ...confirmation, seatId: other.seat.id })).rejects.toThrow(/seat at this branch/);
        await expect(Queue.offeredStudent(other.user.id, b, confirmation)).rejects.toThrow();
        expect(await db.seatAllocation.count({ where: { studentId: student.id } })).toBe(0);
        await Promise.all([Queue.seat(actor, b, confirmation), Queue.seat(actor, b, confirmation)]);
        expect(
            await db.seatAllocation.count({
                where: { studentId: student.id, seatId: seat.id, endDate: null },
            }),
        ).toBe(1);
        await expect(Queue.list((await createUser()).id, b, undefined, false, 1)).rejects.toThrow();
        expect((await Queue.list(actor, b, undefined, true, 1)).rows[0].status).toBe("SEATED");
    });
});
