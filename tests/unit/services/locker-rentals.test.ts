import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { lockerCommand } from "@/lib/lockers";
import { receiptFeeLabel, studentFeeLabel } from "@/lib/studentFeeLabel";
import { BRANCH_CAPABILITIES } from "@/lib/branchCapabilities";
import { allocateCollection } from "@/lib/feeBalance";
import { followUpSchema } from "@/lib/renewals";

const issue = { action: "issue", key: "e88feb58-f63c-4377-a021-c4971c7452d9", studentId: "s", lockerId: "l" };
describe("locker rent contracts", () => {
    it("requires an explicit fee and charged-through date together, or a free issue", () => {
        for (const charge of [null, { amount: 200, through: "2028-02-29" }]) expect(lockerCommand.safeParse({ ...issue, charge }).success).toBe(true);
        for (const charge of [{ amount: 200 }, { amount: -1, through: "2028-01-31" }, { amount: 2.5, through: "2028-01-31" },
            { amount: 5, through: "2027-02-29" }]) expect(lockerCommand.safeParse({ ...issue, charge }).success).toBe(false);
    });
    it("requires the specific issued rental on return and distinct staff and finance gates", () => {
        expect(lockerCommand.safeParse({ action: "return", lockerId: "l" }).success).toBe(false);
        expect(BRANCH_CAPABILITIES.lockersIssue).toMatchObject({ permissions: ["seat_allocation", "students"], mutation: true });
        expect(BRANCH_CAPABILITIES.paymentsGenerate.permissions).toContain("generate_payments");
        expect(BRANCH_CAPABILITIES.paymentsRecord.permissions).toContain("mark_payment_paid");
    });
    it("itemizes locker and monthly dues on the canonical oldest-first allocation", () => {
        const fees = [{ id: "m", amount: 1000, dueDate: "2028-02-01" }, { id: "l", amount: 200, dueDate: "2028-02-02" }];
        expect(allocateCollection(fees, 1100).map(({ payment, amount }) => [payment.id, amount])).toEqual([["m", 1000], ["l", 100]]);
        expect(studentFeeLabel("LOCKER_RENT")).toBe("Locker rent");
        expect(receiptFeeLabel("LOCKER_RENT", "L-12", k => k)).toBe("Locker rent · L-12");
        expect(receiptFeeLabel("MONTHLY", undefined, k => k)).toBe("MONTHLY");
        expect(followUpSchema.safeParse({ studentId: "s", type: "LOCKER_RENT", periodStart: "2028-02-01T09:00:00.000Z",
            note: "", outcome: "NOT_CONTACTED", nextFollowUpAt: null }).success).toBe(true);
    });
    it("fences open rentals and financial relationships in the database", () => {
        const sql = readFileSync("prisma/migrations/20261201070000_locker_rentals/migration.sql", "utf8");
        expect(sql).toContain('UNIQUE INDEX "LockerRental_open_locker" ON "LockerRental" ("lockerId") WHERE "returnedAt" IS NULL');
        expect(sql).toContain('REFERENCES "Payment"("id", "studentId", "branchId")');
        expect(sql).toContain('UNIQUE ("branchId", "issuedById", "issueKey")');
    });
});
