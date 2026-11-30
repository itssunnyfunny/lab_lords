import { beforeEach, describe, expect, it, vi } from "vitest";
import { ImportSessionService } from "@/importing/services/import-session.service";
import { toImportApiError } from "@/importing/http/import-api-error";

const mocks = vi.hoisted(() => ({
    authorize: vi.fn(), session: vi.fn(), sessions: vi.fn(), latestRun: vi.fn(), rows: vi.fn(), savedCounts: vi.fn(),
}));
vi.mock("@/services/accessPolicy.service", () => ({ AccessPolicy: { authorizeCapability: mocks.authorize } }));
vi.mock("@/lib/prisma", () => ({ prisma: {
    importSession: { findFirst: mocks.session, findMany: mocks.sessions },
    importRun: { findFirst: mocks.latestRun },
    importRow: { findMany: mocks.rows, groupBy: mocks.savedCounts },
} }));

const base = {
    id: "retired", branchId: "branch", engineVersion: 2, sourceConfiguration: {}, status: "PARTIAL", fileName: "test.csv",
    createdAt: new Date(2026, 0, 1), updatedAt: new Date(2026, 0, 2),
};

describe("retired import history", () => {
    beforeEach(() => {
        vi.resetAllMocks();
        mocks.session.mockResolvedValue(base);
        mocks.latestRun.mockResolvedValue(null);
    });

    it("counts each row once using retained IDs and successful operations and returns only history", async () => {
        mocks.rows.mockResolvedValue([
            { status: "IMPORTED", _count: { runItems: 2 } },
            { status: "FAILED", skipped: true, createdEntityIds: { paymentIds: ["payment"] }, _count: { runItems: 0 } },
            { status: "FAILED", _count: { runItems: 1 } },
            { status: "SKIPPED", _count: { runItems: 0 } },
            { status: "READY", _count: { runItems: 0 } },
        ]);
        await expect(ImportSessionService.getSessionReview("user", "branch", base.id, { limit: 1 })).resolves.toEqual({
            id: "retired", status: "PARTIAL", fileName: "test.csv", sourceConfiguration: null, latestRun: null,
            retiredSummary: { totalRows: 5, completedRows: 1, partiallySavedRows: 2, leftOutRows: 1 },
        });
        const { where, select } = mocks.rows.mock.calls[0][0];
        expect(where).toEqual({ branchId: "branch", importSessionId: base.id });
        expect(Object.keys(select).sort()).toEqual(["_count", "createdEntityIds", "skipped", "status"]);
        expect(select._count.select.runItems.where).toMatchObject({
            status: "SUCCEEDED", run: { branchId: "branch", importSessionId: base.id, kind: "COMMIT" },
        });
    });

    it("rejects a retired editor request and conceals a foreign session before reading any row", async () => {
        const error = await ImportSessionService.getSessionDetail("user", "branch", base.id).catch(error => error);
        expect(toImportApiError(error)).toMatchObject({ status: 409, body: { code: "IMPORT_EXPERIENCE_RETIRED" } });
        mocks.session.mockResolvedValue(null);
        await expect(ImportSessionService.getSessionReview("user", "other", base.id)).rejects.toThrow("not found");
        expect(mocks.session).toHaveBeenLastCalledWith(expect.objectContaining({ where: { id: base.id, branchId: "other" } }));
        expect(mocks.rows).not.toHaveBeenCalled();
    });

    it("indicates which imports can open in the editor without returning source configuration", async () => {
        const current = { ...base, id: "current", sourceConfiguration: { experience: "GUIDED_SETUP_V2" } };
        const summary = { totalRows: 4, skippedRows: 1, readinessScore: 50, sourceProfile: { columns: ["Private header"] } };
        mocks.sessions.mockResolvedValue([{ ...base, summary }, current, { ...current, id: "inconsistent", engineVersion: 1 }]);
        mocks.savedCounts.mockResolvedValue([]);
        const list = await ImportSessionService.listSessions("user", "branch");
        expect(list.map(item => item.isCurrentExperience)).toEqual([false, true, false]);
        expect(list[0]).not.toHaveProperty("sourceConfiguration");
        expect(list[0].summary).toEqual({ totalRows: 4, skippedRows: 1, readinessScore: 50, importedRows: 0 });
    });
});
