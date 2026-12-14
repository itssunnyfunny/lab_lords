import { ZodError } from "zod";
import { NextResponse } from "next/server";
import { getSessionUser } from "@/lib/auth";
import { PaginationInputError } from "@/lib/cursorPagination";
import { dashboardRequestBody } from "@/lib/dashboardHttp";
import { BranchAccessNotFoundError } from "@/services/accessPolicy.service";
import { AdmissionDeskError } from "@/services/admissionIntake.service";
import { BillingReadOnlyError, SubscriptionEntitlementError } from "@/services/entitlement.service";

export async function readIntakeJson(request: Request) {
    try { return await dashboardRequestBody(request); }
    catch { throw new AdmissionDeskError(400, "Use a small same-origin JSON request."); }
}
export function intakeError(error: unknown) {
    let status = 500, message = "Unable to save or load applications. Please try again.";
    if (error instanceof AdmissionDeskError) { status = error.status; message = error.message; }
    else if (error instanceof ZodError || error instanceof PaginationInputError) { status = 400; message = "Check the form values and try again."; }
    else if (error instanceof BranchAccessNotFoundError) { status = 404; message = "Not found."; }
    else if (error instanceof BillingReadOnlyError || error instanceof SubscriptionEntitlementError
        || (error instanceof Error && error.message.startsWith("Unauthorized"))) {
        status = 403; message = "This action is unavailable with your current access.";
    } else if (error instanceof Error && error.message.includes("already exists in this branch")) {
        status = 409; message = "A student already has this name and phone. Review the existing student before declining this application.";
    } else if (error instanceof Error && /^(Seat |Shift |Multi-shift |Student already |Student has |Only ACTIVE |One or more shifts |All component shifts |Selected shifts )/.test(error.message)) {
        status = 409; message = "Seat or shift unavailable.";
    }
    return NextResponse.json({ error: message }, { status, headers: { "Cache-Control": "no-store" } });
}
export async function withAdmissionDesk<T>(run: (actor: string) => Promise<T>) {
    try {
        const actor = await getSessionUser();
        if (!actor) throw new AdmissionDeskError(401, "Sign in to continue.");
        return NextResponse.json(await run(actor.id), { headers: { "Cache-Control": "private, no-store" } });
    } catch (error) { return intakeError(error); }
}
