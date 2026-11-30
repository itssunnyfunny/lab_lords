import { parseArgs } from "node:util";
import { config } from "dotenv";
import { buildRedactedImportMappingInput, mapImportColumns } from "../importing/ai/import-column-mapper.ai";
import { DEFAULT_OPENAI_IMPORT_MODEL, type OpenAIImportOptions } from "../importing/ai/openai-import.client";
import { IMPORT_PROMPT_TECHNIQUES, type ImportPromptTechnique } from "../importing/ai/prompts/openai-import-mapping.prompt";
import type { ImportMappingResult } from "../importing/contracts/import-session.contract";
import type { GuidedShiftProposal } from "../importing/utils/guided-shift-assistance";
import { IMPORT_MAPPING_CASES, matchesExpectedField } from "./fixtures/import-mapping-cases";
import { IMPORT_CONFIRMATION_CASES } from "./fixtures/import-mapping-confirmation";

type Worksheet = (typeof IMPORT_MAPPING_CASES)[number];
type Arrangement = "original" | "reversed";

const { values } = parseArgs({ options: {
    live: { type: "boolean", default: false },
    "confirm-only": { type: "boolean", default: false },
    json: { type: "boolean", default: false },
    example: { type: "string" },
    models: { type: "string", default: [DEFAULT_OPENAI_IMPORT_MODEL, "gpt-5.4-mini"].join(",") },
    prompts: { type: "string", default: IMPORT_PROMPT_TECHNIQUES.join(",") },
    arrangements: { type: "string", default: "original,reversed" },
    repeats: { type: "string" },
} });

function list(value: string) {
    return [...new Set(value.split(",").map(part => part.trim()))];
}

const models = list(values.models);
const techniques = list(values.prompts);
const arrangements = list(values.arrangements);
const repeats = Number(values.repeats ?? (values["confirm-only"] ? 2 : 1));
if (!models.every(model => /^gpt-[a-z0-9.-]{1,100}$/.test(model)) ||
    !techniques.every((p): p is ImportPromptTechnique => IMPORT_PROMPT_TECHNIQUES.some(known => known === p)) ||
    !arrangements.every((a): a is Arrangement => a === "original" || a === "reversed") ||
    !Number.isInteger(repeats) || repeats < 1 || repeats > 5) {
    throw new Error("Choose GPT models, direct/contextual/few-shot prompts, original/reversed arrangements and 1–5 repeats.");
}
const confirmationMode = values["confirm-only"];
if (confirmationMode && (models.length !== 1 || techniques.length !== 1)) {
    throw new Error("Confirmation requires exactly one preselected --models value and one --prompts value.");
}
const corpus = confirmationMode ? IMPORT_CONFIRMATION_CASES : IMPORT_MAPPING_CASES;
if (values.example && !corpus.some(sheet => sheet.id === values.example)) {
    throw new Error(`Choose a synthetic worksheet from ${corpus.map(sheet => sheet.id).join(", ")}.`);
}
const candidates: OpenAIImportOptions[] = models.flatMap(model => techniques.map(prompt => ({ provider: "openai", model, prompt })));
const orders: Arrangement[] = arrangements;

async function runCase(sheet: Worksheet, arrangement: Arrangement, candidate?: OpenAIImportOptions) {
    const input = arrangement === "original" ? sheet.input : {
        ...sheet.input,
        columns: [...sheet.input.columns].reverse(),
        sampleRows: [...sheet.input.sampleRows].reverse(),
    };
    const control = buildRedactedImportMappingInput(input);
    const response: Pick<ImportMappingResult, "columnMappings" | "draftShiftProposals" | "aiTrace"> =
        candidate ? await mapImportColumns(input, candidate) : { columnMappings: control.deterministicMappings };
    const decisions = input.columns.map((column, index) => {
        const mapping = response.columnMappings.find(item => item.sourceColumn === column);
        const expected = sheet.expected[column];
        const correct = matchesExpectedField(mapping?.targetField, expected);
        return {
            column: index + 1, header: column, eligible: control.ambiguousColumns.includes(column),
            expected, actual: mapping?.targetField ?? null, source: mapping?.source,
            confidence: mapping?.confidence, needsReview: mapping?.needsReview ?? true,
            outcome: correct ? "correct" : mapping && mapping.targetField !== "ignore" ? "wrong-assignment" : "missed",
        };
    });
    const proposalKey = (p: GuidedShiftProposal) => [p.sourceAlias, p.choiceAlias, p.answerAlias].join("/");
    const actual = (response.draftShiftProposals ?? []).map(proposalKey);
    const expected = (sheet.expectedShiftProposals ?? []).map(proposalKey);
    const trace = response.aiTrace;
    const status = trace?.status ?? "local";
    return {
        sheet: sheet.id, arrangement, decisions, status,
        // The OpenAI adapter generates bounded diagnostics without echoing provider text.
        failure: trace && status !== "success" ? trace.fallbackReason ?? "Import analysis failed." :
            !trace && candidate && (control.ambiguousColumns.length || input.draftContext?.rows.length)
                ? "A model-eligible case returned no provider trace." : undefined,
        extraProposals: actual.filter(p => !expected.includes(p)).length,
        missingProposals: expected.filter(p => !actual.includes(p)).length,
        expectedProposals: expected, actualProposals: actual,
        latencyMs: trace?.durationMs ?? 0,
        inputTokens: response.aiTrace?.inputTokens ?? 0, outputTokens: response.aiTrace?.outputTokens ?? 0,
    };
}

async function evaluate(split: Worksheet["split"], candidate?: OpenAIImportOptions) {
    const runs = [];
    const passes = candidate ? repeats : 1;
    const sheets = corpus.filter(item => item.split === split);
    const plannedRuns = passes * sheets.length * orders.length;
    passesLoop: for (let pass = 1; pass <= passes; pass++) {
        for (const sheet of sheets) {
            for (const order of orders) {
                const run = await runCase(sheet, order, candidate);
                runs.push({ pass, ...run });
                // A failed candidate cannot win. Avoid paying for its remaining calls.
                if (run.failure) break passesLoop;
            }
        }
    }
    const decisions = runs.flatMap(run => run.decisions);
    const eligible = decisions.filter(d => d.eligible);
    const calls = runs.filter(run => run.status !== "local");
    const latencies = calls.map(run => run.latencyMs).sort((a, b) => a - b);
    // Normalise for comparisons with the deterministic control, which is identical across repeats.
    return {
        split, candidate, runs,
        summary: {
            model: candidate?.model ?? "deterministic", prompt: candidate?.prompt ?? "—", passes,
            completed: runs.length === plannedRuns && runs.every(run => !run.failure),
            observedRuns: runs.length, plannedRuns,
            columnsPerPass: decisions.length / passes,
            correctPerPass: decisions.filter(d => d.outcome === "correct").length / passes,
            eligiblePerPass: eligible.length / passes,
            eligibleCorrectPerPass: eligible.filter(d => d.outcome === "correct").length / passes,
            wrongPerPass: decisions.filter(d => d.outcome === "wrong-assignment").length / passes,
            missedPerPass: decisions.filter(d => d.outcome === "missed").length / passes,
            extraShiftsPerPass: runs.reduce((n, r) => n + r.extraProposals, 0) / passes,
            missingShiftsPerPass: runs.reduce((n, r) => n + r.missingProposals, 0) / passes,
            reviewPerPass: decisions.filter(d => d.needsReview).length / passes,
            calls: calls.length, failures: runs.filter(run => run.failure).length,
            inputTokens: calls.reduce((n, r) => n + r.inputTokens, 0),
            outputTokens: calls.reduce((n, r) => n + r.outputTokens, 0),
            p95Ms: latencies[Math.ceil(latencies.length * 0.95) - 1] ?? 0,
        },
    };
}

type Score = Awaited<ReturnType<typeof evaluate>>["summary"];
function compareQuality(a: Score, b: Score) {
    return a.wrongPerPass - b.wrongPerPass || a.extraShiftsPerPass - b.extraShiftsPerPass ||
        a.missedPerPass - b.missedPerPass || a.missingShiftsPerPass - b.missingShiftsPerPass ||
        a.reviewPerPass - b.reviewPerPass;
}

function retainsBaseline(a: Score, b: Score) {
    return a.completed && a.calls > 0 && a.wrongPerPass <= b.wrongPerPass && a.missedPerPass <= b.missedPerPass &&
        a.extraShiftsPerPass <= b.extraShiftsPerPass && a.missingShiftsPerPass <= b.missingShiftsPerPass;
}

type Result = Awaited<ReturnType<typeof evaluate>>;

function printSplit(title: string, results: Result[]) {
    console.log(title);
    console.table(results.filter(r => r.summary.completed).map(({ summary: s }) => ({
        model: s.model, prompt: s.prompt, columnsCorrect: `${s.correctPerPass}/${s.columnsPerPass}`,
        eligibleCorrect: `${s.eligibleCorrectPerPass}/${s.eligiblePerPass}`, wrong: s.wrongPerPass,
        missed: s.missedPerPass, review: s.reviewPerPass, extraShifts: s.extraShiftsPerPass,
        missedShifts: s.missingShiftsPerPass, calls: s.calls, p95Ms: s.p95Ms,
        inputTokens: s.inputTokens, outputTokens: s.outputTokens,
    })));
    for (const result of results) {
        const failure = result.runs.find(run => run.failure);
        if (failure) console.log(`${result.summary.model} / ${result.summary.prompt}, ${failure.sheet} (${failure.arrangement}): ${failure.failure}`);
        for (const run of result.runs.filter(run => run.sheet === values.example)) {
            console.log(`${run.sheet}, ${result.summary.model} / ${result.summary.prompt}, ${run.arrangement}, pass ${run.pass} (${run.status})`);
            console.table(run.decisions);
            if (run.actualProposals.length || run.expectedProposals.length)
                console.log("Shift proposals", { expected: run.expectedProposals, actual: run.actualProposals });
        }
    }
}

async function main() {
    if (values.live) {
        if (!process.env.OPENAI_API_KEY?.trim())
            config({ path: [".env.development.local", ".env.local", ".env.development", ".env"], quiet: true });
        if (!process.env.OPENAI_API_KEY?.trim()) throw new Error("Live evaluation needs a locally configured OPENAI_API_KEY.");
    }
    if (confirmationMode) {
        const selected = candidates[0];
        const control = await evaluate("confirmation");
        const measured = values.live ? await evaluate("confirmation", selected) : undefined;
        const confirmation = measured ? [control, measured] : [control];
        const confirmed = measured && retainsBaseline(measured.summary, control.summary) &&
            compareQuality(measured.summary, control.summary) < 0;
        const conclusion = !measured ? "Offline confirmation baseline only." :
            !measured.summary.completed ? "Incomplete confirmation. Check the failed request before retrying." :
            confirmed ? `Confirmed improvement over local mapping: ${selected.model} / ${selected.prompt}.` :
            "The preselected combination did not demonstrate improvement over local mapping on the confirmation worksheets.";
        if (values.json) console.log(JSON.stringify({ selected, confirmation, conclusion }, null, 2));
        else { printSplit("Confirmation", confirmation); console.log(conclusion); }
        if (measured && !confirmed) process.exitCode = 1;
        return;
    }
    const development = [await evaluate("development")];
    const holdout = [await evaluate("holdout")];
    for (const candidate of values.live ? candidates : []) {
        const result = await evaluate("development", candidate);
        development.push(result);
        // Stop on auth, quota, latency or schema failures. Partial matrices cannot support a recommendation.
        if (!result.summary.completed) break;
    }
    const matrixComplete = development.length === candidates.length + 1 && development.every(r => r.summary.completed);
    const control = development[0].summary;
    const ranked = development.filter(result => result.candidate && retainsBaseline(result.summary, control) &&
        compareQuality(result.summary, control) < 0)
        .sort((a, b) => compareQuality(a.summary, b.summary) || a.summary.p95Ms - b.summary.p95Ms ||
            a.summary.outputTokens - b.summary.outputTokens);
    const finalist = ranked[0];
    if (matrixComplete && finalist?.candidate) holdout.push(await evaluate("holdout", finalist.candidate));
    const check = holdout[1];
    const verified = Boolean(check && retainsBaseline(check.summary, holdout[0].summary) &&
        compareQuality(check.summary, holdout[0].summary) <= 0);
    const conclusion = !values.live ? "Offline baseline only." : !matrixComplete || (check && !check.summary.completed) ?
        "Incomplete comparison. Check the failed request before rerunning the live matrix." : verified && finalist.candidate ?
        `Best measured fit: ${finalist.candidate.model} / ${finalist.candidate.prompt}.` :
        "No fully successful candidate improved development quality and matched or improved holdout quality.";
    if (values.json) console.log(JSON.stringify({ development, holdout, conclusion }, null, 2));
    else {
        printSplit("Development", development);
        printSplit("Holdout", holdout);
        console.log(conclusion);
    }
    if (values.live && !verified) process.exitCode = 1;
}

await main();
