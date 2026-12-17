import { beforeEach, describe, expect, it, vi } from "vitest";
import { randomUUID } from "node:crypto";

const db = vi.hoisted(() => ({
    transaction: vi.fn(), authorize: vi.fn(), upsert: vi.fn(), find: vi.fn(), update: vi.fn(), list: vi.fn(), expenseTotal: vi.fn(),
    fees: vi.fn(), legacy: vi.fn(), user: vi.fn(),
}));
const tx = vi.hoisted(() => ({
    branchExpense: { upsert: db.upsert, findFirst: db.find, update: db.update, findMany: db.list, aggregate: db.expenseTotal },
    feeCollection: { aggregate: db.fees }, payment: { aggregate: db.legacy }, user: { findUniqueOrThrow: db.user },
}));
vi.mock("@/lib/prisma", () => ({ prisma: { $transaction: db.transaction } }));
vi.mock("@/services/accessPolicy.service", () => ({ AccessPolicy: { authorizeAction: db.authorize } }));
import { BranchExpenseService } from "@/services/branchExpense.service";

const input = { id: randomUUID(), category: "Electricity", amount: "500", paidOn: "2025-01-31", note: "January bill" };
beforeEach(() => {
    vi.resetAllMocks();
    db.transaction.mockImplementation(callback => callback(tx));
    db.authorize.mockResolvedValue({ timezone: "Asia/Kolkata", isOwner: true, permissions: { manage_branch: true } });
    db.user.mockResolvedValue({ interfaceLanguage: "hi", documentLanguage: "en" });
});
describe("paid expense register", () => {
    it("requires payment visibility and writable branch management before an idempotent record", async () => {
        db.upsert.mockImplementation(async ({ create }) => ({ fingerprint: create.fingerprint }));
        await BranchExpenseService.record("owner", "north", input);
        expect(db.authorize.mock.calls.map(call => [call[2], call[4]])).toEqual([["view_payments", undefined], ["manage_branch", true]]);
        expect(db.upsert.mock.calls[0][0]).toMatchObject({ where: { branchId_actorId_requestId: {
            branchId: "north", actorId: "owner", requestId: input.id } }, create: { amount: 500, paidOn: new Date("2025-01-31T00:00:00Z") } });
        db.upsert.mockResolvedValue({ fingerprint: "different" });
        await expect(BranchExpenseService.record("owner", "north", input)).rejects.toThrow(/entry changed/i);
    });
    it.each(["0", "-1", "1.5"])("rejects invalid amounts %s", async amount => {
        await expect(BranchExpenseService.record("owner", "north", { ...input, amount })).rejects.toThrow();
        expect(db.upsert).not.toHaveBeenCalled();
    });
    it("takes the bill category only from a paid, unreversed branch expense in the immediately preceding month", async () => {
        const sourceId = randomUUID();
        const payment = { sourceId, amount: "800", category: "Other", note: "new meter reading", paidOn: "2025-01-01" };
        db.find.mockResolvedValueOnce(null);
        await expect(BranchExpenseService.record("owner", "north", payment)).rejects.toThrow("Expense unavailable.");
        expect(db.find).toHaveBeenCalledWith({
            where: { branchId: "north", id: sourceId, reversedAt: null,
                paidOn: { gte: new Date("2024-12-01"), lt: new Date("2025-01-01") } },
            select: { category: true },
        });
        expect(db.upsert).not.toHaveBeenCalled();
        db.find.mockResolvedValueOnce({ category: "Electricity" }).mockResolvedValueOnce(null);
        db.upsert.mockImplementation(async ({ create }) => ({ fingerprint: create.fingerprint }));
        await BranchExpenseService.record("owner", "north", payment);
        const { create } = db.upsert.mock.calls[0][0];
        expect(create).toMatchObject({ category: "Electricity", amount: 800, paidOn: new Date("2025-01-01"), note: payment.note });
        db.find.mockResolvedValueOnce({ category: "Electricity" }).mockResolvedValueOnce(create);
        await BranchExpenseService.record("owner", "north", payment);
        db.find.mockResolvedValueOnce({ category: "Electricity" }).mockResolvedValueOnce(create);
        await expect(BranchExpenseService.record("owner", "north", { ...payment, note: "different" })).rejects.toThrow(/already recorded/);
        expect(db.upsert).toHaveBeenCalledTimes(1);
    });
    it("rechecks permissions and reports the winning manager's bill after a commit conflict", async () => {
        const bill = { sourceId: randomUUID(), paidOn: "2025-02-01", amount: "800", note: "February bill" };
        db.find.mockResolvedValueOnce({ category: "Electricity" }).mockResolvedValueOnce(null)
            .mockResolvedValueOnce({ category: "Electricity" }).mockResolvedValueOnce({ actorId: "other" });
        db.upsert.mockImplementation(async ({ create }) => ({ fingerprint: create.fingerprint }));
        db.transaction.mockImplementationOnce(async callback => {
            await callback(tx);
            throw Object.assign(new Error("TransactionWriteConflict"), {
                name: "DriverAdapterError", cause: { kind: "TransactionWriteConflict", originalCode: "40001" },
            });
        });

        await expect(BranchExpenseService.record("manager", "north", bill)).rejects.toThrow(/already recorded/);
        expect(db.transaction).toHaveBeenCalledTimes(2);
        expect(db.authorize.mock.calls.map(call => call[2])).toEqual([
            "view_payments", "manage_branch", "view_payments", "manage_branch",
        ]);
        expect(db.upsert).toHaveBeenCalledTimes(1);
    });
    it("limits adapter deadlock retries to three full transactions", async () => {
        const deadlock = { name: "DriverAdapterError", cause: { kind: "postgres", originalCode: "40P01" } };
        db.transaction.mockRejectedValue(deadlock);
        await expect(BranchExpenseService.record("manager", "north", input)).rejects.toBe(deadlock);
        expect(db.transaction).toHaveBeenCalledTimes(3);
    });
    it.each([
        new Error("TransactionWriteConflict"),
        { name: "DriverAdapterError", cause: { originalCode: "23505" } },
        { name: "OtherError", cause: { originalCode: "40001" } },
    ])("does not retry unrelated errors or messages", async error => {
        db.transaction.mockRejectedValue(error);
        await expect(BranchExpenseService.record("manager", "north", input)).rejects.toBe(error);
        expect(db.transaction).toHaveBeenCalledTimes(1);
    });
    it("rejects a future paid date and failed branch-writability check", async () => {
        await expect(BranchExpenseService.record("owner", "north", { ...input, paidOn: "2099-12-31" })).rejects.toThrow(/today or earlier/);
        db.authorize.mockResolvedValueOnce({ timezone: "Asia/Kolkata" }).mockRejectedValueOnce(new Error("read only"));
        await expect(BranchExpenseService.record("owner", "north", input)).rejects.toThrow("read only");
        expect(db.upsert).not.toHaveBeenCalled();
    });
    it("permits owner-only reversal with same-branch identity and immutable replay evidence", async () => {
        const correction = { id: randomUUID(), reason: "Duplicate electricity entry" };
        db.authorize.mockResolvedValueOnce({ isOwner: false });
        await expect(BranchExpenseService.reverse("staff", "north", correction)).rejects.toThrow(/Only the owner/);
        expect(db.find).not.toHaveBeenCalled();
        db.find.mockResolvedValueOnce(null);
        await expect(BranchExpenseService.reverse("owner", "north", correction)).rejects.toThrow(/unavailable/);
        expect(db.find).toHaveBeenCalledWith({ where: { id: correction.id, branchId: "north" } });
        db.find.mockResolvedValue({ id: correction.id, reversedAt: new Date(), reversedBy: "owner", reason: correction.reason });
        await BranchExpenseService.reverse("owner", "north", correction);
        await expect(BranchExpenseService.reverse("owner", "north", { ...correction, reason: "different" })).rejects.toThrow(/already reversed/);
        expect(db.update).not.toHaveBeenCalled();
    });
    it("uses local calendar cash receipts plus dated legacy payments, and excludes reversed costs", async () => {
        db.fees.mockResolvedValue({ _sum: { amount: 3000 } }); db.legacy.mockResolvedValue({ _sum: { amount: 400 } });
        db.expenseTotal.mockResolvedValue({ _sum: { amount: 1200 } }); db.list.mockResolvedValue([]);
        const result = await BranchExpenseService.report("cashier", "north", "2025-01", 1);
        expect(result).toMatchObject({ collected: 3400, paid: 1200, surplus: 2200 });
        expect(result).toMatchObject({ previousMonth: "2024-12", nextMonth: "2025-02", bills: [], moreBills: false });
        expect(db.list.mock.calls[1][0].where).toMatchObject({ branchId: "north", reversedAt: null,
            paidOn: { gte: new Date("2024-12-01"), lt: new Date("2025-01-01") } });
        const range = { gte: new Date("2024-12-31T18:30:00Z"), lt: new Date("2025-01-31T18:30:00Z") };
        expect(db.fees.mock.calls[0][0].where).toEqual({ branchId: "north", voidedAt: null, collectedAt: range });
        expect(db.legacy.mock.calls[0][0].where).toMatchObject({ branchId: "north", ledgerBacked: false, status: "PAID",
            paidAt: range, resolutionEvents: { none: { source: "IMPORT_EXECUTION" } } });
        expect(db.expenseTotal.mock.calls[0][0].where).toMatchObject({ branchId: "north", reversedAt: null,
            paidOn: { gte: new Date("2025-01-01"), lt: new Date("2025-02-01") } });
    });
    it("excludes monthly suggestions from exports and read-only payment roles", async () => {
        db.fees.mockResolvedValue({ _sum: { amount: 0 } }); db.legacy.mockResolvedValue({ _sum: { amount: 0 } });
        db.expenseTotal.mockResolvedValue({ _sum: { amount: 0 } }); db.list.mockResolvedValue([]);
        await BranchExpenseService.report("owner", "north", "2025-01", 1, true);
        db.authorize.mockResolvedValue({ timezone: "Asia/Kolkata", permissions: { manage_branch: false } });
        await BranchExpenseService.report("staff", "north", "2025-01", 1);
        expect(db.list).toHaveBeenCalledTimes(2);
    });
});
