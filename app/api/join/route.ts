import { NextResponse } from "next/server";
import { publicApplication } from "@/lib/admissionIntake";
import { intakeError, readIntakeJson } from "@/lib/admissionHttp";
import { submitApplication } from "@/services/admissionIntake.service";
export async function POST(request: Request) {
    try {
        const data = publicApplication.parse(await readIntakeJson(request));
        await submitApplication(data);
        return NextResponse.json({ received: true }, { status: 202, headers: { "Cache-Control": "no-store" } });
    } catch (error) { return intakeError(error); }
}
