import { revalidatePath } from "next/cache";
import { notFound } from "next/navigation";
import { getSessionUser } from "@/lib/auth";
import { AccessPolicy, BranchAccessNotFoundError } from "@/services/accessPolicy.service";
import { ZodError } from "zod";

import { DeskInputError } from "@/lib/deskInput";
export type DeskResult = { message: string; ok: boolean };

export async function deskViewer(branchId: string) {
    const user = await getSessionUser();
    if (!user) notFound();
    try {
        return { user, access: await AccessPolicy.branchProjection(user.id, branchId) };
    } catch (error) {
        if (error instanceof BranchAccessNotFoundError) notFound();
        throw error;
    }
}

export async function deskMutation(branchId: string, area: string, perform: (actor: string) => Promise<void>): Promise<DeskResult> {
    const user = await getSessionUser();
    if (!user) return { ok: false, message: "Sign in again to save this change." };
    try {
        await perform(user.id);
    } catch (error) {
        if (error instanceof DeskInputError) return { ok: false, message: error.message };
        if (error instanceof ZodError) return { ok: false, message: "Check the fields and try again." };
        return { ok: false, message: "This change could not be saved. Refresh and check your access and the current record." };
    }
    revalidatePath("/branch/" + branchId + "/desk/" + area);
    return { ok: true, message: "Saved." };
}
