import { createHash } from "node:crypto";
import { prisma } from "@/lib/prisma";
import { dashboardDateOffset, dashboardDayStart, dashboardToday } from "@/lib/dashboardMath";
import { remainingFee } from "@/lib/feeBalance";
import { lockerCommand, lockerQuery, type LockerCommand } from "@/lib/lockers";
import { AccessPolicy } from "@/services/accessPolicy.service";
import { lockFeeStudent } from "@/services/feeCollection.service";
import type { Prisma } from "@/app/generated/prisma/client";

export class LockerError extends Error {
    constructor(readonly status: number, message: string) { super(message); }
}
const missing = () => new LockerError(404, "Not found");
const pageSize = 40;
const studentSelect = { id: true, name: true } as const;
function page<T extends { id: string }>(rows: T[]) {
    const items = rows.slice(0, pageSize);
    return { items, next: rows.length > pageSize ? items[items.length - 1].id : null };
}

export async function readLockers(actorId: string, branchId: string, input: unknown) {
    const query = lockerQuery.parse(input);
    return prisma.$transaction(async tx => {
        const access = await AccessPolicy.authorizeCapability(actorId, branchId, "lockersView", tx);
        const after = query.after ? { id: { lt: query.after } } : {};
        const order = { orderBy: { id: "desc" as const }, take: pageSize + 1 };
        const person = {
            ...studentSelect, status: true,
            seatAllocations: {
                where: { branchId, endDate: null }, take: 12,
                select: { seat: { select: { label: true } }, shift: { select: { name: true } } },
            },
        } as const;
        if (query.view === "students") {
            return page(await tx.student.findMany({ where: { branchId, status: "ACTIVE", ...after,
                OR: [
                    { name: { contains: query.search, mode: "insensitive" } },
                    { seatAllocations: { some: { branchId, endDate: null, seat: { label: { contains: query.search, mode: "insensitive" } } } } },
                ] }, select: person, ...order }));
        }
        if (query.view === "history") {
            if (!query.lockerId || !await tx.locker.findFirst({ where: { id: query.lockerId, branchId }, select: { id: true } })) throw missing();
            const rows = await tx.lockerRental.findMany({
                where: { lockerId: query.lockerId, branchId, ...after }, ...order,
                select: { id: true, issuedAt: true, returnedAt: true, student: { select: studentSelect },
                    issuedBy: { select: { name: true } }, returnedBy: { select: { name: true } },
                    payment: access.permissions.view_payments && { select: { id: true, amount: true, status: true,
                        periodEnd: true, collectedAmount: true, waivedAmount: true } } },
            });
            return page(rows.map(({ payment, ...row }) => ({ ...row, ...(access.permissions.view_payments
                ? { payment: payment ? { id: payment.id, amount: payment.amount, status: payment.status,
                    periodEnd: payment.periodEnd, remaining: remainingFee(payment) } : null } : {}) })));
        }
        // Resolve the optional roster shortcut inside the authorized branch.
        const student = query.studentId ? await tx.student.findFirst({
            where: { id: query.studentId, branchId }, select: person,
        }) : null;
        if (query.studentId && !student) throw missing();
        const open = { branchId, returnedAt: null };
        const vacant = { rentals: { none: open } };
        const held = { rentals: { some: { ...open, studentId: student?.id } } };
        const scope = { branchId, ...(student ? { OR: [vacant, held] } : {}) };
        const matches = { contains: query.search, mode: "insensitive" as const };
        const search = { OR: [
            { label: matches },
            { rentals: { some: { ...open, student: { branchId, OR: [
                { name: matches },
                { seatAllocations: { some: { branchId, endDate: null, seat: { label: matches } } } },
            ] } } } },
        ] };
        const filter = query.status === "issued" ? held : query.status === "available" ? vacant : {};
        const [rows, total, available] = await Promise.all([
            tx.locker.findMany({
                where: { ...scope, ...after, ...filter, ...(query.search ? { AND: [search] } : {}) }, ...order,
                select: { id: true, label: true, rentals: { where: open,
                    select: { id: true, student: { select: person } }, take: 1 } },
            }),
            tx.locker.count({ where: scope }),
            tx.locker.count({ where: { branchId, ...vacant } }),
        ]);
        return { ...page(rows), student, total, available };
    });
}

async function lockLocker(tx: Prisma.TransactionClient, branchId: string, id: string) {
    const rows = await tx.$queryRaw<{ id: string }[]>`SELECT "id" FROM "Locker" WHERE "id" = ${id} AND "branchId" = ${branchId} FOR UPDATE`;
    if (!rows.length) throw missing();
}

async function issue(tx: Prisma.TransactionClient, actorId: string, branchId: string, timezone: string,
    command: Extract<LockerCommand, { action: "issue" }>) {
    if (command.charge) await AccessPolicy.authorizeCapability(actorId, branchId, "paymentsGenerate", tx);
    const { key, lockerId, studentId, charge } = command;
    const hash = createHash("sha256").update(JSON.stringify([lockerId, studentId, charge?.amount, charge?.through])).digest("hex");
    await tx.$queryRaw`SELECT 1 AS locked FROM pg_advisory_xact_lock(hashtextextended(${JSON.stringify(["locker", branchId, actorId, key])}, 0))`;
    const prior = await tx.lockerRental.findUnique({ where: { branchId_issuedById_issueKey: { branchId, issuedById: actorId, issueKey: key } } });
    if (prior) {
        if (prior.requestHash !== hash) throw new LockerError(409, "This issue request has already been used.");
        return { id: prior.id };
    }
    await lockFeeStudent(tx, studentId, branchId);
    await lockLocker(tx, branchId, lockerId);
    if (!await tx.student.findFirst({ where: { id: studentId, branchId, status: "ACTIVE" }, select: { id: true } })) throw missing();
    if (await tx.lockerRental.findFirst({ where: { lockerId, branchId, returnedAt: null }, select: { id: true } })) {
        throw new LockerError(409, "This locker has already been issued.");
    }
    let issuedAt = new Date();
    let paymentId: string | null = null;
    if (charge) {
        // The ledger identifies bills by student/type/exact period start. Two
        // lockers may be issued to the same student within one clock tick.
        const latest = await tx.payment.findFirst({ where: { branchId, studentId, type: "LOCKER_RENT" },
            orderBy: { periodStart: "desc" }, select: { periodStart: true } });
        if (latest && latest.periodStart >= issuedAt) issuedAt = new Date(latest.periodStart.getTime() + 1);
        if (charge.through < dashboardToday(issuedAt, timezone) || charge.through >= "9999-12-31") {
            throw new LockerError(400, "Choose a charge end date on or after issue.");
        }
        const periodEnd = new Date(dashboardDayStart(dashboardDateOffset(charge.through, 1), timezone).getTime() - 1);
        const payment = await tx.payment.create({ data: { branchId, studentId, type: "LOCKER_RENT", amount: charge.amount,
            periodStart: issuedAt, periodEnd, dueDate: issuedAt, ledgerBacked: true }, select: { id: true } });
        paymentId = payment.id;
        await tx.branch.update({ where: { id: branchId }, data: { lastDataChange: issuedAt } });
    }
    return tx.lockerRental.create({ data: { branchId, lockerId, studentId, issuedAt, issuedById: actorId,
        requestHash: hash, issueKey: key, paymentId }, select: { id: true } });
}

export async function writeLocker(actorId: string, branchId: string, input: unknown) {
    const command = lockerCommand.parse(input);
    return prisma.$transaction(async tx => {
        const access = await AccessPolicy.authorizeCapability(actorId, branchId,
            command.action === "create" ? "lockersCreate" : "lockersIssue", tx);
        if (command.action === "create") {
            const label = command.label.toUpperCase();
            return tx.locker.upsert({ where: { branchId_label: { branchId, label } },
                create: { branchId, label, createdById: actorId }, update: {}, select: { id: true } });
        }
        if (command.action === "issue") return issue(tx, actorId, branchId, access.timezone, command);
        await lockLocker(tx, branchId, command.lockerId);
        const rental = await tx.lockerRental.findFirst({ where: { id: command.rentalId, branchId, lockerId: command.lockerId } });
        if (!rental) throw missing();
        if (!rental.returnedAt) await tx.lockerRental.update({ where: { id: rental.id }, data: {
            returnedAt: new Date(Math.max(Date.now(), rental.issuedAt.getTime())), returnedById: actorId,
        } });
        return { id: rental.id };
    });
}
