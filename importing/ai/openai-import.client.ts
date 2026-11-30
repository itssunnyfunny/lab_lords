import { z } from "zod";
import { IMPORT_TARGET_FIELDS } from "@/importing/contracts/import-session.contract";
import { IMPORT_PROMPT_TECHNIQUES, type ImportPromptTechnique } from "./prompts/openai-import-mapping.prompt";

export type OpenAIImportOptions = {
    provider: "openai";
    model: string;
    prompt: ImportPromptTechnique;
};

export type ImportProviderUsage = { inputTokens?: number; outputTokens?: number };
export type ImportProviderResponse = ImportProviderUsage & (
    | { ok: true; data: unknown }
    | { ok: false; status: "unavailable" | "invalid_response"; error: string }
);

export const DEFAULT_OPENAI_IMPORT_MODEL = "gpt-6-luna";
export const DEFAULT_OPENAI_IMPORT_PROMPT: ImportPromptTechnique = "contextual";

export function configuredOpenAIImportOptions(): OpenAIImportOptions | undefined {
    const configured = process.env.OPENAI_IMPORT_PROMPT?.trim() || DEFAULT_OPENAI_IMPORT_PROMPT;
    const prompt = IMPORT_PROMPT_TECHNIQUES.find(technique => technique === configured);
    if (!prompt) return undefined;
    return {
        provider: "openai",
        model: process.env.OPENAI_IMPORT_MODEL?.trim() || DEFAULT_OPENAI_IMPORT_MODEL,
        prompt,
    };
}

// A single schema governs both the wire request and local validation of model output.
// The only actions expressible here are column suggestions and reuse of a confirmed shift answer.
const mappingResponse = z.strictObject({
    columnMappings: z.array(z.strictObject({
        sourceColumn: z.string(),
        targetField: z.enum(IMPORT_TARGET_FIELDS),
        confidence: z.int().min(0).max(100),
        reason: z.string(),
    })).max(64),
    draftShiftProposals: z.array(z.strictObject({
        sourceAlias: z.string(),
        choiceAlias: z.string(),
        answerAlias: z.string(),
    })).max(30),
});
const wireSchema = z.toJSONSchema(mappingResponse, { target: "draft-7" });
delete wireSchema.$schema;

function unavailable(error: string): ImportProviderResponse {
    return { ok: false, status: "unavailable", error };
}

function invalidResponse(usage: ImportProviderUsage = {}): ImportProviderResponse {
    return { ok: false, status: "invalid_response", error: "OpenAI returned an unusable mapping. Review unresolved columns manually.", ...usage };
}

function tokenCount(value: unknown) {
    return typeof value === "number" && Number.isSafeInteger(value) && value >= 0 ? value : undefined;
}

function readCompletedMapping(body: unknown): ImportProviderResponse {
    if (!body || typeof body !== "object") return invalidResponse();
    const envelope = body as Record<string, unknown>;
    const counts = envelope.usage as { input_tokens?: unknown; output_tokens?: unknown } | undefined;
    const usage = { inputTokens: tokenCount(counts?.input_tokens), outputTokens: tokenCount(counts?.output_tokens) };
    if (envelope.status !== "completed" || !Array.isArray(envelope.output)) return invalidResponse(usage);
    const messages = envelope.output.filter(item => item?.type === "message" &&
        (item.phase == null || item.phase === "final_answer"));
    if (messages.length !== 1 || messages[0].role !== "assistant" || messages[0].status !== "completed") return invalidResponse(usage);
    const parts = messages[0].content;
    if (!Array.isArray(parts) || !parts.length ||
        !parts.every(part => part?.type === "output_text" && typeof part.text === "string")) {
        return invalidResponse(usage);
    }
    try {
        const parsed = mappingResponse.safeParse(JSON.parse(parts.map(part => part.text).join("")));
        return parsed.success ? { ok: true, data: parsed.data, ...usage } : invalidResponse(usage);
    } catch {
        return invalidResponse(usage);
    }
}

export async function requestOpenAIImportMapping(
    model: string,
    prompt: { instructions: string; input: string },
    signal: AbortSignal,
): Promise<ImportProviderResponse> {
    const apiKey = process.env.OPENAI_API_KEY?.trim();
    if (!apiKey) return unavailable("OpenAI import assistance has no configured API key.");
    const response = await fetch("https://api.openai.com/v1/responses", {
        method: "POST",
        headers: { Authorization: `Bearer ${apiKey}`, "Content-Type": "application/json" },
        body: JSON.stringify({
            model, ...prompt, store: false, max_output_tokens: 8192,
            ...(/^(?:gpt-6-luna|gpt-5\.4-mini)(?:-\d{4}-\d{2}-\d{2})?$/.test(model)
                ? { reasoning: { effort: "low" } } : {}),
            text: { format: { type: "json_schema", name: "import_mapping", strict: true, schema: wireSchema } },
        }),
        cache: "no-store",
        redirect: "error",
        signal,
    }).catch((error: unknown) => {
        if (signal.aborted) throw error;
        return null;
    });
    if (!response) return unavailable("OpenAI could not be reached. Review unresolved columns manually.");
    if (!response.ok) {
        // Provider error bodies can echo request data. Keep them out of persisted traces and logs.
        await response.body?.cancel();
        if (response.status === 401 || response.status === 403) return unavailable("OpenAI could not authorize this import request.");
        if (response.status === 429) return unavailable("OpenAI import usage or rate limit reached.");
        return unavailable(`OpenAI import request failed (HTTP ${response.status}).`);
    }
    try {
        return readCompletedMapping(await response.json());
    } catch {
        return invalidResponse();
    }
}
