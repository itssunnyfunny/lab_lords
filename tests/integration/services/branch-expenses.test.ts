import { randomUUID } from "node:crypto";
import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { createStaff, createTestWorld, createUser } from "@/tests/factories";
import { disconnectDatabase, resetDatabase, testPrisma } from "@/tests/setup/db";
import { BranchExpenseService as Expenses } from "@/services/branchExpense.service";

describe("branch operating expenses", () => {
    beforeEach(resetDatabase); afterAll(disconnectDatabase);
    it("records parallel retries once, permits the same request in a different branch, and retains reversal history", async () => {
        const a = await createTestWorld(), b = await createTestWorld();
        const expense = { id: randomUUID(), paidOn: "2026-01-31", category: "Rent", amount: "12500", note: "January rent" };
        const create = () => Expenses.record(a.user.id, a.branch.id, expense);
        await Promise.all([create(), create()]);
        await Expenses.record(b.user.id, b.branch.id, expense);
        await expect(Expenses.record(a.user.id, a.branch.id, { ...expense, amount: "500" })).rejects.toThrow(/changed/);
        const before = await Expenses.report(a.user.id, a.branch.id, "2026-01", 1);
        expect(before.rows).toHaveLength(1); expect(before.surplus).toBe(-12500);
        const reversal = { id: before.rows[0].id, reason: "Entered twice in the source cashbook" };
        await expect(Expenses.reverse(b.user.id, b.branch.id, reversal)).rejects.toThrow(/unavailable/);
        await Promise.all([Expenses.reverse(a.user.id, a.branch.id, reversal), Expenses.reverse(a.user.id, a.branch.id, reversal)]);
        const after = await Expenses.report(a.user.id, a.branch.id, "2026-01", 1, true);
        expect(after.rows).toHaveLength(1); expect(after.paid).toBe(0);
        expect(after.rows[0]).toMatchObject({ paidOn: new Date("2026-01-31"), amount: 12500,
            reason: reversal.reason, reversedBy: a.user.id, actorId: a.user.id });
        expect((await Expenses.report(b.user.id, b.branch.id, "2026-01", 1)).paid).toBe(12500);
    });
    it("reuses a prior bill once across two managers and preserves the original and reversed totals", async () => {
        const { user, branch } = await createTestWorld({ trialPlan: "STANDARD" });
        const manager = await createUser();
        await createStaff({ userId: manager.id, branchId: branch.id, role: "MANAGER" });
        const report = (month: string) => Expenses.report(user.id, branch.id, month, 1);
        await Expenses.record(user.id, branch.id, { id: randomUUID(), paidOn: "2024-01-31", category: "Electricity",
            amount: "1500", note: "Floor 1" });
        const february = await report("2024-02");
        expect(february.paid).toBe(0);
        expect(february.rows).toHaveLength(0);
        expect(february.bills).toHaveLength(1);
        const bill = { sourceId: february.bills[0].id, paidOn: "2024-02-29", amount: "2100", note: "Floor 1" };
        const other = await createTestWorld();
        await expect(Expenses.record(other.user.id, other.branch.id, bill)).rejects.toThrow("Expense unavailable.");
        await expect(Expenses.record(user.id, branch.id, { ...bill, paidOn: "2024-03-01" })).rejects.toThrow("Expense unavailable.");
        const attempts = await Promise.allSettled([user.id, manager.id].map(actor => Expenses.record(actor, branch.id, bill)));
        expect(attempts.filter(a => a.status === "fulfilled")).toHaveLength(1);
        expect(attempts.find(a => a.status === "rejected")?.reason.message).toMatch(/already recorded/);
        const paid = await report("2024-02");
        expect(paid.paid).toBe(2100);
        expect(paid.rows).toHaveLength(1);
        expect(paid.bills[0].recorded?.amount).toBe(2100);
        expect((await report("2024-01")).paid).toBe(1500);
        await Expenses.record(paid.rows[0].actorId, branch.id, bill);
        const march = (await report("2024-03")).bills[0];
        expect(march.amount).toBe(2100);
        await Expenses.reverse(user.id, branch.id, { id: march.id, reason: "Wrong invoice" });
        expect((await report("2024-02")).paid).toBe(0);
        expect((await report("2024-03")).bills).toHaveLength(0);
        await expect(Expenses.record(user.id, branch.id, { ...bill, sourceId: march.id, paidOn: "2024-03-01" }))
            .rejects.toThrow("Expense unavailable.");
        await expect(Expenses.record(user.id, branch.id, bill)).rejects.toThrow(/already recorded/);
    });
    it("blocks a financial read and all writes when their respective branch checks fail", async () => {
        const a = await createTestWorld({ trialPlan: "STANDARD" });
        const cashier = await createUser();
        const staff = await createStaff({ userId: cashier.id, branchId: a.branch.id, role: "MANAGER" });
        await testPrisma.staffPermissionOverride.create({ data: { staffId: staff.id, action: "VIEW_PAYMENTS", allowed: false } });
        await expect(Expenses.report(cashier.id, a.branch.id, "2026-01", 1, true)).rejects.toThrow(/disabled/);
        await testPrisma.branch.update({ where: { id: a.branch.id }, data: { billingStatus: "ARCHIVED" } });
        await expect(Expenses.record(a.user.id, a.branch.id, { id: randomUUID(), category: "Rent", paidOn: "2026-01-01",
            amount: "100", note: "" })).rejects.toThrow();
        expect(await testPrisma.branchExpense.count()).toBe(0);
    });
});
