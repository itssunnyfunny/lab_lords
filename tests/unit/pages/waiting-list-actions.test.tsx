import { renderToStaticMarkup } from "react-dom/server";
import { beforeEach, describe, expect, it, vi } from "vitest";
import WaitingList from "@/app/branch/[branchId]/desk/waiting-list/page";

const { viewer, list } = vi.hoisted(() => ({ viewer: vi.fn(), list: vi.fn() }));
vi.mock("@/lib/deskActions", () => ({ deskViewer: viewer, deskMutation: vi.fn() }));
vi.mock("@/services/shiftWaitlist.service", () => ({ ShiftWaitlistService: { list } }));
vi.mock("@/components/ui/Toast", () => ({ useToast: () => ({ show: vi.fn() }) }));
vi.mock("next/navigation", () => ({ useRouter: () => ({ replace: vi.fn(), refresh: vi.fn() }), notFound: () => { throw new Error("Missing"); } }));
vi.mock("@/components/settings/LocalizedText", () => ({
    OwnedLabel: ({ text }: { text: string }) => text,
    useTranslation: () => Object.assign((key: string) => key, { owned: (key: string) => key }),
}));

const row = (id: string, status: string, offerUntil: string | null = null) => ({
    id, status, offerUntil, version: 2, name: id, phone: "+91 98000 08001", shiftId: "morning", shift: { name: "Morning" },
    createdAt: new Date("2026-12-01T12:00:00Z"), outcome: "", alternatives: "",
});
function queue(rows: ReturnType<typeof row>[]) {
    list.mockResolvedValue({ today: "2026-12-12", timezone: "Asia/Kolkata", shifts: [{ id: "morning", name: "Morning" }], rows, more: false });
}
function access(canWrite: boolean, allocate: boolean) {
    viewer.mockResolvedValue({ user: { id: "owner" }, access: { canWrite, permissions: { students: true, seat_allocation: allocate } } });
}
const page = async (query = {}) => renderToStaticMarkup(await WaitingList({ params: Promise.resolve({ branchId: "branch" }), searchParams: Promise.resolve(query) }));
beforeEach(() => { vi.clearAllMocks(); access(true, true); });

describe("waiting-list seat actions", () => {
    it("retains a seat action on each waiting and expired row after the only current offer is seated", async () => {
        const waiting = row("Waiting applicant", "WAITING"), expired = row("Expired offer", "OFFERED", "2026-12-11");
        queue([row("Current offer", "OFFERED", "2026-12-15"), waiting, expired]);
        expect((await page()).match(/Confirm a seat/g)).toHaveLength(3);
        queue([waiting, expired]);
        const remaining = await page();
        expect(remaining.match(/Confirm a seat/g)).toHaveLength(2);
        expect(remaining).toContain("Record offer");
        expect(remaining).toContain("Renew offer");
    });
    it("retains standalone offer recording for students-only staff and exposes no write controls to read-only viewers", async () => {
        queue([row("Waiting applicant", "WAITING")]);
        access(true, false);
        const staff = await page();
        expect(staff).toContain("Record offer");
        expect(staff).not.toContain("Confirm a seat");
        access(false, true);
        const readOnly = await page();
        expect(readOnly).not.toContain("Record offer");
        expect(readOnly).not.toContain("Confirm a seat");
    });
    it("can return from an emptied filtered page to the first page of the complete current queue", async () => {
        queue([]);
        const filtered = await page({ shift: "morning", page: "2" });
        expect(filtered).toContain("Show all waiting applicants");
        expect(filtered).toContain("shift=&amp;history=0&amp;page=1");
    });
});
