import { NextRequest, NextResponse } from "next/server";
import { ZodError } from "zod";
import { getSessionUser } from "@/lib/auth";
import { LockerError, readLockers, writeLocker } from "@/services/locker.service";
import { BranchAccessNotFoundError } from "@/services/accessPolicy.service";

type Context = { params: Promise<{ branchId: string }> };
async function handle(request: NextRequest, context: Context) {
    try {
        const user = await getSessionUser();
        if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
        const { branchId } = await context.params;
        const data = request.method === "GET"
            ? await readLockers(user.id, branchId, Object.fromEntries(request.nextUrl.searchParams))
            : await writeLocker(user.id, branchId, await request.json());
        return NextResponse.json(data, { headers: { "Cache-Control": "private, no-store" } });
    } catch (error) {
        if (error instanceof LockerError) return NextResponse.json({ error: error.message }, { status: error.status });
        if (error instanceof ZodError || error instanceof SyntaxError) return NextResponse.json({ error: "Invalid locker request." }, { status: 400 });
        if (error instanceof BranchAccessNotFoundError || (error instanceof Error && error.message === "Payment not found")) {
            return NextResponse.json({ error: "Not found" }, { status: 404 });
        }
        if (error instanceof Error && error.message.startsWith("Unauthorized")) return NextResponse.json({ error: "This action is unavailable with your current access or branch status." }, { status: 403 });
        return NextResponse.json({ error: "Unable to confirm the locker request. Refresh and retry." }, { status: 500 });
    }
}
export const GET = handle;
export const POST = handle;
