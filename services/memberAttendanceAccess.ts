import { createHash, randomBytes } from "node:crypto";
import { Prisma } from "@/app/generated/prisma/client";
import { prisma } from "@/lib/prisma";
import { deskAttendanceSchema, type AttendanceInviteStatus, type DeskAttendanceInput, type MemberAttendanceState } from "@/lib/memberAttendance";
import { AccessPolicy } from "./accessPolicy.service";
import { EntitlementService } from "./entitlement.service";

export class MemberAttendanceUnavailable extends Error {
    constructor() { super("This attendance link is unavailable. Ask the desk for help."); }
}
export class AttendanceLinkConflict extends Error {
    constructor() { super("The account status changed. Check the latest status before trying again."); }
}
const unavailable = () => new MemberAttendanceUnavailable();
const digest = (token: string) => createHash("sha256").update(token).digest("hex");

export async function attendanceTransaction<T>(work: (tx: Prisma.TransactionClient) => Promise<T>) {
    for (let attempt = 0; ; attempt++) {
        try {
            return await prisma.$transaction(work, { isolationLevel: "Serializable", timeout: 20000 });
        } catch (error) {
            if (attempt < 4 && error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2034") continue;
            throw error;
        }
    }
}

async function requireMemberWorkspace(branchId: string, tx: Prisma.TransactionClient) {
    const profile = await EntitlementService.getBranchProfile(branchId, tx);
    if (!profile.canWrite || !["STANDARD", "PRO"].includes(profile.effectivePlan)) throw unavailable();
}

export async function requireAttendanceMember(userId: string, tx: Prisma.TransactionClient) {
    const link = await tx.studentAttendanceLink.findUnique({
        where: { memberUserId: userId }, select: { studentId: true, branchId: true },
    });
    if (!link) throw unavailable();
    await requireMemberWorkspace(link.branchId, tx);
    return link;
}

export async function requireReceptionCode(branchId: string, token: string, tx: Prisma.TransactionClient) {
    const code = await tx.attendanceReceptionCode.findUnique({ where: { branchId } });
    if (!code || code.codeHash !== digest(token) || code.expiresAt.getTime() <= Date.now()) throw unavailable();
}

export async function getAttendanceInviteStatus(actorId: string, branchId: string, studentId: string): Promise<{ status: AttendanceInviteStatus }> {
    return prisma.$transaction(async tx => {
        await AccessPolicy.authorizeCapability(actorId, branchId, "attendanceCorrect", tx);
        const student = await tx.student.findFirst({
            where: { id: studentId, branchId },
            select: { attendanceLink: { select: { memberUserId: true, inviteExpiresAt: true } } },
        });
        if (!student) throw unavailable();
        if (student.attendanceLink?.memberUserId) return { status: "linked" as const };
        if (student.attendanceLink?.inviteExpiresAt && student.attendanceLink.inviteExpiresAt > new Date()) return { status: "pending" as const };
        return { status: "none" as const };
    }, { isolationLevel: "RepeatableRead" });
}

export async function manageAttendanceLink(actorId: string, branchId: string, input: DeskAttendanceInput) {
    const data = deskAttendanceSchema.parse(input);
    return attendanceTransaction(async tx => {
        if (data.kind === "DISPLAY") {
            await AccessPolicy.authorizeCapability(actorId, branchId, "attendanceRecord", tx);
            const token = randomBytes(32).toString("base64url");
            const expiresAt = new Date(Date.now() + 90_000);
            const fields = { expiresAt, codeHash: digest(token), issuedById: actorId };
            await tx.attendanceReceptionCode.upsert({ where: { branchId }, create: { branchId, ...fields }, update: fields });
            return { token, expiresAt };
        }
        await AccessPolicy.authorizeCapability(actorId, branchId, "attendanceCorrect", tx);
        const student = await tx.student.findFirst({ where: { id: data.studentId, branchId }, select: { status: true } });
        if (!student) throw unavailable();
        if (data.kind === "REVOKE") {
            // A claim and a cancellation compete for the same pending row. Keep the
            // confirmed intent in the write predicate, including on transaction retry.
            const pending = data.expectedStatus === "pending";
            const result = await tx.studentAttendanceLink.updateMany({
                where: { studentId: data.studentId, branchId, ...(pending
                    ? { memberUserId: null, inviteHash: { not: null }, inviteExpiresAt: { gt: new Date() } }
                    : { memberUserId: { not: null } }) },
                data: { managedById: actorId, inviteHash: null, inviteExpiresAt: null, ...(!pending && { memberUserId: null }) },
            });
            if (result.count !== 1) throw new AttendanceLinkConflict();
            return { revoked: true };
        }
        const existing = await tx.studentAttendanceLink.findUnique({ where: { studentId: data.studentId } });
        if (existing?.memberUserId || student.status !== "ACTIVE") throw unavailable();
        const token = randomBytes(32).toString("base64url");
        const expiresAt = new Date(Date.now() + 10 * 60_000);
        const fields = { managedById: actorId, inviteHash: digest(token), inviteExpiresAt: expiresAt };
        await tx.studentAttendanceLink.upsert({ where: { studentId: data.studentId },
            create: { studentId: data.studentId, branchId, ...fields }, update: fields });
        return { token, expiresAt };
    });
}

export async function claimAttendanceInvitation(userId: string, token: string) {
    return attendanceTransaction(async tx => {
        const inviteHash = digest(token);
        const link = await tx.studentAttendanceLink.findUnique({ where: { inviteHash }, include: { student: { select: { status: true } } } });
        if (!link || !link.inviteExpiresAt || link.inviteExpiresAt.getTime() <= Date.now() || link.student.status !== "ACTIVE") throw unavailable();
        await requireMemberWorkspace(link.branchId, tx);
        if (await tx.studentAttendanceLink.findUnique({ where: { memberUserId: userId } })) throw unavailable();
        try {
            const claimed = await tx.studentAttendanceLink.updateMany({ where: { branchId: link.branchId, studentId: link.studentId,
                inviteHash, inviteExpiresAt: { gt: new Date() }, memberUserId: null },
                data: { memberUserId: userId, inviteHash: null, inviteExpiresAt: null } });
            if (claimed.count !== 1) throw unavailable();
        } catch (error) {
            if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002") throw unavailable();
            throw error;
        }
        return { linked: true };
    });
}

export async function getMemberAttendance(userId: string): Promise<MemberAttendanceState | null> {
    return prisma.$transaction(async tx => {
        const link = await tx.studentAttendanceLink.findUnique({ where: { memberUserId: userId },
            select: { branchId: true, student: { select: { name: true, status: true, branch: { select: { name: true } },
                attendanceVisits: { where: { voidedAt: null, checkOut: null }, select: { id: true, version: true, checkIn: true, timezone: true }, take: 1 } } } } });
        if (!link) return null;
        await requireMemberWorkspace(link.branchId, tx);
        const visit = link.student.attendanceVisits[0];
        return { studentName: link.student.name, branchName: link.student.branch.name, active: link.student.status === "ACTIVE",
            openVisit: visit ? { ...visit, checkIn: visit.checkIn.toISOString() } : null };
    }, { isolationLevel: "RepeatableRead" });
}
