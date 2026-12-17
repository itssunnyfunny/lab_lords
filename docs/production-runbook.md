# Production runbook

## Pro sales and WhatsApp hold — 16 December 2026

Ship the plan selectors, server checks, [WhatsApp hold](../lib/whatsappRelease.ts)
and [schedule configuration](../vercel.json) together. This change requires
no migration or new environment setting. Basic and Standard remain available.
Verify Pro says “Coming soon” and new Pro trials, selections and checkouts
are blocked, including direct requests and old links. Existing grants,
authorised mandates, verified settlements, signed callbacks and cancellations
retain their original terms. Review outstanding provider-side authorisations
and already issued payment links separately. A release cannot revoke them.

The [four core schedules](#vercel-schedules) run independently of WhatsApp.
Defer the WhatsApp activation and provider readiness steps below to a separate
release. Leave flags and canaries off for unused integrations. Where signed
callbacks already exist, preserve their configured ingestion for delivery
status and opt-outs. Verify prior workers have drained, retain unresolved
provider and budget evidence, and arrange continued retention review if
historical job records exist. The scheduled WhatsApp maintenance pass is
also suspended.

Prefer a forward repair. Rolling back to an earlier release can reopen Pro
sales and restore the former schedules. Before such a rollback, hold checkout
and WhatsApp writes, check schedule compatibility and recheck effective
controls after promotion. Preserve verified provider history.

## Single import workspace — 30 November 2026

Ship the matching upload screen, session workspace and services together.
Eligible branches can start importing as soon as this release serves traffic.
Configure `IMPORT_MAX_PLANNED_MUTATIONS` before releasing reviewed commits.
The former `IMPORT_V2_ENABLED` setting has no effect on this release and can
be removed from its environment. Unmarked and November 3 drafts open as
read-only history. To continue, start a new import
from the source, review the current setup and confirm the plan. If an earlier
run imported some rows, check its recorded results and upload only the
outstanding rows. An already-admitted commit can finish or replay from its
ledger. The change requires no data migration or new environment setting.

## OpenAI import assistance

For local testing, use the OpenAI Developers key picker to save a project key
as `OPENAI_API_KEY` in the ignored `.env.local`. Set `IMPORT_AI_PROVIDER=openai`
in the server environment and restart the application. `OPENAI_IMPORT_MODEL`
selects a Responses model with Structured Outputs. `OPENAI_IMPORT_PROMPT`
accepts `direct`, `contextual` or `few-shot`. The locally tested defaults are
`gpt-6-luna` and `contextual`. An unrecognized prompt setting leaves unresolved
columns for manual review. Analytics and reports use their existing provider
configuration. The benchmark uses synthetic inputs. Authorized users can
stage uploads on writable branches. Compiling a plan requires a positive
`IMPORT_MAX_PLANNED_MUTATIONS`.

Run `pnpm benchmark:import-ai` for the network-free control. With a configured
project key, `pnpm benchmark:import-ai --live` sends only synthetic masked cases
to OpenAI and incurs API usage. See the [comparison method and results](evidence/import-ai-comparison.md).
In a local import, review the proposed fields, edit or ignore unresolved columns,
then preview the import. Retry a failed preparation within the existing pass limit
or finish the column choices manually.

Before enabling OpenAI for customer imports, complete the existing Import V2
provider processing, consent, region and retention review for the selected project.
The request sets `store: false`. Project-level data controls also apply.
Restore `IMPORT_AI_PROVIDER=gemini` and restart the server to switch future
analyses back. Staged work, confirmed plans and runs use the existing data model.

## Locker rental rollout

Apply `20261201070000_locker_rentals` before deploying readers that join locker information to fees. Regenerate the Prisma client. The migration creates empty inventory and rental tables, composite tenant foreign keys, a partial unique open-rental index and the `LOCKER_RENT` fee type. No backfill, provider setup, environment switch or recurring job is required. Verify a free handover and an itemized paid handover at an approved pilot branch. After rent data exists, keep compatible readers and the financial tables in place during rollback. Disable the issuing workflow or roll forward while keeping fee and receipt history readable.

## Student self check-in

Deploy the invitation controls and desk handler together. A desk `REVOKE`
request must include `expectedStatus` from the confirmation. Use `pending`
to cancel an invitation or `linked` to remove member access. Older tabs
without this field receive HTTP 400 and must reload. If a student accepts
while cancellation is open, expect HTTP 409 and a refreshed linked status.
Check the account still works. Never retry a cancellation as an unlink.

Apply `20261201100000_student_self_attendance` before deploying the matching generated client and app. It adds two initially empty tables and a default-false member check-in marker on visits. Existing check-in and audit history stay valid. Deployment uses the existing Clerk configuration and no new provider, credential, cron or environment key.

Pilot with a writable Standard or Pro branch and a library web address reachable from the test phone. In Attendance, have a manager choose **Link a student**, verify the student at the desk and issue a private invitation. On the phone, sign in and claim the invitation. Open **Show reception QR**, scan it and confirm entry. Verify the arrival time on the phone, then scan again and confirm departure. Review the recording method and both times in the student's recorded visits. Rotate the code, revoke the link and check the previous code and account cannot start a new visit. Retain staff-assisted attendance throughout. To roll back, deploy the prior app and retain the additive migration and evidence. Previously closed visits and received command receipts remain valid. Never log, copy to diagnostics, or publish invitation or reception fragments.

## Branch expense register rollout

Apply `20261201140000_branch_expenses` and generate the matching Prisma client before deploying the expense pages, commands and CSV endpoint. Existing branches begin with an empty expense register and retain dated fee collections. No environment setting or data backfill is required. For rollback, withdraw the new routes and links together and retain the additive table and recorded financial evidence.

## Independent branch agreements — 25 November 2026

Follow [branch billing operations](billing/independent-branch-rollout.md) for the forward migration, repeatable tenant-scoped initialization, authenticated jobs, provider setup and recovery.

## Account navigation compatibility - local, 6 November 2026

Ship Account routes, shared navigation and legacy redirects together. No schema, migration, environment variable or provider configuration change is required. Keep `/org/[orgId]/billing` and its processing route: stored operation/provider return URLs may use them. Account processing continues to use existing owner-authorized APIs and durable operation state. Rollback is the matching application revision; do not rewrite subscriptions, preferences, operation return paths or callbacks. Validate workspace -> Account -> Billing -> workspace, including a legacy billing URL. Local validation uses an exact-identity-checked disposable Docker database; see `tests/account-navigation/local.mjs` and [review](redesign/unified-account-review.md), never shared data.

## Import decision correction compatibility — local, 5 November 2026

No schema, migration, package or application environment change is required.
Existing JSON drafts may carry payment-choice provenance and bounded configuration
correction receipts. Ship the matching UI, routes and services together.

Proposed additions wait for final import. The separate "Confirm correction to
existing setup" action changes existing branch records immediately after an
impact-bound preview and serializable replay-safe write. Draft revisions advance
atomically. If revalidation is interrupted, old plans remain fenced; retry the
same correction or refresh the import review. Never recreate seats to recover a
rename, erase history, or reuse a stale plan. Timing-price corrections do not
rewrite recorded payments. Existing V2 rollback/drain requirements still apply.

## Complete setup imports — 5 November 2026

No schema migration, package change or new environment variable is required.
The server-side mutation limit applies to reviewed plans. New uploads
are marked `GUIDED_SETUP_V2`; older sessions and onboarding pending-command
receipts keep their existing policy and meaning. Optional setup/assignment review
fields are stored in existing JSON columns. Deploy matching UI, API, compiler and
Workflow artifacts together after the existing release checks.

For rollback, stop new starts and drain/cancel active work using the existing
ledger controls. A pre-change binary does not understand the V2 explicit seating
policy: retain the compatible reader/executor for marked drafts and saved plans,
or keep those sessions unavailable until a compatible version is restored.
Never remove successful operation evidence or reinterpret marked drafts with the
older compiler. Onboarding payload keys/hash versions have not changed.

Local evidence and isolated-database reproduction are in
[the owner setup review](redesign/owner-setup-import.md). This change does not
authorize Production operations, release, merge or provider calls.

## Guided current-month imports — 3 November 2026

No new migration or application environment setting is required. The positive
plan mutation cap still applies. Only newly marked
sessions adopt the simplified policy; old drafts and frozen active/terminal
plans retain their interpretation. Current-month boundaries persist on the
student even without an immediate payment. Business-date changes require a new
review before a new commit; active runs keep their frozen dates and outcomes.

For rollback, hold new import requests at ingress and drain or explicitly cancel active
runs through the existing ledger controls before changing application versions.
Do not reinterpret marked drafts with older payment compilation code: retain
staging and successful operation evidence and re-review with a compatible
version. Never reverse domain writes by deleting the run history. The connected
browser fixture and exact local validation are described in the
[implementation record](redesign/import-guidance.md). Production release,
provider approval and owner visual acceptance remain separate.

The completed guided UI adds optional held-fee and deferred-seating counts to
new immutable JSON plan snapshots; no schema migration is needed. A cached review
without those counts asks the owner to refresh it explicitly, advancing the draft
revision and compiling a new review. This does not rewrite historical plans or
started runs. Saved fee totals use successful payment ledger items and their
original reviewed outcomes; today's balances remain owned by Fees. See the
[full-workspace verification record](redesign/import-workspace-review.md).


## Explicit onboarding trial plan — 2 November 2026

On 2 November the legacy Cron Jobs configuration exceeded the Hobby plan's
daily limit. The deployment was rejected before compilation. The branch billing
release configures named Vercel Schedules. See the [current scheduling
procedure](#vercel-schedules) for the active jobs and the WhatsApp hold.

`20261102120000_explicit_owner_trial_plan` adds non-null
`OwnerTrialGrant.trialPlan` using the existing SaasPlan enum, default STANDARD.
Historical grants keep Standard regardless of post-trial preference. It changes
no dates, paid subscriptions, provider evidence, operational records or seeds.
Apply the additive migration before the matching generated Prisma client and
application through a separately authorized release. Preserve a restorable
backup and compare grant counts, statuses, dates, preferences and billing facts.
The local migration test covers ACTIVE, EXPIRED, REVOKED and AVAILABLE historical grants.

Keep client/server versions together: new trial selections require the new
server, persisted tier and V2 hash. Old clients and frozen V1 receipts remain
supported by the new server and retain Standard. Drain old onboarding writers
before exposing new tier choices. Basic import uses the shared mutation
limit; there is no new environment variable, schedule, provider
integration or automatic provider write.

Before exposing new non-Standard grants, an application rollback may retain the
new column. Once Basic/Pro trials exist, an older Standard-only resolver would
change promised access: keep the tier-aware resolver or forward-fix with new
creation held. Never drop the column, reinterpret preferences, reset dates or
delete grants/receipts to make a rollback pass. Existing paid settlement,
replacement and expiry rules remain authoritative. Local tests and this PR do
not authorize production migration or deployment.

## Audit closeout migration handoff — 25 October 2026

The [audit closeout](audits/audit-closeout-2026-10-25.md) records the two additive
membership/history and allocation-recovery migrations and local compatibility
evidence. A separately authorized release must drain old writers and in-flight
draft publishers before migration/application cutover. Generate the matching
Prisma client. Old binaries cannot safely write terms after terminal statuses or
new revisions are used; retain receipts/history and prefer forward recovery.
Refresh cached browser clients at cutover: allocation-change PATCH requests now
carry the branch ID and a stable UUID `Idempotency-Key`. Old clients cannot safely
retry a committed change. Keep matching client/server versions together.
No Production operation is authorized here. Read-only dues, historical cohorts,
GA settings/receipt and provider/import release gates remain explicit boundaries.

This runbook covers the repository-owned procedures for operating Lab Lords. It
does not grant access to Production and does not replace provider dashboards,
database recovery documentation, or an approved incident-response policy.

Last reconciled with the repository: 2026-09-05 (hardening additions; older operational evidence remains dated).

## Public analytics URL safety — application change pending external verification

The application now initializes its Google Analytics tag only after routing
reaches a known public page. Its explicit page views and accepted-consent custom events use
allowlisted public paths without queries, fragments, or referrers. It supplies
safe URL/referrer defaults before the tag configuration. Do not infer that this
alone proves all provider-generated events are safe: a tag loaded on a public
page can remain mounted while client navigation reaches an invite or sign-in
return URL.

Before treating the invitation-token finding PS-01 as closed in any environment
with a measurement ID, an authorized analytics owner must inspect that web data
stream's Enhanced Measurement configuration. Disable automatic page changes
based on browser history and inspect enabled search, form and outbound-link
measurements, or provide equally strong evidence that their generated events
contain no dynamic path token, encoded return URL, query, or referrer. A support
`mailto:` link may include user-entered report details.
Google documents that `send_page_view: false` does not disable those history
events: [page-view measurement guidance](https://developers.google.com/analytics/devguides/collection/ga4/views).
Use a synthetic invitation token in an isolated browser, visit directly and
from a public page under unknown, rejected and accepted consent, and inspect
outgoing requests and any available provider TEST/debug view. Preserve the
current cookie-choice behavior. This repository change does not edit the GA
property, deploy a new tag, or establish whether the deployed stream has
Enhanced Measurement enabled. If external settings cannot be verified, keep
PS-01 open and do not claim that an offline unit/build result proves telemetry
safety. No database migration, new environment variable, or provider write is
needed for the application-side change.

## Dashboard operations additive migration — 2026-09-27

`20260927120000_dashboard_operations` adds seven empty operational tables and
nullable RenewalFollowUp.completedAt, with no backfill, existing financial
mutation, environment variable, cron or external provider. Apply the migration
before serving the matching application through the established separately
authorized release procedure. Local implementation does not grant Production
access, push or deployment authority.

Before/after inventory must show unchanged existing student, payment, receipt,
allocation, attendance and audit rows/totals; initially empty DashboardSettings,
AttendanceExpectation, MembershipTerm, OccupancySnapshot, DashboardTask,
DashboardNotificationState and DashboardEvent; null completion dates on retained
follow-ups; one new finished migration; validated scoped foreign keys/checks;
and immutable event/snapshot triggers. Actual counts belong to the authorized
operator's evidence, not guessed documentation. The isolated local connected
verification report records its own new-database migration evidence.

Rollback retains the additive tables and new evidence, and may return only to a
collection-compatible application. Never delete snapshots/events/receipts or
reset fees. See [dashboard operations](ai/dashboard-operations.md) for safe
defaults, coverage limits, permission mapping and detailed semantics.

## Personal language preference migration (2026-09-12)

`20260912120000_user_display_languages` adds non-null `User.interfaceLanguage`
and `User.documentLanguage`, both defaulting to `en`, with check constraints for
`en`, `hi` and `hinglish`. Use the established release workflow: apply this
additive migration before deploying the application that reads these fields,
and regenerate Prisma Client as part of the normal build. Existing profile and
communication preferences are preserved. No financial, attendance, receipt,
messaging or AI history is backfilled or rewritten.

After release, verify personal choices survive refresh and branch navigation;
check independent users, a read-only branch, a mid-form switch and a Hindi
receipt with explicit document language. Provider templates and outgoing
communication language must remain unchanged. No new environment variable,
service, cron, feature flag or special Preview database is required.

For rollback, deploy the previous application and retain the additive columns
and saved preferences. Dropping columns is unnecessary and loses user choices.
This localization work applies migrations only to its disposable local test
database; it does not access or migrate Production. Implementation and glossary:
[localization guidance](localization.md).

## AI ownership and inbound identity migration handoff

### Subsequent operational tenant migration

`20260905170000_scope_operational_relationships` adds scoped payment/student,
resolution/payment, audit/payment, draft/student and fee-source keys, plus
MultiShiftComponent.branchId and scoped bundle/shift keys. Before approved
deployment, stop/drain affected writers and execute the seven count predicates
from the migration's preflight as read-only SELECTs. Record counts separately
for Payment, PaymentResolutionEvent, AuditLog, MessageDraft, each Student fee
source and MultiShiftComponent. Every inconsistent-reference count must be zero;
otherwise hold for reviewed repair. No row is deleted or guessed.

Record each table's total row count, nullable draft-student count and component
count before and after. The migration locks all affected tables, verifies both
component parents agree, derives only component branch IDs, installs its keys
and commits atomically. All row totals and historical values must remain equal;
component branch/null/mismatch counts must be zero. Verify all seven scoped
relationship families through pg_constraint.convalidated and direct synthetic
mixed-parent rejection in an isolated target before promotion.

New nested component writers inherit branchId via Prisma's composite relation;
old writers do not provide it. No old/new writer overlap is supported. Apply the
migration and matching generated client before resuming traffic. Preserve the
previous MultiShift active-component edit guard and fee-update behavior.

The draft FK uses PostgreSQL's `ON DELETE SET NULL (studentId)` column subset to
preserve branchId. Prisma represents SetNull but cannot express the column list;
its validation warning is expected. Never replace the maintained SQL with a
generated all-column SET NULL constraint. See the official
[PostgreSQL foreign-key documentation](https://www.postgresql.org/docs/17/ddl-constraints.html).
Bootstrap must use migrations, not db push. Rollback requires holding affected
writers and forward repair; retain history and keys. Reverting to an old binary
without an explicit compatibility patch is unsupported. No Production operation
is authorized or performed by this note.

`20260905143000_fence_ai_and_inbound_messages` follows the allocation migration.
It adds `BranchGenerationLease` (branch FK, unique branch/kind),
`WhatsAppInboundMessageReceipt` (sender FK, unique sender/providerMessageId), and
the unique `MessageDraft(branchId,studentId,action,language)` index. Null student
drafts retain PostgreSQL's nullable uniqueness semantics. There is no guessed
backfill, history deletion, new environment variable, or provider operation.

Before an explicitly approved deployment, verify the target, backup/restore
evidence and current migrations. Record aggregate preflight results privately:

```sql
SELECT COUNT(*) AS drafts, COUNT(*) FILTER (WHERE "studentId" IS NULL) AS null_student_drafts FROM "MessageDraft";
SELECT COUNT(*) AS duplicate_groups, COALESCE(SUM(n - 1), 0) AS duplicate_excess
FROM (SELECT COUNT(*) AS n FROM "MessageDraft" WHERE "studentId" IS NOT NULL
  GROUP BY "branchId", "studentId", "action", "language" HAVING COUNT(*) > 1) d;
SELECT COUNT(*) AS running_reports FROM "Branch" WHERE "aiStatus" = 'RUNNING';
```

Any duplicate group blocks migration pending an owner-reviewed preservation or
resolution plan. Do not choose the newest draft, delete older drafts, or reset
the database automatically. The migration holds an exclusive MessageDraft lock,
rechecks duplicates, creates the index then both tables in one transaction; a
blocker rolls everything back. Resolve Prisma's failed-migration record only
through the established approved repair procedure after proving rollback.

Stop admissions and drain all old report/draft generation and inbound webhook
workers before applying the migration and promoting the matching application.
Hold inbound delivery with retryable responses at the approved ingress boundary;
do not acknowledge and discard messages. Empty RUNNING status is insufficient
proof of drain: verify in-flight function execution has ended. Old code does not
honor tokens and can overwrite a new draft/report or spend confirmation attempts,
so rolling old/new worker overlap is unsupported. Keep old deployments from
receiving direct traffic. Existing envelope receipts cannot reconstruct every
historical message identity; let outstanding confirmation challenges expire
during the approved hold before re-enabling confirmation admission. Retain
sender identities and existing webhook history. Rebatched old report-stop events
remain monotonic stop operations; no new confirmation may reuse an old challenge.

After migration, compare MessageDraft totals and null-student totals to preflight
while writers remain held; duplicate groups must be zero. Both new tables should
be empty before new traffic. Verify installed keys without exposing row contents:

```sql
SELECT indexname FROM pg_indexes WHERE tablename IN
  ('MessageDraft', 'BranchGenerationLease', 'WhatsAppInboundMessageReceipt');
SELECT conname, convalidated FROM pg_constraint WHERE conrelid IN
  ('"BranchGenerationLease"'::regclass, '"WhatsAppInboundMessageReceipt"'::regclass);
SELECT COUNT(*) AS leases FROM "BranchGenerationLease";
SELECT COUNT(*) AS inbound_identities FROM "WhatsAppInboundMessageReceipt";
```

Resume only the new writers and verify one accepted generation per branch/kind,
stale-token rejection, atomic batch publication and same-ID webhook replay using
approved synthetic Test traffic. Observe aggregate failures/lease expiry without
logging prompts, message text, codes or tokens. The local integration suite
proves those properties with fake providers and PostgreSQL, including migration
blocker rollback and preserved pre-change drafts.

Rollback is an admission hold and forward repair preserving the additive tables,
unique index, receipts and current tokens. Do not drop the fence or resume an old
unfenced binary over active work. If an older application must be restored, drain
new workers first and keep affected generation/confirmation paths held until a
compatible patch is deployed. No Production preflight, migration, drain,
challenge expiry operation, provider call or deployment was performed in this
sprint; each dependent Production action still requires explicit approval.

## Stop conditions and operator-owned preconditions

Do not migrate, deploy, enable billing, rotate a secret, restore data, or invoke
a protected Production job until the operator has supplied and verified the
items that are not encoded in this repository:

- the Vercel team, project, Production branch, Production domains, deployment
  path, deployment approvers, and rollback authority;
- the Vercel plan and function limits. Verify the four named schedules,
  their target environment, authenticated GET behavior, duplicate/
  overlap handling, callback protection, function duration/region/Fluid Compute,
  and monitoring. Import Assistance V2 additionally requires the approved
  Workflow 4.6/Fluid Compute configuration and limits;
- the exact Production database identity and a direct migration endpoint that
  has been checked independently of its URL text;
- the database backup owner, backup command, retention, most recent successful
  restore test, recovery point objective, and recovery time objective;
- the incident commander, on-call contact, escalation path, customer and
  regulatory notification owner, and approved private evidence location;
- the monitoring provider, alert thresholds, runtime-log retention, and the
  procedure for confirming that a deployment is healthy;
- the Import Assistance V2 owner/security approval, provider processing and
  data-residency review, benchmark evidence, analysis/completion SLOs,
  mutation-cap owner, Workflow/ledger monitoring, and active-run rollback or
  cancellation authority;
- the authority and dashboard procedure for disabling named Vercel Schedules or
  stopping Production traffic;
- the allowed overlap period for old and new Razorpay webhook secrets;
- the stable Preview and Production webhook hostnames and any Deployment
  Protection exception needed for Razorpay or Meta delivery;
- for WhatsApp activation only, the Meta developer-app owner, Business verification and App Review/Advanced
  Access state for both WhatsApp permissions, token/app-secret rotation owners,
  dedicated Test WABA/phone, customer asset/billing ownership evidence, approved
  Utility templates, effective and unexpired estimated rate card, stable HTTPS
  callbacks, alerting and human `UNKNOWN`/sender-safety review, health-read
  permissions and calibration, legal/privacy/consent approval, incident owner,
  and approval authorities for onboarding, template writes, manual delivery,
  reports, service notices, health reconciliation, automation, and canary
  expansion; and
- the canonical Node.js and pnpm versions. CI currently uses Node.js 20 and
  pnpm 9, while the Production migration workflow uses Node.js 24 and pnpm 9;
  `package.json` does not pin either runtime.

If any applicable item is unknown, stop and obtain an operator decision. Do not
infer it from a hostname, environment-variable name, successful connection, or
previous deployment.

## Non-negotiable safety rules

- Never expose, commit, paste into an issue, or print secret values, connection
  strings, bearer tokens, webhook signatures, raw webhook bodies, or customer
  data.
- Never give Local, Test, or Preview a Production database, Clerk instance,
  Razorpay credential, webhook secret, or cron secret.
- Never run `prisma migrate dev`, `prisma db push`, or the seed command against
  Production. Never edit an applied migration.
- Never use browser success, a callback alone, or a locally inferred provider
  state as proof of payment. Signed webhooks and provider reconciliation remain
  authoritative.
- Never use browser-supplied Meta business, WABA, or phone identifiers as
  sender truth. Do not persist or print an Embedded Signup code/token, system
  token, app secret, registration PIN, verification token, raw signup session,
  or raw Meta webhook body.
- WhatsApp delivery is restricted to approved, code-managed Utility templates
  for exact confirmed/mapped/consented recipients through the durable dispatcher.
  Never invoke a provider write, test send, schedule, customer connection, or
  canary as an operational shortcut; never use arbitrary/free-form/media/
  marketing/OTP/AI content, credit sharing, or Lab Lords-funded/rebilled usage.
- Never improvise cleanup SQL, reverse an applied migration by hand, or
  automatically refund an ambiguous charge.
- Record the commit, deployment ID, migration workflow run, UTC start/end time,
  operator, checks, and outcome for every Production change.

## Environments

Vercel distinguishes Development, Preview, and Production deployments and lets
variables be scoped to each environment. See Vercel's official
[Environments](https://vercel.com/docs/deployments/environments) and
[Environment variables](https://vercel.com/docs/environment-variables)
documentation.

| Environment | Data and identity | Razorpay | Meta WhatsApp | Scheduled jobs | Data policy |
| --- | --- | --- | --- | --- | --- |
| Local Development | Dedicated local/development database and Clerk development instance | Test Mode only when billing is exercised | `TEST` only; synthetic/injected fake provider unless an explicitly approved isolated Test-app exercise is being performed | No automatic Vercel schedule; invoke protected routes manually | Synthetic or approved development data only |
| Automated Test | Dedicated disposable PostgreSQL test database; Clerk is mocked where needed | Test/fake configuration supplied by the test harness | Injected fake client and mocked Facebook SDK only; never contact Meta | None | Disposable fixtures only |
| Preview | Database and Clerk development instance isolated from Production | Test Mode with a Preview-only webhook secret | `TEST` only, dedicated Test app/config/WABA/phone and Preview-only secret/callback if separately configured | Static schedules start inactive per Preview branch. Check the branch's stored enablement before a manual invocation. | Demo or approved sanitized data only |
| Production | Production database and Clerk production instance | Live Mode with Production-only credentials and webhook secret | `LIVE` only, Production-only configuration, and all WhatsApp flags held until the separately approved rollout | `vercel.json` declares schedules for the active Production deployment; verify that they are deployed and enabled | Customer data under the approved access and retention policy |

Preview and Production must have different database fingerprints, Clerk
instances, Razorpay modes and credentials, webhook secrets, and cron secrets.
They must also use isolated Meta Test/Live assets, credentials, system users,
Embedded Signup configurations, verification tokens, and callback hosts.
The detailed proof and release gates are in the
[Branch billing provider setup](./workspace-billing-rollout.md).

### Configuration inventory

This is a name-only inventory. Obtain values from the approved secret manager or
provider dashboard; do not copy values into this document or command output.
The tracked [`.env.example`](../.env.example) shows the WhatsApp names with all
capabilities held and contains no usable credential or approved rate.

| Area | Configuration names |
| --- | --- |
| Application database | `DATABASE_URL`, `ACCELERATE_URL` |
| Direct migration connection | `DIRECT_URL`; GitHub Environment secret `PRODUCTION_DIRECT_DATABASE_URL` is mapped to it by the migration workflow |
| Clerk | `NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY`, `CLERK_SECRET_KEY`; sign-in, sign-up, and fallback paths are code-defined rather than environment-defined |
| Razorpay credentials and mode | `RAZORPAY_KEY_ID`, `RAZORPAY_KEY_SECRET`, `RAZORPAY_MODE`, `RAZORPAY_WEBHOOK_SECRET`, `RAZORPAY_WEBHOOK_OLD_SECRETS`, `RAZORPAY_DEFAULT_SUBSCRIPTION_CYCLES` |
| Billing release controls | `RAZORPAY_BILLING_WRITES_ENABLED`, `RAZORPAY_MULTI_METHOD_SUBSCRIPTIONS_ENABLED` |
| Meta WhatsApp credentials and mode | `META_WHATSAPP_MODE`, `META_APP_ID`, `META_APP_SECRET`, `META_EMBEDDED_SIGNUP_CONFIG_ID`, `META_BUSINESS_ID`, `META_SYSTEM_USER_ID`, `META_SYSTEM_USER_ACCESS_TOKEN`, `META_GRAPH_API_VERSION` (exactly `v25.0`), `META_WHATSAPP_WEBHOOK_VERIFY_TOKEN` |
| WhatsApp release controls | `WHATSAPP_INTEGRATION_ENABLED`, `WHATSAPP_META_ONBOARDING_WRITES_ENABLED`, `WHATSAPP_META_TEMPLATE_WRITES_ENABLED`, `WHATSAPP_META_MESSAGE_WRITES_ENABLED`, `WHATSAPP_AUTOMATION_PLANNER_ENABLED`, `WHATSAPP_REPORTS_ENABLED`, `WHATSAPP_REPORT_PLANNER_ENABLED`, `WHATSAPP_SERVICE_NOTICES_ENABLED`, `WHATSAPP_HEALTH_RECONCILIATION_ENABLED`, `WHATSAPP_OPERATIONS_UI_ENABLED`, `WHATSAPP_WEBHOOK_INGEST_ENABLED`, `WHATSAPP_LIVE_CANARY_ORG_IDS`, `WHATSAPP_LIVE_DELIVERY_CANARY_ORG_IDS`, `WHATSAPP_LIVE_AUTOMATION_CANARY_ORG_IDS`, `WHATSAPP_HEALTH_CANARY_ORG_IDS` |
| WhatsApp estimated rate card | `WHATSAPP_UTILITY_RATE_MICROS_INR`, `WHATSAPP_RATE_CARD_VERSION`, `WHATSAPP_RATE_CARD_EFFECTIVE_AT`, `WHATSAPP_RATE_CARD_EXPIRES_AT`; this is an operator-approved estimate, not a Meta invoice |
| Import plan mutation limit | `IMPORT_MAX_PLANNED_MUTATIONS` |
| Scheduled jobs | `CRON_SECRET` |
| Gemini | `GEMINI_API_KEY`, `GEMINI_MODEL`, `GEMINI_FLASH_MODEL`, `GEMINI_PRO_MODEL`, `GEMINI_IMPORT_MODEL`, `GEMINI_FALLBACK_MODELS` |
| Import AI selection and OpenAI | `IMPORT_AI_PROVIDER`, `OPENAI_API_KEY`, `OPENAI_IMPORT_MODEL`, `OPENAI_IMPORT_PROMPT` |
| Public application configuration | `NEXT_PUBLIC_SITE_URL`, `NEXT_PUBLIC_SUPPORT_EMAIL`, `NEXT_PUBLIC_BUSINESS_ADDRESS`, `NEXT_PUBLIC_GA_MEASUREMENT_ID` |
| Script/deployment context | `BILLING_ENV_FILE`, `VERCEL_ENV`, `NODE_ENV` |

Every `NEXT_PUBLIC_` variable is browser-visible and must contain no secret.
`RAZORPAY_KEY_ID` remains server-only; do not introduce
`NEXT_PUBLIC_RAZORPAY_KEY_ID`.
No Meta secret is public. Only the app ID, server-selected Embedded Signup
configuration ID, pinned Graph version, mode, and sanitized availability may be
returned by the authenticated owner-only configuration endpoint. Do not add a
`NEXT_PUBLIC_META_*` or `NEXT_PUBLIC_WHATSAPP_*` secret.

Environment-variable changes apply only to new Vercel deployments. After any
addition, removal, flag change, or secret rotation, create a new deployment and
verify that deployment before invalidating an old credential. A running local
Next.js process must likewise be restarted. Old deployments can continue using
their original configuration; account for that during rotation and rollback.

## Validation and destructive test-database warning

Use pnpm and retain exact command results:

```text
pnpm install --frozen-lockfile
pnpm prisma generate
pnpm lint
pnpm test
pnpm test:workflow
pnpm build
```

Run more targeted tests while developing, then the broader affected suite. CI
also runs coverage. Browser tests are available through `pnpm test:browser` when
the change affects an end-to-end flow.

For a local production compile, run `node scripts/verify-offline-build.mjs`
through the [worktree launcher](worktrees.md). It runs the production build and
import workflow manifest check with synthetic Clerk settings and an unreachable
database. Use the resulting artifact only for local verification. Deployment
builds need the target environment's public Clerk key.

> **Integration tests can truncate all application tables.** Verify that the
> database belongs to the disposable local test instance before running them.
> The test guard requires a loopback PostgreSQL target with `test` in its name.
> With `TEST_DATABASE_URL`, set `TEST_DATABASE_RESET_CONFIRM` to the exact database
> name. Otherwise the selected checkout's `.env.test` must itself provide
> `DATABASE_URL`. An inherited application URL is insufficient. A database-backed
> Vitest run holds a PostgreSQL advisory lock on its target for the duration of
> the run. A second guarded run on that database fails before reset. Keep the
> connected browser fixture separate from integration resets and keep all test
> targets isolated from shared Development, Preview, staging and Production.
> Use `pnpm test:unit` for DB-free checks. The [worktree guide](worktrees.md)
> covers local resource limits and selecting a checkout.

CI provisions its own PostgreSQL service, applies migrations with
`pnpm prisma migrate deploy`, and then runs lint, tests, build, and coverage. A
green CI run is required evidence, but it does not prove that external Clerk,
Razorpay, Gemini, Vercel, DNS, backup, or alerting configuration is correct.

## Database migrations

Prisma reads migrations from `prisma/migrations`. Application traffic normally
uses `DATABASE_URL` or `ACCELERATE_URL`; `prisma.config.ts` uses `DIRECT_URL` when
present and otherwise falls back to `DATABASE_URL`.

### Creating and validating a migration

1. Create a migration only against an isolated development database with
   `pnpm prisma migrate dev --name <descriptive-name>`.
2. Inspect the generated SQL, schema diff, indexes, constraints, backfill,
   locking behavior, and compatibility with both the old and new application.
3. Do not rewrite prior migration history. Commit the schema and new migration
   together.
4. Apply from a clean checkout to a disposable Test database with
   `pnpm prisma migrate deploy`.
5. Run affected integration tests on the disposable database. Apply to the
   isolated Preview database for operator-approved smoke checks.
6. For destructive, long-running, or contract migrations, use an approved
   expand/backfill/compatible-code/contract sequence. Do not assume an
   application rollback will make an incompatible database schema safe.

Use the tenant-scoped initialization procedure, compatibility drain and post-migration
checks in [branch billing operations](billing/independent-branch-rollout.md).

### Student enrollment and fee policy rollout

Apply `20261123120000_student_enrollment_history` before releasing the new
application. It adds a nullable rejoining date and an empty enrollment history
table with a composite student and branch foreign key. The migration has no
backfill. Legacy students, original joining dates, imported billing cutoffs,
saved grace days, fees and receipts retain their stored values.

On an isolated Preview deployment, verify departure with Keep due, a rejoin
date preview, and the first due after return. Change an open balance between
preview and settlement and confirm the operator must review it again. Check a
departure with an unrecorded earned fee using staff without fee-generation
permission. Verify zero grace, the first day overdue, and a fee job that
obtains its branch lock after effective closure. Before a
production rollout, the owner should record these read-only checks while
student and payment writes are held:

```sql
SELECT count(*), count("billingStartAt") FROM "Student";
SELECT count(*), COALESCE(sum("amount"), 0) FROM "Payment";
SELECT count(*) FROM "FeeCollection";
SELECT "paymentGraceDays", count(*) FROM "Organization" GROUP BY 1 ORDER BY 1;
```

Immediately after applying the migration, repeat those queries and require
matching results. The following counts must both be zero before new code
processes its first status change:

```sql
SELECT count(*) FROM "Student" WHERE "rejoinedOn" IS NOT NULL;
SELECT count(*) FROM "StudentEnrollmentHistory";
```

Before the first enrollment write, the old version can run on the expanded
schema. Once a return has saved a new anniversary, hold automatic payment
generation, student status and fee edits, and fee projections during rollback.
Restore a version that honors the new enrollment schedule before resuming.
An older writer would use the original joining date and could create fees for
inactive gaps. Retain the added data and financial evidence during recovery. Do not
drop the columns or rewrite receipts as part of rollback.

Scheduled generation applies only to student dues. If archival runs late,
inspect the removal's effective time and the branch status before retrying a
failed run. Closing a branch stops generation at the deadline, including
catch-up runs after the deadline. Existing balances remain available under
normal access. Razorpay charging follows its separate billing workflow.

Before rollout, count current reopenings whose earlier grant may have been
overwritten at replacement promotion:

```sql
SELECT count(DISTINCT b.id)
FROM "Branch" b
JOIN "OrganizationBillingChange" c
  ON c."branchId" = b.id AND c."organizationId" = b."organizationId"
WHERE c.type = 'BRANCH_REACTIVATION' AND c.status = 'APPLIED'
  AND c."replacementSubscriptionId" IS NOT NULL
  AND c."accessGrantedAt" < c."appliedAt"
  AND c."accessRevokedAt" = c."appliedAt"
  AND b."billingActivatedAt" = c."appliedAt";
```

Older promotions could also overwrite evidence of an intervening revocation.
For matching branches, compare the grant, promotion and branch operating
records before deciding whether any fee was earned during that interval.
This release keeps the stored dates for those cases and creates no historical
debt from an uncertain reopening.

### Allocation tenant relationship migration (2026-09-05)

`20260905090000_scope_allocation_relationships` adds required
`SeatAllocation.branchId`, composite unique keys on `(id, branchId)` for
`Student`, `Seat`, `Shift`, and `MultiShift`, four composite allocation foreign
keys, and the `(branchId, shiftId, endDate)` allocation index. No owner,
subscription, payment, or provider record is changed.

Before separately approving Production application, retain read-only counts:

```sql
SELECT COUNT(*) AS total,
       COUNT(*) FILTER (WHERE a."endDate" IS NULL) AS active,
       COUNT(*) FILTER (WHERE a."multiShiftId" IS NOT NULL) AS bundled,
       COUNT(*) FILTER (WHERE se.id IS NULL OR st.id IS NULL OR sh.id IS NULL
         OR se."branchId" IS DISTINCT FROM st."branchId"
         OR se."branchId" IS DISTINCT FROM sh."branchId"
         OR (a."multiShiftId" IS NOT NULL AND
           (ms.id IS NULL OR se."branchId" IS DISTINCT FROM ms."branchId"))) AS inconsistent
FROM "SeatAllocation" a
LEFT JOIN "Seat" se ON se.id = a."seatId"
LEFT JOIN "Student" st ON st.id = a."studentId"
LEFT JOIN "Shift" sh ON sh.id = a."shiftId"
LEFT JOIN "MultiShift" ms ON ms.id = a."multiShiftId";
```

Require `inconsistent = 0`; privately review any offending rows with the owner.
Do not guess a branch or delete data to pass. The migration repeats this check
under write-excluding table locks, adds the nullable column, backfills only
confirmed same-branch relationships, makes it required, and installs validated
constraints in one transaction. Failure rolls back all schema/data changes.

This is a coordinated release, not compatible with rolling old/new writers:
old inserts omit `branchId`, while new code requires the migrated schema. Under
separate approval, take the verified backup, drain interactive/import allocation
writers, apply the migration, deploy matching code, verify, then resume writers.
The allocation migration uses the existing environment and commercial policy.

After migration, rerun the preflight and require unchanged total/active/bundled
counts and zero inconsistent rows. Additionally verify:

```sql
SELECT COUNT(*) AS invalid_branch FROM "SeatAllocation" a
JOIN "Seat" s ON s.id = a."seatId"
WHERE a."branchId" IS DISTINCT FROM s."branchId";
SELECT conname, convalidated FROM pg_constraint
WHERE conrelid = '"SeatAllocation"'::regclass AND contype = 'f';
```

Require zero invalid branches and all four new `*_branchId_fkey` constraints
validated. Smoke-test same-branch allocation/reallocation, foreign-reference
rejection, historical release, and concurrent allocation/deactivation. The
new-code application must not start before the migration. An old-code rollback
cannot resume allocation writes against this schema; keep writers held and
forward-repair or deploy a compatible application. Do not drop the new tenant
constraints as an automatic rollback, rewrite applied migration history, or
discard allocation history.

### Exact commercial-evidence migration

Migration `20260829120000_add_exact_commercial_evidence` is an additive billing
expansion. It adds:

- the `COMMERCIAL_RECONCILIATION` billing-change type;
- immutable commercial-intent fields on `OrganizationBillingChange` for the
  source and target provider identities, mode, plan, quantity, offer-adjusted
  amounts, currency, and cadence;
- the confirmed-intent pointer on `OrganizationSubscription`;
- exact provider, invoice, payment, amount, currency, and settlement evidence
  on `OrganizationSubscriptionInvoice`;
- supporting foreign keys, indexes, and all-null-or-complete check constraints.

The migration does not update, delete, or infer any existing commercial row.
In particular, it does not backfill historical intent from the current plan
catalog. Existing rows remain valid with the new evidence tuple entirely null.

Before an operator-approved application, verify the target through the normal
protected migration preflight, take the approved backup, record the application
commit, and capture these counts privately:

```sql
SELECT
  (SELECT COUNT(*) FROM "OrganizationBillingChange") AS billing_change_count,
  (SELECT COUNT(*) FROM "OrganizationSubscription") AS subscription_count,
  (SELECT COUNT(*) FROM "OrganizationSubscriptionInvoice") AS invoice_count;

SELECT "migration_name", "finished_at", "rolled_back_at"
FROM "_prisma_migrations"
WHERE "migration_name" = '20260829120000_add_exact_commercial_evidence';
```

The migration-history query must return no row before the first application. If
it reports an applied or rolled-back record, stop and reconcile migration
history; never edit or reapply an already applied migration. For strict
pre/post count comparison, pause the hourly billing processor and signed billing
event processing through the approved operational controls and drain active
leases. Holding `RAZORPAY_BILLING_WRITES_ENABLED` alone is insufficient because
it does not stop signed reconciliation.

Deploy database-first. The previous application is compatible with the added
nullable columns, enum value, indexes, foreign keys, and permissive all-null
branch of the checks. Apply and verify the migration before deploying code that
writes or reads exact commercial evidence. Keep the billing write pause in
effect until the compatible workers are ready.

Immediately after migration and before the new application processes billing,
repeat the three row counts and run:

```sql
SELECT
  COUNT(*) FILTER (WHERE "commercialIntentVersion" IS NOT NULL)
    AS versioned_change_count,
  COUNT(*) FILTER (WHERE "authorizedRazorpaySubscriptionId" IS NOT NULL)
    AS bound_target_count
FROM "OrganizationBillingChange";

SELECT
  COUNT(*) FILTER (WHERE "confirmedCommercialIntentChangeId" IS NOT NULL)
    AS confirmed_intent_pointer_count
FROM "OrganizationSubscription";

SELECT
  COUNT(*) FILTER (WHERE "commercialEvidenceVersion" IS NOT NULL)
    AS versioned_invoice_count
FROM "OrganizationSubscriptionInvoice";

SELECT conname, pg_get_constraintdef(oid) AS definition
FROM pg_constraint
WHERE conname IN (
  'OrganizationBillingChange_commercial_intent_complete_check',
  'OrganizationSubscriptionInvoice_commercial_evidence_check',
  'OrganizationSubscription_confirmedCommercialIntentChangeId_fkey',
  'OrganizationSubscriptionInvoice_commercialIntentChangeId_fkey'
)
ORDER BY conname;

SELECT indexname, indexdef
FROM pg_indexes
WHERE indexname IN (
  'OrganizationSubscription_confirmedCommercialIntentChangeId_key',
  'BillingChange_commercial_intent_idx',
  'BillingChange_authorized_subscription_idx',
  'BillingChange_authorized_source_subscription_idx',
  'SubscriptionInvoice_provider_period_idx',
  'SubscriptionInvoice_commercial_intent_idx'
)
ORDER BY indexname;
```

With billing processing held, all three versioned-evidence counts are expected
to be zero and the table row counts must equal the recorded pre-migration
counts. The constraint query must return four rows and the index query six.
Then run `pnpm prisma migrate status`, Prisma validation/generation, the focused
billing unit and integration suites, lint, and the Production build before
resuming billing processing.

There is no automatic down migration. An application rollback may leave this
additive schema in place; the previous application ignores it. Prefer a
compatible forward repair. Once the new application has written a commercial
intent, confirmed-intent pointer, invoice evidence, or manual-review history,
dropping these fields or links would destroy billing lineage and is prohibited.
The migration itself performs no Razorpay operation, refund, cancellation, or
charge; an application rollback likewise does not reverse provider state.

### Payment identity and resolution-event migration

Migration `20260822090000_payment_type_identity_and_resolution_events` changes
payment identity from `(studentId, periodStart)` to
`(studentId, type, periodStart)` and creates an initially empty immutable
resolution-event ledger. It does not rewrite or delete any `Payment` row and it
does not fabricate events for resolutions that occurred before deployment.

Before applying it to any operator-approved target, record the payment count
and run these read-only checks:

```sql
SELECT COUNT(*) AS payment_count
FROM "Payment";

SELECT
  "studentId",
  "type",
  "periodStart",
  COUNT(*) AS row_count
FROM "Payment"
GROUP BY "studentId", "type", "periodStart"
HAVING COUNT(*) > 1;

SELECT
  "studentId",
  "periodStart",
  COUNT(*) AS row_count,
  COUNT(DISTINCT "type") AS type_count
FROM "Payment"
GROUP BY "studentId", "periodStart"
HAVING COUNT(*) > 1;
```

Both duplicate queries are expected to return zero groups while the old unique
index is still enforced. If either returns rows, stop. Record the exact
conflicting identifiers privately and obtain a separately reviewed data plan;
do not delete, merge, or rewrite payments automatically.

Inspect the actual PostgreSQL objects rather than inferring them from migration
filenames:

```sql
SELECT schemaname, tablename, indexname, indexdef
FROM pg_indexes
WHERE tablename IN ('Payment', 'PaymentResolutionEvent')
ORDER BY tablename, indexname;

SELECT
  conrelid::regclass::text AS table_name,
  conname,
  contype,
  pg_get_constraintdef(oid) AS definition
FROM pg_constraint
WHERE conrelid = '"Payment"'::regclass
   OR conrelid = to_regclass('"PaymentResolutionEvent"')
ORDER BY table_name, conname;
```

The migration creates `Payment_studentId_type_periodStart_key` before dropping
`Payment_studentId_periodStart_key`. Immediately afterward, verify all of the
following before allowing payment writes:

- the `Payment` row count exactly equals the recorded pre-migration count;
- the same-type duplicate query still returns zero rows;
- `Payment_studentId_type_periodStart_key` exists and is unique;
- `Payment_studentId_periodStart_key` no longer exists;
- `PaymentResolutionEvent` exists with restrictive payment and branch foreign
  keys, a nullable actor foreign key using `ON DELETE SET NULL`, and indexes on
  `(paymentId, occurredAt, id)` and `(branchId, occurredAt, id)`;
- `SELECT COUNT(*) FROM "PaymentResolutionEvent";` returns zero immediately
  after migration, before the new application accepts resolution writes; and
- `pnpm prisma migrate status` reports a clean migration state.

Rollback has a data-dependent boundary. Before the new application writes an
admission and monthly payment sharing the same student and period start, it may
be possible to restore the old untyped unique constraint. After legitimate
typed-coexistence rows exist, that constraint cannot be restored without a
conflict. Disable payment writes before any rollback attempt, inspect exact
conflicting rows, never delete a legitimate payment merely to make rollback
easier, and prefer rolling the application forward. Any post-write schema
rollback is a controlled data-reconciliation operation requiring separate
operator approval; this repository does not provide an automatic down
migration.

### WhatsApp communication-foundation migration

Migration `20260822120000_whatsapp_communication_foundation` is an additive
expansion. It adds the three WhatsApp staff-permission enum values, the
WhatsApp enums, and ten initially empty foundation tables with their indexes
and foreign keys. It does not update or delete an existing organization,
branch, permission override, student, payment, payment-resolution event,
subscription, sender, consent, or message row, and it performs no backfill.
`BranchWhatsAppSettings.enabled` defaults to false, but the migration creates no
settings rows. Do not run this migration against Preview or Production merely
because the code has been merged.

Before an operator-approved application, identify and record the target and
run the payment preflight above. Record these existing-table counts with a UTC
timestamp in the private release record:

```sql
SELECT COUNT(*) AS organization_count FROM "Organization";
SELECT COUNT(*) AS branch_count FROM "Branch";
SELECT COUNT(*) AS staff_permission_override_count
FROM "StaffPermissionOverride";
SELECT COUNT(*) AS payment_count FROM "Payment";
SELECT COUNT(*) AS payment_resolution_event_count
FROM "PaymentResolutionEvent";
```

Inspect the actual pre-migration permission values and relevant indexes and
constraints rather than trusting generated code or a migration filename:

```sql
SELECT e.enumsortorder, e.enumlabel
FROM pg_type AS t
JOIN pg_enum AS e ON e.enumtypid = t.oid
WHERE t.typname = 'StaffPermissionAction'
ORDER BY e.enumsortorder;

SELECT schemaname, tablename, indexname, indexdef
FROM pg_indexes
WHERE tablename IN (
  'Organization',
  'Branch',
  'StaffPermissionOverride',
  'Payment',
  'PaymentResolutionEvent'
)
ORDER BY tablename, indexname;

SELECT
  conrelid::regclass::text AS table_name,
  conname,
  contype,
  pg_get_constraintdef(oid) AS definition
FROM pg_constraint
WHERE conrelid IN (
  '"Organization"'::regclass,
  '"Branch"'::regclass,
  '"StaffPermissionOverride"'::regclass,
  '"Payment"'::regclass,
  '"PaymentResolutionEvent"'::regclass
)
ORDER BY table_name, conname;
```

Before this migration, every value in the following query must be null. If any
foundation table or same-named enum already exists unexpectedly, stop and
reconcile the target's migration history; do not improvise around it.

```sql
SELECT
  to_regclass('"WhatsAppSender"') AS whatsapp_sender,
  to_regclass('"WhatsAppConnectionIntent"') AS whatsapp_connection_intent,
  to_regclass('"BranchWhatsAppSettings"') AS branch_whatsapp_settings,
  to_regclass('"WhatsAppTemplate"') AS whatsapp_template,
  to_regclass('"WhatsAppConsent"') AS whatsapp_consent,
  to_regclass('"WhatsAppConsentEvent"') AS whatsapp_consent_event,
  to_regclass('"WhatsAppMessage"') AS whatsapp_message,
  to_regclass('"WhatsAppMessageEvent"') AS whatsapp_message_event,
  to_regclass('"WhatsAppWebhookReceipt"') AS whatsapp_webhook_receipt,
  to_regclass('"WhatsAppAuditEvent"') AS whatsapp_audit_event;

SELECT typname
FROM pg_type
WHERE typname LIKE 'WhatsApp%'
ORDER BY typname;
```

Expected precondition: the payment identity/resolution-event migration is
already applied and clean, `Payment_studentId_type_periodStart_key` remains the
typed unique key, the recorded baseline queries complete, the three new
permission values are absent, and no WhatsApp object exists. No existing
permission override needs rewriting.

Immediately after the migration and before enabling any WhatsApp flag, repeat
the five baseline counts and require exact equality. Then verify the additive
objects through `pg_type`, `pg_enum`, `pg_indexes`, and `pg_constraint`. At
minimum, confirm:

- `VIEW_WHATSAPP`, `SEND_WHATSAPP`, and `MANAGE_WHATSAPP` appear exactly once in
  `StaffPermissionAction`, and all new WhatsApp enums contain the reviewed
  values;
- all ten tables exist with the reviewed unique/index and history-preserving
  `RESTRICT`/`SET NULL` policies;
- `WhatsAppSender` has unique provider/mode/phone identity;
- branch assignment has one row per branch and does not structurally assert
  cross-organization trust;
- consent is unique by sender/phone/type, message and webhook dedupe keys are
  unique, and append-only event indexes exist;
- `Payment_studentId_type_periodStart_key` and
  `PaymentResolutionEvent` remain intact; and
- `pnpm prisma migrate status` is clean against the independently verified
  direct target.

Every new table must be empty immediately after the expansion, and no branch
may be enabled:

```sql
SELECT COUNT(*) AS sender_count FROM "WhatsAppSender";
SELECT COUNT(*) AS connection_intent_count FROM "WhatsAppConnectionIntent";
SELECT COUNT(*) AS branch_settings_count FROM "BranchWhatsAppSettings";
SELECT COUNT(*) AS enabled_branch_settings_count
FROM "BranchWhatsAppSettings"
WHERE "enabled" = true;
SELECT COUNT(*) AS template_count FROM "WhatsAppTemplate";
SELECT COUNT(*) AS consent_count FROM "WhatsAppConsent";
SELECT COUNT(*) AS consent_event_count FROM "WhatsAppConsentEvent";
SELECT COUNT(*) AS message_count FROM "WhatsAppMessage";
SELECT COUNT(*) AS message_event_count FROM "WhatsAppMessageEvent";
SELECT COUNT(*) AS webhook_receipt_count FROM "WhatsAppWebhookReceipt";
SELECT COUNT(*) AS whatsapp_audit_count FROM "WhatsAppAuditEvent";
```

Every result above must be zero. A nonzero result means provider/application
work has already occurred or the target was not the expected pre-migration
state; stop and investigate without deleting evidence.

The application/migration compatibility boundary is flag-controlled. It is
safe for the reviewed application to deploy briefly before this expansion only
while all WhatsApp flags are absent/false, because ordinary flag-off paths do
not query the new tables or initialize provider work eagerly. Apply the
migration before any flag or customer onboarding is enabled.

There is no automatic down migration. Before any WhatsApp row exists, an
operator may separately review a schema-only rollback, but PostgreSQL enum and
dependency handling still requires an exact plan. After a sender, intent,
template, consent, receipt, or audit row exists, first disable all WhatsApp
flags and stop webhook ingestion, preserve the rows and signed/audit evidence,
and prefer a compatible forward correction. Dropping any WhatsApp table or
enum after data exists is destructive and requires separate human approval,
exact affected-row counts, export/retention decisions, and a tested recovery
plan. Local disconnect is not schema rollback.

### WhatsApp template-delivery and collections migration

Migration `20260823120000_whatsapp_template_delivery_and_collections` is a
second additive expansion after the PR2 foundation. It adds enrollment-source,
catalogue/provisioning, recipient, automation, manual-request, trigger, budget,
  event-source, and receipt-processing types; adds five new domain tables plus the
  narrow `WhatsAppMessagePayment` join; extends the existing settings, consent,
  message, event, webhook-receipt, and audit schemas; and converts message cost
  columns to `BIGINT`. The nullable planner recipient/correction/paid cursor
  fields begin empty and are advanced only by a lease-owned planner transaction.
  It creates no student, recipient, consent, template,
binding, automation rule, message, payment join, or provider action. Existing
students receive only the safe `LEGACY` source default. Existing branch settings
retain delivery disabled state and receive no `automationEnabledAt`.

The migration intentionally aborts before alteration if any
`WhatsAppMessage` row exists. That is a hard compatibility precondition because
PR3 adds required trusted snapshots that must not be fabricated for historical
outbox rows. Do not delete or rewrite a row to satisfy it; stop and inspect exact
statuses, provider IDs, event history, budget state, and ownership privately.

Before an operator-approved application, require the PR1 and PR2 migrations to
be applied and clean, record the direct target identity independently, and save
the following read-only output with a UTC timestamp in the private release
record. Every count is a comparison baseline, not permission to expose row data.

```sql
SELECT "migration_name", "finished_at", "rolled_back_at"
FROM "_prisma_migrations"
WHERE "migration_name" IN (
  '20260822090000_payment_type_identity_and_resolution_events',
  '20260822120000_whatsapp_communication_foundation',
  '20260823120000_whatsapp_template_delivery_and_collections'
)
ORDER BY "migration_name";

SELECT 'Organization' AS relation, COUNT(*) AS row_count FROM "Organization"
UNION ALL SELECT 'Branch', COUNT(*) FROM "Branch"
UNION ALL SELECT 'Student', COUNT(*) FROM "Student"
UNION ALL SELECT 'Payment', COUNT(*) FROM "Payment"
UNION ALL SELECT 'PaymentResolutionEvent', COUNT(*) FROM "PaymentResolutionEvent"
UNION ALL SELECT 'WhatsAppSender', COUNT(*) FROM "WhatsAppSender"
UNION ALL SELECT 'WhatsAppConnectionIntent', COUNT(*) FROM "WhatsAppConnectionIntent"
UNION ALL SELECT 'BranchWhatsAppSettings', COUNT(*) FROM "BranchWhatsAppSettings"
UNION ALL SELECT 'WhatsAppTemplate', COUNT(*) FROM "WhatsAppTemplate"
UNION ALL SELECT 'WhatsAppConsent', COUNT(*) FROM "WhatsAppConsent"
UNION ALL SELECT 'WhatsAppConsentEvent', COUNT(*) FROM "WhatsAppConsentEvent"
UNION ALL SELECT 'WhatsAppMessage', COUNT(*) FROM "WhatsAppMessage"
UNION ALL SELECT 'WhatsAppMessageEvent', COUNT(*) FROM "WhatsAppMessageEvent"
UNION ALL SELECT 'WhatsAppWebhookReceipt', COUNT(*) FROM "WhatsAppWebhookReceipt"
UNION ALL SELECT 'WhatsAppAuditEvent', COUNT(*) FROM "WhatsAppAuditEvent"
ORDER BY relation;

SELECT COUNT(*) AS whatsapp_message_precondition_must_be_zero
FROM "WhatsAppMessage";

SELECT
  COUNT(*) AS settings_rows,
  COUNT(*) FILTER (WHERE "enabled" = true) AS enabled_delivery_rows_must_be_zero
FROM "BranchWhatsAppSettings";

SELECT
  to_regclass('"WhatsAppStudentRecipient"') AS recipient,
  to_regclass('"WhatsAppManagedTemplateProvisioning"') AS provisioning,
  to_regclass('"WhatsAppTemplateBinding"') AS binding,
  to_regclass('"WhatsAppAutomationRule"') AS automation_rule,
  to_regclass('"WhatsAppManualSendRequest"') AS manual_request,
  to_regclass('"WhatsAppMessagePayment"') AS message_payment;

SELECT typname
FROM pg_type
WHERE typname IN (
  'StudentEnrollmentSource',
  'WhatsAppManagedTemplateKey',
  'WhatsAppManagedTemplateProvisioningStatus',
  'WhatsAppAutomationStage',
  'WhatsAppMessageTrigger',
  'WhatsAppBudgetState',
  'WhatsAppMessageEventSource',
  'WhatsAppRecipientRelationship',
  'WhatsAppStudentRecipientStatus',
  'WhatsAppManualSendRequestStatus'
)
ORDER BY typname;
```

Preconditions are: the two earlier migrations have one successful non-rolled-
back record, the PR3 migration has none, `WhatsAppMessage` is exactly empty,
all six PR3 tables resolve null, and all ten new types are absent. Separately
inspect `pg_indexes`, `pg_constraint`, and `information_schema.columns` for the
current payment identity, immutable resolution events, and PR2 WhatsApp objects;
do not trust generated client code as database evidence.

Immediately after migration, before deploying any flag-enabled artifact or
enabling any WhatsApp flag, repeat the entire baseline query and require exact
equality for every pre-existing table. `WhatsAppMessage` and
`WhatsAppMessageEvent` remain zero.
Then run these safe-default checks:

```sql
SELECT
  COUNT(*) AS all_students,
  COUNT(*) FILTER (WHERE "enrollmentSource" = 'LEGACY') AS legacy_students,
  COUNT(*) FILTER (WHERE "enrollmentSource" <> 'LEGACY') AS unexpected_nonlegacy
FROM "Student";

SELECT
  COUNT(*) AS settings_rows,
  COUNT(*) FILTER (WHERE "enabled" = true) AS enabled_delivery_rows,
  COUNT(*) FILTER (WHERE "automationEnabledAt" IS NOT NULL) AS automation_enabled_rows,
  COUNT(*) FILTER (WHERE "configurationRevision" <> 1) AS unexpected_revision_rows
FROM "BranchWhatsAppSettings";

SELECT 'WhatsAppStudentRecipient' AS relation, COUNT(*) AS row_count
FROM "WhatsAppStudentRecipient"
UNION ALL SELECT 'WhatsAppManagedTemplateProvisioning', COUNT(*)
FROM "WhatsAppManagedTemplateProvisioning"
UNION ALL SELECT 'WhatsAppTemplateBinding', COUNT(*)
FROM "WhatsAppTemplateBinding"
UNION ALL SELECT 'WhatsAppAutomationRule', COUNT(*)
FROM "WhatsAppAutomationRule"
UNION ALL SELECT 'WhatsAppManualSendRequest', COUNT(*)
FROM "WhatsAppManualSendRequest"
UNION ALL SELECT 'WhatsAppMessagePayment', COUNT(*)
FROM "WhatsAppMessagePayment"
ORDER BY relation;

SELECT column_name, data_type, udt_name, is_nullable, column_default
FROM information_schema.columns
WHERE table_schema = current_schema()
  AND table_name IN (
    'Student', 'BranchWhatsAppSettings', 'WhatsAppConsent',
    'WhatsAppConsentEvent', 'WhatsAppMessage', 'WhatsAppMessageEvent',
    'WhatsAppWebhookReceipt'
  )
ORDER BY table_name, ordinal_position;

SELECT schemaname, tablename, indexname, indexdef
FROM pg_indexes
WHERE tablename LIKE 'WhatsApp%'
   OR tablename = 'BranchWhatsAppSettings'
ORDER BY tablename, indexname;

SELECT conrelid::regclass::text AS table_name,
       conname,
       contype,
       pg_get_constraintdef(oid) AS definition
FROM pg_constraint
WHERE conrelid::regclass::text LIKE '%WhatsApp%'
   OR conrelid = '"BranchWhatsAppSettings"'::regclass
ORDER BY table_name, conname;

SELECT t.typname, e.enumsortorder, e.enumlabel
FROM pg_type AS t
JOIN pg_enum AS e ON e.enumtypid = t.oid
WHERE t.typname IN (
  'StudentEnrollmentSource',
  'WhatsAppManagedTemplateKey',
  'WhatsAppManagedTemplateProvisioningStatus',
  'WhatsAppAutomationStage',
  'WhatsAppMessageTrigger',
  'WhatsAppBudgetState',
  'WhatsAppMessageEventSource',
  'WhatsAppRecipientRelationship',
  'WhatsAppStudentRecipientStatus',
  'WhatsAppManualSendRequestStatus',
  'WhatsAppMessagePurpose',
  'WhatsAppWebhookReceiptStatus',
  'WhatsAppAuditAction'
)
ORDER BY t.typname, e.enumsortorder;
```

The `all_students` and `legacy_students` counts must match and
`unexpected_nonlegacy` must be zero. Every new-table count must be zero; no
automation timestamp or rule, recipient mapping, consent, template/provider
action, outbox row, or payment join may appear. Require the pre/post total
consent count to match exactly. Confirm the payment typed unique key
and all resolution-event rows remain intact, the new enum values/indexes/FKs
match the reviewed SQL, and `pnpm prisma migrate status` is clean against the
independently verified direct target.

This release is **not application-first compatible with the PR2 schema**.
`Student.enrollmentSource` is an ordinary Prisma scalar used by student reads,
manual creation, and imports, independent of the WhatsApp flags. Use the
database-first sequence below under the approved deployment/traffic hold: run
the preflight while the old application is serving, hold deployments and
student/import mutations, apply and verify the additive migration, and only
then promote the new application. The new WhatsApp flags and every canary list
must still remain false/empty throughout. A separately reviewed compatibility
release would be required to use any app-first sequence.

There is no down migration. Before any PR3 row or provider action exists,
schema-only rollback is still a separately reviewed PostgreSQL operation. After
any recipient, provisioning, binding, rule, request, message/payment join,
provider ID, status event, or consent evidence exists, disable integration,
template writes, message writes, planning, onboarding writes, and webhook
ingestion; clear every Live/health canary; stop all WhatsApp schedules; preserve
`UNKNOWN`, budget, provider IDs, receipts, and all history; and prefer a
compatible forward repair. Never edit prior migration history or drop evidence
to make rollback appear clean.

### WhatsApp reports, notices, and hardening migration

`20260824120000_whatsapp_reports_notices_and_hardening` is additive. It adds the
report, notice, sender-safety, incident, and job models; message/source links;
sender webhook/health evidence; the report permission; managed catalogue keys;
and audit actions. It contains no row-creating DML and enables no capability.
Its only row mutation is a conservative evidence backfill: every pre-existing
`SUBMITTING` message receives `providerCallAdmittedAt` from
`submissionStartedAt`, then `claimedAt`, then `updatedAt`. This ensures new code
can classify a stale legacy submission as `UNKNOWN` but can never retry it as an
unadmitted request. The migration must preserve all PR1 payment truth plus all
PR2/PR3 WhatsApp rows, provider IDs, template hashes/bindings, consent, events,
and reservations.

Before migration, hold all WhatsApp message/planner flags false, keep all PR4
flags false and every canary list empty, and pause the dispatcher schedule
through the approved Vercel control. Verify the schedule is paused and let the
last active dispatcher worker and lease drain. Then run this read-only gate on
the independently verified target:

```sql
SELECT COUNT(*) AS in_flight_messages
FROM "WhatsAppMessage"
WHERE "status" = 'SUBMITTING'::"WhatsAppMessageStatus"
   OR (
     "status" = 'CLAIMED'::"WhatsAppMessageStatus"
     AND "leaseUntil" >= CURRENT_TIMESTAMP
   );
```

`in_flight_messages` must be exactly zero immediately before migration. A
nonzero result blocks migration: continue the approved drain or investigate the
stuck worker without resetting, retrying, or deleting its message. This gate and
the migration perform no Meta operation. The backfill is defense in depth for a
legacy `SUBMITTING` row that survives despite the gate; it is not permission to
skip the zero-in-flight requirement.

Run the following read-only inventory on the independently verified target and
keep the exact results in the approved private release record:

```sql
SELECT 'Organization' AS relation, COUNT(*) FROM "Organization"
UNION ALL SELECT 'Branch', COUNT(*) FROM "Branch"
UNION ALL SELECT 'User', COUNT(*) FROM "User"
UNION ALL SELECT 'Staff', COUNT(*) FROM "Staff"
UNION ALL SELECT 'Student', COUNT(*) FROM "Student"
UNION ALL SELECT 'Payment', COUNT(*) FROM "Payment"
UNION ALL SELECT 'PaymentResolutionEvent', COUNT(*) FROM "PaymentResolutionEvent"
UNION ALL SELECT 'WhatsAppSender', COUNT(*) FROM "WhatsAppSender"
UNION ALL SELECT 'BranchWhatsAppSettings', COUNT(*) FROM "BranchWhatsAppSettings"
UNION ALL SELECT 'WhatsAppTemplate', COUNT(*) FROM "WhatsAppTemplate"
UNION ALL SELECT 'WhatsAppTemplateBinding', COUNT(*) FROM "WhatsAppTemplateBinding"
UNION ALL SELECT 'WhatsAppConsent', COUNT(*) FROM "WhatsAppConsent"
UNION ALL SELECT 'WhatsAppConsentEvent', COUNT(*) FROM "WhatsAppConsentEvent"
UNION ALL SELECT 'WhatsAppStudentRecipient', COUNT(*) FROM "WhatsAppStudentRecipient"
UNION ALL SELECT 'WhatsAppAutomationRule', COUNT(*) FROM "WhatsAppAutomationRule"
UNION ALL SELECT 'WhatsAppManualSendRequest', COUNT(*) FROM "WhatsAppManualSendRequest"
UNION ALL SELECT 'WhatsAppMessage', COUNT(*) FROM "WhatsAppMessage"
UNION ALL SELECT 'WhatsAppMessageEvent', COUNT(*) FROM "WhatsAppMessageEvent"
UNION ALL SELECT 'WhatsAppWebhookReceipt', COUNT(*) FROM "WhatsAppWebhookReceipt"
UNION ALL SELECT 'WhatsAppAuditEvent', COUNT(*) FROM "WhatsAppAuditEvent"
ORDER BY relation;

SELECT typname, enumlabel, enumsortorder
FROM pg_type
JOIN pg_enum ON pg_enum.enumtypid = pg_type.oid
WHERE typname LIKE 'WhatsApp%' OR typname = 'StaffPermissionAction'
ORDER BY typname, enumsortorder;

SELECT tablename, indexname, indexdef
FROM pg_indexes
WHERE tablename LIKE 'WhatsApp%' OR tablename = 'BranchWhatsAppSettings'
ORDER BY tablename, indexname;

SELECT conrelid::regclass::text AS relation, conname,
       pg_get_constraintdef(oid) AS definition
FROM pg_constraint
WHERE conrelid::regclass::text LIKE '%WhatsApp%'
ORDER BY relation, conname;
```

Privately fingerprint the existing non-secret template catalogue hashes,
bindings, message/provider IDs, consent/event rows, and payment/event rows so
post-migration equality can be established without publishing customer data.
If an existing WhatsApp relation is nonempty, a clean empty-database migration
test is insufficient: exact preservation is a release gate.

After migration and before promoting PR4 code, repeat the complete inventory and
fingerprints. Existing counts and fingerprints must match exactly. Then require:

```sql
SELECT 'WhatsAppReportSubscription' AS relation, COUNT(*) FROM "WhatsAppReportSubscription"
UNION ALL SELECT 'OrganizationWhatsAppReportSettings', COUNT(*) FROM "OrganizationWhatsAppReportSettings"
UNION ALL SELECT 'WhatsAppDailyReportSnapshot', COUNT(*) FROM "WhatsAppDailyReportSnapshot"
UNION ALL SELECT 'WhatsAppServiceNotice', COUNT(*) FROM "WhatsAppServiceNotice"
UNION ALL SELECT 'WhatsAppSenderSafetyState', COUNT(*) FROM "WhatsAppSenderSafetyState"
UNION ALL SELECT 'WhatsAppOperationalIncident', COUNT(*) FROM "WhatsAppOperationalIncident"
UNION ALL SELECT 'WhatsAppJobRun', COUNT(*) FROM "WhatsAppJobRun"
ORDER BY relation;

SELECT COUNT(*) AS unexpectedly_paused
FROM "WhatsAppSenderSafetyState"
WHERE "pausedAt" IS NOT NULL OR "pauseRequestedAt" IS NOT NULL;

SELECT COUNT(*) AS submitting_without_admission
FROM "WhatsAppMessage"
WHERE "status" = 'SUBMITTING'::"WhatsAppMessageStatus"
  AND "providerCallAdmittedAt" IS NULL;

SELECT column_name, data_type, is_nullable
FROM information_schema.columns
WHERE table_schema = 'public'
  AND table_name = 'WhatsAppDailyReportSnapshot'
  AND column_name IN ('scheduledCutoffAt', 'metricsAsOfAt', 'metricsVersion')
ORDER BY column_name;

SELECT indexdef
FROM pg_indexes
WHERE schemaname = 'public'
  AND tablename = 'WhatsAppDailyReportSnapshot'
  AND indexname = 'WhatsAppReportSnapshot_scope_date_cutoff_version_key';
```

Every new-table count, `unexpectedly_paused`, and
`submitting_without_admission` must be zero. Confirm
`RECEIVE_WHATSAPP_REPORTS` and every reviewed enum/audit/catalogue value exists,
`metricsAsOfAt` is non-nullable, and the report snapshot unique index covers
exactly scope, scope key, local report date, scheduled cutoff, and metrics
version. Confirm no subscription/report/notice/message/consent was created, all
flags remain false, all canaries remain empty, and `pnpm prisma migrate status`
is clean.

PR4 code is safe with all PR4 flags off, but it requires the additive schema;
therefore use database-first promotion under the approved traffic/mutation hold.
Ordinary non-WhatsApp pages and PR3 flag-off behavior must remain healthy before
any Test exercise. There is no down migration. Once report, notice, incident,
job, consent, or message history exists, hold the narrow flags, pause schedules,
preserve evidence, and prefer a compatible forward repair. Dropping or rewriting
history requires a separately approved exact affected-row review.

Before any destructive database test, parse the exact connection target and
require a loopback host, a database name containing `test`, and a non-Preview/
non-Production context. Do not fall back to the developer database. Print only
sanitized host/database identity and abort on any uncertainty.

### Production migration procedure

The protected
[`Production Prisma Migration`](../.github/workflows/production-migrate.yml)
GitHub Actions workflow is the repository's supported Production migration
path.

If `20261023090000_three_plan_catalogue` failed on the pre-branch schema,
stop normal retries. Follow the [closed-history recovery procedure](billing/three-plan-cutover.md#recovery-for-the-failed-october-catalogue-on-the-november-upgrade).
It uses the same protected workflow with `INSPECT_CATALOGUE` and
`RECOVER_CATALOGUE` on main. Keep writers paused until the following
`RUN_PRODUCTION_MIGRATION` and its verification finish. Retain the private
archive in backups. Never use the recovery to bypass outstanding obligations.
Any supplied fingerprint requires a matching archive on this database, even
after initialization. For interrupted receipt resolution or a later failed
migration follow the [restart checks](billing/three-plan-cutover.md#failure-and-restart)
before retrying. Keep the writer hold in place throughout.

1. Confirm the selected Git ref contains exactly the reviewed migration set.
2. Confirm the GitHub `production` Environment approvals and the
   `PRODUCTION_DIRECT_DATABASE_URL` secret are controlled by the Production
   operators.
3. Verify the target database identity independently. The workflow rejects an
   empty URL and some obvious local/test URL strings, but that is not proof that
   the target is the intended Production database.
4. Take or verify a current recoverable backup according to the operator-owned
   backup procedure. Record its identifier without exposing credentials.
5. Independently review `pnpm prisma migrate status` against the approved direct
   target. The workflow's status step is `continue-on-error`, so it is diagnostic
   output, not a blocking safety gate.
6. Review migration/application compatibility and the required database-first,
   application-first, or staged order for this change.
7. Manually dispatch the workflow and enter its required confirmation phrase.
8. Watch the install, URL guard, status, and `pnpm prisma migrate deploy` steps.
   Stop the release if any output is unexpected.
9. Recheck migration status, database invariants, and application compatibility
   before enabling traffic or release flags.

Do not seed Production. Do not run the workflow merely to discover which
database its secret targets.

## Application deployment

The repository contains CI and a manual database-migration workflow, but it does
not encode the Vercel project, Production branch, domain-promotion policy, or a
complete Production deployment workflow. The operator must confirm the approved
Vercel Git or CLI path before release. See Vercel's official
[Git deployment](https://vercel.com/docs/git) and
[deployment overview](https://vercel.com/docs/deployments/overview).

### Normal release

Apply the default-branch-billing migration and deploy the matching application before reopening writes. Every new workspace has a first branch agreement.

LEAD-01 onboarding replay requires a database-first additive
`OnboardingRequest` migration before the receipt-aware handler and browser are
served. Drain old identity-free onboarding handlers before opening creation;
the new handler rejects keyless or malformed old-client requests with a typed
400 response before writes. An old client must update and establish a new
durably retained command; historical uncertain submissions cannot be inferred
or backfilled. Keep the version-one canonical hash semantics stable when
changing setup defaults or payload shape, or add an explicit compatible hash
reader. Receipt rows have no TTL or cleanup job. Result branch archival retains
the receipt; restrictive keys block physical owner/organization/branch deletion
while a receipt exists. Any future erasure workflow needs a separately reviewed
consumed-key preservation scheme and must not silently free a key. Rollback
must keep the receipt table and replay-aware handler, or hold onboarding
creation at ingress while rolling forward. Reverting to a keyless handler while
creation is open restores duplicate workspace risk. The migration in this
remediation is generated but must not be applied outside an exactly verified
disposable local test database without separate release authorization.

1. Identify the approved commit and classify schema, environment, cron,
   webhook, billing, and external-provider impact.
2. Require green targeted validation and CI for that commit.
3. Validate the Preview deployment with isolated Preview services. For a schema
   change, confirm the Preview migration from a clean state.
4. Confirm the operator-owned backup, monitoring, incident, and rollback
   preconditions that apply.
5. Execute the reviewed application-and-migration sequence. Depending on
   compatibility, that may be database-first, application-first, or a staged
   expand/backfill/compatible-code/contract rollout; do not substitute this
   numbered list for the change-specific order.
6. Deploy or promote only the exact approved artifacts using the
   operator-approved Vercel path.
7. Verify the deployment ID, commit, domains, environment scope, migration
   state, authenticated owner and restricted-staff flows, tenant isolation, and
   affected business behavior.
8. Check runtime logs and operator-owned alerts for the observation window.
9. Enable billing or other release flags only in separately observed
   deployments when the change-specific runbook requires staged gates.

Do not treat a successful build or domain assignment as a successful release.

## WhatsApp managed Utility-delivery, reports, and operations rollout

The [13 November 2026 local audit](audits/whatsapp-integration-2026-11-13.md)
and [14 November follow-up](audits/whatsapp-followup-2026-11-14.md) record the
audit fixes and local verification; their tests are not rollout approval. The application-only
fixes require no migration or saved environment change. Automatic collection
candidates now use remaining fees after collections/waivers, so previously
queued gross-amount candidates fail current-source comparison unless safely
refreshed. Revoked/missing manual-message creators are suppressed at dispatch
with reserved estimates released. Preserve submitted/UNKNOWN history and never
manually replay such messages merely to clear a queue. Existing flags, canaries
and provider approval gates below remain required.

After rollout, new signed statuses with matching local correlation can resolve
admitted `UNKNOWN` work even if the provider response was lost. Previously
processed receipts are not automatically reprocessed, and absent or mismatching
correlation remains uncertain; never resend to manufacture recovery evidence.
Expired-rate maintenance progresses over successive bounded runs. Existing
branch-scoped rate incidents retain their identity and history; no backfill is
required. Health and onboarding workers that lose their lease discard local
transaction effects. A rollback would restore the five audit defects, so keep
affected delivery/onboarding/health operations held while evaluating rollback.

> **Held capability, not live readiness:** the repository can create Lab
> Lords-managed Utility templates and submit one approved Utility template to an
> explicitly authorized recipient. It can also create deterministic aggregate
> reports and typed operational notices through that same outbox. All provider,
> planner, report, notice, health, and operations controls default
> false, and no real provider, Preview, Production, migration, legal, rate-card,
> or canary evidence was produced by implementation. Do not describe repository
> capability or sender readiness as a launched customer service.

The foundation architecture proposal is
[`0002-whatsapp-communication-foundation.md`](./decisions/0002-whatsapp-communication-foundation.md),
the Accepted delivery decision is
[`0003-whatsapp-template-delivery-and-collections.md`](./decisions/0003-whatsapp-template-delivery-and-collections.md).
The foundation remains **Proposed** and ADRs 0003 and 0004 are **Accepted** by
the recorded human owner. The PR4 reports/operations decision is
[`0004-whatsapp-daily-reports-and-operational-hardening.md`](./decisions/0004-whatsapp-daily-reports-and-operational-hardening.md)
and was accepted on 2026-08-27 together with the `SECURITY.md` policy changes.
That approval, repository code, tests, or a successful migration approve neither
a Meta connection nor billable delivery, deployment, or rollout.

No real Meta App Review, Embedded Signup, WABA, template creation/approval,
phone registration, message send, signed webhook delivery, report confirmation,
STOP, customer asset, health read, rate-card approval, Preview/Production setup,
deployment, or Production migration was performed. Obtain external evidence in
the approved private operations record; never infer it from local environment
files or provider IDs in fixtures.

### External prerequisites and ownership

Before configuring even a Test deployment, record and verify all of the
following without copying secret values:

1. The customer owns the WABA, phone, Meta business identity, provider payment
   method, and message charges. Lab Lords receives delegated access only; no Lab
   Lords credit line or extended credit may be shared or assigned.
2. An accountable owner controls the Meta developer app and Business Portfolio,
   Business verification is complete where required, and the WhatsApp product
   is added to the app.
3. One server-controlled Embedded Signup configuration ID is approved. The
   fixed browser contract passes that ID with `sessionInfoVersion: "3"`; there
   is no customer selector. The browser may not choose app ID, Graph version,
   configuration ID, session-info version, feature type, coexistence, calling,
   Marketing Messages Lite, credit sharing, or any other provider mode.
   WhatsApp Business App coexistence is not supported or promised by this
   release. Reverify that exact configuration and session-info version against
   current official Meta requirements before external setup.
4. Reverify current official Meta documentation on the rollout date. The
   2026-08-24 implementation review pins `META_GRAPH_API_VERSION=v25.0`; `latest`
   and every other version fail closed. Controlled template creation is exactly
   `POST /{WABA_ID}/message_templates` with
   `whatsapp_business_management`. Individual template delivery is exactly
   `POST /{PHONE_NUMBER_ID}/messages` with
   `whatsapp_business_messaging`, `messaging_product=whatsapp`,
   `recipient_type=individual`, and `type=template`; a local acceptance requires
   exactly one bounded `wamid`. See Meta's official
   [message API](https://developers.facebook.com/documentation/business-messaging/whatsapp/reference/whatsapp-business-phone-number/message-api),
   [template API](https://developers.facebook.com/documentation/business-messaging/whatsapp/reference/whatsapp-business-account/message-template-api), and
   [permissions](https://developers.facebook.com/documentation/business-messaging/whatsapp/permissions).
5. App Review and Advanced Access for both WhatsApp permissions are approved for
   multi-tenant customer use. `business_management` is optional and must be
   requested only if separately approved portfolio operations actually require
   it. The configured Lab Lords system user must be the reviewed identity and
   receive only the minimum WABA task required by the code (`MANAGE`).
6. Dedicated Test app/configuration, Test WABA, and Test phone exist for Preview
   validation. Production must use isolated Live assets and credentials and
   must never receive a Test or customer token from another environment.
7. Stable HTTPS Preview and Production callback hosts, allowed OAuth/JavaScript
   SDK domains, and any narrowly scoped Vercel Deployment Protection exception
   are approved. Do not weaken authentication for unrelated routes.
8. The Meta callback is exactly the reviewed public route
   `/api/whatsapp/webhook`; the private verification token and app secret are
   configured server-side. Do not configure an arbitrary customer-specific
   callback override.
9. Only official language codes `en_IN` and `hi` are configured. There is no
   `hi_IN` or Hinglish provider language. Creation hardcodes category `UTILITY`;
   approval and category remain provider-authoritative. Reverify the official
   [supported languages](https://developers.facebook.com/documentation/business-messaging/whatsapp/templates/supported-languages)
   and template policy before any catalogue change.
10. Signed status handling is limited to bounded current `sent`, `delivered`,
    `read`, and `failed` events, inbound text/button events needed for exact
    STOP, and template status/category events. Meta pricing status metadata may
    include `billable`, `category`, `pricing_model`, or `type`, but supplies no
    exact charged amount; `actualCostMicros` must remain null. Do not claim the
    configured estimate is a provider invoice. Reverify Meta's official
    [pricing](https://developers.facebook.com/documentation/business-messaging/whatsapp/pricing),
    [status webhook](https://developers.facebook.com/documentation/business-messaging/whatsapp/webhooks/reference/messages/status), and
    [error codes](https://developers.facebook.com/documentation/business-messaging/whatsapp/support/error-codes).
    Graph codes `4`, `80007`, `80008`, `130429`, and `131056` are rate-limit
    signals; any
    retry remains bounded and lease-fenced. Because Meta supplies no send
    idempotency key, timeout/network/`5xx`/invalid-success ambiguity becomes
    `UNKNOWN` and is never retried automatically.
    A successfully claimed signed receipt also deletes at most 100 unattached
    message events whose seven-day deadline has passed, scoped to the exact
    senders resolved from that receipt. Monitor overdue orphan counts by sender;
    cleanup is intentionally opportunistic and a sender with no later valid
    webhook traffic can retain an overdue row until the next signed receipt.
11. Incident ownership, token-rotation and app-secret-rotation ownership,
   webhook/provider health monitoring, log retention, outage handling, and
    customer support/escalation include a human queue for `UNKNOWN` messages and
    are documented outside the repository gaps noted in `SECURITY.md`.
12. A named owner signs off the versioned effective and expiring rate card, its
    update cadence, and alert threshold. V1 estimates only `+91` India
    recipients; an unsupported destination must fail closed rather than use a
    guessed rate. Queueing, planning, and dispatch fail closed at expiry.
13. Separate human legal/privacy review approves the exact versioned operational
    consent wording, privacy-policy disclosure, Meta data processing/retention,
    opt-out behavior, customer-owned billing explanation, Utility template
    wording/category, support process, and incident notice obligations. Codex and
    repository tests do not establish legal compliance. Existing consent remains
    unknown and no customer/student is opted in by either migration.

### Mode and release controls

`META_WHATSAPP_MODE` is mandatory and may be only `TEST` or `LIVE`. Local
Development and Vercel Preview fail closed unless it is `TEST`; Vercel
Production fails closed unless it is `LIVE`. Tests must inject the fake client.
Provider mode is stored with sender and receipt identity; never infer it from
an ID or copy a row between modes.

All controls are false when absent and require a redeployment to change:

```text
WHATSAPP_INTEGRATION_ENABLED=false
  hides/blocks the integration and prevents ordinary WhatsApp table/provider use

WHATSAPP_META_ONBOARDING_WRITES_ENABLED=false
  blocks new provider onboarding, registration, and other onboarding mutations

WHATSAPP_META_TEMPLATE_WRITES_ENABLED=false
  blocks controlled creation of managed Utility templates; does not block reads

WHATSAPP_META_MESSAGE_WRITES_ENABLED=false
  prevents every new provider message request while preserving queue/budget/history

WHATSAPP_AUTOMATION_PLANNER_ENABLED=false
  prevents automatic collection queue planning; does not authorize provider delivery

WHATSAPP_REPORTS_ENABLED=false
  blocks report subscription, preview, snapshot, queue, and report dispatch paths

WHATSAPP_REPORT_PLANNER_ENABLED=false
  prevents automatic report queue planning; does not authorize provider delivery

WHATSAPP_SERVICE_NOTICES_ENABLED=false
  blocks service-notice preview, queue, and dispatch paths

WHATSAPP_HEALTH_RECONCILIATION_ENABLED=false
  blocks read-only provider-health cron work; it does not authorize writes

WHATSAPP_OPERATIONS_UI_ENABLED=false
  hides the server-projected incident/safety/job operations surfaces only

WHATSAPP_WEBHOOK_INGEST_ENABLED=false
  independently blocks verification/receipt ingestion and WABA subscription work

WHATSAPP_LIVE_CANARY_ORG_IDS=<exact reviewed IDs only>
  additionally restricts enabled onboarding writes to exact valid IDs in LIVE
  Vercel Production; an empty or malformed list permits nobody

WHATSAPP_LIVE_DELIVERY_CANARY_ORG_IDS=<exact reviewed IDs only>
  separately restricts template and message writes in LIVE; empty/malformed permits nobody

WHATSAPP_LIVE_AUTOMATION_CANARY_ORG_IDS=<exact reviewed IDs only>
  combines with the delivery canary for automatic collection/report work in LIVE;
  empty/malformed permits nobody

WHATSAPP_HEALTH_CANARY_ORG_IDS=<exact reviewed IDs only>
  separately restricts read-only provider health work in LIVE; empty/malformed permits nobody
```

The integration flag is a prerequisite for every WhatsApp path. Onboarding,
template creation, message delivery, collection/report planning, reports,
service notices, provider-health reconciliation, operations UI, and webhook
ingestion are independent gates. LIVE onboarding uses only the onboarding
canary; template/manual message writes use the delivery canary; automatic
collection/report work requires the exact organization in both delivery and
automation canaries; health reads use the health canary. Template creation does
not authorize a message; planning does not authorize dispatch; disabling a
planner does not disable already queued manual work; disabling message writes
must make no new provider message call while leaving queue, status/history,
reserved budget, students, payments, snapshots, notices, incidents, and jobs
unchanged.

Changing a flag requires a new deployment and does not cancel an in-flight
provider request. Disabling any flag must not delete sender, mapping, consent,
template/binding, message/event, receipt, audit, budget, or provider-ID evidence.
To contain the whole integration, deploy the integration flag false, clear every
canary list, and separately pause the WhatsApp cron schedules; do not use a
credential rotation as a routine kill switch.

The branch-local controls have different scopes. Delivery disable atomically
cancels every safely unsubmitted manual and automatic branch message, releases
`RESERVED` budget, and preserves rows plus accepted/ambiguous history; therefore
an old manual batch cannot resume after re-enable. Automation-only disable
cancels safely unsubmitted automatic rows only and leaves manual rows governed by
the delivery/message-write controls.

Every provider mutation uses a short local claim/validation transaction, commits
it, uses a final short admission transaction to check both full/requested pause
state and stamp the exact leased message, performs the bounded Meta request only
after that commit, and then finalizes under the same lease in a new short
transaction. A local pause request blocks new admissions immediately, reports a
draining state while an earlier admitted request settles, and records full pause
only after no admitted `SUBMITTING` row remains. Never call Meta while a student, payment, consent,
recipient, settings, outbox, frequency, or budget transaction is open. On an
ambiguous message response, do not repeat the request: preserve `UNKNOWN`, the
provider correlation evidence already stored, and committed estimated budget for
operator review.

### Database-first hold, migration, and safe enable order

Use this order for the reviewed expansion. Do not collapse separately observed
steps or turn the later operations into an automatic pipeline.

1. Complete draft review and require green CI for the exact commit.
2. Confirm the recorded human-owner approval of the `SECURITY.md` policy diff.
3. Confirm ADRs 0003 and 0004 are recorded as Accepted and ADR 0002 remains
   Proposed; none of those statuses authorizes deployment or rollout.
4. Confirm no real provider credentials, WABA, template, message, report,
   notice, or health operation was used by development or automated tests.
5. While the previously compatible application is still serving, ensure
   integration, onboarding, template writes, message writes, both planners,
   reports, notices, health, operations UI, and webhook ingestion are false and
   every Live/health canary is empty. Pause the dispatcher schedule through the
   approved Vercel control, verify the schedule state, and allow the last worker
   and lease to drain. If PR2
   integration is enabled, first deploy/configure the complete hold without the
   PR3 application artifact.
6. Run the read-only Production migration preflight above and record exact
   counts/metadata privately.
7. Enter the approved deployment/traffic hold. Stop new deployments and hold
   student creation/update, imports, and other schema-dependent mutations until
   migration verification completes; follow the repository incident procedure
   if the hold cannot be established. Re-run the read-only WhatsApp in-flight
   query immediately before migration and require exactly zero; do not continue
   while any active `CLAIMED` lease or `SUBMITTING` row remains.
8. Apply the protected pending additive PR3 and PR4 Prisma migrations through
   the approved Production workflow before promoting the new application.
9. Repeat both migration baselines while traffic remains held; verify all
   existing students are `LEGACY`, every new PR3/PR4 table is empty, automation
   timestamps/rules are absent, no report is enabled, no subscription is active,
   no sender is unexpectedly paused, delivery stays disabled, existing template
   hashes/bindings and provider IDs are unchanged, payment constraints/history
   remain intact, and migration status is clean.
10. Promote the exact reviewed application commit only after step 9 passes,
    release the traffic hold, then verify ordinary Production sign-in,
    owner/staff, branch, student, payment, billing, import, and AI review flows;
    also verify flag-off routes do not claim work, create a message, or call
    Meta.
11. Keep every template/message/planner/report/notice/health/operations control
    false and every Live/health canary empty.
12. Configure an isolated Meta Test environment only after callback, monitoring,
    `UNKNOWN` review, rate-card, security, and legal/privacy prerequisites exist.
13. Validate managed-template installation in TEST, wait for provider approval,
    sync provider truth, and require every used binding to be `APPROVED` and
    `UTILITY` with the exact catalogue hash.
14. Create one founder-controlled synthetic student/guardian mapping with
    explicit versioned operational consent. Do not bulk-opt-in or use customer
    data for the first exercise.
15. With planning still false, enable delivery for that Test branch and validate
    one reviewed manual preview/queue/dispatch. Confirm one `wamid`, one committed
    estimate, and no duplicate on request replay.
16. Validate provider-signed sent, delivered, read, and definite-failed events,
    out-of-order non-regression, exact STOP/button opt-out, and future
    unsubmitted-message cancellation without retaining raw body/text.
17. In isolated Test data, confirm one self-subscription with the signed exact
    challenge, one aggregate report, scoped `STOP REPORTS`, one typed notice,
    notice cancellation, and full `STOP`; prove no names/phones/raw commands or
    attendance claims enter snapshots, incidents, jobs, or logs.
18. Exercise fake ambiguous outcomes and a stale submitting lease; require
    terminal `UNKNOWN`, committed budget, sender threshold containment, a
    deduplicated incident, no automatic retry, and later signed-status
    reconciliation without resend.
19. Exercise read-only health and maintenance with an injected provider. Prove
    no provider mutation occurs, unhealthy reads preserve prior truth, job
    evidence is integer-only, and retention never deletes submitted/consent/
    audit history.
20. Hold message/template writes again and review costs, rate limits, failures,
    opt-outs, receipts, queue depth, privacy, and operational evidence.
21. Request separate Live authorization only after App Review/Advanced Access,
    customer-owned billing, stable callback, monitoring, support, legal/privacy,
    and rate-card signoff are proven.
22. Add exactly one approved organization to the delivery Live canary; keep
    onboarding, automation, and health canaries separate and empty. Start with
    managed-template install/sync and manual sending only.
23. Observe the approved canary window for cost estimates, provider Dashboard
    state, `UNKNOWN`, failures, throttling, opt-outs, duplicate protection, and
    tenant-safe history.
24. Add that organization to the automation canary and enable one planner only
    after the manual Live canary passes. Confirm automation is prospective and
    no historical welcome, due, confirmation, or report blast occurs. Enable
    reports/notices/health one at a time in separately observed deployments.
25. Expand organizations/branches gradually through explicit approvals. Never
    enable by wildcard, public pricing launch, or broad historical catch-up.

Do not allow Vercel to promote this commit before the protected migration has
completed and been verified. WhatsApp kill switches prevent provider and PR3
workflow writes; they do not make ordinary Prisma student queries compatible
with a schema that lacks `Student.enrollmentSource`.

### Separately approved Test onboarding procedure

This is a future procedure, not evidence that setup has occurred:

1. Prove Preview uses an isolated database, Clerk development instance, stable
   HTTPS host, and only dedicated Meta Test assets. Verify all nine Meta
   configuration names are present by name without printing their values, that
   mode is `TEST`, and that Graph version/configuration match the reviewed app.
2. Deploy with integration enabled but onboarding writes and webhook ingest
   held. Confirm ordinary settings render, Basic/nonowner/read-only users remain
   denied safely, browser JSON contains no secret/system token, and no provider
   call occurs.
3. Configure and verify the public callback as described below. Enable webhook
   ingestion in a new observed deployment only after signature/receipt
   monitoring is ready.
4. In a separate observed deployment enable onboarding writes for the Test
   exercise. Use an entitled, writable organization owner. The intent must be
   one-time, approximately ten minutes, and only its hash may appear in the
   database.
5. Complete one mocked-first and then separately approved real Test Embedded
   Signup. Confirm the server verifies app/scopes, authorized WABA, phone
   membership, Test mode, system-user task, and subscribed app before sender
   finalization. Browser IDs alone are not evidence.
6. If provider truth says registration is required, use the owner-only six-ASCII-
   digit action. Never capture the PIN in logs, screenshots, tickets, browser
   persistence, or the database. Confirm a provider refetch proves registration.
7. With template writes still held, run provider-authoritative synchronization
   and confirm only bounded normalized metadata is stored. In a separate approved
   Test deployment enable template writes, install only the code-defined `en_IN`
   and/or `hi` Utility catalogue, then hold writes. Query provider truth until the
   exact catalogue bindings are `APPROVED` and `UTILITY`; rejected, pending,
   marketing, paused, disabled, stale, hash-mismatched, or `UNKNOWN` templates
   are not sendable.
8. Verify branch assignment is same-organization and leaves delivery/automation
   disabled. Record one synthetic explicit operational consent and mapping, set
   an owner-approved estimate budget, enable delivery only, and keep planning
   false. Preview and queue one manual request; confirm queueing creates no Meta
   request and the dispatcher is the only message caller.
9. Enable message writes in a separate observed Test deployment, invoke the
   protected dispatcher manually once, and verify exactly one provider `wamid`,
   committed budget, status webhooks, duplicate safety, and exact STOP. Exercise
   ambiguity only with a fake provider and require `UNKNOWN`/no retry.
10. Hold onboarding/template/message/planner writes again and redeploy after the
    exercise. Retain safe audit/receipt/message evidence; do not delete outbox,
    consent, `UNKNOWN`, or customer/provider assets to simulate rollback.

### Meta webhook setup and health

1. Confirm the stable HTTPS host reaches GET and POST
   `/api/whatsapp/webhook` without Clerk or broad Deployment Protection while
   all unrelated routes retain their normal protection.
2. Configure the private verification token in Meta and the deployment. The GET
   challenge returns plain text only for exact mode/token/challenge input;
   never log the token or include it in retained evidence.
3. Configure the reviewed WhatsApp event subscriptions on the Meta app. Let the
   connection flow query the WABA subscribed-app state and add this app only
   when missing; do not remove other apps or replace a customer callback.
4. With the ingest flag enabled, deliver a provider-signed Test envelope. POST
   accepts at most 512 KiB, verifies `x-hub-signature-256` over exact raw bytes
   before JSON parsing, and persists bounded mode/hash/asset/event metadata
   before `2xx`. It stores neither raw body nor message text.
5. Replay the exact signed bytes and require harmless duplicate success with no
   duplicate side effect. Deliver a correctly signed unknown WABA/phone and
   require a generic ignored receipt without tenant disclosure.
6. Deliver bounded signed `sent`, `delivered`, `read`, and `failed` examples,
   including duplicate, out-of-order, and status-before-API-finalization cases.
   Require one deduplicated append-only event per provider identity and a
   non-regressing projection. Optional `billable`/category/pricing metadata may
   be recorded when authoritative, but `actualCostMicros` stays null.
7. Deliver normalized text exactly `STOP`, exact `STOP REPORTS`, an exact valid
   `START REPORTS <code>`, the managed `Stop reports` label/payload, the existing
   `LABLORDS_STOP_UPDATES` payload, near misses, duplicate commands, bare `START`,
   and `PAID`. Full STOP keeps broad operational opt-out behavior; report STOP
   affects only report consent/subscriptions; only a live unexpired challenge
   for that sender and phone may confirm. In one envelope, deliver an expired
   confirmation followed by a valid confirmation from the same phone with
   distinct provider message IDs; require both to be processed in order. Replay
   one provider message ID and require only that identity to deduplicate. No raw
   body/text/code/error is stored, no reply is sent, and no payment changes.
8. Alert on verification/signature failures, receipt persistence/lease failures,
   backlog, provider outage/rate limiting, template reclassification, failed and
   `UNKNOWN` messages, loss of callback reachability, budget threshold, and
   opt-out anomalies. The repository defines tenant-scoped incidents and a
   human `UNKNOWN` queue, but no central alert-delivery sink or proven response
   process; those remain blockers before Live enablement.

Do not enable a real customer Production webhook or delivery canary as part of
repository implementation. Both require the separate approvals above.

### PR4 report, notice, safety, and health operations

- Confirm every report recipient through signed inbound proof before activation.
  Use synthetic Test recipients first. Plaintext challenge codes are one-time
  display data: do not screenshot, log, ticket, or persist them. Verify expiry,
  five-attempt lockout, reissue invalidation, scoped opt-out, full opt-out, staff
  removal/permission-loss, owner/phone change, sender reassignment, and sender
  disconnect reconciliation.
- Review report preview/snapshot JSON for aggregate-only content, the exact
  local scheduled cutoff, and canonical UTC `metricsAsOfAt`. Prove payments,
  active students, dues/overdue, capacity/allocation, and WhatsApp outcomes use
  that one transaction-snapshot instant and the rendered local as-of label
  matches it. Capacity is shift-slot usage, not attendance. Inspect one branch
  and one consolidated owner report, then prove the latter uses only its
  separate organization report budget.
- Create two synthetic subscriptions in one scope at the same cutoff and one at
  a different cutoff. Require the first pair to share one immutable snapshot and
  the third to create a distinct snapshot. Verify the unique identity, source
  fingerprint, and message dedupe all include `scheduledCutoffAt`; never edit or
  repurpose an earlier snapshot to satisfy a later schedule.
- Exercise the exclusive trust-window boundaries. The end is the earlier of one
  hour after cutoff or next local midnight. At/after that instant, or whenever
  canonical metrics cannot be proven, require a safe `REPORT_FAILURE` incident,
  no new reservation/provider call, and planner skip or dispatcher suppression.
- Service notices may be only closure, hours-changed, or maintenance contracts.
  Verify the fixed reason, typed time/date, managed template hash/category,
  unique consented audience, 500-recipient rejection, explicit estimate
  confirmation, 30-day horizon, full reservation, idempotent replay, partial
  cancellation, STOP reconciliation, and completion state before rollout.
- Review the rate-card state before queueing and again before dispatch. `VALID`
  and `EXPIRING` are estimates only; `NOT_YET_EFFECTIVE` and `EXPIRED` hold new
  reservations/submissions. Rotate to a reviewed new version before expiry in a
  new deployment; never edit historical message estimate snapshots.
- Inspect sender safety and active incidents before each canary expansion. Three
  ambiguous outcomes or ten reviewed sender/provider failures within ten minutes
  closes the local admission gate. Invalid individual destinations are excluded.
  A pending pause means new calls are blocked while an earlier durable admission
  drains; full pause is recorded after the drain. Pause makes no provider
  mutation. Resume is owner-only, explicitly confirmed, and requires a
  current rate card, active unrestricted sender, recent successful unrestricted
  health read, exact healthy bindings for current queued work, healthy templates
  for enabled automation/report configuration, and no critical blocker. Prove
  an unused rejected optional template and an unused language do not block
  resume, while a queued message with that exact rejected binding remains
  blocked. Resume never retries `UNKNOWN`.
- Acknowledge only to record awareness. Resolve only through verified local/
  signed/provider evidence. Do not edit an incident or message to make a queue
  look healthy. Later signed delivery/failure for `UNKNOWN` may project and
  resolve without resending the original request.
- Health reconciliation is a read-only provider boundary. Review traces/tests
  to prove it only reads WABA, phone/registration/quality/restriction,
  subscribed-app, and template status/category. It must never register,
  subscribe, create, send, remove, share credit, or erase prior truth after an
  ambiguous read. Start with one Test health canary.
- Webhook-stale alerting needs recent provider activity; sender silence by itself
  is not degradation. Compare last accepted/provider activity, valid signed
  known-sender receipt time, and the approved threshold before declaring an
  incident.
- Each report, health, and maintenance cron run persists bounded integer-only
  evidence. Inspect status/counts/errors and absence of IDs, phones, names,
  amounts, rendered content, and secrets. Maintenance may expire/recover/delete
  only the reviewed safe classes and limits; accepted messages plus consent and
  audit history are permanent operational evidence.
- Keep operations UI disabled until its server projections and authorization are
  approved. UI hiding is not a security control; inspect the corresponding API
  denial for foreign, unentitled, read-only, and insufficient-permission users.

### Credential rotation, provider outage, and disconnect

- Environment changes require a new deployment. Rotate the system-user token
  at Meta/secret manager, deploy the replacement, prove bounded provider reads
  and assignment/subscription state, then revoke the old token. Never store a
  customer token to bridge a rotation.
- App-secret rotation changes both server API authentication and webhook HMAC.
  The current WhatsApp handler has no old-secret overlap list, so plan a
  provider-coordinated cutover and observation window; do not invalidate the
  old secret until the new deployment and Meta configuration are ready. Verify
  a signed Test delivery after cutover without retaining raw bytes.
- Rotating the webhook verification token requires updating the server secret,
  redeploying, and completing Meta's callback verification in an approved
  sequence. It does not authenticate POST deliveries; the app-secret HMAC does.
- During a Meta outage, hold onboarding, template, and message writes and the
  planner in a new deployment; separately pause the WhatsApp schedules and
  preserve sender/intents/provisioning/outbox/budget/audit state. Keep signed
  webhook ingestion active unless it is itself harmful; if disabled, track
  provider retries/backlog. Never blindly retry an ambiguous system-user
  assignment, WABA subscription, phone registration, template creation, or
  message send. Refetch provider truth where a read can prove it; message
  acceptance that cannot be proven remains `UNKNOWN` for human review.
- A local Lab Lords disconnect is not a provider disconnect. It marks the
  sender `DISCONNECTED`, unassigns branches, and preserves history. It does not
  deregister the phone, unsubscribe the WABA, remove a system user, delete a
  WABA/template, revoke the customer's number, or alter Meta billing. Any
  destructive provider action needs a separate operator/customer decision.

## Import Assistance V2 rollout

The repository pins `workflow` 4.6.0 and implements opaque-ID Workflow
orchestration over an application-visible PostgreSQL ledger. The architecture
proposal is
[`0001-managed-workflow-for-import-execution.md`](./decisions/0001-managed-workflow-for-import-execution.md),
whose status remains **Proposed**. Code presence, a green build, or a deployed
migration does not approve Production execution. A human owner must explicitly
approve the decision and the security/data-residency review before enabling the
feature.

The PostgreSQL ledger—not Workflow state—is business truth for branch scope,
requesting user, target revision, immutable plan hash, deterministic item keys,
leases, retries, cancellation, progress, and redacted outcomes. Workflow inputs
and step outputs contain opaque run IDs and bounded counters only. A step may
claim at most 25 items; each item rechecks current authorization, entitlement,
branch writability, object scope, plan revision, and lease inside the same short
transaction as the domain mutation and completion marker. No import mode is a
whole-file transaction, and cleanup is not rollback.

### Required evidence before enabling

1. Before routing users to the new application, apply any pending additive
   import migration through the normal reviewed path and confirm compatibility
   with the previous release. Verify unfinished V1 sessions are archived and receive
   the migration's 30-day purge deadline; do not rewrite terminal V1 history.
2. In an isolated Preview environment, verify `workflow` 4.6.0, the Next.js
   Workflow build integration, provider-authenticated internal endpoint, Fluid
   Compute/runtime configuration, deployment pinning, retry/resume behavior,
   provider operator access, and actual orchestration-data retention/region.
   The Proposed ADR records `iad1` for stable Workflow v4, but the operator must
   verify current provider truth instead of relying on that statement.
3. Complete and approve the personal-data review. Prove Workflow receives only
   opaque IDs/revisions/hashes/cursors/counts while source rows, personal
   values, branch configuration, and complete mutation payloads remain in the
   authorized PostgreSQL ledger. Use synthetic data for all acceptance and
   benchmark work.
4. Benchmark representative 100-, 500-, and 2,000-row imports, including the
   highest-fan-out approved goal and configuration/allocation/payment cases.
   Record row count, deterministic mutation-item count, analysis duration,
   completion duration, retries, database/runtime usage, and observed
   percentiles. Derive separate owner-approved analysis and completion SLOs;
   do not invent thresholds in configuration or this runbook.
   `pnpm benchmark:import-v2` provides a reproducible synthetic parser and
   immutable-plan expansion baseline. Its output is explicitly compile-only;
   it cannot substitute for staging-equivalent durable execution evidence.
5. Derive `IMPORT_MAX_PLANNED_MUTATIONS` from measured item counts, not the row
   cap. Demonstrate the approved largest workload with at least a further
   two-times passing headroom, record the evidence and owner, then set the
   positive integer cap. A missing/invalid cap or a plan above it must fail
   closed before a run is created.
6. Exercise authentication revocation, tenant/branch mismatch, permission and
   writability changes between items, stale revisions, duplicate idempotency
   keys with same and different request hashes, duplicate Workflow delivery,
   lease expiry, transient retry, permanent failure, cancellation, browser
   resume, provider-terminal attached-run replacement, repair through a new
   revision, and both readiness policies. Use an independently verified
   disposable PostgreSQL target for real V2 mutation-plus-marker and replay
   tests. Confirm already completed items are not duplicated or described as
   rolled back.
   For a deliberately isolated local database, the integration bootstrap may
   use `TEST_DATABASE_URL` only when `TEST_DATABASE_RESET_CONFIRM` exactly
   matches the URL's database name. This opt-in does not remove the operator's
   responsibility to prove the target is disposable before the truncating test
   starts.
7. Exercise the 4.25 MiB request, 4 MiB source, 2,000-row, 64-column, 8 KiB-cell,
   and 32 MiB expanded-workbook limits; signature/encoding failures; malformed
   CSV quotes; duplicate/blank headers; multi-sheet/header selection; PDF beta
   warnings; AI prompt redaction; and recipe write/read redaction.
8. Verify terminal and inactive-draft transitions set `purgeAfter` 30 days out.
   Invoke `/api/cron/imports/daily` with the Preview-only secret; verify bounded
   counts, duplicate delivery, expired waiting/queued/retryable-run
   terminalization, running-lease concurrency, consistent final counters,
   payload/error scrubbing, staging deletion, and retained redacted run history.
   Establish monitoring for overdue staging rather than assuming the declared
   schedule executed.
9. Require green targeted tests, `pnpm test:workflow`, the broader affected
   suite, lint, build, and Preview smoke evidence. Record the approved rollback
   authority, observation window, alerts, and how active runs will be drained
   or cancelled.
10. Set the reviewed mutation cap on the release deployment. Promotion opens
    import admission for eligible branches. Verify the synthetic rehearsal,
    rollback authority and ledger, Workflow and retention monitoring before
    promotion. Observe that telemetry as traffic reaches the new release.

### Disable, rollback, and recovery

- To pause new imports, use the deployment's traffic controls to hold POST
  requests for session creation, analysis, commit, retry and resume on every
  serving deployment. Keep run-status reads and authorized cancellation
  available. Verify the hold at ingress and check the ledger for work admitted
  before it took effect. The plan mutation cap limits the size of reviewed
  work. Uploads and analysis can still start when the cap is missing.
- Inspect durable PostgreSQL run/item state before choosing to drain or request
  cancellation. Do not delete Workflow state, run items, plans, idempotency
  keys, or success markers to simulate rollback.
- Workflow runs are deployment-pinned. Application Instant Rollback does not
  stop them, reverse committed domain mutations, reverse the additive schema,
  restore archived V1 drafts, or change the active retention schedule.
- Keep the additive migration in place and prefer a compatible forward fix.
  Before repointing traffic to older code, prove it tolerates the current schema
  and nullable retained run references.
- Disable the import-retention cron separately only when retention itself is
  harmful, then verify the Schedules view and track the staging backlog. A
  disabled purge is not a substitute for stopping Workflow execution.
- Recovery means reconciling plan/run/item counts and created entity IDs,
  repairing through a new revision/plan when appropriate, and preserving a
  truthful partial-result history. It does not mean file-wide rollback.

## Vercel Schedules

[`vercel.json`](../vercel.json) defines four named HTTP path schedules using `GET` and UTC.

| Path | Schedule | UTC interpretation | Repository behavior |
| --- | --- | --- | --- |
| `/api/cron/payments/daily` | `0 0 * * *` | Daily at 00:00 UTC | Generates due payments for active students using duplicate-safe database writes |
| `/api/cron/billing/hourly` | `0 * * * *` | At minute 0 of every UTC hour | Processes billing deadlines, retries, cancellations/replacements, expired leases, and reconciliation |
| `/api/cron/imports/daily` | `30 0 * * *` | Daily at 00:30 UTC | Drains at most 20 batches of 100 expired staging sessions, terminalizing stale active ledger work before scrubbing retained run-item payloads/errors |
| `/api/cron/admissions/daily` | `45 0 * * *` | Daily at 00:45 UTC | Expires overdue admission applications |

Production promotion registers these schedules. Confirm one enabled schedule
per route in the project's Schedules view. Their shortest interval is one hour,
within the [Hobby frequency limit](https://vercel.com/docs/schedules/limits).
Allow for dispatch jitter when checking execution times.

WhatsApp planning, dispatch, reports, health and maintenance have no static
registrations. Check for leftover external or dynamic registrations separately.
The five authenticated endpoints under `/api/cron/whatsapp/` remain available
and return `held: true` even with previous rollout flags enabled. The hold in
[`lib/whatsappRelease.ts`](../lib/whatsappRelease.ts) also blocks setup and
manual queuing. Signed webhooks still require both integration and ingestion
flags and normal verification. Before resuming, review pending jobs, leases,
unknown submissions and retention, confirm the hosting plan supports the
chosen cadence, and restore schedules under the separate WhatsApp rollout.

On a failed path invocation, check execution history and durable worker state.
The next scheduled pass can recover due work, or an operator can invoke the
same schedule after checking its lease and outstanding actions. Vercel does
not automatically retry HTTP path targets.
[Schedule retry behavior](https://vercel.com/docs/schedules/concepts).

All cron routes fail closed unless the request carries the exact `CRON_SECRET`
as a Bearer authorization header. Never place the secret in a URL, screenshot,
ticket, shell history, or report. Use an approved client that can set a private
header when manually testing a protected route.

Operational expectations:

- Vercel may deliver a scheduled event more than once or overlap executions.
  The application has duplicate-safe payment creation, durable billing
  idempotency/leases, locked import retention, one-branch planner leases with
  stable business-event dedupe, report/health leases, job-run evidence, and
  message dispatcher leases with stale-worker fencing. Operators must still
  inspect errors, runtimes, queue depth, overdue staging, rate limits, failed
  messages, incidents, safety state, webhook health, and every `UNKNOWN` outcome.
- For Preview tests, verify the branch and destination, then invoke each protected
  WhatsApp Preview endpoint manually with its controlling flag false and require
  an authenticated `2xx` held/zero result with no PR4 table/provider work. Later
  Test-only invocations follow the approved rollout: planner remains false for
  the first manual send; when separately enabled, invoke plan once, inspect the
  isolated outbox/budget, then invoke send once. Never point Preview at
  Production data or Live Meta assets.
- The payment and import daily responses report processing counts. Import
  retention reports batches, selected sessions, scrubbed run items, purged
  sessions, the exact remaining backlog, and whether the 20-batch ceiling was
  reached. The hourly response reports deadline, retry, replacement and
  reconciliation counts, including a failure count. A partial failure returns
  HTTP 503. WhatsApp planner reports
  held/claimed/completed/failed branches, planned/skipped/cancelled messages, and
  its limit; dispatcher reports held/claimed/accepted/retried/failed/unknown/
  suppressed messages and remaining backlog. Report/health/maintenance responses
  and durable job evidence contain only bounded integer counts plus safe status/
  error codes. Retain only non-sensitive aggregate summaries for the release
  record.
- A `401` indicates missing or mismatched `CRON_SECRET`. A `404` indicates a
  route/deployment mismatch. A `5xx` requires log and state inspection before a
  retry.
- Rerunning a daily job is designed to be idempotent. Import retention
  automatically drains its bounded 20-by-100 window; if `limitReached` is true,
  inspect runtime/database health and the reported `remainingBacklog` before an
  approved manual rerun. A `5xx` means the invocation failed closed and must be
  investigated before retry. For hourly billing,
  retry only after checking durable operation state; ambiguous/manual-review
  billing cases must not be forced through automatically. A
  `retriedReplacementCancellations` count represents provider reads that reconcile
  candidate cleanup; it must never represent another cancellation submission.
- After WhatsApp reactivation, a planner rerun reclaims only an expired branch lease and uses stable business-
  event dedupe; a branch failure must not block later branches. Inspect
  `lastPlannerErrorCode`, queue/budget counts, and configuration revision before
  a manual rerun. A dispatcher rerun may reclaim a stale claim or a stale
  unadmitted `SUBMITTING` row. Only a stale row with durable
  `providerCallAdmittedAt` evidence becomes `UNKNOWN`; never force or reset an
  admitted row to retry.
- To pause one job, disable its named schedule in the Vercel Schedules view
  and verify the environment and resulting state. Changing `CRON_SECRET` alone is not a clean pause.
- After an Instant Rollback, inspect the Schedules view for the target environment.
  [Vercel restores that deployment's static schedules](https://vercel.com/docs/schedules/concepts).
  A newly recreated Production schedule can start active.

## Razorpay webhook and billing rollout

### Billing recovery and gateway hardening — 2026-10-22

Owners open Account → Billing and select the affected branch. Saved organization billing
URLs redirect to Account. For recovery,
use the existing owner recovery/reconciliation action and inspect its typed
outcome. Exact recovery closes its corresponding provider-action receipt in the
same transaction. Reconcile previously adopted exact-settlement updates to repair
stale matching receipts; do not delete receipts, clear unrelated holds or replay
an uncertain provider write manually.

A branch with an existing card, UPI or eMandate uses explicit replacement
authorization for a plan or payment-method change. Account capability settings
choose the methods offered in Checkout. Reconcile an unknown source method and
use the original operation when recovering historical native scheduled changes.

For release evidence, test initial paid Basic and Standard access separately
from replacement authorization, source retirement and later cutover. Confirm a
card plan change returns a replacement Checkout, creates one frozen candidate
and sends no plan/quantity PATCH to the source. Check current paid access and
branch writability before and after authorization, and require the existing
exact evidence before paid promotion. Downgrades use the next safe-cycle
boundary, which can be later than the immediately upcoming renewal. A native
update/undo sandbox test cannot substitute for this replacement path. Keep lost
response recovery and the next independently requested change as separate
assertions, checking every provider-write category for a read-only recovery.
Check that retry reopens the existing replacement Checkout returned by the owner
operation endpoint without a new plan request. For branches awaiting activation, test
both retry and discard: an absent candidate pointer must not permit local
cleanup while provider creation is in flight or uncertain.

For a future-start CARD/UPI mandate, Razorpay can fully refund the INR 5
verification token before the callback is read. This token can establish only
authorization, never a paid billing period. Recovery requires the exact verified
callback binding (organization, change, mode, subscription and payment), an
authenticated future mandate with zero paid cycles and complete empty invoice
history, and unchanged frozen terms. The signature-verified callback claim now
records that binding before provider reads. A delayed read can recover from it;
an older quarantined callback without retained proof must remain held. Do not
backfill proof from an unverified payment hint or generate a replacement
signature. A refunded invoice remains invalid paid-settlement evidence. In
release checks, verify both delayed/refunded authorization recovery and rejection
of proof reused for a different payment, and confirm paidThrough stays unchanged.

Include a future-start case. Check the original mandate start, owner trial end
and quoted first debit for the replacement. A renewal inside the retirement
window stays on the original mandate. After the undo cutoff, an authenticated source can be
retired immediately only while its source/candidate/frozen start matches the
still-future effective date. Require exact candidate authorization, matching
source terms, explicit zero provider paid count, no current paid period or local
paid pointers/invoices, complete empty provider invoices, a fresh provider read,
and an unchanged local scope before the fenced CANCEL_SOURCE dispatch. A lost
response is recovered by reading exact unpaid terminal source state without
another cancel. Paid sources still use cycle-end cancellation. Candidate
authorization and source retirement do not bypass the later paid-promotion
checks. Keep this scenario's evidence distinct from an ordinary paid renewal
replacement; a Test card checkout alone does not prove either cancellation path.

Invoice reconciliation requests pages of 100 with `skip`, requiring an empty
terminal page and validating identities/counts/duplicates on every page. The
adapter allows at most 25 requests per collection; reaching the bound or a failed
page retains the unresolved state. A large history requires reviewed investigation,
not a partial-list fallback. Local, Preview, Development and unknown deployment
contexts require Test mode; only explicit `VERCEL_ENV=production` accepts Live.

Authorization-expiry cancellation rechecks exact uncharged CREATED/AUTHENTICATED
state, zero paid count, absent current period and an empty invoice collection,
then rechecks provider/local state under its lease. Newly observed billing activity
is left for reconciliation. Razorpay offers no atomic read-and-conditional-cancel
operation here; a provider transition after the final read remains a distributed
race requiring provider-side sandbox observation before release.

The October gateway change used the existing schema. The branch billing rollout
requires its forward migrations and observed Test checkout, callback and signed
webhook evidence before an operator authorizes Live billing. Local unit/browser simulations and a
successful Test API read do not establish those external outcomes.

The webhook endpoint is `POST /api/razorpay/webhook`. It requires a valid
Razorpay signature over the exact bounded raw bytes before parsing. A numeric
`Content-Length` above 512 KiB is rejected before body access; streamed bodies
are cancelled at the first byte above the same limit and receive `413`. The
event ID and raw-byte payload hash provide durable duplicate detection: retrying
the same event and body is safe; reusing an event ID with a different body is a
`400` collision. A receipt claim commits before provider reconciliation. An
unexpired nonowner duplicate receives `2xx` with `processing: true` and performs
no provider work; expired claims are reclaimable. Only the exact claim token,
start time, lease deadline, and attempt number can finalize success or failure.
Failed owner processing remains retryable.

### Webhook receipt-claim migration

Migration `20260831120000_add_razorpay_webhook_claim` adds nullable
`processingToken`, `processingStartedAt`, and `processingLeaseUntil`, plus
`attemptCount` defaulting to zero and supporting indexes. It changes no receipt,
subscription, billing-change, invoice, student-payment, or provider state.

This is a database-first expansion, but the old and new webhook worker protocols
must not overlap. The old application ignores the new token fields and can
finalize by event ID/hash alone; schema compatibility is therefore not worker-
protocol compatibility. Before the migration/application cutover, establish an
operator-owned webhook-ingress hold that prevents new requests from reaching the
old deployment, record the hold time in UTC, and retain provider deliveries for
later replay/reconciliation. Do not use a client-side flag or a secret change as
the hold.

Back up the selected database, confirm the exact deployment target, and record
these pre-operation counts without printing payloads or connection values:

```sql
SELECT
  COUNT(*) AS receipt_count,
  COUNT(*) FILTER (WHERE "processedAt" IS NOT NULL) AS processed_count,
  COUNT(*) FILTER (WHERE "processedAt" IS NULL) AS unprocessed_count
FROM "RazorpayWebhookEvent";
```

Apply through the protected migration workflow, or use the approved target-bound
shell with `pnpm prisma migrate status`, `pnpm prisma migrate deploy`, and a
second `pnpm prisma migrate status`. Before promoting the new application,
verify the expansion and existing-row backfill:

```sql
SELECT "column_name", "is_nullable", "column_default"
FROM information_schema.columns
WHERE "table_schema" = 'public'
  AND "table_name" = 'RazorpayWebhookEvent'
  AND "column_name" IN (
    'processingToken',
    'processingStartedAt',
    'processingLeaseUntil',
    'attemptCount'
  )
ORDER BY "column_name";

SELECT
  COUNT(*) AS receipt_count,
  COUNT(*) FILTER (WHERE "processedAt" IS NOT NULL) AS processed_count,
  COUNT(*) FILTER (WHERE "processedAt" IS NULL) AS unprocessed_count,
  COUNT(*) FILTER (
    WHERE "attemptCount" <> 0
       OR "processingToken" IS NOT NULL
       OR "processingStartedAt" IS NOT NULL
       OR "processingLeaseUntil" IS NOT NULL
  ) AS unexpectedly_claimed_existing_count
FROM "RazorpayWebhookEvent";
```

With ingress held, the three receipt counts must equal the recorded pre-
operation counts and `unexpectedly_claimed_existing_count` must be zero. Stop on
any other result. Next, use the old deployment's runtime logs and request state
to prove that every webhook invocation started before the hold has terminated.
The new two-minute lease is not evidence that an old worker drained, because the
old code never owned that lease. If any old invocation is active or its outcome
is unknown, keep ingress held and stop the promotion.

Only after that proof may the new application be promoted. Verify its migration
status and one signed canary, then release the ingress hold and use Razorpay
delivery evidence plus provider-authoritative reconciliation to recover every
event emitted during the hold. The old application ignores the additive fields;
the new application requires them, so migration remains database-first even
though worker promotion is drain-gated.

For application rollback, re-establish the ingress hold, prove all new token-
owned webhook invocations have terminated (or let their leases expire and
reconcile them under the new protocol), and retain the columns and all receipt
evidence. Do not roll directly back to the unfenced worker while a new claim is
active. Do not down-migrate or clear claims to manufacture recovery; prefer a
compatible forward fix.

### Trial branch removal review

Select the branch in Account Billing and inspect its removal receipt, effective
date, Undo cutoff, current mandate and any pending cancellation. The deadline
worker requires another active or pending branch before it archives this one.
When cancellation is required, verify the same-mode provider state, matching
cancellation receipt and absence of an unresolved attempt. An outstanding or
uncertain action must be reconciled on that agreement.

For a closure scheduled before branch billing, inspect the tenant's initialization
counts. A definite provider-free removal retains its original receipt and dates
and receives a branch-scoped closure record. An unresolved historical closure
needs owner and operator review of the original mandate, approvals and invoices.
Keep its provider obligations and outstanding charges on the original record.
Follow [initialization and recovery](billing/independent-branch-rollout.md).
### Initial subscription-provisioning migration

The September 5 replacement-provisioning and source-cancellation changes reuse
these existing columns and the audit ledger; they add no billing migration.
For a later approved rollout, hold interactive billing writes and deadline work,
drain old provider-mutating invocations, and inventory unresolved replacement
changes and source cancellations. An old attempt with no dispatch evidence is
unknown, not safe to retry. The new code sends such replacement retries to
manual review. Source calls made by the old code have no admission ledger;
identify and reconcile those operations before restarting deadline work.
Preserve provider IDs, attempts, frozen intent, and audit history. Do not clear
the lease or failure state to force retry. New replacement recovery may adopt
one matching uncharged CREATED object by read only. Source cancellation has no
automatic replay from ambiguity. Owner retry fetches the source and can adopt
terminal truth, or reuse a durable confirmed cancellation response with matching
current scheduled state. A scheduled-change flag alone and candidate
authorization are insufficient. Checkout replacement waits for terminal provider
state, including when local authorization expiry elapsed. A rollback must retain this fence and history;
use a compatible forward repair rather than restoring unfenced workers.

Migration `20260831160000_add_subscription_provisioning_intent` adds the
`PROVISIONING` billing-operation state, nullable immutable provisioning fields
to `OrganizationBillingChange`, and the tenant-scoped,
deduplicated `OrganizationBillingChangeAudit` ledger. It performs no backfill,
provider request, subscription cancellation, entitlement change, or rewrite of
an existing billing change.

This expansion is database-first, but old and new initial-checkout protocols
must not overlap. The old deployment can call Razorpay before recording a local
intent; the new deployment relies on the durable intent and admission marker to
decide that a create must never be repeated. Before migration, put
`RAZORPAY_BILLING_WRITES_ENABLED` on an operator-owned server-side hold, record
the UTC hold time, and stop new owner checkout submissions. Prove from runtime
request state and logs that every old-deployment initial-subscription request
and provider-create call started before the hold has terminated. A zero lease
count is useful but is not sufficient proof because the old create-before-intent
path could be between its provider call and local persistence.

After an approved backup and exact target/deployment confirmation, record these
pre-migration values without provider IDs or connection details:

```sql
SELECT COUNT(*) AS billing_change_count
FROM "OrganizationBillingChange";

SELECT COUNT(*) AS active_organization_mutation_leases
FROM "Organization"
WHERE "billingMutationLeaseToken" IS NOT NULL
  AND "billingMutationLeaseUntil" > CURRENT_TIMESTAMP;

SELECT "migration_name", "finished_at", "rolled_back_at"
FROM "_prisma_migrations"
WHERE "migration_name" = '20260831160000_add_subscription_provisioning_intent';
```

The active lease count must be zero after the request/provider-call drain, and
the migration-history query must return no row on first application. Stop on
any other result. Apply through the protected migration workflow, then run the
normal before/after `pnpm prisma migrate status` checks. While billing writes
remain held, verify the exact expansion:

```sql
SELECT enumlabel
FROM pg_enum
JOIN pg_type ON pg_type.oid = pg_enum.enumtypid
WHERE pg_type.typname = 'BillingOperationStatus'
  AND enumlabel = 'PROVISIONING';

SELECT "column_name", "is_nullable"
FROM information_schema.columns
WHERE "table_schema" = 'public'
  AND "table_name" = 'OrganizationBillingChange'
  AND "column_name" IN (
    'provisioningIntentVersion',
    'provisioningSourceSubscriptionId',
    'providerMutationAdmittedAt',
    'authorizedBillingModelVersion',
    'authorizedProviderStartAt',
    'authorizedProviderExpireAt',
    'authorizedTotalCount'
  )
ORDER BY "column_name";

SELECT
  to_regclass('"OrganizationBillingChangeAudit"') AS audit_table,
  to_regclass('"OrganizationBillingChangeAudit_dedupeKey_key"') AS audit_dedupe,
  to_regclass('"OrganizationBillingChangeAudit_organizationId_createdAt_idx"') AS audit_org_time,
  to_regclass('"OrganizationBillingChangeAudit_changeId_createdAt_idx"') AS audit_change_time;

SELECT
  COUNT(*) AS billing_change_count,
  COUNT(*) FILTER (
    WHERE "provisioningIntentVersion" IS NOT NULL
       OR "provisioningSourceSubscriptionId" IS NOT NULL
       OR "providerMutationAdmittedAt" IS NOT NULL
       OR "authorizedBillingModelVersion" IS NOT NULL
       OR "authorizedProviderStartAt" IS NOT NULL
       OR "authorizedProviderExpireAt" IS NOT NULL
       OR "authorizedTotalCount" IS NOT NULL
  ) AS unexpectedly_initialized_existing_count
FROM "OrganizationBillingChange";

SELECT COUNT(*) AS audit_count
FROM "OrganizationBillingChangeAudit";
```

Require one `PROVISIONING` enum row, all seven nullable columns, all four
non-null `regclass` values, the exact pre-migration billing-change count,
`unexpectedly_initialized_existing_count = 0`, `audit_count = 0`, and clean
migration status. Then promote the new provisioning code while writes remain
held. In isolated Test mode, create one checkout and verify an intent-created,
call-admitted, and provider-state-adopted audit sequence before releasing the installation-wide
billing write pause after the target checks pass.

For rollback, re-establish the billing-write hold and drain every new request and
lease. Retain the additive columns, audit ledger, and all provider/local
evidence. Do not send traffic to the old create-before-intent code while any new
provisioning row is unresolved or any admitted provider call may still be in
flight. There is no automatic down migration; prefer a compatible forward fix.

### Webhook operations

1. Use separate Test and Live endpoints, credentials, and webhook secrets.
2. Make the endpoint publicly reachable by Razorpay without weakening
   authentication elsewhere. Confirm any Preview Deployment Protection
   exception with the operator.
3. Configure exactly the approved event set in the
   [Branch billing provider setup](./workspace-billing-rollout.md) and
   [Razorpay live-review checklist](./razorpay-live-review.md).
4. Send a provider-signed Test delivery, require `2xx`, and verify one durable
   receipt with `attemptCount = 1` and provider-authoritative reconciliation.
   Confirm the stored status, customer, plan, quantity, paid period, invoice,
   and payment came from the provider fetch, not from the otherwise-valid signed
   payload snapshot.
5. Replay the same event after completion, then issue two simultaneous copies in
   Preview. Confirm one owner reconciles, the nonowner receives the generic
   in-progress success response, and one receipt is finalized. Test expired-
   claim recovery, out-of-order delivery, hash collision rejection, and lost-
   callback recovery before Production.
6. For secret rotation, add the new current secret and retain old secrets only
   through the owner-approved overlap in `RAZORPAY_WEBHOOK_OLD_SECRETS`. Redeploy,
   verify a signed delivery using the new secret, then remove the old secret and
   redeploy again.

Do not log or retain raw webhook bodies as incident evidence. Use event IDs,
payload hashes, timestamps, processing state, provider entity IDs, and redacted
error categories.

### Billing release controls

Branch billing is the active product. Set `RAZORPAY_BILLING_WRITES_ENABLED=false` during an emergency pause. Configure `RAZORPAY_MULTI_METHOD_SUBSCRIPTIONS_ENABLED` for supported recurring methods. Redeploy after a configuration change.

`RAZORPAY_BILLING_WRITES_ENABLED` is not a complete billing kill switch. Signed
webhooks, provider reconciliation, or work already in progress can still change
local state. When a billing incident requires a full worker pause, separately
disable the hourly cron and allow active branch mutation leases and provider requests to
drain according to the incident decision.

Use the repository scripts as follows:

- `scripts/razorpay-preflight.ts` is read-only and rejects mutation flags. Run
  it for the selected target with explicit expectations from the detailed
  billing runbook. It can assert an exact target with
  `--expect-database-fingerprint=<SHA256>`.
- Historical promotion commands exit before opening a database. Use the branch initialization procedure.
- `scripts/reconcile-legacy-paid-entitlements.ts` is provider-read-only and a
  database dry run unless `--apply` is present. Both modes require an explicit
  organization allowlist and expected Razorpay mode. Apply additionally requires
  the exact deployment target, database fingerprint, and fresh batch proposal
  hash; ambiguous evidence becomes manual review and never paid access.
- `scripts/audit-legacy-unsupported-method-cancellations.ts` is a dry run unless
  `--apply` is present. Resolve every manual-review row before any apply run.

The active billing scripts parse `BILLING_ENV_FILE` into a fresh allowlisted environment
before dynamically importing Prisma or Razorpay code. A missing file or a
conflicting ambient `DATABASE_URL`, `ACCELERATE_URL`, `RAZORPAY_MODE`,
`RAZORPAY_KEY_ID`, or `VERCEL_ENV` stops the command. Unknown file variables are
not installed into the script process.

Prisma runtime precedence is reported only as `ACCELERATE_URL`,
`DATABASE_URL_AS_ACCELERATE`, `DATABASE_URL`, or `UNCONFIGURED`; hosts,
credentials, query strings, and complete connection URLs are never printed.
The database fingerprint is derived from the singleton database-resident
`BillingDatabaseIdentity`, so it describes the database actually selected by
that precedence.

An apply run requires all of the following in addition to the selected
`BILLING_ENV_FILE` and `VERCEL_ENV`:

```text
--apply
--target=preview|production
--expect-razorpay-mode=TEST|LIVE
--expect-database-fingerprint=<SHA256_FROM_THE_SAME_TARGET_PREFLIGHT>
--scope=organizations
--organization-ids=<COMMA_SEPARATED_REVIEWED_ORGANIZATION_IDS>
```

The organization IDs are normalized, sorted, and represented in output by only
a count and SHA-256 set fingerprint. Every candidate query, write, and provider
fetch is filtered to that allowlist. Run a dry audit with the identical scope and IDs immediately before
apply; an unscoped dry run may be used only for read-only discovery. The script
reads the database identity through Prisma's selected connection and compares
it to the expected fingerprint before any scoped work. A copied apply command
therefore cannot silently run against a different database, provider mode,
deployment environment, or implicit/broader tenant set.

Retain preflight fingerprints and redacted aggregate reports privately. Never
publish organization, subscription, payment, or credential values. Follow the
full Preview acceptance, provider-Dashboard, migration, and incident-control
sequence in the [Branch billing provider setup](./workspace-billing-rollout.md).

### Historical aggregate settlement investigation

These steps apply to original aggregate records on a database that still has
`LEGACY` organizations. The script skips organizations initialized as
`BRANCH_V3`. Current branch billing uses the scoped [initialization and recovery procedure](billing/independent-branch-rollout.md).

Finding 5 uses the exact-commercial-evidence schema already deployed by
`20260829120000_add_exact_commercial_evidence`; it adds no migration or new
environment variable. Do not infer or bulk-write paid state from
`AUTHENTICATED`, `ACTIVE`, or a future `paidThrough`.

Before applying the shared entitlement gate to a target, take the approved
backup, hold Razorpay writes, pause only the hourly billing
schedule through the operator control, and let active billing leases drain.
Use small, reviewed organization batches. The Production dry run is:

```powershell
pnpm exec tsx scripts/reconcile-legacy-paid-entitlements.ts --env-file=.env.production.local --target=production --expect-razorpay-mode=LIVE --scope=organizations --organization-ids=<COMMA_SEPARATED_ORG_IDS>
```

The dry run performs database and Razorpay reads only. Privately retain its
target binding, database fingerprint, organization-set fingerprint,
`batchProposalHash`, pre-operation stored-evidence counts, proposal counts, and
itemized dispositions. Verify every organization belongs in the batch and stop
on a wrong target, wrong mode, missing record, ambiguous/incomplete provider
evidence, overlapping current invoices, mismatched commercial tuple, or provider
read failure. A status-only record is not an exact proposal.

Immediately before apply, rerun the same dry command and require an unchanged
database fingerprint and a freshly reviewed proposal hash. Apply exactly that
batch with:

```powershell
pnpm exec tsx scripts/reconcile-legacy-paid-entitlements.ts --apply --env-file=.env.production.local --target=production --expect-razorpay-mode=LIVE --expect-database-fingerprint=<DATABASE_SHA256> --scope=organizations --organization-ids=<SAME_COMMA_SEPARATED_ORG_IDS> --confirm-batch-proposal-hash=<FRESH_BATCH_PROPOSAL_SHA256>
```

Apply re-fetches provider evidence before each local transaction. It writes only
an exact current settlement tuple and its idempotent `LEGACY_TRANSITION` lineage,
or durable manual-review history for unresolved evidence; it never calls a
Razorpay mutation. A changed local/provider proposal is quarantined rather than
adopted. Require `postCounts.exactBackedCurrentPeriods` to increase only by the
reviewed exact-apply dispositions, require every unresolved record to appear in
manual review, and rerun the dry command to prove idempotence. Retain the
redacted pre/apply/post reports privately.

Keep historical evidence on the original subscription. Branch initialization and access use the current branch billing procedure.

There is no destructive rollback for this transition. Do not delete exact
invoice/payment/intent lineage or clear manual-review history. If rollout
verification fails, keep provider writes paused, preserve the
reports, and deploy a compatible forward repair. An application rollback must
not restore status-only premium entitlement; provider reconciliation remains the
recovery path.

## Rollback and recovery are different operations

| Layer | Safe interpretation |
| --- | --- |
| Application deployment | Vercel Instant Rollback can point Production traffic to a previous deployment artifact. It does not reverse database migrations or external provider actions. Verify configuration and cron state afterward. |
| Environment configuration | Changing a Vercel variable does not change an existing deployment. Set the intended configuration and create a new deployment. A rolled-back artifact can carry stale configuration assumptions. |
| Database | This repository has no down-migration or automatic Production database rollback procedure. Prefer a compatible forward fix. Restore only through the operator-owned, tested backup procedure with explicit approval and a data-loss assessment. |
| Import Workflow | Hold new import admissions at ingress. Drain or explicitly cancel deployment-pinned runs and preserve completed items and the PostgreSQL ledger. |
| Razorpay | An application rollback does not cancel, refund, or reverse provider subscriptions, mandates, invoices, payments, or webhook delivery. Reconcile provider and local state; ambiguous cases require manual review. |
| Meta WhatsApp | Holding integration/onboarding/template/message/planners/report/notice/health/operations/webhook flags, clearing every canary, and separately pausing WhatsApp schedules stops new work only after the new deployment/control is active. It does not undo an in-flight provider result, WABA/system-user subscription, phone registration, template creation, accepted/unknown message, report snapshot, notice, incident, budget state, sender evidence, or customer-owned asset. Preserve history and prefer forward reconciliation; local disconnect is deliberately non-destructive. |
| Scheduled jobs | Disable or update schedules through the approved Vercel control, then verify their state in the Schedules view. Do not assume deployment rollback paused them. |

Vercel's official
[Production rollback guidance](https://vercel.com/docs/deployments/rollback-production-deployment)
describes repointing traffic to a previous deployment. It does not reverse this
application's database migrations or provider actions. Before using it, prove
that the previous application is compatible with the current database schema
and provider state.

### Rollback decision

1. Identify whether the failure is in application code, schema/data,
   environment, scheduled work, or an external provider.
2. Stop new harmful work with the narrowest verified control.
3. Confirm old-code/current-schema compatibility before application rollback.
4. Preserve evidence and record the exact deployment and database state.
5. Choose application rollback, new fixed deployment, forward database repair,
   or approved backup restore. Do not combine them without an explicit sequence.
6. Verify tenant access, billing entitlements, webhook processing, scheduled
   jobs, and provider reconciliation before declaring recovery.

## Incident procedure

### Declare and assess

1. Assign the incident commander and record all times in UTC.
2. Record the current commit, Vercel deployment ID, domains, recent migration
   workflow runs, changed environment names, and affected routes or tenants.
3. Classify impact: authentication/authorization, cross-tenant access, data
   integrity, database availability, billing/provider state, secret exposure,
   cron backlog, or AI/vendor data flow.
4. Start the approved private incident record. Do not include secrets or raw
   customer data.

### Contain

- For a bad but schema-compatible application deployment, use the approved
  Vercel rollback or deploy a fixed artifact, then verify current database and
  provider compatibility.
- For a billing incident, deploy the installation-wide billing write pause,
  separately disable the hourly cron when required, and let in-flight
  leases settle. Continue accepting valid signed webhooks unless the incident
  commander determines webhook processing itself is harmful; provider evidence
  is needed for reconciliation.
- For an import execution incident, hold new import admissions at ingress,
  inspect the PostgreSQL ledger, and decide explicitly whether active
  deployment-pinned runs drain or receive cancellation requests. Disable the
  import-retention cron separately only when purging is implicated. Preserve
  immutable plans, idempotency keys, completion markers, and redacted results;
  do not delete rows or run ad hoc cleanup to claim rollback.
- For a WhatsApp incident, deploy with onboarding, template, message, both
  planners, reports, notices, health, and operations controls false, clear every
  Live/health canary, and separately pause all WhatsApp schedules. If the whole
  product surface is harmful, also set
  `WHATSAPP_INTEGRATION_ENABLED=false`. Disable webhook ingestion separately only
  if signed processing itself is harmful; otherwise retain provider evidence for
  reconciliation. Inspect connection/provisioning/message/receipt leases,
  provider-authoritative sender/template state, report/notice sources, safety/
  incidents/jobs, queue and budget state, and every `UNKNOWN` outcome. Do not
  delete history, release an ambiguous reservation,
  blindly repeat a provider mutation, change a payment/student, share credit, or
  perform a destructive provider disconnect.
- For a runaway or compromised cron, disable the affected named schedule through the
  approved dashboard procedure. Rotate `CRON_SECRET` and redeploy if the secret
  was exposed.
- For a credential incident, create/rotate at the provider, update the narrowly
  scoped Vercel environment, redeploy, verify the new deployment, then revoke
  the old credential. Handle webhook overlap using the approved bounded window.
- For a database incident, stop harmful writes using the operator-owned traffic
  or database control, take a forensic backup, and engage the database owner.
  The repository has no global maintenance-mode or read-only switch.

Do not automatically refund charges, delete webhook receipts, clear billing
operations, edit migration history, or run ad hoc Production SQL during
containment.

### Evidence to retain privately

- Vercel deployment/build/runtime logs and Cron invocation summaries;
- GitHub CI and Production migration workflow run IDs and logs;
- migration status and approved database backup identifiers;
- billing operation, subscription history, invoice, and webhook receipt IDs,
  hashes, timestamps, and redacted errors;
- import session/run IDs, target revision, plan/request hashes, item/progress
  counts, Workflow run ID, lease/retry/cancellation timestamps, retention-cron
  counts, and redacted error codes—never source rows or mutation payloads;
- Razorpay subscription, invoice, payment, webhook-delivery, and Dashboard audit
  evidence;
- WhatsApp connection/provisioning/subscription/snapshot/notice/message/receipt/
  safety/incident/job IDs, lease/mode/status timestamps, catalogue key/version/
  hash, bounded audit actions, template-sync and job counts, receipt hashes/
  statuses, message status-event IDs, safe error codes, estimated budget/rate-
  card version, and redacted Meta request identifiers where
  already safely retained—never recipient phone/name, typed message values,
  OAuth codes, access tokens, PINs, raw signup sessions, signatures, webhook
  bodies, inbound text, raw errors, or customer secrets; and
- actor/time records from the relevant application audit trail.

Repository evidence is incomplete on its own: there is no public platform-health
endpoint, centralized log sink, alert routing, status page, or operator-owned
log-retention policy. Tenant incidents and bounded cron evidence do not fill
those external monitoring and communications gaps.

### Recover and verify

1. Confirm the intended deployment, environment scope, domains, and migration
   status.
2. Confirm database invariants and that no unresolved migration or restore work
   remains.
3. Smoke-test sign-in, owner access, restricted-staff access, entitlement
   enforcement, and foreign-tenant denial with approved non-Production or
   restricted Production accounts.
4. Verify affected public routes and API responses without exposing internal
   errors.
5. For cron incidents, invoke each affected protected route once through the
   approved private client, inspect `2xx` metrics and errors, and confirm the
   intended schedule/dashboard state.
6. For billing incidents, verify a signed webhook, duplicate handling,
   subscription/invoice/payment cross-linkage, `paidThrough`, entitlements,
   queued operations, leases, and provider reconciliation. Restart with one
   reviewed canary before broad writes.
7. For import incidents, verify the deployment receiving traffic, its mutation cap, current
   revision/plan hash, run and item counts, duplicate-safe replay, active leases,
   cancellation state, redacted results, staging deadline, and retention-cron
   health. Repair only through a new revision and plan.
8. For WhatsApp incidents, verify the exact deployed flags/canaries/mode and
   schedule state; owner/tenant scope; connection, provisioning, planner,
   dispatcher, and receipt leases; sender assignment; provider-authoritative
   WABA/phone/template state; active recipient/consent; outbox/event projection;
   budget/rate-card state; subscriptions/snapshots/notices; safety/incidents/job
   evidence; signed replay/scoped/full STOP behavior; and every failed or
   `UNKNOWN` row. Resume with one reviewed manual Test/Live delivery canary only
   after ambiguity is resolved; enable one branch's prospective automation last.
9. Observe operator-owned logs and alerts for the approved recovery window.
10. Record residual risk, customer impact, follow-up owners, and any approved
   decision in `docs/decisions/`.

## Release and incident record template

Record the following without values or customer data:

```text
UTC start/end:
Operator / incident commander:
Approved commit and Vercel deployment ID:
Environment:
Migration workflow run and migration names:
Backup identifier and restore-test date:
Configuration names changed (names only):
Cron/webhook/billing/import Workflow/Meta WhatsApp impact:
Validation commands and results:
Smoke checks and observation window:
Rollback/recovery decision:
Remaining risks and owners:
```

## Related repository guidance

- [Branch billing provider setup](./workspace-billing-rollout.md)
- [Razorpay live-review checklist](./razorpay-live-review.md)
- [Auth environments](./auth-environments.md)
- [Import Workflow execution proposal](./decisions/0001-managed-workflow-for-import-execution.md) — Proposed, not Accepted
- [WhatsApp communication foundation proposal](./decisions/0002-whatsapp-communication-foundation.md) — Proposed, not Accepted
- [WhatsApp managed Utility delivery decision](./decisions/0003-whatsapp-template-delivery-and-collections.md) — Accepted architecture; not rollout approval
- [WhatsApp reports and operational hardening decision](./decisions/0004-whatsapp-daily-reports-and-operational-hardening.md) — Accepted architecture; not rollout approval
- [CI workflow](../.github/workflows/ci.yml)
- [Production migration workflow](../.github/workflows/production-migrate.yml)
- [Vercel cron configuration](../vercel.json)

### Billing and WhatsApp tenant constraints (20260905173000)

Run `prisma/preflight/billing-and-whatsapp-tenants.sql` read-only against the
explicitly approved target and retain each named count; all must be zero before
migration. Snapshot counts of all tables named in that script before and after;
this migration must not change row counts. The migration locks all affected
parents/children, repeats preflight and adds keys/checks atomically. Drain these
writers while applying it. It adds no tenant fields or guessed backfills.
Previous writers producing coherent references remain compatible. Corrupt data
requires a separately reviewed repair preserving billing/provider history.
Nullable composite relations use PostgreSQL column-specific SET NULL; preserve
that SQL despite Prisma's required-scope-column warning. Never use db push to
replace the maintained migration chain. Rollback application code is possible
only for writers respecting these constraints; use forward repair for data or
constraint defects rather than rewriting this applied migration.

### Import and grouped-payment scopes (20260905180000 / 20260905183000)

Drain imports (including Workflow steps), WhatsApp planning/reconciliation and
staging retention before migration 44; old direct bulk writers omit newly
required branchId and cannot overlap new code. Run
`prisma/preflight/import-and-collection-tenants.sql`; all six blocker counts
must be zero. The migration locks parents and children, validates agreement,
backfills five new branch columns, then installs keys. Compare all ten table
counts before/after; no rows are deleted. Nullable session/plan/evaluation/row
history detaches only its foreign ID.

After 44, run `prisma/preflight/import-targets.sql`. Retain per-kind reference,
detached-history and foreign-blocker counts. Every foreign blocker must be zero;
missing historical targets are retained as explicitly detached snapshots. 45
locks import sources and six target tables, installs the typed ledger and
backfills it before installing maintenance triggers, all atomically. Supported
JSON is unchanged; malformed/unknown target kinds block rather than invent a
type. References survive payload redaction until staging retention deletes the
owner. Compare source row counts, expected distinct ledger references and live
versus detached counts after migration. Runtime new references require existing
same-branch targets; no caller bypasses the trigger with bulk SQL.

Deploy compatible application/worker code before resuming writers. Reverting
application code requires keeping branch-aware writers; the target ledger is
compatible with existing JSON writers. Repair constraints/triggers with a new
forward migration. Never remove history or rewrite applied migration files.

### Durable SaaS action cutover (20260905190000)

Run `prisma/preflight/billing-action-cutover.sql` before migration, excluding its
clearly labelled post-migration query. Retain counts and separately inventory
exact operation/subscription/provider identities in a restricted report. Drain
interactive billing, deadline/reconciliation workers and old Workflow code;
wait for admitted requests to finish. Unknown operations require read-only
reconciliation/manual review, never token clearing as permission to replay.
Apply 46 and deploy the executor callers together. The new action table starts
empty; existing operation/audit history remains the authoritative pre-cutover
fence and is not guessed into completed action rows. Verify operation/history/
subscription counts unchanged, then the new action catalog/immutable-trigger
checks. Resume one controlled worker population. Old dispatch code must not run
alongside the new protocol. Rollback to unfenced dispatch is unsafe; keep the
writer gate closed and forward-repair. Never erase action receipts to retry.

### Consolidation bootstrap and cutover (48 migrations, September 2026)

Local bootstrap uses `pnpm exec node scripts/bootstrap-isolated-database.mjs`.
Supply `BOOTSTRAP_DATABASE_URL` explicitly and `BOOTSTRAP_DATABASE_CONFIRM` as
the exact disposable database name. The script permits loopback test targets
only, verifies the connected name, refuses application records, applies the
maintained chain, checks all constraints and required BillingDatabaseIdentity,
and is repeatable on the resulting empty application database. It does not
call `prisma/seed.ts` (that is destructive sample data), create users, grants,
offers, provider plans, senders or subscriptions, or contact providers.

Required non-secret configuration is versioned in code: billing plan/pricing
and capability definitions, default shifts/seat numbering used by onboarding,
import engine contracts, WhatsApp managed template definitions and rate-card
validation rules. Enabling WhatsApp delivery additionally requires approved
non-secret `WHATSAPP_UTILITY_RATE_MICROS_INR`, `WHATSAPP_RATE_CARD_VERSION`,
`WHATSAPP_RATE_CARD_EFFECTIVE_AT` and `WHATSAPP_RATE_CARD_EXPIRES_AT` values;
bootstrap does not invent provider prices or change those environment values.
Provider plans/templates/senders are external identities,
not fake seed records; provision them only through their existing approved
environment/mode-bound workflows. The migration creates the one database
billing identity. A fresh database receives a NEW identity: never copy that
identity as a shortcut around target-bound operator approvals. Existing
identity mappings and provider notes must be reviewed during a data cutover.

Production choice is evidence-gated; neither alternative is selected here.

| Evidence | Migrate existing database | Fresh database with controlled cutover |
| --- | --- | --- |
| Legitimate organizations, owner/trial grants, data and provider obligations exist | Preferred when blockers can be resolved with approved, history-preserving repair | Requires an explicit transfer/reconciliation inventory and validated preservation of every legitimate dependency; an empty schema is insufficient |
| All tenant preflight counts zero; operations can drain | Apply maintained additive chain with writer drain | Still requires identity and event routing review, stable URLs/IDs and retained receipt/action evidence |
| Inconsistent rows or UNKNOWN external actions | Stop, inventory exact IDs, repair/reconcile with separate approval | Also blocks discarding affected records; moving databases cannot erase uncertain effects |
| No legitimate retained records or provider obligations, proven by authorized inventory | Still viable; no mandatory cleanup | May be chosen by the owner after approving external identity handling, rollback and cutover verification |

Executable sequence for the authorized operator (not performed on Production):

1. Verify selected project/environment, database identity and exact commit.
   Take a restorable backup and prove restoration on an isolated database.
   Use `psql -X -v ON_ERROR_STOP=1 -f prisma/preflight/cutover-inventory.sql`
   with an explicitly bound connection, saving restricted output. It provides
   exact table counts, operation IDs, provider mappings, active Workflow IDs
   and unresolved delivery/event counts without bodies or credentials.
2. Run existing allocation/operational migration preflight SQL and all files
   under `prisma/preflight/` appropriate to the installed schema. Run
   `billing-and-whatsapp-tenants.sql`, `import-and-collection-tenants.sql`,
   `import-targets.sql` and the pre-46 section of `billing-action-cutover.sql`.
   `tenant-blocker-identities.sql` emits exact child IDs for the 55 scoped
   billing/WhatsApp parent pairs. For any other nonzero count, retain the same
   WHERE predicate and select the child ID instead of COUNT in the restricted
   investigation; never infer or overwrite ownership. All blocker counts must
   be zero. Detached historical import-target counts may be nonzero and must
   be preserved and reconciled, not deleted.
3. Inventory legitimate data, Clerk owner identities, once-per-owner trial
   consumption, historical LEGACY organizations, offer/provider IDs, pending
   invoices, cancellation/source/replacement obligations, provider mode,
   webhook/event/action receipts and database-bound plan provisioning records.
   Reconcile unresolved external actions read-only or retain manual review.
   No final legacy deletion or fresh cutover is authorized by this document.
4. Drain interactive writes, billing and WhatsApp cron/dispatch, import
   Workflow steps and staging retention. Stop old worker populations and
   record their deployment/run IDs; do not clear leases to simulate a drain.
   Keep inbound events durably queued/retriable at the provider; verify retry
   windows and signature/mode routing before reopening ingestion. Capture
   final counts after the drain. New required branch columns and durable
   action/token protocols mean old and new writers cannot overlap.
5. Apply `pnpm exec node node_modules/prisma/build/index.js migrate deploy`
   with the approved target-bound environment. The bootstrap wrapper itself
   intentionally cannot operate on Production. Migrations 42–45 validate
   historical ownership before backfill/keys; 46 starts an empty action ledger;
   47 adds nullable analysis token/expiry with a paired-null CHECK and unique
   token. Old ANALYZING rows retain their status; new workers may recover them
   after the verified drain. Migration 48 extends the typed target ledger to
   retained retry-plan student IDs; run `import-plan-targets.sql` first and
   require zero FOREIGN_BLOCKER rows. Detached historical IDs remain detached.
   Plan/target/student writers must be drained during its atomic backfill and
   trigger installation. Plan counts must be unchanged; new ledger rows equal
   distinct retained plan/input/student IDs. No rows are deleted or reassigned.
6. Deploy the compatible application and Workflow manifest together; validate
   migration ledger/checks, rerun counts/integrity queries, compare every
   existing table count and import ledger live/detached scope. New tables are
   accounted for separately. The first action rows must correspond to newly
   admitted actions; old uncertain operations still retain their old fences.
7. Reopen one controlled worker population and verify owner/manager/restricted
   access, read-only recovery, student dues, import replay, checkout/callback
   and signed event redelivery in the approved environment. Provider canaries
   require separate authorization; local mocks are not a Production canary.
8. For a fresh cutover, preserve approved IDs and history, move connection and
   event routing only after the transfer comparison and identity reconciliation
   pass, and retain the old database read-only for the approved recovery window.
   Avoid dual writers. A database change does not retire Clerk/Meta/Razorpay
   accounts or their financial obligations.

Rollback before new writes can restore the isolated rehearsal backup and
redeploy compatible code. After new writes/provider actions, a blind database
restore loses durable evidence and may replay effects: close writers, retain
both evidence sets and forward-repair with a new migration. Do not roll back
to the old dispatch, branch-omitting import writers or unfenced analysis code.
Never rewrite applied migrations or delete receipts to recover. Record the
operator's chosen option, exact counts, approval and reconciliation evidence.

### Release candidate operation card — 2026-09-06

This card makes the preceding 48-migration sequence reviewable; it does not
authorize an operation. See the [release evidence](ai/release-candidate-verification-2026-09-06.md).
Current recommendation is migrate-existing **only after** clean inventory and
preflights. Production counts and database identity remain unavailable in that
pass. A fresh target is not approved merely because empty bootstrap succeeds.

1. **Bind the operation.** Record the approved release SHA, Vercel project/team,
   Production deployment and aliases, exact direct database and database-resident
   billing fingerprint, operator, incident owner, evidence location and maximum
   hold window. Independently match these to the protected Production secret
   source. Do not infer a database identity from the URL or Vercel project alone.
   The current deployed SHA was ca5e9b5; determine installed migrations by query,
   not by counting migrations at that commit. The operator must supply the
   database-native backup/restore command; this repository cannot invent one.
2. **Read-only snapshot.** Use an approved read-only role, statement/lock limits
   and a repeatable-read transaction. In psql with the approved connection already
   bound privately, run `\set ON_ERROR_STOP on`, then
   `BEGIN ISOLATION LEVEL REPEATABLE READ READ ONLY;`,
   `SET LOCAL statement_timeout = '30s';`,
   `SET LOCAL lock_timeout = '3s';`, and `SHOW transaction_read_only;`.
   Verify current_database/current_user privately and match the recorded billing
   identity. List public columns and installed migration names first. Roll back
   the read-only transaction if any query times out; do not increase limits
   silently. Run schema-compatible SELECTs from cutover-inventory.sql and the
   existing preflight files. That inventory file manages its own read-only
   transaction: execute it separately, not nested inside another transaction.
   Keep all-table counts (one row per table), grouped enum/status counts and
   blocker totals in the release report. Bound identity lists to 100 rows per
   page ordered by stable ID; retain IDs only in restricted evidence, hash them
   for a shared report, and record the total versus inspected count. Never emit
   email/name/phone, tokens, raw webhook or provider response bodies.
3. **Preserve and rehearse.** Obtain a recoverable database-native snapshot and
   immutable backup ID. Restore to a newly created isolated target, prove row
   counts and required identities, and rehearse all pending maintained migrations.
   Retain provider/local IDs, source/replacement lineage, commercial intents,
   action/audit receipts, webhook event/hash evidence and active Workflow IDs.
   Reconcile bounded known-provider reads in the verified mode; inspect scoped
   unrepresented objects separately and record discovery limits. UNKNOWN is not
   permission to erase or replay an action. Stop if preservation or restore
   cannot be demonstrated.
4. **Hold admissions.** Through the operator's established traffic/deployment
   controls, stop interactive onboarding, operational/billing/AI/import writes
   and old maintenance admissions. Hold RAZORPAY_BILLING_WRITES_ENABLED in
   the deployment and verify import admissions are blocked at ingress.
   Stop all scheduled writer populations declared in vercel.json, including
   import retention and daily dues during the schema window. Apply existing
   WhatsApp delivery/planner controls and separately prove already-admitted
   deliveries have settled. An environment edit affects only newly started
   deployments; verify every old deployment/cron/Workflow population separately.
5. **Drain and retain ingress.** Record the final invocation/run IDs and prove
   completion or separately approved cancellation at the runtime. Inspect active
   database transactions and row leases, but do not treat zero leases, elapsed
   expiry, a stopped cron schedule, or one quiet query as proof of process exit.
   Hold Razorpay/Meta ingress through the existing approved ingress mechanism:
   preserve durable receipt/signature/hash evidence for accepted events; otherwise
   return a retryable non-2xx and monitor provider retry deadlines. Never return
   2xx for discarded events. Razorpay documents a 24-hour retry window and
   possible webhook disablement after repeated failure; choose a much shorter
   operator-approved window and verify redelivery before reopening. Meta retry
   behavior and ingress retention must be verified separately. If the existing
   mechanism cannot retain/retry safely, stop the cutover instead of inventing
   a new queue or dropping callbacks.
6. **Record drained counts and run final blockers.** Use the exact predicates
   below immediately before migration. A second read after the hold must show no
   unexplained writer movement. Historical unresolved rows may remain only with
   retained fences and an explicit reviewed disposition; they are not cleared
   to manufacture zero active work. Nonzero tenant/backfill blockers stop the
   operation. Pre-44 schemas cannot execute import-target preflights requiring
   new branch columns; rehearse those gates in dependency order on the restored
   copy. The maintained migration chain also checks historical blockers before
   its backfills/constraints. The current workflow applies all pending migrations;
   it does not offer an interactive pause between them. A rehearsal failure blocks
   that workflow until separately reviewed repair is complete. Do not edit applied migrations.
7. **Apply matching release.** After separate push/migration/deployment approval,
   use the protected production-migrate workflow pinned to the approved release
   ref, or the approved direct procedure:
   `pnpm exec node node_modules/prisma/build/index.js migrate deploy`.
   Bind DIRECT_URL/DATABASE_URL from the approved Production secret source;
   never use the local bootstrap or seed command. The workflow's normal branch
   checkout must resolve to the approved SHA; stop if it does not. Generate the
   matching Prisma client with
   `pnpm exec node node_modules/prisma/build/index.js generate`, build and verify
   both Workflow manifest entries, and promote only that compatible code while
   admissions remain held. Old branch-omitting or unfenced writers must not overlap.
8. **Compare before reopening.** Require 48 finished, non-rolled-back maintained
   migrations with matching checksums, zero failed/unvalidated constraints,
   installed scoped FKs/checks/triggers and unchanged retained identities. Apply
   the count rules below; explain every allowed backfill delta. Verify a read-only
   owner/staff/foreign smoke first. After separate canary approval, admit one
   controlled worker population and one allowed workspace, test normal operations,
   dues boundaries, import replay/results and callback/redelivery. Observe the
   existing runtime/ledger alerts for the agreed window before staged reopening.
9. **Stop / recover.** Identity mismatch, unexpected count movement, nonzero
   blocker, unknown running process, lost receipt, wrong provider mode, schema /
   client mismatch, repeated provider dispatch or failed authorization smoke
   keeps admissions closed. Before new external effects, use only the approved,
   rehearsed restore/compatible-code procedure. After new provider or domain
   effects, preserve both evidence sets and forward-repair under a new reviewed
   change. Old code rollback, blind restore, lease clearing and receipt deletion
   are not recovery procedures.

| Pre/post count or integrity contract | Required comparison |
| --- | --- |
| User, Organization, Branch, Student, Seat, Shift, MultiShift/Component, SeatAllocation, Payment/ResolutionEvent, Staff/overrides/invites | Exact retained table counts before/after migration; operational mutations remain held; zero cross-scope blockers |
| OwnerTrialGrant, LEGACY/V2 classification, subscriptions/invoices/history, billing changes/audits, offers/grants/catalog bindings | Counts and stable identity sets unchanged; no trial reset, promotion or deletion inferred from inactivity |
| BillingDatabaseIdentity | Existing singleton identity unchanged on migrate-existing; a fresh DB gets a new identity and requires renewed target-bound approvals |
| ImportSession/Row/Evaluation/Plan/Run/RunItem | Existing counts and successful item markers unchanged; preserve waiting/partial/failed history and pinned Workflow IDs |
| ImportTargetReference | If newly installed: equal the migration-defined distinct live row/run/retained-plan targets; account separately for preserved detached historical JSON references; zero FOREIGN_BLOCKER |
| BillingProviderAction | Newly installed ledger starts empty; old uncertain change/audit fences retained. Existing action rows immutable; any new row only after approved admission |
| RazorpayWebhookEvent, WhatsAppWebhookReceipt/inbound receipts, outbox/messages/consent/audits | Counts do not decrease; explain only durably accepted ingress growth. Exact event/hash/mode identity retained; no raw payload reporting |
| Import ANALYZING/active runs, AI generation leases, billing leases/actions, WhatsApp CLAIMED/SUBMITTING/UNKNOWN | Grouped status and lease counts plus runtime invocation evidence. Unresolved external obligations retained; zero provably running incompatible writers, not necessarily zero historical unresolved rows |
| Required WhatsApp configuration and provider identities | Sender/template/rate-card mappings retained and mode verified before enabling; absent/expired configuration keeps capability held |

Actual pre/post Production counts must be filled by the authorized operator;
they were **not measured** in this release pass. Failure to obtain them is a
release gate, not a reason to recommend discarding the database.

### Renewals & dues additive migration — 2026-09-08

The renewal follow-up migration adds `RenewalFollowUpOutcome` and
`RenewalFollowUp`, a unique student/type/period key, a branch/next-follow-up index,
and foreign keys to the branch, same-branch student and nullable author. It has
no backfill, payment mutations, seed, environment variables or new release flag.
Old application code is compatible with the additive table.

Use the normal reviewed PR/CI, isolated Preview migration and protected
**Production Prisma Migration** workflow described above. Apply this migration
before deploying the application that reads follow-ups. Verify exact migration
status and release the same reviewed commit through the existing Vercel path.
Smoke-check owner and restricted-staff queue access, one follow-up save/clear,
and a normal collection with refreshed totals. Verify manual copying is shown
as unconfirmed delivery and approved reminders retain their existing controls.

For application rollback, retain the additive table and its follow-up data;
redeploy the previous application. Do not drop the table or reset payments.
The existing production safety and backup procedure applies without additional
feature-specific release gates. Local code or test success does not establish
that the protected migration workflow or Vercel deployment has run.

### Student collections and receipts — 2026-09-10

Migration `20260910120000_fee_collections` adds two tables (`FeeCollection` and
`FeeCollectionAllocation`), collected/waived counters and a ledger marker on
Payment, audit action values, composite ownership keys, positive/balance checks,
immutable receipt/allocation evidence and deferred allocation/balance checks.
No historical amount, status, collection date or resolution event is backfilled.
Existing Payment rows receive only false/zero defaults. New tables start empty.

Use the existing reviewed CI, protected Production Prisma Migration workflow and
Vercel release process. This feature requires no new environment, flags, service,
cron schedule or Preview requirement. Before an authorized migration, run
`prisma/preflight/fee-collections.sql` read-only and retain aggregate inventory.
Record exact database identity, payment counts/original totals by status and
resolution-event counts by source/transition; investigate ownership blockers.
Production inventory is not authorized by this implementation request.

Apply the additive migration before dependent application code. Recompare all
original fee/status/date and resolution-event inventory, verify zero initial
collection/allocation rows and zero/non-ledger defaults, migration checksum and
validated constraints. Smoke-test a full and two-instalment collection on an
approved synthetic target, receipt recovery, remaining dues, owner void and
waiver preservation. The isolated implementation rehearsal applied all 50
migrations to a new local PostgreSQL container before testing; it does not prove
Production migration/deployment.

Rollback compatibility: retaining the new tables is insufficient once any
partial collection exists. Old writers can pay the original amount again and
old readers/reminders overstate outstanding debt. After use, prefer a compatible
forward repair; if containment is needed, stop interactive payment writers and
affected reminder planning/dispatch through existing operational controls. Do
not promote a pre-collection application that lacks balance-aware writers and
readers, remove ledger fields or delete receipts/allocations. No automatic down
migration or cash/provider refund is provided. No historical backfill is needed.

See `docs/ai/fee-collections.md` for manual exercise/recovery steps. The completion
report records actual checks and deployment status; no commit, PR, Production
migration or deployment is implied by source presence.

### Basic attendance additive migration — 2026-09-11

`20260911120000_basic_attendance` adds AttendanceMark, AttendanceVisit,
AttendanceCredential and AttendanceCommand; same-branch student FKs; daily
uniqueness; partial one-open-visit uniqueness; ordered-time/version checks; and
immutable attendance command/audit evidence. AuditLog gains a nullable student
target and nullable paymentId, with a check that continues to require paymentId
for payment audit actions. Existing business rows are not backfilled or changed.
The four attendance tables start empty. There are no new environment variables,
feature flags, services, cron schedules or Preview database requirements.

Use the existing reviewed PR/CI, protected Production Prisma Migration workflow
and Vercel release path. Before migration on the approved target, run
`prisma/preflight/basic-attendance.sql` read-only, privately bind exact database
identity and save its exact table counts, migration ledger, student status,
original/collected/waived fee totals, allocation and audit inventory. Existing
Production restrictions and authorizations apply; the implementation itself does
not authorize Production access. No production reset is part of attendance.

Apply the additive schema before dependent application code can receive traffic.
Because main can deploy automatically, keep the dependent release from serving
until the protected migration has completed using the existing release controls.
Do not merge/deploy first and wait for schema-related failures. Compare the same
read-only inventory afterward: retained table counts/totals/statuses unchanged,
four new tables empty, existing audit rows preserved, one additional completed
migration, expected indexes/FKs/checks/triggers present and validated. Keep the
matching generated client with the reviewed application release.

On an approved synthetic smoke target, mark one student Present without visit
times, check in/out, retry the same operation, inspect history, correct a missed
checkout and verify counts. Exercise QR print/download and staff scanning, a
foreign QR, restricted staff and a read-only branch. Record actual device-camera
verification separately from mocked browser/media tests.

Rollback may retain the additive attendance schema and evidence and redeploy the
previous **collection-compatible** application; attendance UI becomes unavailable
until forward repair. Never drop attendance/audit/receipt evidence or revert to
pre-collection payment writers. No down migration, historical backfill, provider
action or new approval stage is required. Actual local/remote migration and
deployment status is in `docs/ai/basic-attendance-verification-2026-09-11.md`.

## Three-plan billing release — 2026-10-23

Follow [the catalogue cutover runbook](billing/three-plan-cutover.md) before applying `20261023090000_three_plan_catalogue`. It is transactionally guarded for a commercially empty ledger; it intentionally fails for historical subscriptions, invoices, mappings or unresolved operations. Use `scripts/billing-three-plan-inventory.sql` for the read-only affected-ID/count inventory. Do not delete billing history or reinterpret old internal PRO to bypass the guard. Production inventory, Live mappings, deployment and authorized Live smoke verification remain release prerequisites. No shared migration or deployment was performed in this task.


### Three-plan release preparation and cron hosting gate

Check the [four active schedules](#vercel-schedules) and verify that no WhatsApp job is registered for this release.

The read-only inventory now includes a bounded, consistent JSON readiness
summary. Run with SQL stop-on-error, keep full output private, and treat timeout
or partial output as invalid. Empty-ledger success is only a data precondition:
provider obligations, migration lineage, snapshot/restore, worker drain, Live
mappings and release smoke evidence remain separate gates. Do not use the
local fixture verifier against shared databases; it accepts only the existing
identity-checked loopback Docker runtime and creates a fresh synthetic database.

### Basic workspace local verification — 2026-10-28

No new production configuration, migration, cron or provider action is needed
for the Basic presentation. Existing three-plan cutover gates still apply.
Rollback of this presentation can restore the full workspace without deleting
records or reverting the underlying billing/collection migrations.

The existing guarded runner adds `basic-test` (all Basic connected journeys),
`basic-test seat-change` and `basic-test setup` (focused checks). It verifies the
retained disposable Docker container, loopback binding and exact database;
tests additionally verify the original synthetic marker and create new synthetic
branches. Never repoint this harness at shared/Preview/Production databases.
`tests/billing-verification/run-integration.mjs` also accepts an explicit
allowlist of affected operational test filenames, creates a new empty database
from schema-only fixture evidence and resets only that new database. Its default
billing selection is unchanged. Exact commands/results are in the review packet.

The local connected server uses a non-secret synthetic `rzp_test_` identity for
billing-mode reads, an empty provider secret and held provider writes. It cannot
perform Checkout. Existing Clerk Test credentials may be supplied in process;
`refresh-auth.mjs` supports this without requiring a saved `.env`. Keep the
allowlisted synthetic identity/session checks. Do not copy those test-only
settings into any deployment.

### Integrated Basic verification — 2026-10-29 (supersedes the earlier scaffold runner)

No new migration, package, production environment setting or provider action is
required. Keep all existing three-plan cutover/provider prerequisites and the
documented schedule requirements. Reverting Basic presentation must not revert billing
migrations or delete operational history; removing the narrowed feature policy
would require a separate product decision.

The task-local runner is now node tests/dashboard-connected/basic-local.mjs
with start, test and build modes. It checks the exact Docker container ID,
postgres:16-alpine image, loopback port and disposable database identity. Prepare
and seed are one-time operations and refuse a populated existing fixture. Never
repoint it at shared, Preview or Production databases. The connected server
holds billing, messaging, AI and import provider writes; the build uses a read-only
connection. The old basic-test aliases on start-local.mjs are retired.

For this task only, the owner explicitly authorized reading the two Clerk
Test app keys from the primary checkout. basic-clerk.mjs allowlists those keys,
checks Test prefixes and the existing synthetic owner's development instance,
and passes values only in child-process environment. It does not copy an env
file or another checkout's browser sessions. Normal existing development-session
refresh is used; a new login requires the owner's normal sign-in. Do not reuse
this task-specific authorization for other accounts or environments.

The billing/CI runner now creates a fresh empty database and applies repository
migrations before tests. A schema-only clone omitted migration-owned singleton
records and readiness metadata, so it is insufficient for full CI. The source
fixture is never reset or copied. --ci runs the general Vitest suite; --failed
rechecks failed integration files from the initial Basic report. Exact targets and
results are retained as local proof, without credentials. See the
[integration review](redesign/basic-integration-review.md).

## Enquiry desk rollout

Apply `20261201010000_branch_enquiries` and generate the deployed Prisma client before serving the enquiry route. Existing branches start with empty enquiry and callback tables. No backfill, new environment variable, payment provider or scheduled job is needed. For an opt-in pilot, verify creation, branch assignment, closure and repeated approval with a disposable test database before rollout. Roll back application routes and navigation together, retaining the additive tables and previously admitted students, their fees and callback history. Replay from a matching app revision when recovering an uncertain approval.

## Reviewed QR admission pilot

Apply `20261201020000_qr_admissions` followed by `20261212020000_configurable_qr_admissions` and generate the matching Prisma client before deploying the form settings. Existing links default to required name and mobile and optional preferred shift. The migration preserves their codes. Branches without links can configure and preview a form before publishing. Register the supplied `/api/cron/admissions/daily` schedule with the existing cron bearer secret. The bounded job deletes up to 1,000 expired pending and declined requests per run. Repeat if it reports 1,000 until the backlog drains. Approved application receipts remain durable. Monitor only aggregate counts, status and errors.

Verify a draft preview, a published form with a desk-only mobile, a rejected stale submission, staff completion, link rotation and an occupied seat retry using synthetic records on a disposable database. Before rolling back to the fixed form, revoke the branch link, complete or decline pending applications that lack a name or mobile, and finish outstanding seating. Retain the settings column, application table and receipts, and keep the retention job running.

## Shift waiting lists — local implementation, 30 November 2026

Deploy additive migration `20261201040000_shift_waitlist` before the application. Existing branches start with no new records. To roll back application code, retain all new tables and history. Stop new queue intake at the desk and retain outstanding offers for staff to resolve.

For the pilot, open a primary shift’s queue from Shifts. Add a prospect, make an offer and verify that seating requires a matching active student. Confirm an available seat on the map and check the resulting assignment and queue history.

## Seat repairs — local implementation, 30 November 2026

Deploy additive migration `20261201060000_seat_repairs` before the application. Existing branches start with no new records. To roll back application code, retain all new tables and history. Reopen resolved repairs before returning to an old desk UI. The database rejects writes to blocked seats even from an older app.

On a disposable branch, mark an unallocated seat under repair from Seats. Check the reason on the map or list and verify the seat is unavailable for assignment. Reopen it and check availability again.
