import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { mapImportColumns } from "@/importing/ai/import-column-mapper.ai";
import { IMPORT_PROMPT_TECHNIQUES } from "@/importing/ai/prompts/openai-import-mapping.prompt";
import { DEFAULT_OPENAI_IMPORT_MODEL } from "@/importing/ai/openai-import.client";

const gemini = vi.hoisted(() => vi.fn());
vi.mock("@/ai/llm/gemini.client", () => ({ callGeminiJson: gemini, resolveGeminiProModel: () => "gemini-test" }));

const source = {
    branchContext: { seats: ["Private chair"], shifts: [{ name: "Private club" }], defaultFee: 1275 },
    columns: ["Name", "Legacy value+9876"],
    sampleRows: [{ Name: "Private student", "Legacy value+9876": "2026-05-17" }],
};
const alias = "column_2: Legacy value";
const mapping = { sourceColumn: alias, targetField: "student.joinedAt", confidence: 91, reason: "Joining date header and date shape." };
const validOutput = { columnMappings: [mapping], draftShiftProposals: [] };
function message(content: unknown) {
    return { type: "message", role: "assistant", status: "completed", content };
}
function completed(output: unknown) {
    return Response.json({ status: "completed", output: [message([{ type: "output_text", text: JSON.stringify(output) }])],
        usage: { input_tokens: 42, output_tokens: 17 } });
}

describe("OpenAI import mapping", () => {
    const transport = vi.fn<typeof fetch>();
    beforeEach(() => {
        transport.mockReset();
        gemini.mockClear();
        vi.stubGlobal("fetch", transport);
        vi.stubEnv("IMPORT_AI_PROVIDER", "openai");
        vi.stubEnv("OPENAI_API_KEY", "fixture-value");
        vi.stubEnv("OPENAI_IMPORT_MODEL", "");
        vi.stubEnv("OPENAI_IMPORT_PROMPT", "");
    });
    afterEach(() => { vi.unstubAllEnvs(); vi.unstubAllGlobals(); vi.useRealTimers(); });

    it("sends only masked evidence with a strict schema and restores the local header", async () => {
        transport.mockResolvedValueOnce(completed(validOutput));
        const result = await mapImportColumns(source);
        expect(transport).toHaveBeenCalledOnce();
        const [url, init] = transport.mock.calls[0];
        expect(url).toBe("https://api.openai.com/v1/responses");
        expect(init).toMatchObject({ method: "POST", redirect: "error", cache: "no-store", headers: { Authorization: "Bearer fixture-value" } });
        const payload = JSON.parse(String(init?.body));
        expect(payload).toMatchObject({ store: false, model: DEFAULT_OPENAI_IMPORT_MODEL,
            text: { format: { type: "json_schema", strict: true, schema: { additionalProperties: false,
                required: ["columnMappings", "draftShiftProposals"] } } } });
        const data = JSON.parse(payload.input);
        expect(data).toMatchObject({ columns: [alias], reservedTargets: ["student.name"],
            branchSummary: { seatCount: 1, shiftCount: 1, hasDefaultFee: true }, sampleShapes: [{ [alias]: "[date-like]" }] });
        for (const value of ["9876", "2026-05-17", "Private chair", "Private club", "Private student", "1275", "fixture-value"]) {
            expect(String(init?.body)).not.toContain(value);
        }
        expect(result.columnMappings).toMatchObject([{ targetField: "student.name", source: "DETERMINISTIC" },
            { sourceColumn: "Legacy value+9876", targetField: "student.joinedAt", source: "AI" }]);
        expect(result.aiTrace).toMatchObject({ status: "success", model: DEFAULT_OPENAI_IMPORT_MODEL, inputTokens: 42, outputTokens: 17 });
    });

    it("uses distinct direct, contextual and few-shot arrangements through the same mapper", async () => {
        for (const prompt of IMPORT_PROMPT_TECHNIQUES) {
            transport.mockResolvedValueOnce(completed(validOutput));
            await mapImportColumns(source, { provider: "openai", model: "gpt-5.4-mini", prompt });
        }
        const requests = transport.mock.calls.map(([, init]) => JSON.parse(String(init?.body)));
        expect(requests.map(request => request.model)).toEqual(Array(3).fill("gpt-5.4-mini"));
        expect(new Set(requests.map(request => request.instructions)).size).toBe(3);
        expect(JSON.parse(requests[0].input)).not.toHaveProperty("columnProfile");
        expect(JSON.parse(requests[1].input)).toHaveProperty("columnProfile");
        expect(requests[2].instructions).toContain("Examples use fictitious aliases");
    });

    it("rechecks target collisions, abstentions and owner-confirmed draft aliases locally", async () => {
        transport.mockResolvedValueOnce(completed({ columnMappings: [
            { ...mapping, targetField: "student.name" },
            { ...mapping, sourceColumn: "column_3: Legacy hint", targetField: "ignore", confidence: 22 },
        ], draftShiftProposals: [{ sourceAlias: "source_1", choiceAlias: "choice_1", answerAlias: "answer_1" }] }));
        const result = await mapImportColumns({ ...source, columns: [...source.columns, "Legacy hint"] });
        expect(result.columnMappings.slice(1)).toMatchObject([
            { targetField: "ignore", needsReview: true }, { targetField: "ignore", needsReview: true },
        ]);
        expect(result.draftShiftProposals).toBeUndefined();
    });

    it("accepts an explicit empty recommendation when only a draft was sent", async () => {
        transport.mockResolvedValueOnce(completed({ columnMappings: [], draftShiftProposals: [] }));
        const result = await mapImportColumns({ ...source, columns: ["Name"], draftContext: {
            revision: 1, answers: [], rows: [{ rowNumber: 1, fields: [], problems: ["SHIFT_REVIEW"], manual: true }],
        } });
        expect(result.aiTrace?.status).toBe("success");
        expect(result.draftShiftProposals).toBeUndefined();
    });

    it("keeps the first seat mapping when the provider suggests its allocation alias", async () => {
        transport.mockResolvedValueOnce(completed({ ...validOutput, columnMappings: [
            { ...mapping, targetField: "allocation.seatLabel" },
        ] }));
        const result = await mapImportColumns({ ...source, columns: ["Seat", source.columns[1]] });
        expect(result.columnMappings).toMatchObject([
            { targetField: "seat.label", source: "DETERMINISTIC" },
            { targetField: "ignore", autoApplied: false, needsReview: true },
        ]);
    });

    it.each(["success", "unavailable"])("preserves confirmed and ignored columns on repeat preparation (%s)", async status => {
        const confirmedMappings = [
            { sourceColumn: "Legacy Contact", targetField: "student.phone" as const, confidence: 100, source: "MANUAL" as const },
            { sourceColumn: "Notes", targetField: "ignore" as const, confidence: 100, source: "MANUAL" as const },
        ];
        transport.mockResolvedValueOnce(status === "success" ? completed({
            columnMappings: [{ ...mapping, sourceColumn: "column_1: Phone", targetField: "student.phone" }],
            draftShiftProposals: [],
        }) : new Response(null, { status: 503 }));
        const result = await mapImportColumns({
            columns: ["Phone", "Legacy Contact", "Notes"], branchContext: {},
            sampleRows: [{ Phone: "Private new contact", "Legacy Contact": "Private confirmed", Notes: "Private note" }],
            draftContext: { revision: 2, rows: [], answers: [], confirmedMappings },
        });
        const outbound = JSON.parse(String(transport.mock.calls[0][1]?.body));
        expect(JSON.parse(outbound.input)).toMatchObject({ columns: ["column_1: Phone"], reservedTargets: ["student.phone"] });
        for (const privateValue of ["Legacy Contact", "Notes", "Private confirmed", "Private note"]) {
            expect(outbound.input).not.toContain(privateValue);
        }
        expect(result.columnMappings[0]).toMatchObject({ targetField: "ignore", needsReview: true });
        expect(result.columnMappings.slice(1)).toEqual(confirmedMappings);
        expect(result.aiTrace?.status).toBe(status);
    });

    it("reads the completed final mapping when a reasoning model also returns commentary", async () => {
        transport.mockResolvedValueOnce(Response.json({ status: "completed", output: [
            { type: "reasoning", summary: [] },
            { ...message([{ type: "output_text", text: "Checking." }]), phase: "commentary" },
            { ...message([{ type: "output_text", text: JSON.stringify(validOutput) }]), phase: "final_answer" },
        ] }));
        const result = await mapImportColumns(source);
        expect(result.aiTrace?.status).toBe("success");
        expect(result.columnMappings[1].targetField).toBe("student.joinedAt");
    });

    it.each([
        ["refusal", () => Response.json({ status: "completed", output: [message([{ type: "refusal", refusal: "private provider content" }])] })],
        ["incomplete", () => Response.json({ status: "incomplete", output: [] })],
        ["malformed", () => new Response("{")],
        ["unapproved fields", () => completed({ ...validOutput, suggestedImportOptions: { createUnknownSeats: true } })],
        ["unknown alias", () => completed({ ...validOutput, columnMappings: [{ ...mapping, sourceColumn: "wrong" }] })],
    ] as const)("falls back safely for %s responses", async (_, makeResponse) => {
        transport.mockResolvedValueOnce(makeResponse());
        const result = await mapImportColumns(source);
        expect(result).toMatchObject({ usedFallback: true, aiTrace: { status: "invalid_response" } });
        expect(result.columnMappings).toMatchObject([{ targetField: "student.name" }, { targetField: "ignore", needsReview: true }]);
        expect(JSON.stringify(result)).not.toContain("private provider content");
        expect(gemini).not.toHaveBeenCalled();
    });

    it("discards HTTP error details and never reroutes to a second provider", async () => {
        transport.mockResolvedValueOnce(new Response("private provider content", { status: 429 }));
        const result = await mapImportColumns(source);
        expect(result.aiTrace).toMatchObject({ status: "unavailable" });
        expect(result.aiTrace?.fallbackReason).toContain("limit");
        expect(JSON.stringify(result)).not.toContain("private provider content");
        expect(gemini).not.toHaveBeenCalled();
    });

    it("preserves locally matched payment fields on a transport failure and hides the upstream error", async () => {
        transport.mockRejectedValueOnce(new TypeError("private transport details"));
        const result = await mapImportColumns({ ...source, columns: ["Payment Method", "Legacy value"] });
        expect(result.aiTrace).toMatchObject({ status: "unavailable", fallbackReason: expect.stringContaining("could not be reached") });
        expect(result.entityTypesDetected).toContain("PAYMENT");
        expect(result.columnMappings[0]).toMatchObject({ targetField: "payment.method", source: "DETERMINISTIC" });
        expect(JSON.stringify(result)).not.toContain("private transport details");
        expect(gemini).not.toHaveBeenCalled();
    });

    it("leaves unsupported prompt settings for manual review without a provider call", async () => {
        vi.stubEnv("OPENAI_IMPORT_PROMPT", "unrecognized");
        const result = await mapImportColumns(source);
        expect(result.aiTrace).toMatchObject({ status: "unavailable", fallbackReason: expect.stringContaining("prompt") });
        expect(transport).not.toHaveBeenCalled();
        expect(gemini).not.toHaveBeenCalled();
    });

    it("aborts stalled requests within the existing 15-second import deadline", async () => {
        vi.useFakeTimers();
        transport.mockImplementation(() => new Promise(() => {}));
        const pending = mapImportColumns(source);
        const signal = transport.mock.calls[0][1]?.signal;
        await vi.advanceTimersByTimeAsync(15_000);
        expect((await pending).aiTrace).toMatchObject({ status: "error", durationMs: 15_000 });
        expect(signal?.aborted).toBe(true);
    });

    it("skips providers for clear mappings, missing keys and invalid provider selections", async () => {
        const direct = await mapImportColumns({ ...source, columns: ["Name"] });
        expect(direct.aiTrace).toBeUndefined();
        vi.stubEnv("OPENAI_API_KEY", "");
        expect((await mapImportColumns(source)).aiTrace?.status).toBe("unavailable");
        vi.stubEnv("IMPORT_AI_PROVIDER", "unknown");
        expect((await mapImportColumns(source)).aiTrace?.status).toBe("unavailable");
        expect(transport).not.toHaveBeenCalled();
        expect(gemini).not.toHaveBeenCalled();
    });
});
