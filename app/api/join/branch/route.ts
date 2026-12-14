import { NextResponse } from "next/server";
import { z } from "zod";
import { intakeCode } from "@/lib/admissionIntake";
import { readIntakeJson, intakeError } from "@/lib/admissionHttp";
import { publishedIntakeBranch } from "@/services/admissionIntake.service";
export async function POST(request: Request) {
    try {
        const { code } = z.strictObject({ code: intakeCode }).parse(await readIntakeJson(request));
        const published = await publishedIntakeBranch(code);
        return NextResponse.json(published ?? { branchName: null }, { headers: { "Cache-Control": "no-store" } });
    } catch (error) { return intakeError(error); }
}
