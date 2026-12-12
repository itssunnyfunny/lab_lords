import { admissionDesk, reviewApplication } from "@/services/admissionIntake.service";
import { intakeCommand } from "@/lib/admissionIntake";
import { readIntakeJson, withAdmissionDesk } from "@/lib/admissionHttp";
type Context = { params: Promise<{ branchId: string }> };
export function GET(request: Request, { params }: Context) {
    return withAdmissionDesk(async actor => admissionDesk(actor, (await params).branchId, new URL(request.url).searchParams.get("cursor")));
}
export function POST(request: Request, { params }: Context) {
    return withAdmissionDesk(async actor => reviewApplication(actor, (await params).branchId,
        intakeCommand.parse(await readIntakeJson(request))));
}
