import { renderToStaticMarkup } from "react-dom/server";
import { beforeEach, describe, expect, it, vi } from "vitest";
import ExpenseRegister from "@/app/branch/[branchId]/desk/expenses/page";

const { viewer, report } = vi.hoisted(() => ({ viewer: vi.fn(), report: vi.fn() }));
vi.mock("@/lib/deskActions", () => ({ deskViewer: viewer, deskMutation: vi.fn() }));
vi.mock("@/services/branchExpense.service", () => ({ BranchExpenseService: { report }, expenseCategories: ["Rent"] }));
vi.mock("@/components/ui/Toast", () => ({ useToast: () => ({ show: vi.fn() }) }));
vi.mock("next/navigation", () => ({ useRouter: () => ({ replace: vi.fn() }), notFound: () => { throw new Error("Not found"); } }));
vi.mock("@/components/settings/LocalizedText", () => ({
    OwnedLabel: ({ text }: { text: string }) => text,
    useTranslation: () => Object.assign((s: string) => s, { owned: (s: string) => s }),
}));

const read = () => ExpenseRegister({ params: Promise.resolve({ branchId: "branch" }),
    searchParams: Promise.resolve({ month: "2026-12", source: "receipts" }) });

beforeEach(() => {
    vi.clearAllMocks();
    viewer.mockResolvedValue({ user: { id: "operator" }, access: {
        isOwner: true, canWrite: true, permissions: { view_payments: true, manage_branch: true },
    } });
    report.mockResolvedValue({
        month: "2026-12", today: "2026-12-12", timezone: "Asia/Kolkata", interfaceLanguage: "en",
        previousMonth: "2026-11", nextMonth: "2027-01", moreBills: false,
        bills: [{ id: "last", category: "Rent", amount: 200, paidOn: new Date("2026-11-01"), note: "Top floor" }],
        collected: 1500, paid: 300, surplus: 1200, more: false, moreCash: false,
        cashRows: [{ reference: "TEST-RECEIPT", amount: 1500, at: new Date("2026-12-02T11:00:00Z") }],
        rows: [{ id: "bill", paidOn: new Date("2026-12-02"), category: "Rent", amount: 300, actor: { name: "Desk staff" } }],
    });
});

describe("expense register entry points", () => {
    it("returns to Payments, shows the requested collection detail and exposes the owner's actions", async () => {
        const html = renderToStaticMarkup(await read());
        expect(report).toHaveBeenCalledWith("operator", "branch", "2026-12", 1, false, "receipts", 1, 1);
        for (const text of ['href="/branch/branch/payments"', "TEST-RECEIPT", "Add expense", "Reverse entry", "Download expense CSV"]) {
            expect(html).toContain(text);
        }
    });
    it("shows last month's bill separately and keeps the next month out of the future", async () => {
        const html = renderToStaticMarkup(await read());
        for (const text of ["Monthly bills", "November 2026", "Top floor", "Review bill", 'href="?month=2026-11"']) {
            expect(html).toContain(text);
        }
        expect(html).not.toContain('href="?month=2027-01"');
    });
    it("shows recorded status and allows navigation from an earlier register without repeating the same bill", async () => {
        const snapshot = await report();
        report.mockResolvedValueOnce({ ...snapshot, today: "2027-02-02",
            bills: [{ ...snapshot.bills[0], recorded: { paidOn: new Date("2026-12-05"), amount: 250 } }] });
        const html = renderToStaticMarkup(await read());
        expect(html).toContain("Recorded");
        expect(html).not.toContain("Review bill");
        expect(html).toContain('href="?month=2027-01"');
        expect(html).toContain('href="?month=2027-02"');
    });
    it("allows a payments reader to review the register without recording or reversing bills", async () => {
        viewer.mockResolvedValue({ user: { id: "reader" }, access: {
            canWrite: true, isOwner: false, permissions: { view_payments: true, manage_branch: false },
        } });
        const html = renderToStaticMarkup(await read());
        expect(html).toContain("TEST-RECEIPT");
        expect(html).not.toContain("Add expense");
        expect(html).not.toContain("Review bill");
        expect(html).not.toContain("Monthly bills");
        expect(html).not.toContain("Reverse entry");
    });
    it("checks viewing permission before loading any financial detail", async () => {
        viewer.mockResolvedValue({ user: { id: "other" }, access: { permissions: { view_payments: false } } });
        await expect(read()).rejects.toThrow("Not found");
        expect(report).not.toHaveBeenCalled();
    });
});
