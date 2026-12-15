import { beforeEach, describe, expect, it, vi } from "vitest";
import { Prisma } from "@/app/generated/prisma/client";
import { AttendanceLinkConflict, MemberAttendanceUnavailable, manageAttendanceLink } from "@/services/memberAttendanceAccess";

const { tx, authorize } = vi.hoisted(() => ({
    tx: { student: { findFirst: vi.fn() }, studentAttendanceLink: { updateMany: vi.fn() } },
    authorize: vi.fn(),
}));
vi.mock("@/lib/prisma", () => ({ prisma: { $transaction: (run: (client: typeof tx) => unknown) => run(tx) } }));
vi.mock("@/services/accessPolicy.service", () => ({ AccessPolicy: { authorizeCapability: authorize } }));
vi.mock("@/services/entitlement.service", () => ({ EntitlementService: {} }));

const update = tx.studentAttendanceLink.updateMany;
const revoke = (expectedStatus: "pending" | "linked") =>
    manageAttendanceLink("manager", "branch", { kind: "REVOKE", studentId: "student", expectedStatus });

describe("desk attendance link removal", () => {
    beforeEach(() => {
        vi.resetAllMocks();
        tx.student.findFirst.mockResolvedValue({ status: "ACTIVE" });
        update.mockResolvedValue({ count: 1 });
    });

    it("cancels only a live, unclaimed invitation and never writes the account field", async () => {
        await expect(revoke("pending")).resolves.toEqual({ revoked: true });
        expect(authorize).toHaveBeenCalledWith("manager", "branch", "attendanceCorrect", tx);
        expect(update).toHaveBeenCalledWith({
            where: { studentId: "student", branchId: "branch", memberUserId: null,
                inviteHash: { not: null }, inviteExpiresAt: { gt: expect.any(Date) } },
            data: { managedById: "manager", inviteHash: null, inviteExpiresAt: null },
        });
    });

    it("keeps cancellation conditional when a concurrent claim forces a transaction retry", async () => {
        update.mockRejectedValueOnce(new Prisma.PrismaClientKnownRequestError("Concurrent claim", {
            code: "P2034", clientVersion: "test",
        })).mockResolvedValueOnce({ count: 0 });
        await expect(revoke("pending")).rejects.toBeInstanceOf(AttendanceLinkConflict);
        expect(authorize).toHaveBeenCalledTimes(2);
        expect(update).toHaveBeenCalledTimes(2);
        for (const [command] of update.mock.calls) {
            expect(command.where).toMatchObject({ memberUserId: null, inviteHash: { not: null } });
            expect(command.data).not.toHaveProperty("memberUserId");
        }
    });

    it("requires a confirmed link removal to disconnect a member and rejects a stale unlink", async () => {
        await expect(revoke("linked")).resolves.toEqual({ revoked: true });
        expect(update).toHaveBeenCalledWith({
            where: { studentId: "student", branchId: "branch", memberUserId: { not: null } },
            data: { managedById: "manager", memberUserId: null, inviteHash: null, inviteExpiresAt: null },
        });
        update.mockResolvedValueOnce({ count: 0 });
        await expect(revoke("linked")).rejects.toBeInstanceOf(AttendanceLinkConflict);
    });

    it("checks permissions and the selected student in this branch before testing link state", async () => {
        authorize.mockRejectedValueOnce(new Error("No permission"));
        await expect(revoke("pending")).rejects.toThrow("No permission");
        expect(tx.student.findFirst).not.toHaveBeenCalled();
        tx.student.findFirst.mockResolvedValueOnce(null);
        await expect(revoke("linked")).rejects.toBeInstanceOf(MemberAttendanceUnavailable);
        expect(tx.student.findFirst).toHaveBeenCalledWith(expect.objectContaining({ where: { id: "student", branchId: "branch" } }));
        expect(update).not.toHaveBeenCalled();
    });
});
