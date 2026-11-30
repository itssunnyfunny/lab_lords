# OpenAI for reviewed import mapping

- Status: Proposed
- Date: 2026-11-30
- Deciders: Pending
- Supersedes: None
- Superseded by: None

## Context

The import service matches familiar spreadsheet headers locally. Messy column
labels can still require interpretation, as can an unresolved shift group with
a previous owner-confirmed answer. Adding a provider changes who processes that
evidence and introduces another source of latency, expense and failure.

## Proposed decision

Allow operators to select OpenAI for import assistance through server
configuration. After the local pass, the service sends one bounded Responses
request for the unresolved evidence. The selected model produces structured
column suggestions and can identify an existing shift answer by its opaque
aliases. The application checks alias membership, target eligibility, confidence
and duplicate fields. Each shift proposal must match an uncontradicted answer
and a choice in the authorized branch.

Choose the model and prompt using labeled synthetic development and holdout
worksheets. Evaluate wrong assignments, missed fields, outstanding reviews,
shift proposals, token usage and latency across input orders. Deployment
settings are explicit so operators can reproduce a tested combination.

## Alternatives

Local mapping and manual review are the control for the comparison and the
recovery path for failed requests. Gemini is the existing default and remains
available through configuration. Sending whole spreadsheets would disclose
student and billing records beyond the reviewed structural context. Calling
both providers for each sheet would expand disclosure and incur two sets of
charges.

## Security and operational impact

OpenAI receives sanitized positional header aliases, masked cell shapes,
reserved target fields and, depending on the selected prompt, structural
counts and branch summaries. Guided drafts can include opaque group and
answer relationships. Credentials stay on the server. Requests set
`store: false` and specify a strict output schema. The import service falls
back locally on timeout, unavailable service or unusable output. The existing
revision check, operator review, authorization and immutable plan govern
publication and execution. See the [security requirements](../../SECURITY.md)
and [import invariants](../domain-invariants.md#imports-and-ai-boundaries).

## Rollout and rollback

Use synthetic worksheets to verify the chosen project, model availability,
quality and latency. Customer use requires the existing operator review of
processing purpose, consent, retention and region. Set the provider back to
Gemini and restart the server to route subsequent analyses back to Gemini.
The selection uses existing staged data and run records. See the
[operator instructions](../production-runbook.md#openai-import-assistance).

## Evidence

- [Mapping and fallback](../../importing/ai/import-column-mapper.ai.ts)
- [OpenAI request and output contract](../../importing/ai/openai-import.client.ts)
- [Privacy and provider regressions](../../tests/unit/importing/openai-import-mapping.test.ts)
- [Synthetic comparison and selection](../../scripts/benchmark-import-ai.ts)
