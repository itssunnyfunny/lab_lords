import { beforeEach, describe, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";
const api = vi.hoisted(() => ({ user: vi.fn(), state: vi.fn(), claim: vi.fn(), visit: vi.fn(), manage: vi.fn(), invitation: vi.fn() }));
vi.mock("@/lib/auth", () => ({ getSessionUser: api.user }));
vi.mock("@/services/attendance.service", async original => ({ ...await original<typeof import("@/services/attendance.service")>(), AttendanceService: { memberVisit: api.visit } }));
vi.mock("@/services/memberAttendanceAccess", async original => ({ ...await original<typeof import("@/services/memberAttendanceAccess")>(),
    getMemberAttendance: api.state, claimAttendanceInvitation: api.claim, manageAttendanceLink: api.manage, getAttendanceInviteStatus: api.invitation }));
import { GET, POST } from "@/app/api/member-attendance/route";
import { GET as inviteStatus, POST as desk } from "@/app/api/branches/[branchId]/attendance/reception/route";
import { AttendanceLinkConflict } from "@/services/memberAttendanceAccess";
const context = { params: Promise.resolve({ branchId: "branch" }) };
const url = "http://localhost/api/member-attendance";
const post = (data: unknown, origin = "http://localhost") => new NextRequest(url, { method: "POST", headers: { origin, "content-type": "application/json" }, body: JSON.stringify(data) });
const token = "a".repeat(43);

describe("member attendance endpoints", () => {
    beforeEach(() => { vi.clearAllMocks(); api.user.mockResolvedValue({ id: "session-actor" }); });
    it("checks the signed-in actor and student scope for a private invitation status read", async () => {
        const req = new NextRequest(url + "?studentId=chosen");
        api.user.mockResolvedValueOnce(null);
        expect((await inviteStatus(req, context)).status).toBe(401);
        expect((await inviteStatus(new NextRequest(url + "?studentId=chosen&memberUserId=elsewhere"), context)).status).toBe(400);
        expect(api.invitation).not.toHaveBeenCalled();
        api.invitation.mockResolvedValue({ status: "pending" });
        const response = await inviteStatus(req, context);
        expect(response.headers.get("cache-control")).toContain("private, no-store");
        expect(await response.json()).toEqual({ status: "pending" });
        expect(api.invitation).toHaveBeenCalledWith("session-actor", "branch", "chosen");
    });
    it("requires a session and forbids cross-origin and oversized requests before dispatch", async () => {
        api.user.mockResolvedValueOnce(null);
        expect((await GET(new NextRequest(url))).status).toBe(401);
        expect((await POST(post({ kind: "CLAIM", token }, "https://elsewhere.example"))).status).toBe(403);
        expect((await desk(post({ kind: "DISPLAY" }, ""), context)).status).toBe(403);
        expect((await POST(post({ token: "a".repeat(2200) }))).status).toBe(413);
        expect(api.manage).not.toHaveBeenCalled();
        expect(api.claim).not.toHaveBeenCalled();
    });
    it("derives the identity from the session and discards caller-supplied member/branch scope", async () => {
        api.state.mockResolvedValue(null);
        expect((await GET(new NextRequest(url + "?studentId=other"))).headers.get("cache-control")).toContain("no-store");
        expect(api.state).toHaveBeenCalledWith("session-actor", undefined);
        api.claim.mockResolvedValue({ linked: true });
        expect((await POST(post({ kind: "CLAIM", token }))).status).toBe(200);
        expect(api.claim).toHaveBeenCalledWith("session-actor", token);
        expect((await POST(post({ kind: "CHECK_IN", token, key: crypto.randomUUID(), studentId: "other" }))).status).toBe(400);
        expect(api.visit).not.toHaveBeenCalled();
        api.manage.mockResolvedValue({ revoked: true });
        const unlink = { kind: "REVOKE", studentId: "student", expectedStatus: "linked" };
        expect((await desk(post(unlink), context)).status).toBe(200);
        expect(api.manage).toHaveBeenCalledWith("session-actor", "branch", unlink);
    });
    it("rejects ambiguous removals and reports a changed link as a private conflict", async () => {
        const revoke = { kind: "REVOKE", studentId: "student" };
        expect((await desk(post(revoke), context)).status).toBe(400);
        expect((await desk(post({ ...revoke, expectedStatus: "none" }), context)).status).toBe(400);
        expect(api.manage).not.toHaveBeenCalled();
        const cancel = { ...revoke, expectedStatus: "pending" };
        const conflict = new AttendanceLinkConflict();
        api.manage.mockRejectedValueOnce(conflict);
        const response = await desk(post(cancel), context);
        expect(api.manage).toHaveBeenCalledWith("session-actor", "branch", cancel);
        expect(response.status).toBe(409);
        expect(response.headers.get("cache-control")).toContain("private, no-store");
        expect(await response.json()).toEqual({ error: conflict.message });
    });
});
