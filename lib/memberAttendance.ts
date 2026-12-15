import { z } from "zod";

const token = z.string().regex(/^[A-Za-z0-9_-]{43}$/);
const studentId = z.string().min(1).max(128);
export const attendanceInviteQuery = z.strictObject({ studentId });
export type AttendanceInviteStatus = "none" | "pending" | "linked";
export const deskAttendanceSchema = z.discriminatedUnion("kind", [
    z.strictObject({ kind: z.literal("DISPLAY") }),
    z.strictObject({ kind: z.literal("INVITE"), studentId }),
    z.strictObject({ kind: z.literal("REVOKE"), studentId, expectedStatus: z.enum(["pending", "linked"]) }),
]);
export const memberAttendanceSchema = z.discriminatedUnion("kind", [
    z.strictObject({ kind: z.literal("CLAIM"), token }),
    z.strictObject({ kind: z.literal("CHECK_IN"), token, key: z.uuid() }),
    z.strictObject({ kind: z.literal("CHECK_OUT"), token, key: z.uuid(), visitId: studentId, version: z.number().int().positive() }),
]);
export type DeskAttendanceInput = z.infer<typeof deskAttendanceSchema>;
export type MemberAttendanceInput = z.infer<typeof memberAttendanceSchema>;
export type MemberVisitInput = Exclude<MemberAttendanceInput, { kind: "CLAIM" }>;
export type MemberAttendanceState = { studentName: string; branchName: string; active: boolean;
    openVisit: { id: string; version: number; checkIn: string; timezone: string } | null };
export const memberAttendancePath = "/student-attendance";
export function decodeAttendanceFragment(hash: string) {
    const match = /^#(invite|desk)=([A-Za-z0-9_-]{43})$/.exec(hash);
    return match ? { purpose: match[1] as "invite" | "desk", token: match[2] } : null;
}
