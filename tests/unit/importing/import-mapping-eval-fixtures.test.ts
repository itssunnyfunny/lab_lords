import { describe, expect, it } from "vitest";
import { buildRedactedImportMappingInput } from "@/importing/ai/import-column-mapper.ai";
import { IMPORT_TARGET_FIELDS } from "@/importing/contracts/import-session.contract";
import { validGuidedShiftProposals } from "@/importing/utils/guided-shift-assistance";
import { IMPORT_MAPPING_CASES, matchesExpectedField } from "@/scripts/fixtures/import-mapping-cases";
import { IMPORT_CONFIRMATION_CASES } from "@/scripts/fixtures/import-mapping-confirmation";

const allCases = [...IMPORT_MAPPING_CASES, ...IMPORT_CONFIRMATION_CASES];

describe("synthetic import evaluation corpus", () => {
    it.each(allCases)("keeps $id complete and its private markers local", fixture => {
        const { columns, sampleRows } = fixture.input;
        expect(Object.keys(fixture.expected)).toEqual(columns);
        expect(new Set(columns).size).toBe(columns.length);
        for (const row of sampleRows) expect(Object.keys(row)).toEqual(columns);
        for (const target of Object.values(fixture.expected)) expect(IMPORT_TARGET_FIELDS).toContain(target);

        const local = JSON.stringify(fixture.input).toLowerCase();
        const outbound = JSON.stringify(buildRedactedImportMappingInput(fixture.input).promptInput).toLowerCase();
        for (const marker of fixture.privateMarkers) {
            expect(local).toContain(marker.toLowerCase());
            expect(outbound).not.toContain(marker.toLowerCase());
        }
    });

    it("exercises both mapping and abstention after production redaction for each split", () => {
        expect(new Set(allCases.map(fixture => fixture.id)).size).toBe(allCases.length);
        for (const split of ["development", "holdout", "confirmation"] as const) {
            const cases = allCases.filter(fixture => fixture.split === split);
            const targets = cases.flatMap(fixture => buildRedactedImportMappingInput(fixture.input)
                .ambiguousColumns.map(header => fixture.expected[header]));
            expect(targets).toContain("ignore");
            expect(targets.some(field => field !== "ignore")).toBe(true);
        }
    });

    it("reserves separate confirmation sheets, including one entirely local register", () => {
        expect(IMPORT_MAPPING_CASES.every(sheet => sheet.split !== "confirmation")).toBe(true);
        expect(IMPORT_CONFIRMATION_CASES).toHaveLength(5);
        expect(IMPORT_CONFIRMATION_CASES.every(sheet => sheet.split === "confirmation")).toBe(true);
        const clear = IMPORT_CONFIRMATION_CASES.find(sheet => sheet.id === "desk-renewal-register")!;
        const input = buildRedactedImportMappingInput(clear.input);
        expect(input.ambiguousColumns).toEqual([]);
        expect(input.deterministicMappings.every(m => matchesExpectedField(m.targetField, clear.expected[m.sourceColumn]))).toBe(true);
    });

    it("includes grounded shift reuse and conflicting confirmations", () => {
        const drafts = IMPORT_MAPPING_CASES.filter(fixture => fixture.expectedShiftProposals !== undefined);
        expect(drafts.some(fixture => fixture.expectedShiftProposals?.length)).toBe(true);
        expect(drafts.some(fixture => fixture.expectedShiftProposals?.length === 0)).toBe(true);
        for (const fixture of drafts) {
            const context = fixture.input.draftContext!.shiftAssistance!;
            // Enumerate every locally possible answer for every group. The fixture must
            // list all and only the proposals backed by an uncontradicted owner answer.
            const candidates = context.groups.flatMap(({ sourceAlias }) => context.answers.map(({ answerAlias, choiceAlias }) => ({ sourceAlias, choiceAlias, answerAlias })));
            expect(validGuidedShiftProposals(candidates, context)).toEqual(fixture.expectedShiftProposals);
        }
    });

    it("credits equivalent normalized fields and penalizes omitted or different decisions", () => {
        expect(matchesExpectedField("allocation.seatLabel", "seat.label")).toBe(true);
        expect(matchesExpectedField(undefined, "ignore")).toBe(false);
        expect(matchesExpectedField("payment.amount", "student.monthlyFee")).toBe(false);
    });
});
