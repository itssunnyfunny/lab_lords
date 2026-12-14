import { createHash, randomBytes } from "node:crypto";
import { Prisma } from "@/app/generated/prisma/client";
import { prisma } from "@/lib/prisma";
import { runSerializableTransaction } from "@/lib/serializableTransaction";
import { decodeDateIdCursor, encodeDateIdCursor } from "@/lib/cursorPagination";
import { validateRequiredPhone } from "@/lib/formValidation";
import { changedApplication, changedIntakeForm, defaultIntakeFields, intakeFieldKeys, intakeFields, reviewedContact,
    type ApplicationInput, type IntakeCommand, type IntakeDesk, type ApplicationRow } from "@/lib/admissionIntake";
import { AccessPolicy } from "@/services/accessPolicy.service";
import { EntitlementService } from "@/services/entitlement.service";
import { SeatAllocationService } from "@/services/seatAllocation.service";
import { StudentService } from "@/services/student.service";

const HOUR = 3_600_000;
const RETENTION = 30 * 24 * HOUR;
const pendingSince = (now: number) => new Date(now - RETENTION);
export class AdmissionDeskError extends Error {
    constructor(readonly status: number, message: string) { super(message); }
}

export async function publishedIntakeBranch(code: string) {
    const link = await prisma.admissionIntakeLink.findUnique({ where: { code }, select: {
        branchId: true, revision: true, formFields: true, branch: { select: { name: true } },
    } });
    if (!link || !(await EntitlementService.getBranchProfile(link.branchId)).canWrite) return null;
    return { branchName: link.branch.name, fields: intakeFields.parse(link.formFields), revision: link.revision };
}

export async function submitApplication(input: ApplicationInput) {
    return runSerializableTransaction(async tx => {
        const link = await tx.admissionIntakeLink.findUnique({ where: { code: input.code } });
        if (!link) return;
        const { branchId } = link;
        if (!(await EntitlementService.getBranchProfile(branchId, tx)).canWrite) return;
        const now = Date.now();
        const key = { branchId_requestKey: { branchId, requestKey: input.requestKey } };
        const details = { name: input.name ?? null, phone: input.phone ?? null, preference: input.preference || null };
        async function alreadySubmitted() {
            const saved = await tx.admissionApplication.findUnique({
                where: key, select: { status: true, name: true, phone: true, preference: true },
            });
            if (!saved) return false;
            // Review erases contact details. Never expose that decision or look up a student's private data here.
            if (saved.status === "PENDING" && intakeFieldKeys.some(field => saved[field] !== details[field])) {
                throw new AdmissionDeskError(409, changedApplication);
            }
            return true;
        }
        if (await alreadySubmitted()) return;
        const fields = intakeFields.parse(link.formFields ?? defaultIntakeFields);
        if (input.revision !== undefined && input.revision !== link.revision) {
            throw new AdmissionDeskError(409, changedIntakeForm);
        }
        for (const field of intakeFieldKeys) {
            if ((fields[field] === "desk" && input[field] !== undefined) || (fields[field] === "required" && !input[field])) {
                throw new AdmissionDeskError(400, "Check the form values and try again.");
            }
        }
        // A single identifier may be shared by different applicants.
        if (input.name && input.phone && await tx.admissionApplication.findFirst({ where: { branchId, phone: input.phone,
            name: { equals: input.name, mode: "insensitive" }, status: "PENDING", createdAt: { gt: pendingSince(now) } },
            select: { id: true } })) return;
        const recent = await tx.admissionApplication.count({ where: { branchId, createdAt: { gt: new Date(now - HOUR) } } });
        const open = await tx.admissionApplication.count({ where: { branchId, status: "PENDING", createdAt: { gt: pendingSince(now) } } });
        if (recent >= 60 || open >= 200) throw new AdmissionDeskError(429, "The desk is busy. Please try again later.");
        const inserted = await tx.admissionApplication.createMany({
            data: { branchId, requestKey: input.requestKey, ...details }, skipDuplicates: true,
        });
        if (!inserted.count && !(await alreadySubmitted())) throw new AdmissionDeskError(409, changedApplication);
    });
}

export async function admissionDesk(actor: string, branchId: string, cursorValue?: string | null): Promise<IntakeDesk> {
    const access = await AccessPolicy.authorizeCapability(actor, branchId, "studentsView");
    const cursor = decodeDateIdCursor(cursorValue);
    const [branch, link, page] = await Promise.all([
        prisma.branch.findUniqueOrThrow({ where: { id: branchId }, select: { defaultFee: true, defaultAdmissionFee: true } }),
        access.permissions.manage_branch ? prisma.admissionIntakeLink.findUnique({ where: { branchId }, select: { code: true, revision: true, formFields: true } }) : null,
        prisma.admissionApplication.findMany({ where: { branchId, OR: [
            { status: "PENDING", createdAt: { gt: pendingSince(Date.now()) } }, { status: "NEEDS_SEAT" },
        ], ...(cursor && { AND: [{ OR: [{ createdAt: { gt: cursor.sort } }, { createdAt: cursor.sort, id: { gt: cursor.id } }] }] }) },
        orderBy: [{ createdAt: "asc" }, { id: "asc" }], take: 51,
        select: { id: true, createdAt: true, name: true, phone: true, preference: true, status: true, studentId: true, student: { select: { name: true } } } }),
    ]);
    const applications = page.slice(0, 50);
    const last = page.length > 50 ? applications.at(-1) : undefined;
    const numbers = [...new Set(applications.flatMap(row => row.phone ? [row.phone.replace(/\D/g, "").slice(-10)] : []))];
    // Older student rows can omit the country code or use different spacing.
    // Restrict the candidates to this branch and the numbers on the current page.
    const candidates = numbers.length ? await prisma.$queryRaw<{ name: string; phone: string }[]>`
        SELECT name, phone FROM "Student" WHERE "branchId" = ${branchId}
        AND right(regexp_replace(phone, '[^0-9]', '', 'g'), 10) IN (${Prisma.join(numbers)})
        ORDER BY name, id` : [];
    const matches = new Map<string, string[]>();
    for (const student of candidates) {
        const contact = validateRequiredPhone(student.phone);
        if (contact.ok) matches.set(contact.value, [...(matches.get(contact.value) ?? []), student.name]);
    }
    return { link: access.permissions.manage_branch ? { code: link?.code ?? null, revision: link?.revision ?? 0,
        fields: intakeFields.parse(link?.formFields ?? defaultIntakeFields) } : null,
        defaultFee: branch.defaultFee ?? 0, defaultAdmissionFee: branch.defaultAdmissionFee ?? 0,
        nextCursor: last ? encodeDateIdCursor({ sort: last.createdAt, id: last.id }) : null,
        rows: applications.map(row => ({ id: row.id, status: row.status as ApplicationRow["status"],
            name: row.name ?? row.student?.name ?? "", studentId: row.studentId, phone: row.phone, preference: row.preference,
            possibleMatches: row.phone ? matches.get(row.phone) ?? [] : [],
        })),
    };
}

type LinkCommand = Extract<IntakeCommand, { action: "publish" | "revoke" }>;
async function updateLink(actor: string, branchId: string, cmd: LinkCommand, tx: Prisma.TransactionClient) {
    await AccessPolicy.authorizeAction(actor, branchId, "manage_branch", tx, true);
    const code = cmd.action === "publish" ? randomBytes(32).toString("base64url") : null;
    if (!cmd.revision && code) {
        const added = await tx.admissionIntakeLink.createMany({ data: { branchId, code }, skipDuplicates: true });
        if (added.count === 1) return;
    } else {
        const changed = await tx.admissionIntakeLink.updateMany({ where: { branchId, revision: cmd.revision },
            data: { code, revision: { increment: 1 } } });
        if (changed.count === 1) return;
    }
    throw new AdmissionDeskError(409, "The intake link changed. Refresh the desk.");
}

export async function reviewApplication(actor: string, branchId: string, cmd: IntakeCommand) {
    return runSerializableTransaction(async tx => {
        const access = await AccessPolicy.authorizeCapability(actor, branchId, "studentsManage", tx);
        if (cmd.action === "configure") {
            if (!access.isOwner) throw new AdmissionDeskError(403, "Only the branch owner can change the QR form.");
            const formFields = intakeFields.parse(cmd.fields);
            const saved = cmd.revision === 0
                ? await tx.admissionIntakeLink.createMany({ data: { branchId, formFields }, skipDuplicates: true })
                : await tx.admissionIntakeLink.updateMany({ where: { branchId, revision: cmd.revision },
                    data: { formFields, revision: { increment: 1 } } });
            if (saved.count !== 1) throw new AdmissionDeskError(409, "The intake link changed. Refresh the desk.");
            return { status: "UPDATED" };
        }
        if (cmd.action === "publish" || cmd.action === "revoke") {
            await updateLink(actor, branchId, cmd, tx);
            return { status: "UPDATED" };
        }
        const row = await tx.admissionApplication.findFirst({ where: { id: cmd.id, branchId } });
        if (!row || (row.status === "PENDING" && row.createdAt <= pendingSince(Date.now()))) {
            throw new AdmissionDeskError(404, "Application not found.");
        }
        if (cmd.action === "deferSeat") {
            await AccessPolicy.authorizeCapability(actor, branchId, "allocationsManage", tx);
            if (row.status === "APPROVED" && row.seatDecision === "DEFER") return { status: row.status };
            if (row.status !== "NEEDS_SEAT") throw new AdmissionDeskError(409, "This application was already reviewed.");
            await tx.admissionApplication.update({ where: { id: row.id }, data: { status: "APPROVED", seatDecision: "DEFER", preference: null } });
            return { status: "APPROVED" };
        }
        if (cmd.action === "seat") {
            await AccessPolicy.authorizeCapability(actor, branchId, "allocationsManage", tx);
            const seatKey = JSON.stringify([cmd.seatId, [...new Set(cmd.shiftIds)].sort(), cmd.multiShiftId ?? null]);
            if (row.status === "APPROVED" && row.seatDecision === seatKey) return { status: row.status };
            if (row.status !== "NEEDS_SEAT" || !row.studentId) throw new AdmissionDeskError(409, "This application was already reviewed.");
            const shifts = await tx.shift.count({ where: { id: { in: cmd.shiftIds }, branchId } });
            if (shifts !== new Set(cmd.shiftIds).size) throw new AdmissionDeskError(404, "Seat or shift unavailable.");
            await SeatAllocationService.assignSeatToShiftsInTransaction(actor, cmd.seatId, row.studentId,
                cmd.shiftIds, cmd.multiShiftId, tx, branchId);
            await tx.admissionApplication.update({ where: { id: row.id }, data: { status: "APPROVED", seatDecision: seatKey, preference: null } });
            return { status: "APPROVED" };
        }
        if (cmd.action === "decline") {
            if (row.status === "DECLINED") return { status: row.status };
            if (row.status !== "PENDING") throw new AdmissionDeskError(409, "This application was already reviewed.");
            await tx.admissionApplication.update({ where: { id: row.id }, data: {
                status: "DECLINED", name: null, phone: null, preference: null, reviewedAt: new Date(), reviewedBy: actor,
            } });
            return { status: "DECLINED" };
        }
        // Existing approvals keep their three-value receipt. New reviews bind the completed contact
        // to this application without retaining the submitted contact on the redacted application.
        const decision: (string | number)[] = [cmd.monthlyFee, cmd.admissionFee, cmd.seating];
        if (cmd.contact) decision.push(createHash("sha256").update(JSON.stringify(
            [row.id, cmd.contact.name, cmd.contact.phone, cmd.contact.preference ?? ""])).digest("hex"));
        const approval = JSON.stringify(decision);
        if (row.approvalDecision === approval && row.studentId) return { status: row.status, studentId: row.studentId };
        if (row.status !== "PENDING") throw new AdmissionDeskError(409, "This application was already reviewed.");
        const contact = cmd.contact ?? { name: row.name, phone: row.phone, preference: row.preference ?? undefined };
        if (!reviewedContact.safeParse(contact).success || !contact.name || !contact.phone) {
            throw new AdmissionDeskError(400, "Complete the student name and a valid mobile number before admission.");
        }
        if (cmd.seating === "choose") await AccessPolicy.authorizeCapability(actor, branchId, "allocationsManage", tx);
        const student = await StudentService.createStudentInTransaction(actor, branchId, {
            name: contact.name, phone: contact.phone, monthlyFee: cmd.monthlyFee, admissionFee: cmd.admissionFee,
        }, tx);
        const status = cmd.seating === "choose" ? "NEEDS_SEAT" : "APPROVED";
        await tx.admissionApplication.update({ where: { id: row.id }, data: {
            status, name: null, phone: null, preference: status === "NEEDS_SEAT" ? contact.preference || null : null, studentId: student.id, approvalDecision: approval,
            reviewedAt: new Date(), reviewedBy: actor,
        } });
        return { status, studentId: student.id };
    });
}

/** System-owned retention, including closed branches. Every deletion rechecks
 * branch, unconverted state and cut-off. An approval cannot lose its receipt. */
export async function expireApplications() {
    const cutoff = pendingSince(Date.now());
    const stale = { status: { in: ["PENDING", "DECLINED"] }, createdAt: { lte: cutoff } };
    const rows = await prisma.admissionApplication.findMany({ where: stale,
        select: { branchId: true, id: true }, orderBy: { createdAt: "asc" }, take: 1000 });
    if (!rows.length) return 0;
    return (await prisma.admissionApplication.deleteMany({ where: { ...stale, OR: rows } })).count;
}
