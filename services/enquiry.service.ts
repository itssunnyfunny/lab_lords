import { z } from "zod";
import type { BranchEnquiry, Prisma } from "@/app/generated/prisma/client";
import { attendanceDay } from "@/lib/attendance";
import { deskRequestId, deskVersion, DeskInputError, requestFingerprint } from "@/lib/deskInput";
import { compactText, FORM_LIMITS, validateRequiredPhone } from "@/lib/formValidation";
import { prisma } from "@/lib/prisma";
import { runSerializableTransaction } from "@/lib/serializableTransaction";
import { AccessPolicy, type BranchAccessContext } from "@/services/accessPolicy.service";
import { buildStaffPermissions } from "@/services/branchActionPolicy";
import { StudentService } from "@/services/student.service";

export const ENQUIRY_SOURCES = ["Walk-in", "Phone", "Referral", "Other"] as const;
const label = z.string().trim().min(1).max(100);
const amount = z.string().regex(/^\d+$/).transform(Number).pipe(z.number().int().min(0).max(FORM_LIMITS.moneyMax));
const create = z.object({
    id: deskRequestId, name: z.string().trim().min(1).max(FORM_LIMITS.nameMax), phone: label,
    preference: z.string().trim().max(100), source: z.enum(ENQUIRY_SOURCES), nextContact: z.iso.date(), assigneeId: label,
});
const change = z.object({
    id: deskRequestId, version: deskVersion, action: z.enum(["reschedule","close"]),
    outcome: z.string().trim().min(1).max(240), nextContact: z.iso.date(), assigneeId: label,
});
const admit = z.object({ id: deskRequestId, version: deskVersion, monthlyFee: amount, admissionFee: amount });
const existingAdmission = z.object({ id: deskRequestId, version: deskVersion, studentId: label });
const staffPermissions = { role: true, permissionOverrides: { select: { action: true, allowed: true } } } as const;
const PAGE_SIZE = 30;
const conflict = () => new DeskInputError("The enquiry changed. Refresh and check its outcome.");

type AdmissionEnquiry = Pick<BranchEnquiry, "name" | "phone" | "status" | "version" | "studentId" | "admissionDecision">;

async function lockAdmission(tx: Prisma.TransactionClient, branchId: string, enquiryId: string) {
    // Serialize on the enquiry before either admission path starts writing. A
    // stale waiter retries the whole transaction, including access and replay checks.
    const [row] = await tx.$queryRaw<AdmissionEnquiry[]>`
        SELECT "name", "phone", "status", "version", "studentId", "admissionDecision"
        FROM "BranchEnquiry"
        WHERE "branchId" = ${branchId} AND "id" = ${enquiryId}
        FOR UPDATE
    `;
    if (!row) throw new DeskInputError("Enquiry unavailable.");
    return row;
}

function sameApplicant(enquiry: { name: string; phone: string }, student: { name: string; phone: string | null }) {
    const phone = validateRequiredPhone(student.phone);
    const contact = validateRequiredPhone(enquiry.phone);
    return phone.ok && contact.ok && phone.value === contact.value &&
        compactText(student.name).toLocaleLowerCase("en-IN") === compactText(enquiry.name).toLocaleLowerCase("en-IN");
}

async function checkAssignee(tx: Prisma.TransactionClient, access: BranchAccessContext, assigneeId: string) {
    const owner = await tx.organization.findUniqueOrThrow({ where: { id: access.organizationId }, select: { ownerId: true } });
    if (owner.ownerId === assigneeId) return;
    const staff = await tx.staff.findUnique({
        where: { userId_branchId: { userId: assigneeId, branchId: access.branchId } }, select: staffPermissions,
    });
    if (!staff || !buildStaffPermissions(staff.role, staff.permissionOverrides).students) {
        throw new DeskInputError("Choose a current branch member with student access.");
    }
}

export class EnquiryService {
    static async matchingStudents(actor: string, branchId: string, id: string) {
        if (!deskRequestId.safeParse(id).success) return [];
        return prisma.$transaction(async tx => {
            await AccessPolicy.authorizeCapability(actor, branchId, "studentsView", tx);
            const row = await tx.branchEnquiry.findUnique({ where: { branchId_id: { branchId, id } },
                select: { name: true, phone: true, status: true } });
            if (!row || row.status !== "OPEN") return [];
            // Limit the database read to this branch and candidate names. Normalize
            // stored contact values as well so earlier Indian phone formats work.
            const firstWord = compactText(row.name).split(" ")[0];
            const candidates = await tx.student.findMany({ where: { branchId, status: "ACTIVE", name: { contains: firstWord, mode: "insensitive" } },
                select: { id: true, name: true, phone: true, joinedAt: true }, orderBy: [{ joinedAt: "desc" }, { id: "asc" }] });
            return candidates.filter(student => sameApplicant(row, student)).map(({ id, name, joinedAt }) => ({ id, name, joinedAt }));
        });
    }

    static async linkExisting(actor: string, branchId: string, raw: unknown) {
        const input = existingAdmission.parse(raw);
        const decision = requestFingerprint(["link-existing-student", actor, input.version, input.studentId]);
        await runSerializableTransaction(async tx => {
            await AccessPolicy.authorizeCapability(actor, branchId, "studentsManage", tx);
            const key = { branchId_id: { branchId, id: input.id } };
            const row = await lockAdmission(tx, branchId, input.id);
            if (row.status === "ADMITTED" && row.studentId === input.studentId && row.admissionDecision === decision) return;
            if (row.status !== "OPEN" || row.version !== input.version) throw conflict();
            const student = await tx.student.findFirst({ where: { id: input.studentId, branchId, status: "ACTIVE" },
                select: { id: true, name: true, phone: true } });
            if (!student || !sameApplicant(row, student)) throw new DeskInputError("A matching active student is unavailable.");
            const attributed = await tx.branchEnquiry.findFirst({ where: { branchId, studentId: student.id }, select: { id: true } });
            if (attributed) throw new DeskInputError("This admission is already linked to an enquiry.");
            await tx.branchEnquiry.update({ where: key, data: { status: "ADMITTED", studentId: student.id,
                convertedAt: new Date(), admissionDecision: decision, version: { increment: 1 } } });
        });
    }

    static async list(actor: string, branchId: string, filter: string, page: number) {
        return prisma.$transaction(async tx => {
            const access = await AccessPolicy.authorizeCapability(actor, branchId, "studentsView", tx);
            const today = attendanceDay(new Date(), access.timezone);
            const branch = await tx.branch.findUniqueOrThrow({ where: { id: branchId }, select: {
                defaultFee: true, defaultAdmissionFee: true, organization: { select: { owner: { select: { id: true, name: true } } } },
                staff: { select: { ...staffPermissions, user: { select: { id: true, name: true } } }, orderBy: { id: "asc" } },
            } });
            const where = { branchId, status: filter === "closed" ? "CLOSED" : filter === "admitted" ? "ADMITTED" : "OPEN",
                ...(["due", "mine"].includes(filter) ? { nextContact: { lte: today } } : {}),
                ...(filter === "mine" ? { assigneeId: actor } : {}) };
            const rows = await tx.branchEnquiry.findMany({ where, orderBy: [{ nextContact: "asc" }, { id: "asc" }],
                skip: (page - 1) * PAGE_SIZE, take: PAGE_SIZE + 1, select: {
                    id: true, name: true, phone: true, preference: true, source: true, nextContact: true, outcome: true,
                    status: true, version: true, assigneeId: true, assignee: { select: { name: true } }, studentId: true,
                    callbacks: { orderBy: { version: "desc" }, take: 5, select: { version: true, outcome: true,
                        createdAt: true, actor: { select: { name: true } } } },
                } });
            const eligible = branch.staff.filter(staff => buildStaffPermissions(staff.role, staff.permissionOverrides).students);
            const staff = [branch.organization.owner, ...eligible.map(s => s.user).filter(u => u.id !== branch.organization.owner.id)];
            return { today, timezone: access.timezone, rows: rows.slice(0, PAGE_SIZE), more: rows.length > PAGE_SIZE, staff,
                monthlyFee: branch.defaultFee ?? 0, admissionFee: branch.defaultAdmissionFee ?? 0 };
        });
    }

    static async record(actor: string, branchId: string, raw: unknown) {
        const input = create.parse(raw);
        const phone = validateRequiredPhone(input.phone);
        if (!phone.ok) throw new DeskInputError(phone.error);
        const fingerprint = requestFingerprint([actor, input.name, phone.value, input.preference, input.source, input.nextContact, input.assigneeId]);
        await runSerializableTransaction(async tx => {
            const access = await AccessPolicy.authorizeCapability(actor, branchId, "studentsManage", tx);
            const key = { branchId_id: { branchId, id: input.id } };
            const saved = await tx.branchEnquiry.findUnique({ where: key, select: { fingerprint: true } });
            if (saved) {
                if (saved.fingerprint !== fingerprint) throw conflict();
                return;
            }
            await checkAssignee(tx, access, input.assigneeId);
            const result = await tx.branchEnquiry.createMany({ skipDuplicates: true,
                data: { ...input, branchId, phone: phone.value, createdBy: actor, fingerprint } });
            if (!result.count) {
                const prior = await tx.branchEnquiry.findUnique({ where: key, select: { fingerprint: true } });
                if (prior?.fingerprint !== fingerprint) throw conflict();
            }
        });
    }

    static async change(actor: string, branchId: string, raw: unknown) {
        const input = change.parse(raw);
        const fingerprint = requestFingerprint([actor, input.action, input.outcome, input.nextContact, input.assigneeId]);
        await runSerializableTransaction(async tx => {
            const access = await AccessPolicy.authorizeCapability(actor, branchId, "studentsManage", tx);
            const key = { branchId, enquiryId: input.id, version: input.version };
            const prior = await tx.branchEnquiryCallback.findUnique({ where: { branchId_enquiryId_version: key } });
            if (prior) {
                if (prior.fingerprint !== fingerprint) throw conflict();
                return;
            }
            await checkAssignee(tx, access, input.assigneeId);
            const updated = await tx.branchEnquiry.updateMany({ where: { id: input.id, branchId, status: "OPEN", version: input.version },
                data: { outcome: input.outcome, nextContact: input.nextContact, assigneeId: input.assigneeId,
                    status: input.action === "close" ? "CLOSED" : "OPEN", version: { increment: 1 } } });
            if (!updated.count) throw conflict();
            await tx.branchEnquiryCallback.create({ data: { ...key, actorId: actor, action: input.action, outcome: input.outcome, fingerprint } });
        });
    }

    static async convert(actor: string, branchId: string, raw: unknown) {
        const input = admit.parse(raw);
        const decision = requestFingerprint([actor, input.version, input.monthlyFee, input.admissionFee]);
        await runSerializableTransaction(async tx => {
            await AccessPolicy.authorizeCapability(actor, branchId, "studentsManage", tx);
            const key = { branchId_id: { branchId, id: input.id } };
            const row = await lockAdmission(tx, branchId, input.id);
            if (row.status === "ADMITTED" && row.studentId && row.admissionDecision === decision) return;
            if (row.status !== "OPEN" || row.version !== input.version) throw conflict();
            const student = await StudentService.createStudentInTransaction(actor, branchId, {
                name: row.name, phone: row.phone, monthlyFee: input.monthlyFee, admissionFee: input.admissionFee,
            }, tx).catch(error => {
                if (error instanceof Error && error.message.includes("this name and phone number already exists")) {
                    throw new DeskInputError("A student already has this name and phone. Open Students to review the existing record.");
                }
                throw error;
            });
            await tx.branchEnquiry.update({ where: key, data: {
                status: "ADMITTED", studentId: student.id, convertedAt: new Date(), admissionDecision: decision, version: { increment: 1 },
            } });
        });
    }
}
