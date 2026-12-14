"use server";

import { deskMutation } from "@/lib/deskActions";
import { SeatRepairService } from "@/services/seatRepair.service";

export async function changeSeatRepair(branchId: string, input: { seatId: string; revision: number; operation: "block" | "reopen"; reason?: string }) {
    return deskMutation(branchId, "seat-repairs", actor => SeatRepairService.change(actor, branchId, input));
}
