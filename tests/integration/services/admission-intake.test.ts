import { randomUUID } from "node:crypto";
import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { createStudent, createTestWorld } from "@/tests/factories";
import { disconnectDatabase, resetDatabase, testPrisma as db } from "@/tests/setup/db";
import { admissionDesk, reviewApplication, submitApplication } from "@/services/admissionIntake.service";

describe("QR admission and seat receipts in disposable PostgreSQL", () => {
    beforeEach(resetDatabase);
    afterAll(disconnectDatabase);
    it("keeps one application when a lost response is retried with a corrected mobile number", async () => {
        const { branch, user } = await createTestWorld();
        await reviewApplication(user.id, branch.id, { action: "publish", revision: 0 });
        const link = (await admissionDesk(user.id, branch.id)).link!;
        const original = { code: link.code!, revision: link.revision, requestKey: randomUUID(),
            name: "Synthetic Applicant", phone: "+91 98765 43210" };
        // The first write commits, but the applicant never sees its response.
        await submitApplication(original);
        await expect(submitApplication({ ...original, phone: "+91 98765 43211" })).rejects.toMatchObject({ status: 409 });
        await submitApplication(original);
        expect(await db.admissionApplication.findMany({ where: { branchId: branch.id }, select: { phone: true } }))
            .toEqual([{ phone: original.phone }]);
    });
    it("accepts exactly one of two simultaneous submissions with different details under the same key", async () => {
        const { branch, user } = await createTestWorld();
        await reviewApplication(user.id, branch.id, { action: "publish", revision: 0 });
        const link = (await admissionDesk(user.id, branch.id)).link!;
        const input = { code: link.code!, revision: link.revision, requestKey: randomUUID(), name: "Synthetic Applicant" };
        const attempts = ["+91 98765 43210", "+91 98765 43211"].map(phone => ({ ...input, phone }));
        const results = await Promise.allSettled(attempts.map(submitApplication));
        expect(results.filter(r => r.status === "rejected")).toMatchObject([{ reason: { status: 409 } }]);
        const winner = attempts[results.findIndex(r => r.status === "fulfilled")];
        await submitApplication(winner);
        expect(await db.admissionApplication.findMany({ where: { branchId: branch.id }, select: { phone: true } }))
            .toEqual([{ phone: winner.phone }]);
    });
    it("publishes an owner-designed form and admits one partially completed application exactly once", async () => {
        const { branch, user } = await createTestWorld();
        const fields = { name: "required", phone: "desk", preference: "required" } as const;
        await reviewApplication(user.id, branch.id, { action: "configure", revision: 0, fields });
        const draft = (await admissionDesk(user.id, branch.id)).link!;
        expect(draft).toMatchObject({ code: null, fields });
        await reviewApplication(user.id, branch.id, { action: "publish", revision: draft.revision });
        const live = (await admissionDesk(user.id, branch.id)).link!;
        const partial = { code: live.code!, requestKey: randomUUID(), revision: live.revision, name: "Synthetic Applicant", preference: "Evening" };
        await expect(submitApplication({ ...partial, phone: "+91 98765 43210" })).rejects.toMatchObject({ status: 400 });
        await expect(submitApplication({ ...partial, preference: undefined })).rejects.toMatchObject({ status: 400 });
        await submitApplication(partial);
        const [application] = (await admissionDesk(user.id, branch.id)).rows;
        expect(application).toMatchObject({ name: partial.name, phone: null, preference: "Evening" });
        const approval = { action: "approve", id: application.id, monthlyFee: 300, admissionFee: 50, seating: "defer" } as const;
        await expect(reviewApplication(user.id, branch.id, approval)).rejects.toMatchObject({ status: 400 });
        const completed = { ...approval, contact: { name: partial.name, phone: "+91 98765 43210", preference: "Evening" } };
        await Promise.all([reviewApplication(user.id, branch.id, completed), reviewApplication(user.id, branch.id, completed)]);
        expect(await db.student.count({ where: { branchId: branch.id } })).toBe(1);
        expect(await db.payment.count({ where: { branchId: branch.id, type: "ADMISSION" } })).toBe(1);
        expect(await db.admissionApplication.findUnique({ where: { id: application.id } })).toMatchObject({
            status: "APPROVED", name: null, phone: null, preference: null,
        });
    });
    it("warns about matching branch phones across stored formats and excludes foreign or invalid contacts", async () => {
        const { branch, user } = await createTestWorld();
        const foreign = await createTestWorld();
        for (const [name, phone] of [["A legacy contact", "9876543210"], ["B family contact", "09876 543210"],
            ["C canonical contact", "+91 98765 43210"], ["Invalid country", "+44 98765 43210"]]) {
            await createStudent({ branchId: branch.id, name, phone });
        }
        await createStudent({ branchId: foreign.branch.id, name: "Foreign contact", phone: "9876543210" });
        await reviewApplication(user.id, branch.id, { action: "publish", revision: 0 });
        const code = (await admissionDesk(user.id, branch.id)).link!.code!;
        await submitApplication({ code, requestKey: randomUUID(), name: "New applicant", phone: "+91 98765 43210" });
        const desk = await admissionDesk(user.id, branch.id);
        expect(desk.rows[0].possibleMatches).toEqual(["A legacy contact", "B family contact", "C canonical contact"]);
    });
    it("admits and seats exactly once across concurrent approvals and repeated confirmations", async () => {
        const { branch, user, shift, seat } = await createTestWorld();
        await reviewApplication(user.id, branch.id, { action: "publish", revision: 0 });
        const code = (await admissionDesk(user.id, branch.id)).link!.code!;
        const input = { code, requestKey: randomUUID(), name: "Synthetic Applicant", phone: "+91 98765 43210" };
        await Promise.all([submitApplication(input), submitApplication(input)]);
        const rows = (await admissionDesk(user.id, branch.id)).rows;
        expect(rows).toHaveLength(1);
        const cmd = { action: "approve", id: rows[0].id, monthlyFee: 400, admissionFee: 50, seating: "choose" } as const;
        await Promise.all([reviewApplication(user.id, branch.id, cmd), reviewApplication(user.id, branch.id, cmd)]);
        const [record] = await db.student.findMany({ where: { branchId: branch.id } });
        expect(await db.student.count({ where: { branchId: branch.id } })).toBe(1);
        expect(await db.payment.count({ where: { branchId: branch.id, studentId: record.id, type: "ADMISSION" } })).toBe(1);
        const assign = { action: "seat", id: rows[0].id, shiftIds: [shift.id], seatId: seat.id } as const;
        for (let attempt = 0; attempt < 2; attempt++) await reviewApplication(user.id, branch.id, { ...assign, shiftIds: [...assign.shiftIds] });
        expect(await db.seatAllocation.count({ where: { branchId: branch.id, studentId: record.id } })).toBe(1);
        expect((await admissionDesk(user.id, branch.id)).rows).toHaveLength(0);
    });
});
