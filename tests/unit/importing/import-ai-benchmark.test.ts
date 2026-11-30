import { spawnSync } from "node:child_process";
import { describe, expect, it } from "vitest";

// Exercise the public CLI and the production mapper with an in-memory Responses transport.
// The fixture succeeds for one model, improves one field, and rate-limits the second.
const mockTransport = `
globalThis.fetch = async (url, init) => {
    if (url !== "https://api.openai.com/v1/responses") throw new Error("Unexpected URL");
    const request = JSON.parse(init.body);
    if (request.model === "gpt-blocked") return new Response("private upstream detail", { status: 429 });
    const input = JSON.parse(request.input);
    const columnMappings = input.columns.map(sourceColumn => ({
        sourceColumn, targetField: sourceColumn.toLowerCase().endsWith(": monthly price") ? "student.monthlyFee" :
            sourceColumn.toLowerCase().includes(": joined ") ? "student.joinedAt" : "ignore",
        confidence: 95, reason: "Synthetic test decision",
    }));
    const text = JSON.stringify({ columnMappings, draftShiftProposals: [] });
    return Response.json({ status: "completed", output: [{ role: "assistant", type: "message", status: "completed",
        content: [{ type: "output_text", text }] }] });
};
`;

function invoke(models: string, extra: string[] = [], arrangements = "original", prompts = "direct") {
    const child = spawnSync(process.execPath, ["--import", "tsx", "--import",
        `data:text/javascript,${encodeURIComponent(mockTransport)}`, "scripts/benchmark-import-ai.ts",
        "--live", "--json", "--models", models, "--prompts", prompts, "--arrangements", arrangements, ...extra], {
        cwd: process.cwd(), env: { ...process.env, OPENAI_API_KEY: "test-only", TSX_DISABLE_CACHE: "1" },
        encoding: "utf8", timeout: 15_000,
    });
    return child;
}

function run(models: string, extra?: string[], arrangements?: string) {
    const child = invoke(models, extra, arrangements);
    if (!child.stdout) throw new Error(child.error?.message ?? "Benchmark produced no JSON.");
    return { status: child.status, report: JSON.parse(child.stdout) };
}

describe("import AI comparison", () => {
    it("checks the development winner on holdout and counts eligible fields separately", () => {
        const { status, report } = run("gpt-fixture");
        expect(status).toBe(0);
        expect(report.conclusion).toContain("gpt-fixture / direct");
        const [control, candidate] = report.development;
        expect(candidate.summary.eligibleCorrectPerPass).toBeGreaterThan(control.summary.eligibleCorrectPerPass);
        expect(candidate.summary.eligiblePerPass).toBeLessThan(candidate.summary.columnsPerPass);
        expect(candidate.summary.missingShiftsPerPass).toBe(1);
        expect(report.holdout[1].summary.completed).toBe(true);
    });

    it("stops after a provider failure and withholds a winner from an incomplete matrix", () => {
        const { status, report } = run("gpt-fixture,gpt-blocked,gpt-unreached");
        expect(status).toBe(1);
        expect(report.conclusion).toContain("Incomplete comparison");
        expect(report.holdout).toHaveLength(1);
        const failed = report.development.at(-1);
        expect(failed.summary).toMatchObject({ model: "gpt-blocked", calls: 1, failures: 1, completed: false });
        expect(failed.runs.at(-1).failure).toContain("limit");
        expect(JSON.stringify(report)).not.toContain("private upstream detail");
    });

    it("confirms one preselected pair on fresh sheets in both orders and repeats", () => {
        const { status, report } = run("gpt-fixture", ["--confirm-only"], "original,reversed");
        expect(status).toBe(0);
        expect(Object.keys(report)).toEqual(["selected", "confirmation", "conclusion"]);
        expect(report.selected).toMatchObject({ model: "gpt-fixture", prompt: "direct" });
        const [control, measured] = report.confirmation;
        expect(control.summary).toMatchObject({ observedRuns: 10, calls: 0 });
        expect(measured.summary).toMatchObject({ observedRuns: 20, calls: 16, passes: 2, completed: true });
        expect(measured.summary.eligibleCorrectPerPass).toBeGreaterThan(control.summary.eligibleCorrectPerPass);
    });

    it.each([["gpt-fixture,gpt-blocked", "direct"], ["gpt-fixture", "direct,contextual"]])(
        "requires a single pair for confirmation", (models, prompts) => {
            const child = invoke(models, ["--confirm-only"], "original", prompts);
            expect(child.status).toBe(1);
            expect(child.stderr).toContain("Confirmation requires exactly one preselected");
        });
});
