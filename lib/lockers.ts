import { z } from "zod";

const id = z.string().min(1).max(128);
export const lockerCommand = z.discriminatedUnion("action", [
    z.object({ action: z.literal("create"), label: z.string().trim().min(1).max(40) }).strict(),
    z.object({
        action: z.literal("issue"), key: z.uuid(), lockerId: id, studentId: id,
        charge: z.object({ amount: z.number().int().positive().max(2147483647), through: z.iso.date() }).strict().nullable(),
    }).strict(),
    z.object({ action: z.literal("return"), lockerId: id, rentalId: id }).strict(),
]);
export const lockerQuery = z.object({
    view: z.enum(["inventory", "history", "students"]).default("inventory"),
    search: z.string().trim().max(100).default(""), after: id.optional(), lockerId: id.optional(),
    studentId: id.optional(), status: z.enum(["available", "issued"]).optional(),
}).strict();
export type LockerCommand = z.infer<typeof lockerCommand>;
export type LockerQuery = z.infer<typeof lockerQuery>;

export type LockerHistoryRow = {
    id: string; issuedAt: string; returnedAt: string | null;
    issuedBy: { name: string | null }; returnedBy: { name: string | null } | null;
    student: { id: string; name: string };
    payment?: { id: string; amount: number; status: string; periodEnd: string; remaining: number } | null;
};
export type LockerStudent = {
    id: string; name: string; status: string;
    seatAllocations: { seat: { label: string }; shift: { name: string } }[];
};
export type LockerRow = { id: string; label: string; rentals: { id: string; student: LockerStudent }[] };
export type LockerInventory = LockerPage<LockerRow> & {
    student: LockerStudent | null; total: number; available: number;
};
export type LockerPage<T> = { items: T[]; next: string | null };
