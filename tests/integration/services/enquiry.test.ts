import { randomUUID } from "node:crypto";
import { afterAll, afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { EnquiryService } from "@/services/enquiry.service";
import { StudentService } from "@/services/student.service";
import { createTestWorld, createUser, createStaff } from "@/tests/factories";
import { testPrisma as db, resetDatabase, disconnectDatabase } from "@/tests/setup/db";

describe("Enquiry desk in disposable PostgreSQL", () => {
    beforeEach(resetDatabase);
    afterEach(() => { vi.restoreAllMocks(); });
    afterAll(disconnectDatabase);
    it("links an independent desk admission to its enquiry once without issuing a second fee", async () => {
        const { user, branch } = await createTestWorld();
        const entry = { id: randomUUID(), name: "Synthetic desk admission", phone: "9876543210", preference: "", source: "Phone",
            nextContact: "2026-11-01", assigneeId: user.id };
        await EnquiryService.record(user.id, branch.id, entry);
        const existing = await StudentService.createStudent(user.id, branch.id, { name: entry.name, phone: entry.phone, admissionFee: 70, monthlyFee: 300 });
        const link = { id: entry.id, version: 1, studentId: existing.id };
        expect((await EnquiryService.matchingStudents(user.id, branch.id, entry.id)).map(s => s.id)).toEqual([existing.id]);
        await Promise.all([EnquiryService.linkExisting(user.id, branch.id, link), EnquiryService.linkExisting(user.id, branch.id, link)]);
        expect(await db.student.count({ where: { branchId: branch.id } })).toBe(1);
        expect(await db.payment.count({ where: { branchId: branch.id, studentId: existing.id, type: "ADMISSION" } })).toBe(1);
        expect((await EnquiryService.list(user.id, branch.id, "admitted", 1)).rows[0]?.studentId).toBe(existing.id);
    });
    it("serializes duplicate confirmations before creating a student and charges the admission fee once", async () => {
        const { user, branch } = await createTestWorld({ trialPlan: "STANDARD" });
        const entry = { id: randomUUID(), name: "Concurrent admission", phone: "9876543210", preference: "", source: "Phone",
            nextContact: "2026-11-01", assigneeId: user.id };
        await EnquiryService.record(user.id, branch.id, entry);
        const approval = { id: entry.id, version: 1, monthlyFee: "400", admissionFee: "75" };
        const create = StudentService.createStudentInTransaction.bind(StudentService);
        const admissions = vi.spyOn(StudentService, "createStudentInTransaction").mockImplementationOnce(async (...args) => {
            // Probe from a separate connection while the winning transaction is open.
            // Without an early claim this row is still available to a second admission.
            const available = await db.$queryRaw`
                SELECT id FROM "BranchEnquiry" WHERE "branchId" = ${branch.id} AND id = ${entry.id}
                FOR UPDATE SKIP LOCKED`;
            expect(available).toEqual([]);
            return create(...args);
        });

        const results = await Promise.allSettled(Array.from({ length: 4 },
            () => EnquiryService.convert(user.id, branch.id, approval)));
        for (const result of results) {
            if (result.status === "rejected") throw result.reason;
        }
        await EnquiryService.convert(user.id, branch.id, approval);
        expect(admissions).toHaveBeenCalledTimes(1);
        const saved = await db.branchEnquiry.findUniqueOrThrow({ where: { branchId_id: { branchId: branch.id, id: entry.id } } });
        expect(saved).toMatchObject({ status: "ADMITTED", version: 2, studentId: expect.any(String) });
        expect(await db.student.findMany({ where: { branchId: branch.id }, select: { id: true, monthlyFee: true } }))
            .toEqual([{ id: saved.studentId, monthlyFee: 400 }]);
        expect(await db.payment.findMany({ where: { branchId: branch.id, type: "ADMISSION" },
            select: { studentId: true, amount: true, status: true } }))
            .toEqual([{ studentId: saved.studentId, amount: 75, status: "DUE" }]);
    });
    it("rejects a competing fee decision and keeps only the winning admission", async () => {
        const { user, branch } = await createTestWorld({ trialPlan: "STANDARD" });
        const member = await createUser();
        await createStaff({ userId: member.id, branchId: branch.id, role: "STAFF" });
        const id = randomUUID();
        await EnquiryService.record(user.id, branch.id, { id, name: "Competing reviews", phone: "9876543210", preference: "",
            source: "Phone", nextContact: "2026-11-01", assigneeId: member.id });
        const decisions = [{ actor: user.id, fee: 75 }, { actor: member.id, fee: 90 }];
        const approve = ({ actor, fee }: typeof decisions[number]) => EnquiryService.convert(actor, branch.id, {
            id, version: 1, monthlyFee: "400", admissionFee: String(fee),
        });
        const results = await Promise.allSettled(decisions.map(approve));
        expect(results.filter(result => result.status === "fulfilled")).toHaveLength(1);
        const lost = results.find(result => result.status === "rejected");
        expect(lost?.reason).toMatchObject({ message: expect.stringContaining("enquiry changed") });
        const winner = decisions[results.findIndex(result => result.status === "fulfilled")];
        await approve(winner);
        const saved = await db.branchEnquiry.findUniqueOrThrow({ where: { branchId_id: { branchId: branch.id, id } } });
        expect(saved).toMatchObject({ status: "ADMITTED", version: 2 });
        expect(await db.student.count({ where: { branchId: branch.id } })).toBe(1);
        expect(await db.payment.findMany({ where: { branchId: branch.id, type: "ADMISSION" },
            select: { studentId: true, amount: true } })).toEqual([{ studentId: saved.studentId, amount: winner.fee }]);
    });
    it("transfers a callback from owner to staff, converts once under contention, and preserves all prior evidence", async () => {
        const { user, branch } = await createTestWorld({ trialPlan: "STANDARD" });
        const member = await createUser();
        await createStaff({ userId: member.id, branchId: branch.id, role: "STAFF" });
        const foreign = await createTestWorld();
        const entry = { id: randomUUID(), name: "Synthetic Applicant", phone: "9876543210", preference: "Morning", source: "Walk-in",
            nextContact: "2026-11-01", assigneeId: user.id };
        await EnquiryService.record(user.id, branch.id, entry);
        await EnquiryService.record(user.id, branch.id, entry);
        const list = await EnquiryService.list(member.id, branch.id, "open", 1);
        expect(list.staff.map(row => row.id)).toEqual(expect.arrayContaining([user.id, member.id]));
        const step = { id: entry.id, version: 1, assigneeId: member.id, nextContact: "2026-11-02", outcome: "Returning with family", action: "reschedule" };
        await EnquiryService.change(user.id, branch.id, step);
        const approval = { id: entry.id, version: 2, monthlyFee: "400", admissionFee: "75" };
        await expect(EnquiryService.convert(foreign.user.id, foreign.branch.id, approval)).rejects.toThrow(/unavailable/);
        await Promise.all([EnquiryService.convert(member.id, branch.id, approval), EnquiryService.convert(member.id, branch.id, approval)]);
        await expect(EnquiryService.convert(member.id, branch.id, { ...approval, admissionFee: "90" })).rejects.toThrow(/changed/);
        await EnquiryService.change(user.id, branch.id, step);
        const saved = await db.branchEnquiry.findUniqueOrThrow({ where: { branchId_id: { branchId: branch.id, id: entry.id } } });
        expect(saved.studentId).toBeTruthy();
        expect(await db.student.count({ where: { branchId: branch.id } })).toBe(1);
        expect(await db.payment.count({ where: { branchId: branch.id, type: "ADMISSION", amount: 75 } })).toBe(1);
        expect(await db.branchEnquiryCallback.count({ where: { branchId: branch.id, enquiryId: entry.id } })).toBe(1);
        expect((await EnquiryService.list(member.id, branch.id, "due", 1)).rows).toHaveLength(0);
    });
});
