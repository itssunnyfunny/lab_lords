# Three-plan catalogue cutover — 2026-10-23

This is the October catalogue migration record. For a workspace already on PR 299 use the [current branch billing migrations and recovery procedure](independent-branch-rollout.md). The instructions below concern databases that still predate the October catalogue migration.

October status: implemented in the isolated `codex/billing-recovery` working tree. Prepared as focused review commits; not merged, deployed or applied to a shared database. Production inventory remains an operator prerequisite. This is a clean catalogue replacement, not grandfathering.

## Recovery for the failed October catalogue on the November upgrade

This is a separate, operator-approved path for the failed migration in [workflow 27](https://github.com/itssunnyfunny/lab_lords/actions/runs/49797327982). It targets the 56 completed migrations from [workflow 26](https://github.com/itssunnyfunny/lab_lords/actions/runs/40301010172), including both October 24 directories. That release reached main before the October 23 catalogue. The older clean-install migration remains unchanged.

The first log showed an aborted transaction. The retry reported Prisma P3009. Neither proves which condition failed. Review the original PostgreSQL error and migration logs privately. Stop on unfamiliar schema drift, permissions issues or incomplete rollback. Check the intended target, backup restore procedure and the [inventory](../../scripts/billing-three-plan-inventory.sql) on an approved snapshot. An unfinished migration masks other inventory blockers in the summary, so review the individual ledger counts. Keep all IDs, connection details and row images private.

### Operating procedure

Use **Production Prisma Migration** on the reviewed main commit. Use the direct PostgreSQL endpoint for the public schema. The existing production environment protections and database secret apply. The fingerprint identifies the inspected state and is not an authorization credential. The production operator remains responsible for approval.

1. Verify a restorable backup and rehearse with the same starting schema on a private clone. Hold application writers, billing jobs and webhook processing through the final schema and evidence checks. Retain inbound events for replay. Verify all provider modes, external mandates, cancellations, settlements and entitlement end dates independently. An inactive account alone cannot prove a settled mandate.
2. Enter `INSPECT_CATALOGUE` in **confirm**. This mode uses a read-only transaction. It checks the exact migration receipts, checksums, original enum, legacy plans and [obligations](../../scripts/three-plan-obligations.sql). For verified inactive test accounts only, **inactive_test_preferences** permits clearing an obsolete CUSTOM or AGENT_CONTROL future selection. Keep this setting identical through steps 3 and 4. Each affected organization must have its own terminal Test subscription. A claimable, active, undated or inconsistent owner trial blocks cleanup. The [cleanup checks](../../scripts/three-plan-inactive-tests.sql) also reject Live and unclassified provider evidence, including unlinked webhook and subscription history. A test account label or the absence of billing rows is insufficient. Copy the fingerprint from a fresh inspection of the intended endpoint.
3. Enter `RECOVER_CATALOGUE`, supply **fingerprint** and check **verified** only after completing the target, backup, writer and provider checks. The operation locks the affected tables and verifies the original fingerprint again. It archives original evidence, projects the current plan labels, and checks every retained row before committing. Only after rechecking the committed result under locks does it use Prisma's [manually completed migration procedure](https://www.prisma.io/docs/orm/v7/prisma-migrate/workflows/patching-and-hotfixing) to resolve this one catalogue receipt. It does not apply the later migrations.
4. Recheck migration status and review the pending SQL. Enter `RUN_PRODUCTION_MIGRATION` with the same fingerprint, setting and verification for the first deploy. The job rechecks the archive, obligations and public rows before applying the remaining migrations. Leave the fingerprint blank for a normal clean install or a later unrelated deploy. A supplied fingerprint always requires the matching private archive, database identity, endpoint, settings and reviewed code, even after branch initialization. Keep the writers paused between jobs. Do not run the two jobs concurrently or promote a schema-dependent build before verifying compatibility.
5. Verify the final migration status, row counts, original invoice totals and hashes, tenant ownership, branch agreements, unchanged trial dates, provider catalogues and cancellation history. Follow the [branch billing rollout](independent-branch-rollout.md) and remaining release checks below. Use the matching client and application. Restore held work under the existing replay controls. Pro sales and WhatsApp remain on hold.

### What changes

- The private schema `billing_catalogue_v1` holds the original JSON row images of the billing and webhook tables, offer grants, owner trial grants and the organization ID, owner ID and future selection for every organization. It also records the approval, failed receipt ID and time. Restrict this schema to the migration owner, include it in protected backups and never serve or log it. Mutation triggers reject subsequent inserts, updates, deletes and truncation. Retain the pre-cutover backup as independent evidence.
- Old internal PRO meant public Standard. The current tables project it as STANDARD. A BASIC label stays BASIC. A cleared obsolete test preference becomes unselected. The existing initializer then defaults a new branch selection to Basic. No selection authorizes payment. Existing amounts, term and provider IDs, receipts, payloads and hashes remain in place. The original plan labels and commercial snapshots remain in the archive.
- Old provider mappings and offers are deactivated. Terminal TEST subscriptions with no remaining obligations release obsolete organization slots. No user, subscription, trial, student, invoice or payment is deleted. The script does not issue provider calls, create replacement mandates, change settlement or start trials.
- Active or nonterminal subscriptions, remaining coverage, pending actions, open reviews, unfinished webhook processing and unresolved grants or invoices require separate reconciliation. Do not guess from the account's last login or clear these records to force a pass. A paid invoice needs a complete, elapsed period, a payment ID, a paid date, zero due and consistent positive invoice and paid amounts. If capture evidence exists, the amount, currency and captured status must agree. Reconcile missing or contradictory evidence with the provider before inspection. Never invent coverage dates or rewrite receipts. The existing transition guidance below still applies to live obligations.
- After cutover, an exact verified replay of a closed aggregate settlement under a different webhook ID can be acknowledged without another invoice, renewed access or an agreement change. A changed settlement or unexpected renewable mandate still needs review. If a paid invoice names a payment and the fetched payment omits its invoice ID, reconcile the mismatch manually. A separate authorization payment with no matching paid invoice still follows the usual authorization checks.

### Failure and restart

Keep writers and webhook processing paused throughout. Record the original inspection fingerprint and approval settings privately. Never edit Prisma history or discard the archive.

- **Before the archive commits** an error rolls back both the archive and the catalogue. Repeat inspection after resolving the cause.
- **After the archive commits** inspect again on the same reviewed commit and endpoint. If Prisma has no successful catalogue receipt, repeat `RECOVER_CATALOGUE` with the original fingerprint. This works whether the zero-step failure is still open or Prisma already marked that exact failure rolled back. The archive and live projection must still match. If Prisma recorded success, skip recovery and verify the deployment instead.
- **Between later migrations** review the completed receipts and retry step 4. The verifier accepts a contiguous sequence of reviewed checksums for the trial plan, enrollment history, branch agreement schema and aggregate coverage migrations. It checks for the original trials with Standard as the added tier, empty agreements and null agreement ownership on every historical billing row until initialization.

#### If a later migration has an unfinished receipt

1. Stop automatic retries. Privately review the exact migration name, checksum, SQL and server error. Keep the backup and the same operator hold. Rehearse the repair on a private clone first.
2. Prove whether the entire failed migration rolled back. For the rehearsed `20261125000200_preserve_aggregate_coverage` interruption, confirm the preceding agreement schema is complete and empty. Check that neither legacy coverage column, the coverage constraint and foreign key, the function `billing_check_carried_coverage`, nor the trigger `billing_carried_coverage` exists. Verify unchanged historical evidence and resolve the underlying fault.
3. **Only after verified complete rollback** have the authorized database operator follow [Prisma's failed migration procedure](https://www.prisma.io/docs/orm/v7/prisma-migrate/workflows/patching-and-hotfixing#failed-migration) on the verified direct endpoint. The rehearsed command for this specific receipt is `pnpm prisma migrate resolve --rolled-back 20261125000200_preserve_aggregate_coverage`. This retires the receipt and does not undo SQL. Never use this command on a different failure or mark incomplete SQL applied.
4. If effects are partial, committed without a success receipt or uncertain, stop for migration-specific reconciliation on a restored clone. Do not run the catalogue repair again. Once the rollback and receipts are verified, repeat step 4 of the operating procedure with the original fingerprint and settings. Verify every result in step 5 before resuming traffic.

Run `node tests/billing-verification/rehearse-catalogue-recovery.mjs` through the Windows launcher for the synthetic rehearsal. It needs the local `postgres:16-alpine` Docker image and creates its own empty, loopback-only instance. It tests the original failure, a cloned database, inactive Test eligibility, historical invoice checks, rollback, both interruption points during receipt resolution, a failed coverage migration, subsequent migrations and a repeat deployment. It cannot certify any production database or provider state.

## Commercial model

| Identity | INR / active branch / month | Entitlements |
| --- | ---: | --- |
| BASIC | 99 | Existing core operations |
| STANDARD | 299 | Core, staff/permissions, advanced branch/organization analytics, AI reports/drafts |
| PRO | 499 | Standard plus WhatsApp integration/automation |

At the October catalogue cutover, one organization plan covered every branch. The [current branch model](independent-branch-rollout.md) supersedes that runtime behavior. Existing billable-branch lifecycle determines quantity; pending activation, archived branches and scheduled removal retain their existing timing. No new student, seat, branch, message or usage limit is introduced. Student fees, anniversary generation, unpaid-dues handling, tax presentation, refunds and payment-method rollout policy are unchanged. Basic's simplified interface is a later phase.

The normal once-per-owner 30-day trial is explicitly STANDARD. Selecting or authorizing PRO alone does not grant Pro or a paid period. Exact, separately recorded replacement grants may grant the explicit target tier; they cannot lower remaining trial/paid access. Independently paid Pro is not reduced by an overlapping Standard trial. Payment retries and replacement grace retain their existing bounded policy.

WhatsApp requires PRO plus the existing permissions, enabled integration/delivery flags, provider mode/canaries, sender, consent, approved templates, budgets and readiness checks. Entitlement is not proof of availability or delivery. Public and application copy discloses setup/rollout conditions and does not promise unlimited messages. A queued message rechecks entitlement before provider dispatch, including after downgrade.

## Why migration is guarded

Old internal `PRO` means public Standard at 499; it must never silently become new Pro. Old Basic cost 299. Stored commercial snapshots, signed provider identities, action requests/hashes, invoices and unresolved provider writes must remain immutable.

`20261023090000_three_plan_catalogue` takes transactional table locks, rejects any row in the ten legacy billing/webhook tables listed in `scripts/billing-three-plan-inventory.sql`, and rejects obsolete AGENT_CONTROL/CUSTOM selections. On a commercially empty database it replaces the enum with BASIC/STANDARD/PRO and converts only non-commercial Organization.selectedPostTrialPlan PRO to STANDARD. It changes no operational records or trial dates. No existing migration is edited. Catalogue keys are version 2 and include mode, tier and exact terms.

This migration intentionally refuses even closed historical billing rows and old unused mappings. Do not delete billing evidence to make it pass. It is not approved for a populated billing ledger. Retaining the guard is preferable to reinterpreting immutable receipts or orphaning unresolved operations.

## Inventory and finite transition

An authorized operator must run the checked-in read-only inventory on an approved snapshot, then the intended deployment database under the release window. It returns per-table counts and exact affected IDs (no contacts, tokens or raw webhook bodies), selected-plan scope, subscription states by mode and provider-action states. Record database identity, snapshot timestamp and deployed revision with the private evidence. The agent did not access Production or infer it is empty.

If all ten billing/webhook tables are empty and selections are BASIC/PRO/null, the checked-in transaction is the complete data transition. Pre/post acceptance: every billing table remains zero; user/organization/branch/student/payment/trial counts are identical; only selected PRO becomes STANDARD; enum labels are exactly BASIC/STANDARD/PRO. Inspect provider-side obligations separately: a locally empty ledger does not prove the Razorpay account has no live mandates.

If any local or provider live obligation exists, stop the release. Produce a finite per-organization register linking source subscription, invoice IDs, paid-through boundary, pending change, action receipt, candidate mandate and intended new tier. Reconcile unknown writes by reads on the old release; never repeat a provider write to clear the register. Resolve or explicitly retain each manual-review case; preserve paid access until its verified boundary. Schedule new catalogue authorizations under customer consent without overlapping charges. Archive the old ledger with its old catalogue semantics and immutable payloads in an audited, readable history store before a separately reviewed one-time migration can switch canonical pointers. The recovery for closed history above does not authorize a transition for outstanding obligations. No automatic data wipe, forced mandate cancellation or default repricing is supplied.

Local inspection found a populated **Test-only** old fixture: 6 subscriptions, 9 changes (2 scheduled, 1 confirmation-timeout failure, 1 manual-review failure), 3 invoices, 14 history rows, 7 provider actions, 17 audit rows, 2 plan mappings and 2 provisioning rows. It remains on the old schema and was read only. Do not restart the old real-checkout harness with this new catalogue. Its 2026-10-22 payment evidence is historical, not proof of new-price checkouts.

## Provider mapping and environment

Razorpay Plans are immutable. New keys are `razorpay-plan:v2:{TEST|LIVE}:{BASIC|STANDARD|PRO}:INR:{9900|29900|49900}:monthly:1`. Never reuse a v1 PRO mapping based only on its 49900 amount. Subscription quantity multiplies the monthly unit amount; no new yearly plans or discounts are introduced.

The Test-only `tests/billing-verification/prepare-three-plan-test.ts` prepares and reads back plans through the production catalogue service with a local journal store; it refuses Live credentials and has no subscription/payment/database mutation interface. The three Test plans were created and read back at exact amounts, INR, monthly interval 1; a second read reused each identity. IDs are in the local ignored `test-results/billing-verification/three-plan-test-mappings.json`. Application database mappings must still be provisioned in the deployment database. The local journal is evidence, not deployable DB state.

Environment names: RAZORPAY_MODE, RAZORPAY_KEY_ID, RAZORPAY_KEY_SECRET (or explicit RAZORPAY_TEST_KEY_ID/RAZORPAY_TEST_KEY_SECRET in the Test helper), RAZORPAY_WEBHOOK_SECRET and existing rotation aliases, RAZORPAY_BILLING_WRITES_ENABLED, RAZORPAY_MULTI_METHOD_SUBSCRIPTIONS_ENABLED. Existing WhatsApp flags/readiness remain independent. No secret or environment file changed. No new variable is required.

## Original empty-ledger deployment sequence and recovery

1. Review and commit the complete recovery + catalogue diff on the isolated branch; merge only when authorized. Preserve the old audit as dated evidence.
2. Complete the inventory and provider obligation register. Hold billing writes, webhook processing and billing/WhatsApp workers during the schema/application transition; preserve incoming verified delivery for replay. Take a restorable snapshot. Do not run old application code against the new enum.
3. Apply the new migration only after the empty-ledger precondition is proven. Run exact pre/post count and selection checks. Deploy the matching generated Prisma client and application together. Never use schema push or edit migration history.
4. Provision and fetch-validate separate Live v2 plan mappings in that database using the production catalogue service under approved Live configuration. The service verifies amount/currency/period/interval and durable provisioning identity. On the first local attempt it also scans exact v2 provider notes, so pre-created plans are adopted rather than duplicated. Live mappings are not prepared by the Test-only helper.
5. Before opening sales, perform an authorized deployment smoke check of sign-in, all three prices, one exact checkout/verified invoice, recovered authorization, subsequent plan change, trial/grant distinction, all server feature gates and webhook/reconciliation delivery. Test evidence here does not certify Live onboarding, future bank settlement or actual WhatsApp readiness.
6. Enable billing and provider/webhook workers with the mode-specific catalogue and verified webhook; watch unknown provider receipts, mismatched amounts, duplicate callbacks and entitlement transitions.

If a precondition fails, the SQL transaction rolls back without enum or row changes. Resolve Prisma's failed migration entry only after verifying that rollback; do not mark it successful. Before any new v2 billing record exists, rollback may restore the pre-release snapshot and matching application with external writes still held, then replay retained webhook evidence. Once any v2 authorization/payment exists, use a reviewed forward repair: never downgrade the enum or rewrite provider identities. Keep paid facts and uncertain action holds intact.

## Evidence boundaries

Deterministic suites cover production services with a verified disposable PostgreSQL database and synthetic providers. Browser fixtures exercise production billing components with synthetic API/Checkout responses. Actual Razorpay Test evidence proves plan creation/readback, initial paid card checkouts at all three new prices, and authenticated replacements Basic→Standard, Standard→Pro and Pro→Basic. Recovery re-entry and same-key replay preserved the original invoices and source periods without provider writes. Other directions, newly injected lost-response recovery and fresh post-undo mandates were not executed against the new catalogue. Future renewal/cutover, public webhook delivery, Live payment and real WhatsApp delivery remain unverified; see the final audit.

Official references: [immutable Razorpay plans](https://razorpay.com/docs/payments/subscriptions/create-plans), [subscription update restrictions](https://razorpay.com/docs/payments/subscriptions/update). Domestic-card plan/quantity changes continue through replacement mandates; no new native card update is inferred safe.

## Hosting and schedule registration

The original Hobby Cron Jobs deployment rejected the sub-daily jobs. The current release uses four named Vercel Schedules and leaves WhatsApp unscheduled. Follow the [branch billing schedule inventory and recovery procedure](independent-branch-rollout.md#scheduling-and-recovery).

### Inventory handoff and stop conditions

`scripts/billing-three-plan-inventory.sql` now ends with a `cutover_readiness`
JSON row from the same read-only repeatable-read snapshot as its existing
private affected-ID inventory. It includes schema labels, all ten ledger
counts, obsolete selections, unfinished migration count, old PRO selections,
and operational/trial row counts. Lock and statement waits are bounded to 3
and 30 seconds respectively. Timeout, missing tables or any SQL error means no
valid report; never treat partial output as a pass.

An authorized operator may later run it using a private PostgreSQL service
configuration on an approved snapshot first, with `psql -X -v ON_ERROR_STOP=1
-f scripts/billing-three-plan-inventory.sql`, retaining output privately. Do
not paste database identifiers, affected IDs or connection settings into a
public PR. No production connection is authorized by this document.

| Result | Required action |
| --- | --- |
| `EMPTY_LEDGER_PRECONDITION_MET` | Data precondition only; finish every external gate below. It is not release approval. |
| `BLOCKED_LEGACY_LEDGER` | Preserve all history. Check eligibility for the closed-history procedure above. Reconcile outstanding obligations separately. |
| `BLOCKED_OBSOLETE_SELECTION` | Obtain explicit owner choices for old AGENT_CONTROL/CUSTOM selections before migration. |
| `BLOCKED_MIGRATION_HISTORY` | Inspect the original error. For the exact failed October history use the recovery procedure above. Stop for any other failure. |
| `BLOCKED_SCHEMA_REVIEW` | Verify schema lineage and migration history against the intended release. |
| `ALREADY_V2_DO_NOT_RERUN` | This is not a legacy cutover target. Check deployed revision and migration history; do not rerun the enum migration. |

The report always returns `releaseAuthorized: false` and
`providerObligationsVerified: false`. A local empty ledger cannot establish
that Razorpay has no live mandates. Even an empty snapshot needs verified
migration history, a restorable backup and a fresh inventory during the held
release window; concurrent changes after the snapshot invalidate its release
use. The migration's own locked guard remains authoritative.

### Remaining evidence and responsibility

| Gate | Prepared evidence | Still required before release |
| --- | --- | --- |
| Hosting/scheduler | Four named schedules in vercel.json | Inspect registration after promotion and verify WhatsApp remains on hold |
| Schema/data | Guarded migration; historical clean/blocked rehearsal; seven new inventory checks on a fresh local DB | Authorized snapshot/target inventory, migration lineage, restorable backup and hold/drain proof |
| Provider obligations | Test checkout/replacement evidence already retained | Operator's private Live obligation register, including mandates outside the local ledger |
| Populated ledger | Release-stop policy and finite-transition requirements | Separate migration/compatibility design if any legacy rows or provider obligations exist |
| Live catalogue | Exact v2 catalogue keys and verification contract | Authorized Live mapping provisioning/readback in the intended DB; no Test mapping reuse |
| Runtime release | Existing isolated regression, build and browser evidence | Authorized webhook/renewal/cutover checks, and deployment smoke evidence |

The private obligation register must identify organization, provider mode,
source/candidate subscription, old catalogue terms, invoice/payment evidence,
paid-through boundary, pending change/action state, proposed target tier,
consent status and resolution owner. Record evidence references and unresolved
items rather than reconstructing billing facts or inferring consent. Until this
register is available, a populated-ledger migration cannot safely be specified
or claimed complete. None of these external gates was exercised in this task.
