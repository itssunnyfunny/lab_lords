import { randomUUID } from "node:crypto";
import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { admissionDesk, reviewApplication, submitApplication } from "@/services/admissionIntake.service";
import { AttendanceService } from "@/services/attendance.service";
import { claimAttendanceInvitation, getMemberAttendance, manageAttendanceLink } from "@/services/memberAttendanceAccess";
import { SeatRepairService } from "@/services/seatRepair.service";
import { ShiftWaitlistService } from "@/services/shiftWaitlist.service";
import { createSaasSubscription, createStudent, createTestWorld, createUser } from "@/tests/factories";
import { disconnectDatabase, resetDatabase, testPrisma as db } from "@/tests/setup/db";

describe("Library features used together at reception", () => {
    beforeEach(resetDatabase);
    afterAll(disconnectDatabase);

    it("keeps a waitlist offer open while its seat is under repair, then seats the student exactly once", async () => {
        const { user: owner, org, branch, shift, seat } = await createTestWorld();
        await createSaasSubscription({ organizationId: org.id, plan: "STANDARD" });
        const entry = { id: randomUUID(), name: "Waitlist Applicant", phone: "9876543211", shiftId: shift.id, alternatives: "" };
        await ShiftWaitlistService.join(owner.id, branch.id, entry);
        const student = await createStudent({ branchId: branch.id, name: entry.name, phone: entry.phone });
        await ShiftWaitlistService.offer(owner.id, branch.id, { id: entry.id, version: 1, until: "2090-12-31", note: "Called" });
        await SeatRepairService.change(owner.id, branch.id, {
            seatId: seat.id, operation: "block", revision: 0, reason: "Frayed reading light",
        });

        const confirmation = { id: entry.id, version: 2, seatLabel: seat.label };
        const liveSeat = { branchId: branch.id, seatId: seat.id, endDate: null };
        await expect(ShiftWaitlistService.seat(owner.id, branch.id, confirmation)).rejects.toThrow(/unavailable for this shift/);
        expect(await db.shiftWaitlistEntry.findUniqueOrThrow({ where: { id: entry.id } })).toMatchObject({
            status: "OFFERED", version: 2, studentId: null,
        });
        expect(await db.seatAllocation.count({ where: liveSeat })).toBe(0);

        await SeatRepairService.change(owner.id, branch.id, { seatId: seat.id, operation: "reopen", revision: 1 });
        await Promise.all([
            ShiftWaitlistService.seat(owner.id, branch.id, confirmation),
            ShiftWaitlistService.seat(owner.id, branch.id, confirmation),
        ]);
        expect(await db.seatAllocation.findMany({ where: liveSeat, select: { studentId: true, shiftId: true } }))
            .toEqual([{ studentId: student.id, shiftId: shift.id }]);
        expect(await db.shiftWaitlistEntry.findUniqueOrThrow({ where: { id: entry.id } })).toMatchObject({
            status: "SEATED", studentId: student.id,
        });
    });

    it("lets a student admitted through the branch QR check in after linking their own account at reception", async () => {
        const { user: owner, org, branch } = await createTestWorld();
        await createSaasSubscription({ organizationId: org.id, plan: "STANDARD" });
        await reviewApplication(owner.id, branch.id, { action: "publish", revision: 0 });
        const admissionCode = (await admissionDesk(owner.id, branch.id)).link?.code;
        if (!admissionCode) throw new Error("Expected a published admission code");
        const name = "QR Applicant";
        await submitApplication({ code: admissionCode, requestKey: randomUUID(), name, phone: "+91 98765 43210" });
        const [application] = (await admissionDesk(owner.id, branch.id)).rows;
        await reviewApplication(owner.id, branch.id, {
            action: "approve", id: application.id, monthlyFee: 400, admissionFee: 50, seating: "choose",
        });

        const student = await db.student.findFirstOrThrow({ where: { branchId: branch.id, name } });
        const member = await createUser();
        expect(await getMemberAttendance(member.id)).toBeNull();
        const invitation = await manageAttendanceLink(owner.id, branch.id, { kind: "INVITE", studentId: student.id });
        if (!invitation.token) throw new Error("Expected a student attendance invitation");
        await claimAttendanceInvitation(member.id, invitation.token);
        const reception = await manageAttendanceLink(owner.id, branch.id, { kind: "DISPLAY" });
        if (!reception.token) throw new Error("Expected a reception check-in code");

        const checkIn = { kind: "CHECK_IN" as const, key: randomUUID(), token: reception.token };
        await AttendanceService.memberVisit(member.id, checkIn);
        await AttendanceService.memberVisit(member.id, checkIn);
        const studentScope = { branchId: branch.id, studentId: student.id };
        const visits = await db.attendanceVisit.findMany({ where: studentScope });
        expect(visits).toHaveLength(1);
        expect(visits[0]).toMatchObject({ actorId: member.id, checkOut: null, source: "QR", selfCheckedIn: true });
        expect((await getMemberAttendance(member.id))?.openVisit?.id).toBe(visits[0].id);
        expect(await db.payment.count({ where: { ...studentScope, type: "ADMISSION" } })).toBe(1);
        expect(await db.seatAllocation.count({ where: studentScope })).toBe(0);
    });
});
