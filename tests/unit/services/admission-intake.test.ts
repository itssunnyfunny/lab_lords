import { describe, expect, it, beforeEach, vi } from "vitest";
import { changedApplication, intakeCommand, intakeFields, publicApplication, readApplicantFields } from "@/lib/admissionIntake";
import { reviewApplication, submitApplication } from "@/services/admissionIntake.service";

const { tx, access, writable, admit, seat } = vi.hoisted(() => ({
    tx: {
        admissionIntakeLink: { findUnique: vi.fn(), updateMany: vi.fn(), createMany: vi.fn() },
        admissionApplication: { findFirst: vi.fn(), findUnique: vi.fn(), count: vi.fn(), createMany: vi.fn(), update: vi.fn() },
        shift: { count: vi.fn() },
    },
    access: vi.fn(), writable: vi.fn(), admit: vi.fn(), seat: vi.fn(),
}));
vi.mock("@/lib/prisma", () => ({ prisma: {} }));
vi.mock("@/lib/serializableTransaction", () => ({ runSerializableTransaction: (run: (t: unknown) => unknown) => run(tx) }));
vi.mock("@/services/accessPolicy.service", () => ({ AccessPolicy: { authorizeCapability: access, authorizeAction: access } }));
vi.mock("@/services/entitlement.service", () => ({ EntitlementService: { getBranchProfile: writable } }));
vi.mock("@/services/student.service", () => ({ StudentService: { createStudentInTransaction: admit } }));
vi.mock("@/services/seatAllocation.service", () => ({ SeatAllocationService: { assignSeatToShiftsInTransaction: seat } }));

const input = { code: "x".repeat(43), name: "Synthetic A", phone: "9876543210",
    preference: "Evening", requestKey: "34d2abc0-6a04-43ce-9896-1108a2dcde26" };
const approval = { action: "approve", id: "application", monthlyFee: 400, admissionFee: 50, seating: "choose" } as const;
const pending = { id: "application", status: "PENDING", name: input.name, phone: input.phone, createdAt: new Date(), preference: "Evening" };

beforeEach(() => {
    vi.resetAllMocks();
    writable.mockResolvedValue({ canWrite: true });
    tx.admissionIntakeLink.findUnique.mockResolvedValue({ branchId: "branch" });
    tx.admissionApplication.count.mockResolvedValue(0);
    tx.admissionApplication.createMany.mockResolvedValue({ count: 1 });
    tx.admissionApplication.findFirst.mockResolvedValue(pending);
    tx.shift.count.mockResolvedValue(1);
    admit.mockResolvedValue({ id: "student" });
});

describe("QR admission boundary", () => {
    it("uses the same visible fields and contact checks in the local preview and public form", () => {
        const fields = { name: "required", phone: "optional", preference: "desk" } as const;
        const form = new FormData();
        form.set("name", "    ");
        expect(readApplicantFields(form, fields).ok).toBe(false);
        form.set("name", "  Desk Applicant  ");
        form.set("phone", "123");
        form.set("preference", "hidden");
        expect(readApplicantFields(form, fields)).toEqual({ ok: false, error: "Enter a valid Indian mobile number." });
        form.delete("phone");
        expect(readApplicantFields(form, fields)).toEqual({ ok: true, values: { name: "Desk Applicant" } });
    });
    it("canonicalizes phone and rejects branch, fee and student authority in a public form", () => {
        expect(publicApplication.parse(input).phone).toBe("+91 98765 43210");
        for (const extra of [{ branchId: "branch" }, { admissionFee: 0 }, { studentId: "student" }, { seatId: "seat" }]) {
            expect(publicApplication.safeParse({ ...input, ...extra }).success).toBe(false);
        }
        expect(intakeCommand.safeParse({ ...approval, seating: undefined }).success).toBe(false);
    });
    it("submits only pending data under the published branch and suppresses a repeated request", async () => {
        const parsed = publicApplication.parse(input);
        tx.admissionApplication.findFirst.mockResolvedValue(null);
        await submitApplication(parsed);
        expect(tx.admissionApplication.createMany).toHaveBeenCalledWith({ data: { branchId: "branch", requestKey: parsed.requestKey,
            name: parsed.name, phone: parsed.phone, preference: parsed.preference }, skipDuplicates: true });
        tx.admissionApplication.findUnique.mockResolvedValue({ ...pending, phone: parsed.phone });
        await submitApplication(parsed);
        expect(tx.admissionApplication.createMany).toHaveBeenCalledTimes(1);
        expect(admit).not.toHaveBeenCalled();
    });
    it("binds pending retries to normalized values including omitted fields", async () => {
        const parsed = publicApplication.parse({ ...input, preference: "" });
        tx.admissionApplication.findUnique.mockResolvedValue({ ...pending, phone: parsed.phone, preference: null });
        await submitApplication(publicApplication.parse({ ...input, phone: parsed.phone, preference: undefined }));
        for (const edit of [{ phone: "+91 98765 43211" }, { name: "Someone else" }, { preference: "Morning" }]) {
            await expect(submitApplication({ ...parsed, ...edit })).rejects.toMatchObject({ status: 409, message: changedApplication });
        }
        expect(tx.admissionApplication.createMany).not.toHaveBeenCalled();
    });
    it("checks the winning details if the insert skipped a duplicate key", async () => {
        const parsed = publicApplication.parse(input);
        tx.admissionApplication.findFirst.mockResolvedValue(null);
        tx.admissionApplication.createMany.mockResolvedValue({ count: 0 });
        tx.admissionApplication.findUnique.mockResolvedValueOnce(null).mockResolvedValueOnce({ ...pending, phone: "+91 98765 43211" });
        await expect(submitApplication(parsed)).rejects.toMatchObject({ status: 409, message: changedApplication });
    });
    it("drops revoked or read-only intake and enforces the shared database quota", async () => {
        const parsed = publicApplication.parse(input);
        tx.admissionApplication.findFirst.mockResolvedValue(null);
        tx.admissionIntakeLink.findUnique.mockResolvedValueOnce(null);
        await submitApplication(parsed);
        writable.mockResolvedValueOnce({ canWrite: false });
        await submitApplication(parsed);
        tx.admissionApplication.count.mockResolvedValueOnce(60);
        await expect(submitApplication(parsed)).rejects.toMatchObject({ status: 429 });
        expect(tx.admissionApplication.createMany).not.toHaveBeenCalled();
    });
    it("only allows the owner to change form fields, keeps the displayed QR and detects stale edits", async () => {
        const fields = { name: "desk", phone: "required", preference: "optional" } as const;
        const cmd = { action: "configure", revision: 2, fields } as const;
        expect(intakeFields.safeParse({ ...fields, phone: "optional" }).success).toBe(false);
        access.mockResolvedValueOnce({ isOwner: false }).mockResolvedValue({ isOwner: true });
        await expect(reviewApplication("staff", "branch", cmd)).rejects.toMatchObject({ status: 403 });
        expect(tx.admissionIntakeLink.updateMany).not.toHaveBeenCalled();
        tx.admissionIntakeLink.updateMany.mockResolvedValueOnce({ count: 1 }).mockResolvedValueOnce({ count: 0 });
        await expect(reviewApplication("owner", "branch", cmd)).resolves.toMatchObject({ status: "UPDATED" });
        expect(tx.admissionIntakeLink.updateMany).toHaveBeenCalledWith({ where: { branchId: "branch", revision: 2 },
            data: { formFields: fields, revision: { increment: 1 } } });
        await expect(reviewApplication("owner", "branch", cmd)).rejects.toMatchObject({ status: 409 });
    });
    it("enforces the active field policy and preserves separate applications with a shared mobile", async () => {
        tx.admissionIntakeLink.findUnique.mockResolvedValue({ branchId: "branch", revision: 3,
            formFields: { name: "desk", phone: "required", preference: "optional" } });
        const partial = { code: input.code, requestKey: input.requestKey, phone: input.phone, revision: 3 };
        for (const invalid of [{ ...partial, name: "Desk only" }, { ...partial, phone: undefined }]) {
            await expect(submitApplication(invalid)).rejects.toMatchObject({ status: 400 });
        }
        await expect(submitApplication({ ...partial, revision: 2 })).rejects.toMatchObject({ status: 409 });
        await submitApplication(partial);
        expect(tx.admissionApplication.findFirst).not.toHaveBeenCalled();
        expect(tx.admissionApplication.createMany).toHaveBeenCalledWith(expect.objectContaining({ data: expect.objectContaining({
            name: null, phone: input.phone, preference: null,
        }) }));
    });
    it("requires staff to complete missing contact data and binds the completed details to the admission receipt", async () => {
        tx.admissionApplication.findFirst.mockResolvedValue({ ...pending, name: null });
        await expect(reviewApplication("actor", "branch", approval)).rejects.toMatchObject({ status: 400 });
        expect(admit).not.toHaveBeenCalled();
        const cmd = { ...approval, contact: { name: "Completed applicant", phone: "+91 98765 43210", preference: "Morning" } };
        await reviewApplication("actor", "branch", cmd);
        const data = tx.admissionApplication.update.mock.calls[0][0].data;
        expect(data).toMatchObject({ name: null, phone: null, status: "NEEDS_SEAT", preference: "Morning" });
        expect(data.approvalDecision).not.toContain(cmd.contact.name);
        tx.admissionApplication.findFirst.mockResolvedValue({ ...pending, ...data });
        await expect(reviewApplication("actor", "branch", cmd)).resolves.toMatchObject({ studentId: "student" });
        await expect(reviewApplication("actor", "branch", { ...cmd, contact: { ...cmd.contact, name: "Different" } })).rejects.toMatchObject({ status: 409 });
        expect(admit).toHaveBeenCalledTimes(1);
    });
    it("uses student permissions for review, an additional manager check for links, and checks link revisions", async () => {
        tx.admissionIntakeLink.updateMany.mockResolvedValue({ count: 0 });
        await expect(reviewApplication("actor", "branch", { action: "revoke", revision: 2 })).rejects.toMatchObject({ status: 409 });
        expect(access).toHaveBeenCalledWith("actor", "branch", "studentsManage", tx);
        expect(access).toHaveBeenCalledWith("actor", "branch", "manage_branch", tx, true);
        expect(tx.admissionIntakeLink.updateMany).toHaveBeenCalledWith(expect.objectContaining({ where: { branchId: "branch", revision: 2 } }));
    });
    it("checks branch and expiry before converting an application", async () => {
        tx.admissionApplication.findFirst.mockResolvedValueOnce(null).mockResolvedValueOnce({ ...pending, createdAt: new Date(0) });
        for (let n = 0; n < 2; n++) await expect(reviewApplication("actor", "other", approval)).rejects.toMatchObject({ status: 404 });
        expect(tx.admissionApplication.findFirst).toHaveBeenCalledWith({ where: { branchId: "other", id: "application" } });
        expect(admit).not.toHaveBeenCalled();
    });
    it("links the canonical admission in its transaction and rejects a changed fee on replay", async () => {
        await reviewApplication("actor", "branch", approval);
        const data = tx.admissionApplication.update.mock.calls[0][0].data;
        expect(admit).toHaveBeenCalledWith("actor", "branch", { name: pending.name, phone: pending.phone, monthlyFee: 400, admissionFee: 50 }, tx);
        expect(data).toMatchObject({ studentId: "student", status: "NEEDS_SEAT", name: null, phone: null });
        tx.admissionApplication.findFirst.mockResolvedValue({ ...pending, ...data });
        await expect(reviewApplication("actor", "branch", approval)).resolves.toMatchObject({ studentId: "student" });
        await expect(reviewApplication("actor", "branch", { ...approval, admissionFee: 90 })).rejects.toMatchObject({ status: 409 });
        expect(admit).toHaveBeenCalledTimes(1);
    });
    it("preserves the saved admission on seat conflicts and deduplicates the successful retry", async () => {
        const saved = { ...pending, status: "NEEDS_SEAT", studentId: "student" };
        tx.admissionApplication.findFirst.mockResolvedValue(saved);
        const cmd = { action: "seat", id: "application", shiftIds: ["shift"], seatId: "old" } as const;
        seat.mockRejectedValueOnce(new Error("occupied"));
        await expect(reviewApplication("actor", "branch", { ...cmd, shiftIds: [...cmd.shiftIds] })).rejects.toThrow();
        expect(tx.admissionApplication.update).not.toHaveBeenCalled();
        const replacement = { ...cmd, shiftIds: [...cmd.shiftIds], seatId: "free" };
        await reviewApplication("actor", "branch", replacement);
        const data = tx.admissionApplication.update.mock.calls[0][0].data;
        tx.admissionApplication.findFirst.mockResolvedValue({ ...saved, ...data });
        await reviewApplication("actor", "branch", replacement);
        expect(seat).toHaveBeenCalledTimes(2);
        expect(admit).not.toHaveBeenCalled();
    });
    it("removes submitted personal details when staff decline", async () => {
        await reviewApplication("actor", "branch", { action: "decline", id: "application" });
        expect(tx.admissionApplication.update).toHaveBeenCalledWith(expect.objectContaining({ data: expect.objectContaining({
            status: "DECLINED", name: null, phone: null, preference: null,
        }) }));
        expect(admit).not.toHaveBeenCalled();
    });
});
