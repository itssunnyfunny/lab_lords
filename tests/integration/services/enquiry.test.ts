import { randomUUID } from "node:crypto";
import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { EnquiryService } from "@/services/enquiry.service";
import { StudentService } from "@/services/student.service";
import { createTestWorld, createUser, createStaff } from "@/tests/factories";
import { testPrisma as db, resetDatabase, disconnectDatabase } from "@/tests/setup/db";

describe("Enquiry desk in disposable PostgreSQL", () => {
    beforeEach(resetDatabase);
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
