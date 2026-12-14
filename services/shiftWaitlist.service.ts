import { z } from "zod";
import { prisma } from "@/lib/prisma";
import type { Prisma } from "@/app/generated/prisma/client";
import { AccessPolicy } from "@/services/accessPolicy.service";
import { SeatAllocationService } from "@/services/seatAllocation.service";
import { SeatService } from "@/services/seat.service";
import { runSerializableTransaction } from "@/lib/serializableTransaction";
import { attendanceDay } from "@/lib/attendance";
import { validateRequiredPhone } from "@/lib/formValidation";
import { DeskInputError, deskRequestId, deskVersion, requestFingerprint } from "@/lib/deskInput";

const short = z.string().trim().min(1).max(100);
const joinSchema = z.object({
    id: deskRequestId,
    shiftId: short,
    name: short,
    phone: short,
    alternatives: z.string().trim().max(160),
});
const command = z.object({ id: deskRequestId, version: deskVersion });
const offerSchema = command.extend({ until: z.iso.date(), note: z.string().trim().max(240) });
const closeSchema = command.extend({ note: z.string().trim().min(1).max(240) });
const confirmSchema = z.union([command.extend({ seatId: short }), command.extend({ seatLabel: short })]);
const live = ["WAITING", "OFFERED"];
const changed = () => new DeskInputError("The waiting list changed. Refresh before continuing.");

// A seated entry retains its join digest and appends the exact assignment's digest.
// A later move back to the same seat creates a different allocation.
function seatingDigest(allocation: { id: string; seatId: string }) {
    return requestFingerprint([allocation.id, allocation.seatId]);
}

async function matchedStudent(tx: Prisma.TransactionClient, branchId: string, entry: { name: string; phone: string }) {
    const matches = await tx.student.findMany({
        where: { branchId, status: "ACTIVE", name: { equals: entry.name, mode: "insensitive" } },
        select: { id: true, phone: true },
        take: 101,
    });
    const candidates = matches.filter(student => {
        const phone = validateRequiredPhone(student.phone);
        return phone.ok && phone.value === entry.phone;
    });
    return matches.length <= 100 && candidates.length === 1 ? candidates[0].id : null;
}

export class ShiftWaitlistService {
    static async offeredStudent(actor: string, branchId: string, input: unknown) {
        const { id, version } = command.parse(input);
        const offer = await prisma.$transaction(async tx => {
            const access = await AccessPolicy.authorizeAction(actor, branchId, "students", tx);
            await AccessPolicy.authorizeAction(actor, branchId, "seat_allocation", tx);
            const row = await tx.shiftWaitlistEntry.findFirst({ where: { id, branchId, version, status: "OFFERED" } });
            if (!row) throw changed();
            const today = attendanceDay(new Date(), access.timezone);
            if (!row.offerUntil || row.offerUntil < today) return { state: "offer" as const, today };
            return { state: "offered" as const, studentId: await matchedStudent(tx, branchId, row), shiftId: row.shiftId };
        });
        if (offer.state === "offer") return offer;
        if (!offer.studentId) return { state: "admission" as const };
        const shifts = await SeatService.getShiftsCapacity(actor, branchId, offer.studentId);
        const shift = shifts.find(s => s.shiftId === offer.shiftId);
        if (!shift || shift.studentAlreadyAllocated) return { state: "unavailable" as const };
        return { state: "ready" as const, studentId: offer.studentId };
    }

    static async list(
        actor: string,
        branchId: string,
        shiftId: string | undefined,
        history: boolean,
        page: number,
    ) {
        return prisma.$transaction(async (tx) => {
            const access = await AccessPolicy.authorizeAction(actor, branchId, "students", tx);
            const shifts = await tx.shift.findMany({
                where: { branchId, status: "ACTIVE" },
                orderBy: { name: "asc" },
                select: { id: true, name: true, startTime: true, endTime: true },
            });
            const rows = await tx.shiftWaitlistEntry.findMany({
                where: {
                    branchId,
                    ...(shiftId ? { shiftId } : {}),
                    status: history ? { notIn: live } : { in: live },
                },
                orderBy: [{ createdAt: "asc" }, { id: "asc" }],
                skip: (page - 1) * 30,
                take: 31,
                include: { shift: { select: { name: true } } },
            });
            return {
                today: attendanceDay(new Date(), access.timezone),
                timezone: access.timezone,
                shifts,
                rows: rows.slice(0, 30),
                more: rows.length > 30,
            };
        });
    }

    static async join(actor: string, branchId: string, raw: unknown) {
        const input = joinSchema.parse(raw);
        const phone = validateRequiredPhone(input.phone);
        if (!phone.ok) throw new DeskInputError(phone.error);
        const name = input.name.replace(/\s+/g, " ");
        const fingerprint = requestFingerprint([actor, name, phone.value, input.shiftId, input.alternatives]);
        return runSerializableTransaction(async (tx) => {
            await AccessPolicy.authorizeAction(actor, branchId, "students", tx, true);
            const previous = await tx.shiftWaitlistEntry.findFirst({ where: { id: input.id, branchId } });
            if (previous) {
                if (previous.fingerprint.split(":", 1)[0] === fingerprint) return;
                throw changed();
            }
            if (!(await tx.shift.findFirst({ where: { id: input.shiftId, branchId, status: "ACTIVE" } })))
                throw new DeskInputError("Choose an active shift at this branch.");
            const duplicate = await tx.shiftWaitlistEntry.findFirst({
                where: {
                    branchId,
                    shiftId: input.shiftId,
                    name: { equals: name, mode: "insensitive" },
                    phone: phone.value,
                    status: { in: live },
                },
            });
            if (duplicate) throw new DeskInputError("This person is already waiting for this shift.");
            await tx.shiftWaitlistEntry.create({
                data: { ...input, branchId, name, phone: phone.value, actorId: actor, fingerprint },
            });
        });
    }

    static async offer(actor: string, branchId: string, raw: unknown) {
        const data = offerSchema.parse(raw);
        return runSerializableTransaction(async (tx) => {
            const access = await AccessPolicy.authorizeAction(actor, branchId, "students", tx, true);
            if (data.until < attendanceDay(new Date(), access.timezone))
                throw new DeskInputError("Choose today or a later offer deadline.");
            const row = await tx.shiftWaitlistEntry.findFirst({
                where: { id: data.id, branchId, status: { in: live }, version: data.version },
            });
            if (!row) throw changed();
            const earlier = await tx.shiftWaitlistEntry.findFirst({
                where: {
                    branchId,
                    shiftId: row.shiftId,
                    status: "WAITING",
                    OR: [
                        { createdAt: { lt: row.createdAt } },
                        { createdAt: row.createdAt, id: { lt: row.id } },
                    ],
                },
            });
            if (earlier && !data.note)
                throw new DeskInputError("Record why an earlier applicant was skipped.");
            await tx.shiftWaitlistEntry.update({
                where: { id: row.id, branchId },
                data: {
                    status: "OFFERED",
                    offerUntil: data.until,
                    outcome: data.note,
                    actorId: actor,
                    version: { increment: 1 },
                },
            });
        });
    }

    static async close(actor: string, branchId: string, raw: unknown) {
        const data = closeSchema.parse(raw);
        return runSerializableTransaction(async (tx) => {
            await AccessPolicy.authorizeAction(actor, branchId, "students", tx, true);
            const result = await tx.shiftWaitlistEntry.updateMany({
                where: { id: data.id, branchId, status: { in: live }, version: data.version },
                data: { status: "CLOSED", outcome: data.note, actorId: actor, version: { increment: 1 } },
            });
            if (!result.count) throw changed();
        });
    }

    static async seat(actor: string, branchId: string, raw: unknown) {
        const data = confirmSchema.parse(raw);
        return runSerializableTransaction(async (tx) => {
            const access = await AccessPolicy.authorizeAction(actor, branchId, "students", tx, true);
            await AccessPolicy.authorizeAction(actor, branchId, "seat_allocation", tx, true);
            const row = await tx.shiftWaitlistEntry.findFirst({ where: { id: data.id, branchId } });
            if (row?.status === "SEATED") {
                const [, receipt] = row.fingerprint.split(":");
                if (!receipt || !row.studentId || row.version !== data.version + 1) throw changed();
                const allocation = await tx.seatAllocation.findFirst({
                    where: {
                        branchId, studentId: row.studentId, shiftId: row.shiftId, endDate: null,
                        ...("seatId" in data ? { seatId: data.seatId } : { seat: { branchId, label: data.seatLabel } }),
                    },
                    select: { id: true, seatId: true },
                });
                if (!allocation || seatingDigest(allocation) !== receipt) throw changed();
                return;
            }
            if (!row || row.status !== "OFFERED" || row.version !== data.version) throw changed();
            if (!row.offerUntil || row.offerUntil < attendanceDay(new Date(), access.timezone))
                throw new DeskInputError("Renew this offer before assigning a seat.");
            const studentId = await matchedStudent(tx, branchId, row);
            if (!studentId)
                throw new DeskInputError(
                    "Admit the applicant first and verify the registered name and phone.",
                );
            const seat = await tx.seat.findFirst({
                where: { branchId, ...("seatId" in data ? { id: data.seatId } : { label: data.seatLabel }) },
                select: { id: true },
            });
            if (!seat) throw new DeskInputError("Choose a seat at this branch.");
            let receipt: string;
            try {
                const [allocation] = await SeatAllocationService.assignSeatToShiftsInTransaction(
                    actor,
                    seat.id,
                    studentId,
                    [row.shiftId],
                    undefined,
                    tx,
                    branchId,
                );
                receipt = seatingDigest(allocation);
            } catch (error) {
                if (
                    error instanceof Error &&
                    /occupied|already allocated|seat is already assigned in shift|under repair|not active|overlap/i.test(error.message)
                ) {
                    throw new DeskInputError("The requested seat is unavailable for this shift.");
                }
                throw error;
            }
            await tx.shiftWaitlistEntry.update({
                where: { id: row.id, branchId },
                data: {
                    studentId,
                    status: "SEATED",
                    fingerprint: `${row.fingerprint}:${receipt}`,
                    actorId: actor,
                    version: { increment: 1 },
                },
            });
        });
    }
}
