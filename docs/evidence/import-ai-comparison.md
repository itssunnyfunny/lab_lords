# Import assistant model comparison

Local evaluation on 30 November 2026, on the `codex/openai-import-assistance` branch based on `77630b99`.

## What the comparison measures

Sixteen invented worksheets cover student registers, fees and receipts, shifts,
seat assignments, Hindi and Hinglish labels, private headers and ambiguous
identifiers. Two drafts check whether preparation can reuse a prior shift
answer and abstain when answers conflict. Every worksheet has two sample rows.
The fixtures hold the expected fields and shift proposals outside the model input.
[Worksheets and expected decisions](../../scripts/fixtures/import-mapping-cases.ts)

Each of the eight development sheets and eight holdout sheets is evaluated
in its original order and with both the rows and columns reversed. This yields
72 development and 66 holdout column decisions over 69 distinct columns.
These paired orders test sensitivity to arrangement. They are observations of
the same sheets, so the counts do not represent 138 independent examples.
The server first resolves familiar headers locally. Model comparisons also
score the 32 development and 44 holdout decisions left for assistance.

The direct prompt uses masked samples and reserved target fields. The contextual
prompt adds structural profiles and instructions for distinguishing similar
fields. The few-shot prompt adds worked examples, including cases that need
manual review. All three use the same schema, application validators and
15-second preparation deadline.
[Prompts](../../importing/ai/prompts/openai-import-mapping.prompt.ts)

The benchmark selects using the development split, then checks the finalist
on the held-out sheets. It counts wrong non-ignore assignments, missed fields,
extra or missed shift proposals, and columns still requiring review. Selection
requires an improvement over local rules on development and preserved quality
on holdout. Latency and then output tokens break ties. The report also includes
input tokens and individual decisions. The selections apply to these synthetic
registers and the project’s available models.

## Local rules before and after

| Rules | Development correct | Wrong assignments | Holdout correct | Wrong assignments |
| --- | ---: | ---: | ---: | ---: |
| Original rules at `77630b99` | 44/72 | 4 | 38/66 | 4 |
| Revised rules | 60/72 | 0 | 48/66 | 0 |

The original matcher could assign a guardian's phone to the student or treat
an amount due as a payment received. The revised matcher reserves those
destinations for student and collected-payment headers. It also distinguishes
shift names from start and end times, and recognizes common Hindi labels
locally. Remaining ambiguities are available to the operator.

## Live model and prompt selection

All six combinations completed their 14 development requests. The standard
roster was resolved locally in both orders. Each row below measures the first
matrix, before the follow-up Hinglish rule change. All six recorded zero wrong
field assignments and zero extra shift proposals.

| Model | Prompt | Correct / 72 | Columns needing review | Missed shift proposals | p95 per request | Input / output tokens |
| --- | --- | ---: | ---: | ---: | ---: | ---: |
| GPT-6 Luna | Direct | 72 | 20 | 0 | 7.81 s | 8,204 / 2,796 |
| GPT-6 Luna | Contextual | 72 | 20 | 0 | 3.42 s | 11,808 / 2,775 |
| GPT-6 Luna | Few-shot | 71 | 21 | 0 | 10.25 s | 13,376 / 2,892 |
| GPT-5.4 mini | Direct | 71 | 21 | 0 | 4.46 s | 8,204 / 3,628 |
| GPT-5.4 mini | Contextual | 72 | 20 | 1 | 10.78 s | 11,808 / 3,407 |
| GPT-5.4 mini | Few-shot | 72 | 20 | 0 | 5.24 s | 13,376 / 3,205 |

**GPT-6 Luna with the contextual prompt** won the latency tiebreak among
combinations with full field and shift accuracy. On the first holdout run,
it matched 59/66 decisions, compared with 48/66 for local rules, with zero
wrong assignments and 4.72 s p95 latency. Correctly suggesting that an
unsupported column be ignored counts as correct, and still requires the
operator to confirm that choice.

## Follow-up and independent confirmation

Six holdout misses came from three Hinglish headings whose meaning disappeared
after masking. We added local matches for explicit student-name, admission-date
and monthly-fee labels. Replaying the selected pair scored 65/66 on those
same sheets, against 54/66 for the updated local rules. Development scored
71/72 on replay. Across both splits the replay had zero wrong assignments.
The replay is a regression measurement on previously seen examples.

Five further worksheets were written independently of those outputs. The
selected model and prompt were fixed before testing. The five sheets cover
25 labeled columns. Both input orders and two trials give 100 decisions.
The model-assisted workflow matched **94/100**, compared with **60/100** for
the deterministic control repeated over the same inputs. On the 76 decisions
eligible for assistance, it matched 70. It made zero wrong assignments. Six
decisions were left open across the repeats, including mixed Hindi/English
name and date headings and `Shift title`. The 16 provider calls used 17,968
input and 6,220 output tokens with 5.86 s p95 latency. Four clear worksheet
runs needed no provider call.
[Confirmation worksheets](../../scripts/fixtures/import-mapping-confirmation.ts)

Examples from the selected-pair replay show how the suggestions appear in
the draft. Confidence is the model's reported score, not a probability estimate.

| Worksheet header | Draft decision | Confidence | Operator action |
| --- | --- | ---: | --- |
| Time / Start | `shift.startTime` | 86 | Review the proposed mapping |
| Time / End | `shift.endTime` | 86 | Review the proposed mapping |
| Guardian Mobile | `ignore` | 40 | Choose a field or confirm ignore |
| Student Status | `ignore` | 95 | Confirm ignore |

## Reproduce the comparison

Run these commands from the repository root. The live run uses the local
OpenAI project key and sends only the masked synthetic inputs. A complete
matrix includes two models, three prompts and both arrangements.

```sh
pnpm benchmark:import-ai --example transposed-time-labels
pnpm benchmark:import-ai --live --models gpt-6-luna,gpt-5.4-mini --prompts direct,contextual,few-shot
pnpm benchmark:import-ai --live --confirm-only --models gpt-6-luna --prompts contextual --repeats 2
```

Use `--example <worksheet-id>` to inspect field decisions and `--json` for
the full report. `--repeats 2` repeats the live trials while preserving
the local comparator. The CLI reports an incomplete matrix or a candidate
that fails the acceptance criteria with exit code 1.
[Benchmark implementation](../../scripts/benchmark-import-ai.ts)

## Branch verification

| Command | Result |
| --- | --- |
| `pnpm exec vitest run --config vitest.unit.safe.config.ts tests/unit/importing tests/unit/api/import tests/unit/lib/importFeature.test.ts` | 467 passed across 67 files |
| `pnpm exec playwright test --config tests/shared-system/playwright.config.ts guided-family.spec.ts --grep 'import assistant\|import review'` | 8 passed at four viewport widths, using local fixture fonts |
| `pnpm exec vitest run --config vitest.unit.safe.config.ts tests/unit/importing/import-template-workbook.test.ts tests/unit/lib/localization.test.ts` | 9 passed |
| `pnpm exec tsc --noEmit --incremental false` | Passed |
| `pnpm lint` | Passed with two unused-directive warnings in generated workflow and coverage files |
| `pnpm exec node scripts/verify-offline-build.mjs` | Production build and both import workflow manifest entries passed with public fonts accessible and external business providers disabled |
| `pnpm exec node tests/shared-system/check-presentation.mjs HEAD` and `git diff --check` | Passed |

A live application smoke check invoked `mapImportColumns` with the normal
local server settings and a synthetic timetable. The configured model
returned an accepted shift end-time suggestion. The upload and review
browser checks used synthetic fixtures. These changes require no database
migration. See the [upload and review evidence](../redesign/page-family-migration.md)
and [operator settings](../production-runbook.md#openai-import-assistance).
