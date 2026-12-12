import { NextRequest } from "next/server";
import { attendanceInviteQuery, deskAttendanceSchema } from "@/lib/memberAttendance";
import { memberAttendanceRequest } from "@/lib/memberAttendanceHttp";
import { getAttendanceInviteStatus, manageAttendanceLink } from "@/services/memberAttendanceAccess";

export async function GET(req: NextRequest, { params }: { params: Promise<{ branchId: string }> }) {
    const { branchId } = await params;
    return memberAttendanceRequest(req, actor => {
        const { studentId } = attendanceInviteQuery.parse(Object.fromEntries(req.nextUrl.searchParams));
        return getAttendanceInviteStatus(actor, branchId, studentId);
    });
}

export async function POST(req: NextRequest, { params }: { params: Promise<{ branchId: string }> }) {
    const { branchId } = await params;
    return memberAttendanceRequest(req, (actor, body) => manageAttendanceLink(actor, branchId, deskAttendanceSchema.parse(body)));
}
