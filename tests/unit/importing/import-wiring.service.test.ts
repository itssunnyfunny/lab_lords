import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
    authorize: vi.fn(),
    branchFindUnique: vi.fn(),
    seatAllocationFindMany: vi.fn(),
    importSessionFindFirst: vi.fn(),
}));

vi.mock("@/services/staff.service", () => ({
    StaffService: {
        authorize: mocks.authorize,
    },
}));

vi.mock("@/lib/prisma", () => ({
    prisma: {
        branch: { findUnique: mocks.branchFindUnique },
        seatAllocation: { findMany: mocks.seatAllocationFindMany },
        importSession: { findFirst: mocks.importSessionFindFirst },
    },
}));

const branchContext = {
    defaultFee: 900,
    defaultAdmissionFee: 0,
    seats: [
        { id: "seat_1", label: "A1" },
        { id: "seat_2", label: "A2" },
    ],
    shifts: [
        { id: "shift_morning", name: "Morning", startTime: "09:00", endTime: "12:00", price: 1200 },
        { id: "shift_late", name: "Late Morning", startTime: "11:00", endTime: "14:00", price: 1300 },
    ],
    multiShifts: [],
    students: [],
};

const session = {
    id: "session_1",
    sourceConfiguration: { experience: "GUIDED_SETUP_V2" },
    fileMeta: { columns: ["Name", "Seat", "Shift"] },
    mapping: {
        entityTypesDetected: ["STUDENT", "ALLOCATION"],
        columnMappings: [],
        importOptions: {
            paymentCycle: "USE_JOINED_AT_ANNIVERSARY",
            paymentAction: "GENERATE_DUE",
        },
    },
    rows: [
        {
            id: "row_1",
            rowNumber: 2,
            status: "NEEDS_REVIEW",
            skipped: false,
            rawData: {},
            normalizedData: {
                student: { name: "Asha", monthlyFee: 1200, joinedAt: "2026-01-01T00:00:00.000Z", joinedAtSource: "UPLOADED" },
                allocation: { seatLabel: "A1", shiftName: "Morning" },
            },
        },
        {
            id: "row_2",
            rowNumber: 3,
            status: "READY",
            skipped: false,
            rawData: {},
            normalizedData: {
                student: { name: "Ravi", monthlyFee: 1200, joinedAt: "2026-01-01T00:00:00.000Z", joinedAtSource: "UPLOADED" },
                allocation: { seatLabel: "A1", shiftName: "Morning" },
            },
        },
    ],
};

describe("ImportWiringService", () => {
    beforeEach(() => {
        vi.clearAllMocks();
        mocks.authorize.mockResolvedValue(true);
        mocks.branchFindUnique.mockResolvedValue(branchContext);
        mocks.seatAllocationFindMany.mockResolvedValue([]);
        mocks.importSessionFindFirst.mockResolvedValue(session);
    });

    it("previews selected-row conflicts against staged import rows", async () => {
        const { ImportWiringService } = await import("@/importing/services/import-wiring.service");

        const preview = await ImportWiringService.previewRowDraft("user_1", "branch_1", "session_1", {
            rowId: "row_1",
            normalizedData: {
                student: { name: "Asha", monthlyFee: 1200, joinedAt: "2026-01-01T00:00:00.000Z", joinedAtSource: "UPLOADED" },
                allocation: { seatLabel: "A1", shiftName: "Morning" },
            },
        });

        expect(preview.status).toBe("CONFLICT");
        expect(preview.issues.some(issue => issue.code === "STAGED_ALLOCATION_CONFLICT")).toBe(true);
        expect(preview.paymentPreview).toMatchObject({
            enabled: true,
            amount: 1200,
            amountSource: "MONTHLY_FEE",
        });
    });

    it.each([{}, { experience: "GUIDED_CURRENT_MONTH_V1" }])("rejects retired drafts before looking up seat availability", async sourceConfiguration => {
        mocks.importSessionFindFirst.mockResolvedValue({ ...session, sourceConfiguration });
        const { ImportWiringService } = await import("@/importing/services/import-wiring.service");
        await expect(ImportWiringService.getAvailability("user_1", "branch_1", "session_1", { rowId: "row_1" }))
            .rejects.toMatchObject({ code: "IMPORT_EXPERIENCE_RETIRED" });
        expect(mocks.branchFindUnique).not.toHaveBeenCalled();
    });

    it("overlays staged import rows on seat availability", async () => {
        const { ImportWiringService } = await import("@/importing/services/import-wiring.service");

        const availability = await ImportWiringService.getAvailability("user_1", "branch_1", "session_1", {
            rowId: "row_1",
            shiftIds: ["shift_morning"],
        });

        expect(availability.shifts[0]).toMatchObject({ stagedUsed: 1, available: 1 });
        expect(availability.seatMap?.seats.find(seat => seat.label === "A1")).toMatchObject({
            occupied: true,
            source: "staged",
            stagedRowNumber: 3,
        });
    });
});

vi.mock("@/services/accessPolicy.service", async importOriginal => {
    const actual = await importOriginal<typeof import("@/services/accessPolicy.service")>();
    const { callerPolicyMock } = await import("@/tests/helpers/accessPolicyCallerMock");
    const { StaffService } = await import("@/services/staff.service");
    const { EntitlementService } = await import("@/services/entitlement.service");
    return { ...actual, AccessPolicy: callerPolicyMock(actual.AccessPolicy, StaffService, EntitlementService) };
});
