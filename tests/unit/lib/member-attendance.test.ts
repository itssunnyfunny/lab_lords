import { describe, expect, it } from "vitest";
import { decodeAttendanceFragment, deskAttendanceSchema, memberAttendanceSchema } from "@/lib/memberAttendance";

const token = "a".repeat(43);
const key = "00000000-0000-4000-8000-000000000123";
describe("student QR input contracts", () => {
    it("separates reception and personal invitation fragments and rejects malformed scans", () => {
        expect(decodeAttendanceFragment("#desk=" + token)).toEqual({ token, purpose: "desk" });
        expect(decodeAttendanceFragment("#invite=" + token)).toEqual({ token, purpose: "invite" });
        for (const value of ["#desk=" + token + "&studentId=other", "#qr=" + token, "#invite=short", token])
            expect(decodeAttendanceFragment(value)).toBeNull();
    });
    it("accepts only explicit actions, rejects caller-selected students and requires a versioned checkout target", () => {
        expect(memberAttendanceSchema.safeParse({ kind: "CHECK_IN", key, token }).success).toBe(true);
        expect(memberAttendanceSchema.safeParse({ kind: "CHECK_OUT", key, token, visitId: "visit", version: 1 }).success).toBe(true);
        for (const input of [{ kind: "CHECK_IN", studentId: "other" }, { kind: "CHECK_IN", branchId: "other" }, { kind: "CHECK_OUT" }, { kind: "MARK" }])
            expect(memberAttendanceSchema.safeParse({ ...input, key, token }).success).toBe(false);
        expect(deskAttendanceSchema.safeParse({ kind: "INVITE", studentId: "student", memberUserId: "forged" }).success).toBe(false);
    });
});
