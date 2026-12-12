import { beforeEach, describe, expect, it, vi } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";
import Enquiries from "@/app/branch/[branchId]/desk/enquiries/page";

const { viewer, list, matchingStudents } = vi.hoisted(() => ({ viewer: vi.fn(), list: vi.fn(), matchingStudents: vi.fn() }));
vi.mock("@/lib/deskActions", () => ({ deskViewer: viewer, deskMutation: vi.fn() }));
vi.mock("@/services/enquiry.service", () => ({ ENQUIRY_SOURCES: ["Walk-in", "Phone", "Referral", "Other"], EnquiryService: { list, matchingStudents } }));
vi.mock("@/components/ui/Toast", () => ({ useToast: () => ({ show: vi.fn() }) }));
vi.mock("next/navigation", () => ({ useRouter: () => ({ replace: vi.fn() }), notFound: () => { throw new Error("Not found"); } }));
vi.mock("@/components/settings/LocalizedText", () => ({
    OwnedLabel: ({ text }: { text: string }) => text,
    useTranslation: () => Object.assign((s: string) => s, { owned: (s: string) => s }),
}));

const readPage = () => Enquiries({ params: Promise.resolve({ branchId: "branch" }), searchParams: Promise.resolve({ view: "mine" }) });
beforeEach(() => {
    vi.clearAllMocks();
    viewer.mockResolvedValue({ user: { id: "operator" }, access: { permissions: { students: true }, canWrite: true } });
    list.mockResolvedValue({ today: "2026-12-01", timezone: "Asia/Kolkata", rows: [{
        id: "enquiry", name: "Synthetic applicant", phone: "+91 98765 43210", source: "Walk-in", preference: "Evening",
        status: "OPEN", version: 2, nextContact: "2026-11-29", assigneeId: "operator", assignee: { name: "Desk owner" },
        callbacks: [{ version: 1, outcome: "Asked about evenings", createdAt: new Date("2026-11-28T14:00:00Z"), actor: { name: "Desk owner" } }],
    }], staff: [{ id: "operator", name: "Desk owner" }], monthlyFee: 300, admissionFee: 0 });
});
describe("Enquiry desk entry point", () => {
    it("shows an explicit matching-student confirmation only after a staff member requests the comparison", async () => {
        const initial = renderToStaticMarkup(await readPage());
        expect(initial).toContain("Already admitted? Find a matching student");
        expect(matchingStudents).not.toHaveBeenCalled();
        matchingStudents.mockResolvedValue([{ id: "previously-admitted", name: "Synthetic applicant", joinedAt: new Date("2026-11-30T01:00:00Z") }]);
        const selected = await Enquiries({ params: Promise.resolve({ branchId: "branch" }), searchParams: Promise.resolve({ view: "mine", match: "enquiry" }) });
        const html = renderToStaticMarkup(selected);
        expect(html).toContain("30 Nov 2026");
        expect(html).toContain("Confirm student link");
        expect(html).toContain('href="/branch/branch/students/previously-admitted"');
    });
    it("renders the private contact, overdue callback, admission review and callback action", async () => {
        const page = renderToStaticMarkup(await readPage());
        expect(list).toHaveBeenCalledWith("operator", "branch", "mine", 1);
        for (const text of ["Callback overdue", "29 Nov 2026", "Asked about evenings", "Review admission", "Record callback", "Desk owner"]) {
            expect(page).toContain(text);
        }
        expect(page).toContain('href="tel:+919876543210"');
    });
    it("preserves the read view while withholding new enquiry, callback and admission controls for a read-only branch", async () => {
        viewer.mockResolvedValue({ user: { id: "operator" }, access: { permissions: { students: true }, canWrite: false } });
        const page = renderToStaticMarkup(await readPage());
        expect(page).toContain("Synthetic applicant");
        for (const text of ["Add enquiry", "Record callback", "Review admission"]) expect(page).not.toContain(text);
    });
    it("blocks an actor without student access before fetching the queue", async () => {
        viewer.mockResolvedValue({ user: { id: "operator" }, access: { permissions: { students: false }, canWrite: true } });
        await expect(readPage()).rejects.toThrow("Not found");
        expect(list).not.toHaveBeenCalled();
    });
});
