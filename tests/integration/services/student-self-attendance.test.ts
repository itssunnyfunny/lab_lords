import { randomUUID } from "node:crypto";
import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { AttendanceService } from "@/services/attendance.service";
import { AttendanceLinkConflict, claimAttendanceInvitation, getAttendanceInviteStatus, getMemberAttendance, manageAttendanceLink } from "@/services/memberAttendanceAccess";
import { createSaasSubscription, createStaff, createStudent, createTestWorld, createUser } from "@/tests/factories";
import { disconnectDatabase, resetDatabase, testPrisma as db } from "@/tests/setup/db";

async function fixture() {
    const { user: owner, org, branch } = await createTestWorld();
    await createSaasSubscription({ organizationId: org.id, plan: "STANDARD" });
    const student = await createStudent({ branchId: branch.id });
    const member = await createUser();
    const invite = await manageAttendanceLink(owner.id, branch.id, { kind: "INVITE", studentId: student.id });
    const reception = await manageAttendanceLink(owner.id, branch.id, { kind: "DISPLAY" });
    if (!invite.token || !reception.token) throw new Error("Test fixture needs an invitation and reception code");
    return { owner, branch, student, member, invitation: invite.token, code: reception.token };
}

describe("Student reception attendance", () => {
    beforeEach(resetDatabase);
    afterAll(disconnectDatabase);
    it("returns only current invitation state to authorized branch managers", async () => {
        const f = await fixture(), other = await fixture(), staff = await createUser();
        await createStaff({ userId: staff.id, branchId: f.branch.id, role: "STAFF" });
        const status = () => getAttendanceInviteStatus(f.owner.id, f.branch.id, f.student.id);
        expect(await status()).toEqual({ status: "pending" });
        await expect(getAttendanceInviteStatus(staff.id, f.branch.id, f.student.id)).rejects.toThrow();
        await expect(getAttendanceInviteStatus(f.owner.id, f.branch.id, other.student.id)).rejects.toThrow(/unavailable/);
        await db.studentAttendanceLink.update({ where: { studentId: f.student.id }, data: { inviteExpiresAt: new Date(0) } });
        expect(await status()).toEqual({ status: "none" });
        const replacement = await manageAttendanceLink(f.owner.id, f.branch.id, { kind: "INVITE", studentId: f.student.id });
        await claimAttendanceInvitation(f.member.id, replacement.token!);
        expect(await status()).toEqual({ status: "linked" });
        await expect(manageAttendanceLink(f.owner.id, f.branch.id, { kind: "INVITE", studentId: f.student.id })).rejects.toThrow();
        await manageAttendanceLink(f.owner.id, f.branch.id, { kind: "REVOKE", studentId: f.student.id, expectedStatus: "linked" });
        expect(await status()).toEqual({ status: "none" });
    });

    it("keeps a newly linked member when the desk confirms an older invitation cancellation", async () => {
        const f = await fixture();
        const cancel = { kind: "REVOKE", studentId: f.student.id, expectedStatus: "pending" } as const;
        expect(await getAttendanceInviteStatus(f.owner.id, f.branch.id, f.student.id)).toEqual({ status: "pending" });
        await claimAttendanceInvitation(f.member.id, f.invitation);
        await expect(manageAttendanceLink(f.owner.id, f.branch.id, cancel)).rejects.toBeInstanceOf(AttendanceLinkConflict);
        expect(await getAttendanceInviteStatus(f.owner.id, f.branch.id, f.student.id)).toEqual({ status: "linked" });
        expect(await getMemberAttendance(f.member.id)).toMatchObject({ studentName: f.student.name });
    });

    it("allows exactly one of a concurrent invitation claim and cancellation", async () => {
        const f = await fixture();
        const [claim, cancel] = await Promise.allSettled([
            claimAttendanceInvitation(f.member.id, f.invitation),
            manageAttendanceLink(f.owner.id, f.branch.id, { kind: "REVOKE", studentId: f.student.id, expectedStatus: "pending" }),
        ]);
        expect([claim, cancel].filter(result => result.status === "fulfilled")).toHaveLength(1);
        const status = claim.status === "fulfilled" ? "linked" : "none";
        expect(await getAttendanceInviteStatus(f.owner.id, f.branch.id, f.student.id)).toEqual({ status });
        await expect(claimAttendanceInvitation(f.member.id, f.invitation)).rejects.toThrow(/unavailable/);
    });

    it("exchanges a single-use invitation, attributes visits and recovers the original checkout after QR rotation", async () => {
        const f = await fixture();
        expect(await getMemberAttendance(f.member.id)).toBeNull();
        await claimAttendanceInvitation(f.member.id, f.invitation);
        await expect(claimAttendanceInvitation((await createUser()).id, f.invitation)).rejects.toThrow(/unavailable/);
        await expect(AttendanceService.list(f.member.id, f.branch.id, {})).rejects.toThrow();
        const action = { kind: "CHECK_IN" as const, token: f.code, key: randomUUID() };
        await Promise.all([AttendanceService.memberVisit(f.member.id, action), AttendanceService.memberVisit(f.member.id, action)]);
        const visit = await db.attendanceVisit.findFirstOrThrow({ where: { studentId: f.student.id } });
        expect(visit).toMatchObject({ actorId: f.member.id, selfCheckedIn: true, source: "QR" });
        expect((await getMemberAttendance(f.member.id))?.openVisit).toEqual({
            id: visit.id, version: visit.version, checkIn: visit.checkIn.toISOString(), timezone: visit.timezone,
        });
        const checkout = { kind: "CHECK_OUT" as const, token: f.code, key: randomUUID(), visitId: visit.id, version: visit.version };
        const saved = await AttendanceService.memberVisit(f.member.id, checkout);
        const replacement = await manageAttendanceLink(f.owner.id, f.branch.id, { kind: "DISPLAY" });
        if (!replacement.token) throw new Error("Missing replacement");
        await expect(AttendanceService.memberVisit(f.member.id, { ...action, key: randomUUID() })).rejects.toThrow(/unavailable/);
        await AttendanceService.memberVisit(f.member.id, { ...action, key: randomUUID(), token: replacement.token });
        expect(await AttendanceService.memberVisit(f.member.id, checkout)).toEqual(saved);
        expect((await getMemberAttendance(f.member.id))?.openVisit?.id).not.toBe(visit.id);
        const audit = await db.auditLog.findMany({ where: { userId: f.member.id, studentId: f.student.id } });
        expect(audit).toHaveLength(3);
        for (const entry of audit) expect(entry.details).toMatchObject({ actorMode: "MEMBER_QR" });
        expect(JSON.stringify(audit)).not.toContain(f.code);
    });

    it("rejects foreign desk codes and foreign visits, expired invitations and codes, and revoked links", async () => {
        const first = await fixture(), other = await fixture();
        await db.studentAttendanceLink.update({ where: { studentId: other.student.id }, data: { inviteExpiresAt: new Date(0) } });
        await expect(claimAttendanceInvitation(first.member.id, other.invitation)).rejects.toThrow(/unavailable/);
        await claimAttendanceInvitation(first.member.id, first.invitation);
        await expect(manageAttendanceLink(first.member.id, first.branch.id, { kind: "DISPLAY" })).rejects.toThrow();
        const visit = { kind: "CHECK_IN" as const, token: other.code, key: randomUUID() };
        await expect(AttendanceService.memberVisit(first.member.id, visit)).rejects.toThrow(/unavailable/);
        await AttendanceService.command(other.owner.id, other.branch.id, { kind: "CHECK_IN", studentId: other.student.id, key: randomUUID() });
        const foreignVisit = await db.attendanceVisit.findFirstOrThrow({ where: { studentId: other.student.id } });
        await expect(AttendanceService.memberVisit(first.member.id, { kind: "CHECK_OUT", token: first.code, key: randomUUID(),
            visitId: foreignVisit.id, version: foreignVisit.version })).rejects.toThrow(/not found/);
        await db.attendanceReceptionCode.update({ where: { branchId: first.branch.id }, data: { expiresAt: new Date(0) } });
        await expect(AttendanceService.memberVisit(first.member.id, { ...visit, token: first.code })).rejects.toThrow(/unavailable/);
        await manageAttendanceLink(first.owner.id, first.branch.id, { kind: "REVOKE", studentId: first.student.id, expectedStatus: "linked" });
        expect(await getMemberAttendance(first.member.id)).toBeNull();
        await expect(AttendanceService.memberVisit(first.member.id, visit)).rejects.toThrow(/unavailable/);
        expect(await db.attendanceVisit.count({ where: { studentId: first.student.id } })).toBe(0);
    });

    it("keeps one verified membership per account and rejects concurrent double claims and inactive check-in", async () => {
        const f = await fixture(), second = await createUser();
        const attempts = await Promise.allSettled([claimAttendanceInvitation(f.member.id, f.invitation), claimAttendanceInvitation(second.id, f.invitation)]);
        expect(attempts.filter(a => a.status === "fulfilled")).toHaveLength(1);
        const link = await db.studentAttendanceLink.findUniqueOrThrow({ where: { studentId: f.student.id } });
        const actor = link.memberUserId!;
        const other = await fixture();
        await expect(claimAttendanceInvitation(actor, other.invitation)).rejects.toThrow(/unavailable/);
        await db.student.update({ where: { id: f.student.id }, data: { status: "INACTIVE" } });
        await expect(AttendanceService.memberVisit(actor, { kind: "CHECK_IN", token: f.code, key: randomUUID() })).rejects.toThrow(/Inactive/);
    });

    it("honours the branch plan and denies member writes after a branch becomes read-only", async () => {
        const basic = await createTestWorld();
        await createSaasSubscription({ organizationId: basic.org.id, plan: "BASIC" });
        await expect(manageAttendanceLink(basic.user.id, basic.branch.id, { kind: "DISPLAY" })).rejects.toThrow();
        const f = await fixture();
        await claimAttendanceInvitation(f.member.id, f.invitation);
        await db.branch.update({ where: { id: f.branch.id }, data: { billingStatus: "ARCHIVED" } });
        await expect(getMemberAttendance(f.member.id)).rejects.toThrow(/unavailable/);
        await expect(AttendanceService.memberVisit(f.member.id, { kind: "CHECK_IN", key: randomUUID(), token: f.code })).rejects.toThrow(/unavailable/);
        expect(await db.attendanceVisit.count({ where: { studentId: f.student.id } })).toBe(0);
    });
});
