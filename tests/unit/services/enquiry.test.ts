import { beforeEach, describe, expect, it, vi } from "vitest";
import { EnquiryService } from "@/services/enquiry.service";

const { tx, authorize, admit } = vi.hoisted(() => ({
    tx: {
        $queryRaw: vi.fn(),
        branch: { findUniqueOrThrow: vi.fn() }, organization: { findUniqueOrThrow: vi.fn() }, staff: { findUnique: vi.fn() },
        branchEnquiry: { findMany: vi.fn(), findFirst: vi.fn(), findUnique: vi.fn(), updateMany: vi.fn(), update: vi.fn(), createMany: vi.fn() },
        branchEnquiryCallback: { findUnique: vi.fn(), create: vi.fn() },
        student: { findMany: vi.fn(), findFirst: vi.fn() },
    }, authorize: vi.fn(), admit: vi.fn(),
}));
vi.mock("@/lib/prisma", () => ({ prisma: { $transaction: (run: (t: unknown) => unknown) => run(tx) } }));
vi.mock("@/services/accessPolicy.service", () => ({ AccessPolicy: { authorizeCapability: authorize } }));
vi.mock("@/services/student.service", () => ({ StudentService: { createStudentInTransaction: admit } }));

const id = "955252d9-cac8-4a00-97f8-3b8085debc30";
const entry = { id, name: "Synthetic applicant", phone: "9876543210", preference: "Evening", nextContact: "2026-12-01", source: "Phone", assigneeId: "owner" };
const step = { id, version: "1", action: "reschedule", outcome: "Asked for a later call", nextContact: "2026-12-06", assigneeId: "owner" };
const approval = { id, version: "1", monthlyFee: "300", admissionFee: "40" };
beforeEach(() => {
    vi.resetAllMocks();
    authorize.mockResolvedValue({ organizationId: "org", branchId: "branch", timezone: "Asia/Kolkata" });
    tx.organization.findUniqueOrThrow.mockResolvedValue({ ownerId: "owner" });
    tx.branchEnquiry.createMany.mockResolvedValue({ count: 1 });
    tx.branchEnquiry.updateMany.mockResolvedValue({ count: 1 });
    admit.mockResolvedValue({ id: "student" });
});
describe("Branch enquiry desk", () => {
    it("suggests only reviewed name-and-phone matches, including earlier phone formats", async () => {
        tx.branchEnquiry.findUnique.mockResolvedValue({ ...entry, status: "OPEN" });
        const joinedAt = new Date();
        tx.student.findMany.mockResolvedValue([
            { id: "match", name: "Synthetic   APPLICANT", phone: "+91 98765 43210", joinedAt },
            { id: "sibling", name: "Other applicant", phone: entry.phone, joinedAt },
            { id: "namesake", name: entry.name, phone: "9876543219", joinedAt },
        ]);
        expect(await EnquiryService.matchingStudents("member", "branch", id)).toEqual([{ id: "match", name: "Synthetic   APPLICANT", joinedAt }]);
        expect(tx.student.findMany).toHaveBeenCalledWith(expect.objectContaining({ where: expect.objectContaining({ branchId: "branch", status: "ACTIVE" }) }));
    });
    it("links an existing active student after an explicit review, rechecks identity and does not create a fee or another student", async () => {
        tx.$queryRaw.mockResolvedValue([{ ...entry, status: "OPEN", version: 1 }]);
        const link = { id, version: 1, studentId: "chosen" };
        for (const nonmatch of [null, { id: "chosen", name: "Another person", phone: entry.phone }, { id: "chosen", name: entry.name, phone: "9876543219" }]) {
            tx.student.findFirst.mockResolvedValueOnce(nonmatch);
            await expect(EnquiryService.linkExisting("member", "branch", link)).rejects.toThrow(/matching active student/);
        }
        expect(tx.branchEnquiry.update).not.toHaveBeenCalled();
        tx.student.findFirst.mockResolvedValue({ id: "chosen", name: entry.name, phone: "+91 98765 43210" });
        tx.branchEnquiry.findFirst.mockResolvedValueOnce({ id: "previous-enquiry" });
        await expect(EnquiryService.linkExisting("member", "branch", link)).rejects.toThrow(/already linked/);
        await EnquiryService.linkExisting("member", "branch", link);
        expect(tx.student.findFirst).toHaveBeenCalledWith(expect.objectContaining({ where: { id: "chosen", branchId: "branch", status: "ACTIVE" } }));
        const saved = tx.branchEnquiry.update.mock.calls[0][0].data;
        tx.$queryRaw.mockResolvedValue([saved]);
        await EnquiryService.linkExisting("member", "branch", link);
        await expect(EnquiryService.linkExisting("member", "branch", { ...link, studentId: "other" })).rejects.toThrow(/changed/);
        await expect(EnquiryService.convert("member", "branch", approval)).rejects.toThrow(/changed/);
        expect(authorize).toHaveBeenCalledWith("member", "branch", "studentsManage", tx);
        expect(tx.branchEnquiry.update).toHaveBeenCalledTimes(1);
        expect(admit).not.toHaveBeenCalled();
    });
    it("shows the owner and eligible branch staff with the same assignment rules used for writes", async () => {
        tx.branch.findUniqueOrThrow.mockResolvedValue({ defaultFee: 100, defaultAdmissionFee: 0, organization: { owner: { id: "owner", name: "Owner" } },
            staff: [
                { role: "STAFF", permissionOverrides: [], user: { id: "member", name: "Team" } },
                { role: "STAFF", permissionOverrides: [{ action: "STUDENTS", allowed: false }], user: { id: "restricted", name: "Restricted" } },
            ] });
        tx.branchEnquiry.findMany.mockResolvedValue([]);
        const list = await EnquiryService.list("member", "branch", "mine", 1);
        expect(list.staff.map(u => u.id)).toEqual(["owner", "member"]);
        expect(tx.branchEnquiry.findMany).toHaveBeenCalledWith(expect.objectContaining({ where: {
            branchId: "branch", status: "OPEN", nextContact: { lte: list.today }, assigneeId: "member",
        } }));
        await EnquiryService.record("member", "branch", entry);
        expect(tx.staff.findUnique).not.toHaveBeenCalled();
        tx.staff.findUnique.mockResolvedValue({ role: "STAFF", permissionOverrides: [{ action: "STUDENTS", allowed: false }] });
        await expect(EnquiryService.record("member", "branch", { ...entry, assigneeId: "restricted" })).rejects.toThrow(/current branch member/);
        tx.staff.findUnique.mockResolvedValue(null);
        await expect(EnquiryService.record("member", "branch", { ...entry, assigneeId: "foreign" })).rejects.toThrow(/current branch member/);
    });
    it("normalizes the phone and replays creation without altering an existing enquiry", async () => {
        await EnquiryService.record("member", "branch", entry);
        const { data } = tx.branchEnquiry.createMany.mock.calls[0][0];
        expect(data).toMatchObject({ branchId: "branch", phone: "+91 98765 43210", createdBy: "member" });
        tx.branchEnquiry.findUnique.mockResolvedValue({ fingerprint: data.fingerprint });
        await EnquiryService.record("member", "branch", entry);
        await expect(EnquiryService.record("member", "branch", { ...entry, source: "Referral" })).rejects.toThrow(/changed/);
        expect(tx.branchEnquiry.createMany).toHaveBeenCalledTimes(1);
    });
    it("records callback and due date in one transaction, including a replay after further edits", async () => {
        await EnquiryService.change("member", "branch", step);
        const event = tx.branchEnquiryCallback.create.mock.calls[0][0].data;
        expect(event).toMatchObject({ branchId: "branch", enquiryId: id, actorId: "member", version: 1 });
        tx.branchEnquiryCallback.findUnique.mockResolvedValue(event);
        await EnquiryService.change("member", "branch", step);
        await expect(EnquiryService.change("member", "branch", { ...step, action: "close" })).rejects.toThrow(/changed/);
        expect(tx.branchEnquiry.updateMany).toHaveBeenCalledTimes(1);
    });
    it("checks writable student access for each command and rejects stale and foreign conversions", async () => {
        for (const run of [() => EnquiryService.record("a", "branch", entry), () => EnquiryService.change("a", "branch", step),
            () => EnquiryService.convert("a", "branch", approval)]) {
            authorize.mockRejectedValueOnce(new Error("read only"));
            await expect(run()).rejects.toThrow("read only");
        }
        expect(authorize).toHaveBeenCalledWith("a", "branch", "studentsManage", tx);
        expect(tx.$queryRaw).not.toHaveBeenCalled();
        tx.$queryRaw.mockResolvedValueOnce([]).mockResolvedValueOnce([{ status: "OPEN", version: 2 }]);
        await expect(EnquiryService.convert("a", "branch", approval)).rejects.toThrow(/unavailable/);
        await expect(EnquiryService.convert("a", "branch", approval)).rejects.toThrow(/changed/);
        expect(admit).not.toHaveBeenCalled();
    });
    it("rechecks access and recognizes the winning admission after a serialization conflict", async () => {
        tx.$queryRaw.mockResolvedValueOnce([{ ...entry, status: "OPEN", version: 1 }]);
        await EnquiryService.convert("member", "branch", approval);
        const saved = tx.branchEnquiry.update.mock.calls[0][0].data;
        vi.clearAllMocks();
        tx.$queryRaw.mockRejectedValueOnce({ code: "P2010", meta: { code: "40001" } }).mockResolvedValueOnce([saved]);

        await EnquiryService.convert("member", "branch", approval);

        expect(authorize).toHaveBeenCalledTimes(2);
        expect(tx.$queryRaw).toHaveBeenCalledTimes(2);
        expect(tx.$queryRaw).toHaveBeenCalledWith(expect.anything(), "branch", id);
        expect(admit).not.toHaveBeenCalled();
        expect(tx.branchEnquiry.update).not.toHaveBeenCalled();
    });
    it("pins approved fees to the actor and original revision, and returns the same saved admission on retry", async () => {
        tx.$queryRaw.mockResolvedValue([{ ...entry, status: "OPEN", version: 1 }]);
        await EnquiryService.convert("member", "branch", approval);
        const saved = tx.branchEnquiry.update.mock.calls[0][0].data;
        expect(saved).toMatchObject({ status: "ADMITTED", studentId: "student" });
        expect(admit).toHaveBeenCalledWith("member", "branch", expect.objectContaining({ monthlyFee: 300, admissionFee: 40 }), tx);
        tx.$queryRaw.mockResolvedValue([saved]);
        await EnquiryService.convert("member", "branch", approval);
        await expect(EnquiryService.convert("member", "branch", { ...approval, admissionFee: "99" })).rejects.toThrow(/changed/);
        await expect(EnquiryService.convert("other", "branch", approval)).rejects.toThrow(/changed/);
        expect(admit).toHaveBeenCalledTimes(1);
    });
});
