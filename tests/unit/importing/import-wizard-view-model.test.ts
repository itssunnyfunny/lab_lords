import { describe, expect, it } from "vitest";
import { classifyPaymentStatus } from "@/importing/utils/row-normalizer";
import {
    aiAssistanceState,
    isImportPlanFresh,
    paymentLegendForRowReview,
} from "@/importing/utils/import-wizard-view-model";
import {
    allocationSelectionFromDraft,
    draftFromImportRowWithFallback,
} from "@/importing/utils/manual-row-draft";

describe("import review view model", () => {
    it("moves conflicting words to row review while keeping all other confirmed meanings", () => {
        const mapping = { confirmed: true, paidValues: ["Paid", "X"], unpaidValues: ["Due", " x "],
            waivedValues: ["Waived", "y"], unclearValues: ["Unknown", "Y"] };
        const corrected = paymentLegendForRowReview(mapping);
        expect(corrected).toEqual({ confirmed: true, paidValues: ["Paid"], unpaidValues: ["Due"],
            waivedValues: ["Waived"], unclearValues: ["Unknown", "Y"] });
        expect(classifyPaymentStatus("X", corrected!)).toBe("UNCLEAR");
        expect(classifyPaymentStatus("y", corrected!)).toBe("UNCLEAR");
        expect(paymentLegendForRowReview(corrected!)).toBeNull();
        expect(paymentLegendForRowReview({ ...mapping, confirmed: false })).toBeNull();
    });
    it("keeps import usable when AI falls back", () => {
        const state = aiAssistanceState({
            usedFallback: true,
            ai: {
                status: "unavailable",
                attemptedAt: "2026-06-30T00:00:00.000Z",
                durationMs: 12,
                fallbackReason: "Missing API key.",
            },
        });

        expect(state.tone).toBe("warning");
        expect(state.title).toContain("import can continue");
        expect(state.message).toContain("Deterministic matching");
        expect(state.needsMappingReview).toBe(true);
    });

    it("marks a reviewed plan stale when policy or revision changes", () => {
        expect(isImportPlanFresh({ readinessPolicy: "READY_ROWS_ONLY", planVersion: "abc123", revision: 3 }, "READY_ROWS_ONLY", 3)).toBe(true);
        expect(isImportPlanFresh({ readinessPolicy: "READY_ROWS_ONLY", planVersion: "abc123", revision: 3 }, "REQUIRE_ALL_ROWS_READY", 3)).toBe(false);
        expect(isImportPlanFresh({ readinessPolicy: "READY_ROWS_ONLY", planVersion: "abc123", revision: 3 }, "READY_ROWS_ONLY", 4)).toBe(false);
        expect(isImportPlanFresh(null, "READY_ROWS_ONLY", 3)).toBe(false);
    });

    it("hydrates row drafts from raw mapped data when normalized data is not ready", () => {
        const draft = draftFromImportRowWithFallback({
            rawData: {
                Name: "Asha",
                Mobile: "9876543210",
                Fee: "1200",
                Paid: "yes",
            },
            normalizedData: null,
        }, [
            { sourceColumn: "Name", targetField: "student.name", confidence: 90 },
            { sourceColumn: "Mobile", targetField: "student.phone", confidence: 90 },
            { sourceColumn: "Fee", targetField: "student.monthlyFee", confidence: 90 },
            { sourceColumn: "Paid", targetField: "payment.status", confidence: 90 },
        ]);

        expect(draft).toMatchObject({
            studentName: "Asha",
            phone: "9876543210",
            fee: "1200",
            paymentAmount: "",
            paymentStatus: "yes",
        });
    });

    it("maps compact allocation picker draft selections to shift and bundle ids", () => {
        const context = {
            defaultFee: 900,
            defaultAdmissionFee: 0,
            seats: [],
            shifts: [{ id: "shift_1", name: "Morning", startTime: null, endTime: null, price: 1200 }],
            multiShifts: [{ id: "multi_1", name: "Full day", price: 2400, componentShiftNames: ["Morning", "Evening"] }],
        };
        const baseDraft = {
            studentName: "",
            phone: "",
            joinedAt: "",
            fee: "",
            seat: "",
            shift: "",
            multiShift: "",
            paymentAmount: "",
            paymentStatus: "",
            paymentMethod: "",
            referenceId: "",
        };

        expect(allocationSelectionFromDraft({ ...baseDraft, shift: "Morning" }, context)).toEqual({
            shiftIds: ["shift_1"],
            multiShiftId: null,
        });
        expect(allocationSelectionFromDraft({ ...baseDraft, shift: "Morning", multiShift: "Full day" }, context)).toEqual({
            shiftIds: [],
            multiShiftId: "multi_1",
        });
    });
});
