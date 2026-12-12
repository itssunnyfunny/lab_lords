import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { AccessPolicy } from "@/services/accessPolicy.service";
import { DeskInputError } from "@/lib/deskInput";
import { runAllocationTransaction } from "@/lib/allocationTransaction";

const change = z.object({
    seatId: z.string().trim().min(1).max(128),
    revision: z.coerce.number().int().min(0),
    operation: z.enum(["block", "reopen"]),
    reason: z.string().trim().max(160).optional(),
});

export class SeatRepairService {
    static async list(actor: string, branchId: string, search: string, page: number) {
        return prisma.$transaction(async (tx) => {
            await AccessPolicy.authorizeAction(actor, branchId, "seat_allocation", tx);
            const [total, blocked, rows] = await Promise.all([
                tx.seat.count({ where: { branchId } }),
                tx.seat.count({ where: { branchId, repairReason: { not: null } } }),
                tx.seat.findMany({
                    where: { branchId, label: { contains: search.slice(0, 100), mode: "insensitive" } },
                    select: {
                        id: true,
                        label: true,
                        repairReason: true,
                        repairRevision: true,
                        _count: { select: { seatAllocations: { where: { endDate: null } } } },
                    },
                    orderBy: [{ label: "asc" }, { id: "asc" }],
                    skip: (page - 1) * 40,
                    take: 41,
                }),
            ]);
            return { total, blocked, rows: rows.slice(0, 40), more: rows.length > 40 };
        });
    }

    static async change(actor: string, branchId: string, raw: unknown) {
        const data = change.parse(raw);
        const reason = data.operation === "block" ? data.reason?.trim() : null;
        if (data.operation === "block" && !reason)
            throw new DeskInputError("Enter the reason for the repair.");
        return runAllocationTransaction(async (tx) => {
            await AccessPolicy.authorizeAction(actor, branchId, "seat_allocation", tx);
            await AccessPolicy.authorizeCapability(actor, branchId, "seatsManage", tx);
            const seat = await tx.seat.findFirst({ where: { id: data.seatId, branchId } });
            if (!seat) throw new DeskInputError("Seat unavailable.");
            if (seat.repairRevision === data.revision + 1 && seat.repairReason === reason) return;
            if (
                seat.repairRevision !== data.revision ||
                (data.operation === "block") !== (seat.repairReason === null)
            )
                throw new DeskInputError("The repair status changed. Refresh the seat list.");
            if (
                reason &&
                (await tx.seatAllocation.findFirst({
                    where: { seatId: seat.id, branchId, endDate: null },
                    select: { id: true },
                }))
            )
                throw new DeskInputError(
                    "Move or release the current allocations before blocking this seat.",
                );
            await tx.seat.update({
                where: { id: seat.id, branchId, repairRevision: data.revision },
                data: { repairReason: reason, repairRevision: { increment: 1 } },
            });
            await tx.seatRepairEvent.create({
                data: { seatId: seat.id, branchId, actorId: actor, revision: data.revision + 1, reason },
            });
            await tx.branch.update({ where: { id: branchId }, data: { lastDataChange: new Date() } });
        });
    }
}
