import { NextRequest, NextResponse } from "next/server";
import { getSessionUser } from "@/lib/auth";
import { attendanceError } from "@/lib/attendanceHttp";
import { AttendanceError } from "@/services/attendance.service";

async function readCommand(req: NextRequest) {
    const reader = req.body?.getReader();
    if (!reader) throw new SyntaxError();
    const chunks: Uint8Array[] = [];
    let bytes = 0;
    try {
        while (true) {
            const { done, value } = await reader.read();
            if (done) break;
            bytes += value.byteLength;
            if (bytes > 2048) {
                await reader.cancel();
                throw new AttendanceError("Request too large", 413);
            }
            chunks.push(value);
        }
    } finally { reader.releaseLock(); }
    return JSON.parse(Buffer.concat(chunks, bytes).toString("utf8"));
}

export async function memberAttendanceRequest(req: NextRequest, handler: (userId: string, body: unknown) => Promise<unknown>) {
    const headers = { "Cache-Control": "private, no-store" };
    try {
        const actor = await getSessionUser();
        if (!actor) return NextResponse.json({ error: "Unauthorized" }, { status: 401, headers });
        let body: unknown;
        if (req.method === "POST") {
            if (req.headers.get("origin") !== req.nextUrl.origin || req.headers.get("sec-fetch-site") === "cross-site")
                return NextResponse.json({ error: "Forbidden" }, { status: 403, headers });
            if (req.headers.get("content-type")?.split(";")[0] !== "application/json")
                return NextResponse.json({ error: "JSON required" }, { status: 415, headers });
            body = await readCommand(req);
        }
        return NextResponse.json(await handler(actor.id, body), { headers });
    } catch (error) {
        const response = attendanceError(error);
        response.headers.set("Cache-Control", headers["Cache-Control"]);
        return response;
    }
}
