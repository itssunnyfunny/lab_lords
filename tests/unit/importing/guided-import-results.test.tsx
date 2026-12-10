import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { GuidedImportResults } from "@/app/branch/[branchId]/onboarding/import/[sessionId]/_components/GuidedImportResults";
import { RetiredImportNotice } from "@/app/branch/[branchId]/onboarding/import/[sessionId]/_components/RetiredImportNotice";
import type { ImportDetail, Run } from "@/app/branch/[branchId]/onboarding/import/[sessionId]/_components/types";

const noAction = () => {};
const retiredSummary = { totalRows: 10, completedRows: 5, partiallySavedRows: 2, leftOutRows: 1 };

describe("read-only import history", () => {
    it("shows partially saved rows separately from the rows eligible for a new upload", () => {
        const html = renderToStaticMarkup(<RetiredImportNotice branchId="branch" canImport error={null} onRefresh={noAction}
            detail={{ status: "PARTIAL", retiredSummary }} />);
        expect(html).toMatch(/Rows fully imported<\/dt><dd[^>]*>5/);
        expect(html).toMatch(/Rows partly saved<\/dt><dd[^>]*>2/);
        expect(html).toMatch(/Rows left out<\/dt><dd[^>]*>1/);
        expect(html).toMatch(/Rows without saved work<\/dt><dd[^>]*>2/);
        expect(html).toContain("upload only the outstanding rows");
        expect(html).toContain("View saved students");
        expect(html).toContain("Start a new import");
    });

    it("offers a progress read while an admitted save is pending", () => {
        const html = renderToStaticMarkup(<RetiredImportNotice branchId="branch" canImport error={null} onRefresh={noAction}
            detail={{ status: "COMMITTING", retiredSummary, latestRun: { kind: "COMMIT", status: "QUEUED" } as Run }} />);
        expect(html).toContain("Wait for its result");
        expect(html).toContain("Refresh progress");
        expect(html).not.toContain("Start a new import");
    });
});

const detail = { summary: { readyRows: 0, warningRows: 0, skippedRows: 0 }, guidance: { needsHelp: 1, createdStudents: 1, imported: 0 } } as ImportDetail;
function render(status: string) {
    return renderToStaticMarkup(<GuidedImportResults branchId="branch" detail={detail} run={{ status, totalItems: 3, completedItems: 3, failedItems: 0 } as Run}
        busy={false} onRepair={noAction} onCancel={noAction} onRefresh={noAction} onExport={noAction} />);
}
describe("guided import remaining work", () => {
    it("explains deliberate exclusions without inventing unresolved work", () => {
        const html = renderToStaticMarkup(<GuidedImportResults branchId="branch"
            detail={{ ...detail, summary: { ...detail.summary, skippedRows: 2 }, guidance: { ...detail.guidance, needsHelp: 0, imported: 6, createdStudents: 6 } } as ImportDetail}
            run={{ status: "COMPLETED_WITH_ISSUES", totalItems: 12, completedItems: 12, failedItems: 0 } as Run}
            busy={false} onRepair={noAction} onCancel={noAction} onRefresh={noAction} onExport={noAction} />);
        expect(html).toContain("Your students are saved");
        expect(html).toContain("Source rows deliberately left out: 2");
        expect(html).not.toContain("Finish the remaining work");
    });
    it("offers remaining draft work even after the selected records completed successfully", () => {
        expect(render("COMPLETED")).toContain("Finish the remaining work");
        expect(render("COMPLETED")).toContain("Saved progress — a few things still need help");
    });
    it("respects terminal cancellation instead of offering an impossible edit", () => {
        const html = render("CANCELLED");
        expect(html).toContain("Import stopped; saved records are kept");
        expect(html).toContain("this stopped import cannot be edited");
        expect(html).toContain("Back to import history");
        expect(html).not.toContain("Finish the remaining work");
    });
});
