import { NextRequest } from "next/server";
import { memberAttendanceSchema } from "@/lib/memberAttendance";
import { memberAttendanceRequest } from "@/lib/memberAttendanceHttp";
import { AttendanceService } from "@/services/attendance.service";
import { claimAttendanceInvitation, getMemberAttendance } from "@/services/memberAttendanceAccess";

export function GET(req: NextRequest) {
    return memberAttendanceRequest(req, getMemberAttendance);
}

export function POST(req: NextRequest) {
    return memberAttendanceRequest(req, (actor, body) => {
        const request = memberAttendanceSchema.parse(body);
        return request.kind === "CLAIM" ? claimAttendanceInvitation(actor, request.token) : AttendanceService.memberVisit(actor, request);
    });
}
