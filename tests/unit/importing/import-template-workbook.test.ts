import { read, utils } from "xlsx";
import { describe, expect, it, vi } from "vitest";
import { ImportTemplateService } from "@/importing/services/import-template.service";

vi.mock("@/services/accessPolicy.service", () => ({
    AccessPolicy: { authorizeCapability: vi.fn().mockResolvedValue(undefined) },
}));
vi.mock("@/lib/prisma", () => ({
    prisma: { branch: { findUnique: vi.fn().mockResolvedValue({
        name: "Fixture branch", seats: [], shifts: [], multiShifts: [],
    }) } },
}));

describe("downloaded workbook guidance", () => {
    it.each(["FULL", "STUDENTS"] as const)("matches the %s import", async goal => {
        const template = await ImportTemplateService.buildTemplate("fixture-owner", "fixture-branch", goal, "xlsx");
        const workbook = read(template.body, { type: "buffer" });
        const instructions = utils.sheet_to_json<string[]>(workbook.Sheets.Instructions, { header: 1 });
        const byTopic = new Map(instructions.map(([topic, value]) => [topic, value]));
        expect(workbook.SheetNames).toContain("Import data");
        expect(byTopic.get("Worksheet to import")).toContain("Import data");
        if (goal === "FULL") {
            expect(byTopic.get("Payment tracking")).toContain("Guided setup starts tracking this month");
        } else {
            expect(byTopic.has("Payment tracking")).toBe(false);
        }
    });
});
