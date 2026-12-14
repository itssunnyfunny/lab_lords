import { beforeEach, describe, expect, it, vi } from "vitest";
const mocks = vi.hoisted(() => ({ user: vi.fn(), report: vi.fn() }));
vi.mock("@/lib/auth", () => ({ getSessionUser: mocks.user }));
vi.mock("@/services/branchExpense.service", () => ({ BranchExpenseService: { report: mocks.report } }));
vi.mock("@/services/accessPolicy.service", () => ({ BranchAccessNotFoundError: class extends Error {} }));
import { GET } from "@/app/api/branches/[branchId]/expenses/export/route";
const request = () => GET(new Request("http://localhost/api/branches/north/expenses/export?month=2026-01"),
    { params: Promise.resolve({ branchId: "north" }) });
beforeEach(() => vi.resetAllMocks());
describe("expense register CSV", () => {
    it("requires sign-in and financial access", async () => {
        expect((await request()).status).toBe(401); expect(mocks.report).not.toHaveBeenCalled();
        mocks.user.mockResolvedValue({ id: "u" }); mocks.report.mockRejectedValue(new Error("Unauthorized: limited role"));
        expect((await request()).status).toBe(403);
    });
    it("uses document language and escapes user-entered cells while preserving numeric deficits", async () => {
        mocks.user.mockResolvedValue({ id: "u" }); mocks.report.mockResolvedValue({ documentLanguage: "hi", collected: 0,
            paid: 100, surplus: -100, rows: [{ paidOn: new Date("2026-01-05"), category: "Rent", amount: 100,
                actor: { name: "Desk" }, note: "=1+1", reason: null, reversedAt: null, reversal: null }] });
        const response = await request(); const csv = await response.text();
        expect(mocks.report).toHaveBeenCalledWith("u", "north", "2026-01", 1, true);
        expect(response.headers.get("cache-control")).toBe("private, no-store");
        expect(csv).toContain('"\'=1+1"'); expect(csv).toContain('"-100"'); expect(csv).toContain("किराया");
        expect(csv).toContain('"श्रेणी"'); expect(csv).toContain('"दर्ज करने वाला"');
    });
});
