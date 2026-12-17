# Security Review Policy

## Locker handover and rent

Full-workspace locker reads and handovers require student and seat-allocation access. Inventory creation also requires branch management. Writes recheck branch writability. Creating a rental charge additionally requires payment viewing and generation. Rental history excludes financial fields for operators without payment visibility. Receipting and correction use the existing payment capabilities. A rental or key handover confers no student login or building access.

The student shortcut resolves its student inside the authorized branch. Its inventory shows that student’s issued keys and available lockers. Holder and seat searches use current rentals and current seat allocations in the same branch.

## Branch expenses

Reading the register, its totals or an export requires branch-scoped payment visibility. Adding an entry also requires branch management and a writable branch. Only the current organization owner can reverse an expense, with payment visibility and a writable branch. Expense commands recheck scope inside the transaction. CSV export quotes and escapes untrusted notes, actor names and reasons. Expense writes never issue provider charges or change student balances.

## Reviewed import setup — local, 5 November 2026

Payment batches derive eligibility from the authorized draft, current business
date, source evidence and prior confirmations. Source payments, saved payment
items and confirmed Paid choices cannot be overwritten by bulk Due defaults.
Selected Paid choices require explicit methods. Commands retain locked revision
checks and staged validation; no payment is created before reviewed execution.

Existing-seat renames and timing corrections require a separate explicit live
configuration confirmation. Preview hashes bind branch configuration, allocation
and linked-fee impact, and draft revisions. Apply reauthorizes `manage_branch`
and import access inside a serializable transaction, locks affected sessions,
rejects active runs/collisions, preserves IDs/history, and stores a bounded
same-command replay receipt. Draft revisions advance atomically; revalidation
retains manual fields and source holds. Proposed additions remain staged until
import. No model decides payment truth, renaming, timing or pricing.

New setup imports may stage explicitly entered branch configuration. Staging and
configuration approval require `manage_branch`; final CONFIG writers reauthorize
and retain exact-definition, component, overlap and replay checks. Proposed IDs
are local draft references, never evidence of live ownership. Per-row/group
assignment commands resolve choices against the authorized branch and current
draft revision, preserve unrelated financial facts and holds, and cannot edit
successful allocations. Missing allocation data must not silently authorize a
skip. All three plans use this same boundary and existing writable-branch gates.
Raw configuration/source labels and proposed prices remain outside the Gemini
privacy boundary below. No new external AI authority or automatic action exists.

## Guided import draft context — local, 3 November 2026

The existing import AI privacy boundary includes structural current-draft context:
opaque row/answer aliases, whitelisted field names, generic issue categories,
manual flags and bounded affected counts. Raw source values, previous answer
values and actual branch configuration remain server-side. Existing Gemini
output sanitization and confidence gating apply. Opaque source/meaning/choice
bindings can preserve a confirmed shift interpretation across locally equivalent
spellings. Proposals must cite one uncontradicted owner answer; the server
rechecks the binding, current branch choice and mutable rows under the existing
publication lock. AI cannot change manual fields or infer new meanings. Raw
labels and IDs never cross this boundary. Group confirmations resolve
branch-owned configuration locally under authorization and expected revision;
AI cannot choose seats, establish payment truth or trigger domain writes.
Manual work and newer revisions fence stale publication. See the
[implementation evidence](docs/redesign/import-guidance.md).


> Repository policy for Codex Security and other security reviewers.
>
> Last reconciled with the PR4 WhatsApp report-hardening working tree on
> 2026-08-27. The PR4 `SECURITY.md` changes and ADR 0004 were explicitly approved
> by itssunnyfunny, the human repository owner, for PR #266. This remains
> repository policy, not deployment or rollout authorization.

This file defines what to review, the mandatory security invariants, and how to
calibrate findings. It is not a public vulnerability-disclosure channel,
reporting-contact document, response-time commitment, or remediation SLA.

No risks are accepted by default. A known limitation remains unresolved until a
human owner explicitly resolves it or approves a documented decision.

## Dashboard operational surfaces

Branch dashboard aggregates and new task, expectation, membership-term,
snapshot and notification routes reuse `AccessPolicy`. Manual tasks and
utilization settings map to manage_branch; expectation/term writes additionally
require students. Existing follow-up writes retain paymentsRecord. Snapshot
writes require seat_allocation. Every write rechecks scope, action and branch
writability in its transaction. Aggregate sources are permission-shaped and
the advanced chart also checks ADVANCED_ANALYTICS and view_payments.

Notification state is bound to the authenticated user, branch and a currently
authorized source-condition key; acknowledging an old key cannot acknowledge a
new condition. Personal acknowledgement never resolves debt, attendance or
membership work. Terms and expectations do not alter billing, student status or
SaaS entitlement. No external provider action is introduced. Dashboard mutation
routes reject cross-origin requests, non-JSON bodies and oversized requests.
Activity and snapshot history must use recorded evidence, not inferred past
events. See [dashboard operations](docs/ai/dashboard-operations.md).

## System and review scope

Lab Lords is an internet-facing, multi-tenant Next.js application designed for
Vercel. It stores organization, branch, staff, student, allocation, payment,
  subscription, invoice, WhatsApp delivery, import, AI-report, and audit data in PostgreSQL through
Prisma.

Production-reachable review scope includes:

- Next.js pages, server components, API routes, middleware, and server actions;
- Clerk identity linking, sessions, invitations, roles, permission overrides,
  organization ownership, and branch access;
- Prisma schema, migrations, services, maintenance scripts, and data-access
  helpers;
- operational student payments and Lab Lords SaaS subscription billing;
- Razorpay Checkout callbacks, REST calls, webhooks, reconciliation, billing
  mutations, feature gates, and Test/Live isolation;
- Meta WhatsApp Cloud API onboarding, delegated system-user access, phone
  registration, managed Utility-template provisioning, recipient mapping,
  durable delivery, signed webhooks, provider modes, release gates, and branch
  sender assignment;
- imports, parsers, previews, immutable evaluations/plans, recipes, durable
  runs, Workflow orchestration, retention, and commit processing;
- Gemini and OpenAI prompts, outbound data, output validation, persistence, and fallbacks;
- Vercel Workflow and Cron routes, provider/bearer authentication, retries,
  leases, cancellation, and idempotency;
- deployment, migration, CI, environment, and incident procedures; and
- production dependencies when the vulnerable behavior is shipped and
  reachable by this application.

Read [`docs/domain-invariants.md`](docs/domain-invariants.md) for required domain
behavior and known implementation discrepancies. Read
[`docs/production-runbook.md`](docs/production-runbook.md) before operational,
migration, environment, or incident work.

## Assets

Protect at least:

- organization ownership, branch membership, staff roles, and overrides;
- tenant isolation and the existence of foreign-tenant records;
- student names, phone numbers, fees, dues, allocations, import contents, staged
  evaluations/execution payloads, and import-run history;
- payment history, audit records, subscription state, invoices, entitlements,
  provider identifiers, WhatsApp sender/template/recipient/consent history,
  outbox, estimated-budget state, signed webhook receipts, and idempotency state;
- staff-invite bearer tokens and cron credentials;
- database, Clerk, Gemini, OpenAI, Razorpay, Meta app/system-user, webhook, deployment,
  and environment credentials; and
- the integrity and availability of Production data and billing operations.

## Threat actors and trust boundaries

Consider:

- unauthenticated internet users;
- authenticated owners, managers, or staff acting outside their tenant or role;
- users presenting guessed, leaked, replayed, or foreign resource identifiers;
- compromised invite links, browser callbacks, webhook requests, or cron
  credentials;
- malicious or malformed imports and untrusted AI/provider responses;
- replayed, duplicated, delayed, or reordered provider, Workflow, and scheduled
  events;
- compromised dependencies or external providers; and
- operator mistakes involving environments, migrations, scripts, or Production
  data.

External trust boundaries are Clerk, PostgreSQL/Prisma, Razorpay, Meta Graph and
WhatsApp Cloud APIs, the Facebook JavaScript SDK and its browser messages,
Gemini, OpenAI for opt-in import assistance, Vercel Workflow and Vercel Cron, browsers, uploaded files, and any
operator workstation or CI runner that can access credentials.

## Mandatory security invariants

### Authentication, authorization, and tenancy

- User-facing API operations must establish the local Clerk-backed user and
  then independently authorize the requested action.
- Authentication proves identity only. Every object operation must re-check
  organization or branch scope, owner/staff role, permission overrides,
  entitlement, and branch writability as applicable.
- UI visibility, client-provided capabilities, globally unique IDs, and foreign
  keys are never authorization.
- Tenant isolation is application-enforced; PostgreSQL row-level security is
  not present. Every query and mutation must scope tenant-owned records through
  the authorized organization or branch.
- Foreign and nonexistent identifiers must produce the same generic,
  tenant-safe response. Responses must not reveal whether a foreign record
  exists, who owns it, or whether an identifier was valid.
- Organization owner and subscription-billing entry points resolve ownership in
  the database with the combined organization and owner identifiers before
  loading tenant or billing state. Both foreign and nonexistent organizations
  use the typed generic `404 {"error":"Organization not found"}` response;
  routes must not reconstruct authorization outcomes from error-message text.
- Parent and child identifiers must be resolved together. A child ID must never
  be trusted independently of its authorized branch or organization.
- Permission-shaped responses must not expose unrelated counts, settings,
  students, seats, payments, staff, or other branch data.
- Allocation-authorized staff may read only active same-branch student IDs and
  names through the allocation selector. The general student directory retains
  its separate `students` permission; optional fee-profile updates still
  recheck that permission and branch writability server-side.
- User-initiated mutations must enforce entitlement and writable state.
- Renewal queue and follow-up reads require `view_payments` in the resolved
  branch. Follow-up writes require the existing `paymentsRecord` capability
  and re-resolve the student and cycle in that branch. Notes are private
  tenant data; return only the latest author's display name, never unrelated
  staff/contact data. Seat/shift enrichment additionally requires student or
  allocation access. Expected fees and contact outcomes are advisory and cannot
  create/resolve payments or establish message delivery. Approved reminders keep
  the existing consent, entitlement, sender, template and delivery boundaries;
  the existing manual copy path remains local and does not enqueue delivery.
- New organizations must be created through canonical V2 onboarding, with
  explicit commercial state and the existing once-per-owner trial contract.
  A disabled release flag must not select legacy writable access for new records.
- During the Pro hold, reject new PRO trials, selections and checkout attempts, including retries and queued changes. Verify exact receipt replays and existing provider obligations against their original identities. The catalogue alone cannot confer access.
- A rejected onboarding plan permits a new selection only after checking for a receipt and an existing workspace under the owner lock. Preserve the exact command on uncertain responses. A new selection requires a fresh idempotency key.
- Keep cancellation of existing replacement mandates available during the hold. Check uncertain outcomes before any retry. A failed replacement may stop blocking the queue only with matching tenant, branch, mode, current source, unpaid candidate and confirmed immediate cancellation evidence.
- An explicit onboarding trial tier must be one of BASIC, STANDARD or PRO, bound
  into the request hash and stored on the owner trial grant in the same
  transaction as the workspace and receipt. Historical grants/V1 commands retain
  Standard; never derive their trial tier from `selectedPostTrialPlan`. A replay
  or later plan choice cannot renew a grant, change its dates or grant paid
  access. A higher independently trusted paid period remains available.
- Spreadsheet import is available to all supported plans, including Basic. Its
  server-side `importView`/`importStudents` boundaries still recheck tenant and
  branch membership, `students` permission and writability for mutations. Import
  enablement, row/mutation limits, staged validation, duplicates and commit
  recovery remain independent. Removing this one tier gate must not grant Basic
  other full-workspace capabilities or advisory AI/provider authorization.
- Onboarding creation requires a valid request key before writes, bound to the
  authenticated owner and a versioned hash of validated input. A matching
  replay returns only the original owner-linked result; changed input conflicts
  and a foreign or broken result link yields a generic scoped denial. The
  workspace and receipt commit atomically. The account-scoped browser command
  must be durably retained before dispatch and reused after uncertain outcomes;
  an account switch must never dispatch another account's frozen command.
  Receipts have no automatic expiry. Archiving preserves the result link;
  physical deletion of a receipt-bearing result remains restricted so the
  original key cannot become reusable.
- Shift deactivation must transactionally authorize its source, scope every
  target to the same branch, and validate exact active allocation membership.
  It shares the serializable allocation-writer protocol so concurrent inserts
  cannot escape source-set validation or leave partial active bundles.
- Allocation student, seat, shift, and optional MultiShift relationships must
  satisfy database-enforced branch-scoped foreign keys in addition to service
  authorization. A migration must stop on inconsistent historical relationships.
- New student fee collections require `paymentsRecord` and branch
  writability, transaction-time same-student/branch allocation checks and a
  request- and actor-bound idempotency key. A browser draft belongs to its
  signed-in cashier, branch and student. Recovering a legacy request requires
  the current actor's recorded receipt. Receipts require `view_payments` and remain
  private. Snapshot content is untrusted text when rendered; it is not public
  authorization. Owner-only voids require a reason, retain original evidence and
  reverse balance effects once without provider/refund calls. Financial writes,
  receipt facts and audit records commit together; PDF/share failures cannot
  turn into a second collection. See `docs/ai/fee-collections.md`.
- Payment-resolution events are append-only domain evidence. They must be
  created only inside the authorized payment transaction, derive `branchId`
  and snapshot fields from the payment being changed, and must not be exposed
  through arbitrary create, update, or delete APIs.
- Machine-authenticated cron or maintenance operations may bypass user
  entitlement only when explicitly documented as system-owned behaviour,
  tenant-scoped, idempotent, and incapable of granting SaaS access or initiating
  provider charges.
  The daily student-fee job can accrue dues during temporary subscription
  restrictions for operating branches. It rechecks current student and
  branch state in the write transaction and stops at effective closure.
  Interactive fee writes still require the relevant permission and writability.
- Enrollment history uses the Students permission and a composite student
  and branch scope. A departure retains its history and ends active
  allocations in the same transaction. Catching up an earned fee on departure
  requires `generate_payments`. Collecting or waiving existing dues checks
  the settlement permission and compares the reviewed fee IDs and remaining
  amounts with the current balances under the student settlement lock.
- Raw analytics and data helpers that do not authorize callers may be used only
  after an authenticated, tenant-scoped authorization boundary.
- Branch financial analytics require `analytics`, `view_payments`, and
  `ADVANCED_ANALYTICS`. An explicit payment-view denial also denies financial
  counts, rates, scores and other derived financial information; `analytics`
  alone does not override it. Authorized nonfinancial student and seat analytics
  remain available. Restricted financial fields are omitted, never returned as
  fabricated zeroes. Complete payment-bearing AI responses retain their
  independent whole-response authorization rule below.
- Staff invitations remain owner-controlled, time-limited, email-bound,
  unpredictable, single-use, and race-safe.
- Marketing analytics must not transmit invitation tokens or authentication
  return URLs. Explicit tracking is limited to known public paths with queries,
  fragments, and referrers removed. Provider-managed automatic measurement must
  be verified separately before considering telemetry safe across client routing.

Cron routes are machine-authenticated with `CRON_SECRET`. Workflow's
framework-controlled `/.well-known/workflow/` endpoint is deliberately outside
Clerk middleware and must remain restricted to provider-authenticated Workflow
traffic. The Razorpay webhook is authenticated by its raw-body signature.
The public Meta verification and webhook route at `/api/whatsapp/webhook` is
likewise outside Clerk: its GET challenge requires the private verification
token and its POST requires Meta's HMAC over the untouched raw bytes before any
JSON parsing or durable processing. These are deliberate non-user
authentication boundaries, not open application routes.

### Attendance

- Invitation status requires attendance correction capability and the exact branch and student. The private response contains only the current state: none, pending or linked.
- Desk revocation requires the state the operator confirmed. Check that state in the authorized database update, including on transaction retries. Cancelling a pending invitation can only clear an unclaimed, unexpired invitation. Disconnecting a linked account requires a separate explicit confirmation. Return a conflict on a state mismatch and refresh the status before offering any further action.
- Member self-service is limited to a linked student's current visit. A manager with attendance correction capability checks identity in person and issues a single-use ten-minute invitation. Reissuing an unclaimed invitation invalidates its predecessor. A claimed link requires explicit revocation before replacement. The account ID comes from the authenticated Clerk session. Names, emails, phone matches and stable student-card QRs do not authorize a claim.
- The reception page contains no roster. A signed-in operator with attendance recording capability generates a random 90-second challenge; each rotation replaces the branch's previous code. Member and branch come from the stored link. New visits require current challenge, writable full workspace and normal attendance checks inside the serializable command. A completed identical retry still requires current membership and branch access. Member audit entries identify the real User and member QR actor mode. Store only digests on the server. Links use fragments, and sign-in returns to a clean path. Neither QR flow is proof of physical presence.

- Staff attendance reads and normal current-day operations reuse students permission;
  corrections, historical marks and voids also require manage_branch. Every
  mutation checks branch writability and rechecks scope and policy inside its
  transaction. No payment or analytics entitlement is required. Attendance
  projections contain no fee/payment fields; current allocations additionally
  require seat_allocation. Only actor display names are exposed in history.
- QR values are random opaque attendance identifiers, never credentials or
  public lookup links. Lookup is signed-in and branch-scoped. Invalid, missing
  and foreign identifiers receive the same not-found response. Camera access
  is requested only on opening the scanner, allowed only for same-origin
  Attendance, and all tracks are stopped on scan completion/closure/switch.
  Navigation into or out of Attendance loads a new document so client routing
  cannot retain another route's Permissions-Policy.
- Per-student locking, serializable retry, database open-visit uniqueness,
  actor/input-bound immutable command receipts, optimistic record versions and
  atomic immutable AuditLog evidence protect concurrency, replay and correction
  integrity. Checkout must target a particular visit. Original before/after
  evidence survives edits and voids; a new attendance cannot overwrite an
  uncertain operation. No QR, raw camera frame or image is sent to a hosted
  QR service. The workflow does not claim to prevent proxy attendance.
- Existing payment AuditLog rows still require paymentId. Attendance rows use
  a same-branch student target instead; a check constraint enforces the target
  for each domain. Attendance does not invoke payment, allocation or membership
  writers. See [attendance contract](docs/ai/basic-attendance.md).

### Billing and provider trust

- Recovery must atomically close only its matching durable provider action when
  exact provider evidence proves the outcome. Domain adoption cannot commit with
  a failed receipt-confirmation fence; late timeout finalization must not leave
  the same recovered action unresolved. Independent action purposes retain their
  own evidence requirements. Ordinary later mutations still require fresh
  authorization, mode, branch agreement lease and attempt checks.

- Organization billing APIs are owner-only.
- Browser success, client callbacks, webhook event type, and provider
  subscription status alone must never grant paid access or advance
  `paidThrough`.
- `AUTHENTICATED` records mandate readiness, not payment. Ordinary premium
  entitlement requires a current `paidThrough` accepted by the shared stored-
  evidence resolver: the subscription's confirmation pointers must resolve to
  one applied immutable commercial intent and its exact paid invoice/captured
  payment tuple. A raw future date, `ACTIVE`, or a signed webhook payload field
  is not paid evidence.
- An active branch agreement needs its own exact current paid period, eligible
  original owner trial or bounded authorization grant for operational write access.
  A retained, explicitly linked coverage period from a retired mandate must
  match the tenant, provider mode and original settlement through its cutoff.
  A historical plan label or sibling agreement supplies no branch entitlement.
- Checkout callbacks must verify their server-side signature, retrieve
  provider-authoritative objects, and match the expected organization and branch agreement intent,
  subscription, payment, plan, quantity, offer, amount, currency, billing
  period, mode, and settlement state through the shared exact-commercial-
  evidence validator.
- Razorpay payments may omit `subscription_id`. Paid settlement then requires
  the exact reciprocal fetched invoice/payment IDs and the invoice's authorized
  subscription. Without an invoice, only the server-verified callback pair or
  previously confirmed matching `authPaymentId` and commercial-intent pointer
  can bind authorization; a client-recorded payment ID cannot. Explicit conflicting
  or malformed provider identity still fails closed. Authorization-only binding
  never establishes a paid period and retains existing trial/replacement policy.
- A fully refunded INR 5 CARD/UPI verification token can establish authorization
  only when the exact signed callback pair is proven, the candidate is
  authenticated and uncharged with unchanged future terms, and complete invoice
  history is empty. It cannot establish settlement or paidThrough. After HMAC and
  owner/operation scope checks, the callback claim records the exact pair in the
  append-only service audit for later scoped reads. Append-only behavior here is
  a service contract, not a database immutability guarantee. No signature or
  secret is stored. Old payment hints or quarantines without that proof cannot
  be backfilled as verified callbacks.
- Webhook requests are bounded to 512 KiB before authentication: an excessive
  numeric `Content-Length` is rejected before body access, chunked or
  underreported bodies are cancelled at the first byte above the limit, and
  signatures plus payload hashes are computed over the same untouched raw
  bytes before JSON parsing or processing.
- Webhook event IDs and payload hashes must provide durable replay safety.
  Replaying the same event/body is safe; reusing an ID with a different payload
  must fail.
- A valid receipt is atomically claimed with an expiring unpredictable token
  and attempt identity before provider reconciliation. Provider work runs only
  after that claim commits and outside its transaction. An unexpired nonowner
  duplicate is acknowledged without reconciling; an expired claim is
  reclaimable; metadata, success, and failure finalization require the exact
  token, start time, lease deadline, and attempt number. Failed processing
  remains retryable and is not marked complete before reconciliation succeeds.
- A webhook claim-protocol rollout must hold ingress and prove every prior
  unfenced worker has terminated before promoting the token-fenced worker.
  Additive schema compatibility alone never authorizes overlapping old/new
  finalization protocols; rollback uses the same hold-and-drain boundary.
- A valid webhook triggers reconciliation for the original branch agreement or
  historical aggregate receipt.
  Do not copy status, customer, plan, quantity, period, or payment state from
  the signed payload into entitlement state; fetch and reconcile the matching
  provider subscription, invoice, and payment evidence first.
- Test and Live credentials, rows, provider objects, webhook secrets, and
  environments must remain isolated. Wrong-mode state must fail closed.
- Billing maintenance scripts must load only the selected allowlisted
  environment, reject conflicting ambient database or Razorpay identities, and
  bind every apply run to the expected deployment, provider mode,
  database-resident identity fingerprint, and explicit organization allowlist
  before any scoped query, write, or provider fetch. Connection reports and
  errors must not expose credentials, key identities, or complete database
  URLs.
- `paidThrough` may advance only from mutually matching provider-confirmed paid
  invoice and captured-payment evidence for the current subscription period.
  The invoice must belong to the exact subscription, be fully settled with zero
  amount due, match the captured payment and currency, and match the immutable
  authorized amount, plan, quantity, offer, cadence, and period.
- Reconciliation must validate the complete returned invoice collection before
  selecting evidence. Any paid sibling lacking subscription, payment, or period
  identity is incomplete evidence; multiple plausible current paid invoices are
  ambiguous even when a callback or webhook supplies an explicit payment ID.
- Commercial authorization is immutable security evidence. Capture its
  versioned source/target identity, provider mode, operation, plan, quantity,
  offer-adjusted amount, currency, and cadence before the provider write; bind a
  newly created replacement subscription exactly once. Never infer a historical
  authorization from today's catalog. Evidence mismatch must preserve the last
  confirmed entitlement and `paidThrough`, avoid copying provider plan or
  quantity locally, revoke invalid provisional access, and require manual
  review.
- Initial subscription creation must persist a tenant- and mode-bound,
  immutable provisioning intent plus a one-time provider-call admission before
  `POST /subscriptions`. The exact organization, change, billing model, plan,
  provider plan, quantity, offer, start, expiry, and total-count tuple is copied
  into provider notes. A lost, timed-out, 5xx, or malformed create response is
  never cancelled, recreated, or resubmitted automatically. Retry lists or
  fetches provider state only: exactly one uncharged `CREATED` match may be
  adopted with the original attempt fence; no match, multiple matches, an
  authorized/charged match, wrong tenant/mode, or failed reads remain typed,
  owner-readable manual review with immutable operation-audit evidence.
- Billing mutation idempotency keys, payload matching, per-organization FIFO
  ordering, locks, leases, stale-worker protection, and replacement lineage must
  remain durable.
- Replacement provisioning records its protocol before provider reads, freezes
  scheduling intent before dispatch, and admits creation once. Unknown creation
  outcomes and unresolved old attempts cannot create again. Discovery absence
  is not proof of rejection; duplicates require review without cancellation.
- Source cancellation records an immutable admission audit under the exact
  branch agreement lease and processing attempt. Candidate authorization or
  settlement cannot resolve that source action or erase its replay fence.
  Source recovery uses read-only terminal truth or a durably confirmed
  cancellation response plus matching current scheduled state. A scheduled-change
  flag alone cannot prove cancellation. Checkout retirement never cancels a live
  mandate, even when local or fetched state says CREATED. Legacy cancellation
  uses the same durable operation and retains the client's key and history.
- Authorized replacement access must remain provisional and fail closed when
  lineage, plan, quantity, authorization, or grace-period checks fail.
- The installation-wide billing write pause must block new outbound billing
  mutations. Signed webhooks, existing bank mandates and in-flight work can
  still affect provider or local state. Recurring-method configuration is
  independent of the write pause.
- Ambiguous provider state requires reconciliation and human review. Never
  automatically refund, cancel, recreate, resubmit, or overwrite ambiguous
  billing state. Provider-mutation success and failure finalization must match
  the exact branch agreement lease and attempt identity. Expired in-flight work is
  quarantined, not requeued. Reconciliation is read-first: it may adopt an exact
  provider target without another write, but a second mutation is allowed only
  after a definite rejection or pre-provider failure and a fresh source-state
  match. Manual-review state and its typed adopted/retained resolution are
  owner-readable and append immutable SYSTEM subscription-history evidence.
- Manual-review reconciliation is read-only at the provider boundary. Pending,
  malformed, mismatched, or otherwise unresolved evidence cannot grant access,
  promote a replacement, schedule source cancellation, recreate a provider
  object, or issue another charge. Exact provider evidence may be adopted only
  with an exact local state fence and a typed, audited resolution outcome.
- General billing undo must reject an in-flight or unresolved provider outcome.
  Before the stored cutoff, branch-removal Undo can restore the branch and
  withdraw its still-queued, unadmitted cancellation in one transaction.
  A dispatched or unresolved cancellation requires reconciliation.
- Legacy paid-entitlement transition is a privileged reconciliation operation,
  not a status backfill. It must default to dry-run, require an explicit
  organization allowlist and provider mode, bind apply to the exact deployment
  target and database fingerprint, re-read provider evidence before applying a
  fresh proposal hash, make no Razorpay mutation, and record unresolved or
  ambiguous evidence as manual review without advancing entitlement.
- Structural initialization locks the tenant and creates missing agreements
  without copying paid evidence. A successor closure receipt requires an exact,
  provider-free scheduled operation. Uncertain obligations require review.
- Replacement-candidate cancellation is a provider mutation with the same lease,
  attempt, stale-worker, and ambiguity rules. A timeout, malformed terminal
  response, or expired cancellation lease remains manual-review state. While it
  is unresolved, owner and deadline retries are provider-read-only. Exact
  terminal identity clears the pending slot atomically; a definitely rejected
  cancellation becomes eligible for a later, explicitly requested cancellation
  only after a read confirms the same candidate is still nonterminal.

### WhatsApp and Meta Cloud API

- Customer-supplied Meta business, WABA, phone-number, and browser-session
  identifiers are untrusted hints. A sender may be persisted only after the
  server exchanges and validates the one-time authorization, verifies the
  expected app and required scopes, resolves the authorized WABA, and confirms
  provider-authoritatively that the phone belongs to it.
- A WhatsApp sender is organization-owned application state. Every sender read
  or mutation must scope the sender through the authorized organization;
  branch assignment must independently prove that both branch and sender
  belong to that same organization and that the environment/provider mode
  matches. A bare sender, WABA, phone, business, or branch ID is never
  authorization.
- Only the current organization owner may start or complete Embedded Signup,
  register a phone, install or reconcile organization-wide templates, assign or
  unassign a sender, or locally disconnect it. Branch recipient, settings,
  automation, and manual-send operations independently require their documented
  `view_whatsapp`, `manage_whatsapp`, or `send_whatsapp` permission plus any
  underlying payment permission. Every mutation rechecks tenant scope, the
  internal `WHATSAPP_AUTOMATION` entitlement, writable state, provider mode, its
  specific fail-closed feature flag, and any applicable Live canary.
- The Embedded Signup authorization code and temporary access token, the
  server-only system-user access token, app secret, verification token, phone
  registration PIN, raw signup session, and raw webhook body must never be
  persisted or logged. The customer authorization code/token is held only for
  bounded provider verification and then discarded; the long-lived global
  system-user credential remains in server-only configuration.
- One-time connection state contains at least 256 random bits, is stored only
  as a SHA-256 hash, expires, is bound to the owner and organization, and is
  claimed through a database lease before provider calls. Provider calls must
  not run inside a long database transaction. Finalization must recheck owner,
  tenant, entitlement, writable state, mode, gates, and lease ownership.
- Meta webhook POST signatures are verified with HMAC-SHA256 over the exact,
  bounded raw bytes before decoding or schema validation. Verified deliveries
  receive a mode-bound payload hash and durable unique receipt before success;
  exact replay is harmless, and an unknown but correctly signed WABA or phone
  is ignored without revealing tenant existence. Raw bodies, message content,
  and unnecessary phone data are not receipt evidence.
- TEST and LIVE sender assets, credentials, webhooks, database rows, and
  environments remain isolated. Configuration and provider mutations fail
  closed on a mode mismatch. Integration, onboarding, managed-template writes,
  provider-message writes, automation planning, webhook ingestion, onboarding
  Live canaries, delivery Live canaries, reports, report planning, service
  notices, health reconciliation, operations UI, and the separate Live
  automation/health canaries are distinct fail-closed controls.
  Disabling a control must preserve queued work, budget state, provider IDs,
  signed receipts, consent, and history.
- The customer owns its WABA, phone, Meta business assets, payment method, and
  provider charges. Lab Lords must not share or assign its credit line, absorb
  customer Meta usage, store a customer access token, use unofficial WhatsApp
  Web automation, or destructively alter provider assets during a local
  disconnect.
- Provider creation and delivery are restricted to the versioned, code-defined
  Lab Lords catalogue. Creation hardcodes `UTILITY`; delivery requires the
  provider-authoritative template to be `APPROVED` and `UTILITY` and its active
  binding to match the reviewed catalogue version and hash. The browser may not
  choose the final recipient, amount, due date, provider template name,
  category, language, or component array.
- There is no provider capability for free-form text, media, marketing,
  authentication/OTP, arbitrary templates or recipients, AI-generated external
  content, payment links, credit sharing, billing aggregation, automatic replies,
  or arbitrary broadcasts. Existing AI `MessageDraft` rows are retained historical
  evidence and can never feed provider delivery; their UI/API is retired.
- Consent begins `UNKNOWN`; existing students are not opted in or backfilled.
  Send eligibility requires current `OPTED_IN` operational consent for the exact
  sender and normalized phone, a versioned consent statement, and an active
  student-recipient mapping for that same sender, phone, student, branch, and
  organization. Phone changes and student reactivation never transfer or
  silently restore consent. Consent and recipient history are preserved and are
  unavailable through arbitrary mutation APIs.
- Manual reminder inputs are identifiers and an idempotency key only. The server
  resolves current payments, students, mappings, phone, amount, due date,
  template, typed variables, schedule, cost estimate, and tenant ownership.
  Messaging must never change payment truth; inbound `PAID`, natural-language
  claims, or provider events cannot mutate a `Payment`.
- Message queueing, business-event deduplication, frequency reservation, and
  estimated-budget reservation are durable and atomic. Dedupe fingerprints are
  derived from stable business evidence rather than a cron invocation, and the
  narrow `WhatsAppMessagePayment` join records every payment represented by a
  grouped message without replacing `Payment` as financial truth. Budget
  estimates use a configured versioned rate card with strict UTC effective and
  expiry times, are not a Meta invoice, and must not be presented as an exact
  provider charge. Queue, planner, and dispatcher fail closed before the card
  is effective and at or after expiry.
- Resolving a payment may mutate only scheduled or claimed-before-submission
  linked messages under a row lock in the same payment transaction. A grouped
  collection row is refreshed in place only from complete, current DUE facts and
  current recipient/binding truth, retains one reservation, and is otherwise
  cancelled with that reservation released. Submitted rows and unrelated later
  dues remain immutable; this reconciliation has no provider-call capability.
- No Meta call may run inside a Prisma transaction used for student, payment,
  consent, recipient, branch-settings, outbox, frequency, or budget mutation.
  Provider work follows short database claim and validation, local commit,
  bounded Meta request, then lease-fenced database finalization. Send-time
  validation rechecks tenant, sender, mode, flags/canary, entitlement,
  writability, active mapping/consent, managed template, source payment/event,
  schedule/frequency, and reserved budget.
- Meta provides no application idempotency key for message sends. A timeout,
  connection loss, provider `5xx`, or invalid success body that may have been
  accepted must commit the message and reserved budget to `UNKNOWN`, must never
  be retried automatically, and requires operator reconciliation. A stale
  `SUBMITTING` lease likewise becomes `UNKNOWN`; only a stale pre-submission
  claim may be reclaimed safely. Definite retryable throttling is bounded and
  lease-fenced; stale workers cannot finalize newer state.
- Webhook status evidence is append-only, deduplicated, and projected without
  regression by provider timestamp and status precedence. An event may arrive
  before API finalization and remain as a bounded orphan for later attachment.
  Signed status pricing may contain `billable`, category, `pricing_model`, or
  `type`; the implementation stores only bounded authoritative billable/category
  and recipient values. None is an exact charged amount, so
  `actualCostMicros` remains null.
- Only normalized inbound text exactly equal to `STOP`, or a managed quick-reply
  payload exactly equal to `LABLORDS_STOP_UPDATES`, may opt a phone out. The
  transition is replay-safe, applies to all consent types for that sender/phone,
  disables recipient mappings, and cancels or suppresses future unsubmitted
  messages while preserving accepted history. Raw bodies, inbound text, and raw
  provider errors are neither stored nor logged; no automatic reply is sent.
- Automation starts prospectively at `automationEnabledAt`; it may not welcome
  legacy/imported students or blast historical students, dues, or payment
  events. Machine-authenticated planner/dispatcher work remains tenant-scoped,
  bounded, idempotent, and subject to entitlement and every send invariant; cron
  authentication is not authority to bypass customer eligibility or initiate an
  otherwise unauthorized provider charge.
- Branch delivery disable atomically cancels every safely unsubmitted manual and
  automatic message for that branch, releases `RESERVED` estimated budget, and
  preserves rows and accepted/ambiguous history so an old manual batch cannot
  send after re-enable. Automation-only disable is narrower and cancels only
  safely unsubmitted automatic messages.
- Local disconnect updates Lab Lords state, unassigns branches, and preserves
  sender identifiers, templates/bindings, mappings, consents, signed receipts,
  message/event history, and append-only audit evidence. It must not deregister
  the phone,
  unsubscribe other apps, revoke customer ownership, or delete provider assets.

### WhatsApp reports, service notices, and operational hardening

- A report recipient is the current authenticated owner or current authorized
  branch staff member, never an arbitrary contact. Organization reports are
  owner-only. Branch reports require current `view_whatsapp`,
  `receive_whatsapp_reports`, `view_payments`, and `analytics` permissions plus
  branch access, `WHATSAPP_AUTOMATION`, and current writability. Owner authority
  cannot silently subscribe another user's phone.
- Control of a report phone is proven only by an exact confirmation command in
  a valid signed known-sender webhook. The one-time confirmation code has at
  least 50 bits of entropy, uses a bounded unambiguous alphabet, is stored only
  as a SHA-256 hash bound to sender/subscription/phone, expires after 15 minutes,
  stops after five failed attempts, is returned once, and must never enter a
  URL, log, audit detail, provider payload, error, screenshot, or plaintext
  database field. Confirmation rechecks user, tenant, permissions, entitlement,
  writability, sender assignment, and phone before opting in `OWNER_REPORT`.
  Normalized report commands retain the inbound provider message ID: repeated
  copies of one provider identity are deduplicated, but distinct message IDs
  from the same phone are processed in envelope order.
- Daily reports are deterministic aggregate database metrics only. They contain
  no student/staff name, phone, individual due or payment, payment method, seat
  label, or variable branch list; make no attendance/check-in claim; and never
  use AI. Every queued row references an immutable snapshot keyed by scope,
  scope key, local report date, scheduled cutoff, and metrics version, with a
  canonical hash/fingerprint and one UTC `metricsAsOfAt`. Same-cutoff
  subscriptions share that snapshot; different cutoffs do not collide. Every
  temporal metric and the rendered local as-of label use the same transaction-
  snapshot instant.
- Automatic reports are prospective from activation. Catch-up ends exclusively
  at the earlier of one hour after the scheduled cutoff or next local midnight,
  and in Live requires both delivery and separate automation canaries. A missed
  or unprovable report records a bounded safe incident and is skipped/suppressed
  before Meta. Branch reports reserve the branch budget and automatic daily limit.
  Organization reports reserve only their positive owner-controlled
  organization report budget and may not consume an arbitrary branch budget.
- Service notices are limited to server-defined branch closure, changed-hours,
  and maintenance events, fixed reasons, and typed date/time variables. The
  browser cannot supply provider text. Notices are nonpromotional, never fall
  back to Marketing, deduplicate shared phones, derive recipients only from
  current active branch mappings with `OPTED_IN OPERATIONAL` consent, and reject
  an audience above 500 before any message or reservation. Queueing locks and
  atomically reserves the entire estimated branch budget.
- `STOP REPORTS`, the exact managed `Stop reports` signed reply label/text, and
  the exact compatibility payload opt out only `OWNER_REPORT`, pause matching
  report subscriptions, cancel safely unsubmitted reports, and release their
  reservations. Existing exact `STOP`/`LABLORDS_STOP_UPDATES` continues to opt
  out all applicable consent types, pauses reports, disables mappings, and
  cancels affected unsubmitted report/notice/collection messages. Neither path
  retries through another channel or sends an automatic reply.
- Only `DAILY_ORGANIZATION_REPORT` may be branchless. Report and notice source
  validators must not weaken collection source checks: reports cannot carry a
  student/payment source, notices cannot carry a payment source, and every
  purpose rechecks its exact tenant, consent, sender, template, schedule,
  fingerprint, budget, and current authorization immediately before submission.
- A sender is paused locally after three ambiguous outcomes in ten minutes or
  ten reviewed sender/provider failures in ten minutes. Invalid individual
  recipients do not count. Immediately before a provider call, a short
  transaction checks both full and requested pause state and durably stamps the
  exact leased message as provider-call-admitted; the Meta call occurs only
  after that transaction commits. A pause request atomically blocks new
  admissions, remains visibly pending while any earlier admission drains, and
  records `pausedAt` only after no admitted `SUBMITTING` row remains. Owner
  resume requires explicit confirmation, active and unrestricted sender,
  current rate, a recent successful unrestricted read-only reconciliation,
  healthy exact bindings for current queued work, and healthy templates only
  for currently enabled/configured functionality, with no blocking critical
  incident. Unused languages and optional templates do not block resume; every
  individual send still requires its exact binding. Resume preserves all
  incidents and does not retry `UNKNOWN`.
- `UNKNOWN` is terminal, budget-committed, incident-backed, and never retried
  automatically. A later signed status may project it to proven provider truth
  and resolve only the corresponding incident without sending again. Incident
  acknowledgement records human awareness but is not provider resolution.
  Incident details contain no PII, phone, rendered content, template variables,
  arbitrary provider errors, or secrets.
- Provider-health reconciliation is read-only: it may fetch WABA, phone/
  registration/quality, subscribed-app, restriction, and template state, but
  cannot register a phone, subscribe an app, create a template, send a message,
  remove another provider, mutate customer assets, or share credit. Ambiguous
  reads must preserve prior local provider truth. Valid signed known-sender
  webhooks alone update sender webhook health; inactivity without expected
  provider activity is not a stale-webhook incident.
- WhatsApp job evidence contains only bounded operational integers and safe
  codes—never IDs, names, phones, amounts, rendered messages, raw provider data,
  or secrets. Maintenance is authenticated, bounded, idempotent, never calls
  Meta or resolves payments, and never deletes accepted message, consent, or
  audit history.

### Cron, imports, and AI

- AI Reports generation uses branch-scoped durable tokens.
  Claim and cooldown reservation precede Gemini; only an unexpired matching
  owner may publish, and release cannot clear a successor. No provider call
  occurs inside the publication transaction. Legacy AI Messages GET/POST return
  tenant-safe authenticated 410 responses; no generator or draft publisher
  remains. Historical MessageDraft and DRAFTS lease records are retained and
  never reused as authorization or current debt. Payment writers retain drafts.
- Signed inbound report confirmation and report-stop commands are deduplicated
  by sender plus provider message ID inside the same transaction as challenge
  mutation. A different batch envelope cannot spend another confirmation attempt.
  Receipts contain identifiers only, never message text or confirmation codes.
- Nonempty unsupported import payment methods produce visible row errors;
  substring matching and silent fallback are forbidden.

- Complete branch AI reports, including cached narratives, aggregates and
  snapshots, require both `analytics` and `view_payments`; no partial redaction
  substitutes for authorization. Branch detail GET and settings responses expose
  staff identities/counts only with `manage_branch` and `STAFF_MANAGEMENT`.
- Branch report v2 sends only counts of active and inactive students, overdue
  fees, occupied and total shift slots, and up to twenty anonymous per-shift
  slot counts to Gemini. Branch and shift names, student identifiers, money,
  dates, unassigned student counts and follow-up data stay out of the prompt.
  Validate commentary as bounded plain text. Never use it to supply figures,
  change priorities, construct URLs or send communications. Reject old or
  mismatched report JSON on every cache path, including generation races.
- Trend routes and each trend helper reject invalid, reversed or over-31-point
  daily ranges before entering their snapshot-query loops. This bounds work;
  it does not replace tenant authorization.

- Cron routes must fail closed when `CRON_SECRET` is absent or incorrect. The
  bearer value must never appear in a URL, log, screenshot, report, or error.
- Scheduled and retryable operations must tolerate duplicate or overlapping
  invocation without duplicating charges, access, or domain records.
- Imports must authenticate, authorize the branch, enforce writability, scope
  sessions to that branch, and check all additional permissions required by the
  reviewed rows.
- New draft work requires the current setup experience. Retired drafts cannot
  acquire a new plan or run through a direct API call. An identical replay of
  a previously admitted commit retains its recorded identity and dispatch checks.
- Plan creation requires a positive, server-configured
  `IMPORT_MAX_PLANNED_MUTATIONS`. An oversized plan must be marked
  non-runnable. Commit admission and redispatch must enforce the current cap.
- Complete import requests, source files, rows, columns, cells, and expanded
  workbooks must remain bounded at their repository-defined limits. Parsers
  must validate signature/type/encoding and reject malformed structures before
  persisting rows.
- Import commit requires explicit confirmation, the exact immutable plan hash,
  current draft/evaluation revision, no blocking plan checks, and matching plan
  content. A stale browser or Workflow run must fail instead of overwriting a
  newer revision.
- Idempotency keys bind to a canonical request hash. The same key and content
  may replay; a different payload must conflict. One active run per session,
  deterministic item keys, leases, bounded attempts, and compare-and-set
  completion must remain durable in PostgreSQL.
- Workflow is orchestration only. Workflow inputs and step outputs may contain
  opaque run/session IDs, revisions, hashes, cursors, and counts, never source
  rows, personal values, branch configuration, credentials, authorization
  conclusions, or full mutation payloads. Each bounded execution step must load
  its state from PostgreSQL and recheck tenant scope, permission, entitlement,
  and branch writability before domain mutation.
- Import run-item success results may retain only bounded entity IDs and numeric
  counts. Errors must be redacted and bounded; execution payloads must be
  cleared after terminal handling.
- A mutation step must fail stale if current linked prices, active
  branch-owned shift/bundle structure, or an existing same-period payment no
  longer exactly matches the immutable plan. A same-key payment is not proof
  of idempotent success unless its branch, type, amount, dates, allowed status,
  and already-final method/reference metadata match. Partial terminal replay
  must project the current run's row results even when the session was already
  partial, without rewriting previously successful rows.
- Session staging and its initial analysis ledger are persisted atomically.
  Workflow/provider dispatch is recoverable through an authorized POST that
  rechecks tenant scope, required plan permissions for commits, entitlement,
  writability, and current branch configuration. An attached provider run that
  is terminal or missing while the PostgreSQL ledger remains active is replaced
  only after a database-locked compare-and-set fence; an active provider run is
  never replaced. Tenant-facing polling exposes only `dispatchRequired`; raw
  provider Workflow identifiers remain server-only.
- Import recipes may retain only organization-scoped source type, normalized
  header signature/columns, goal, entity types, and column mappings. Samples,
  row values, branch configuration, payment/default/conflict options, and model
  rationale must never enter recipe storage or responses.
- Expired staging must be purged by the authenticated, idempotent daily job only
  after its explicit `purgeAfter` deadline. One invocation drains at most 20
  batches of 100 sessions, reports the remaining backlog, and fails closed if
  any batch or the final backlog count fails. Each batch must lock the
  staging record and attached ledgers, terminalize any stale active run and
  nonterminal items with consistent counters, and clear their leases before
  removal. Run-item payloads/errors must be scrubbed before staged sessions,
  rows, evaluations, and plans are removed; retained run history must remain
  redacted.
- Files, parser output, uploaded rows, AI mappings, and model responses are
  untrusted input.
- Import mapping must run deterministic mapping first. The selected import provider
  (Gemini or explicitly configured OpenAI) may receive only
  sanitized aliases for ambiguous headers plus masked value shapes and
  structural summaries; raw row values and branch configuration must not be
  sent.
- Provider calls remain server-only. OpenAI import requests use the Responses API
  with response storage disabled, structural draft context and reserved target-field
  names. The request has no tools. The server validates returned mappings and shift
  proposals before publication. Changing providers for customer data is subject
  to the provider processing review below.
- Model output must be parsed, bounded,
  sanitized, and replaced by deterministic fallback behavior when invalid.
- AI is advisory only. It must not decide authorization, tenant scope,
  entitlement, payment truth, provider reconciliation, database mutation, or
  an automatic external action.
- Message drafts require human review and must not become automatic WhatsApp,
  SMS, email, or other delivery without a separately approved design.
- Any new or expanded data sent to an AI provider requires explicit review of
  personal-data scope, purpose, consent, retention, regional processing, and
  operator policy.

### Secrets, personal data, and errors

- Secrets remain server-only and in approved environment or secret-management
  systems. Never commit or print values from environment files.
- `NEXT_PUBLIC_` variables are browser-visible and must never contain a secret.
- Logs, errors, tests, reports, patches, screenshots, and incident evidence must
  omit credentials, bearer tokens, raw webhook bodies, unnecessary provider
  payloads, Workflow step payloads, import rows, and unnecessary personal data.
- API errors must not expose stack traces, query details, provider secrets,
  internal authorization reasoning, or foreign-record existence.
- Production data must not be copied into Local, Test, Preview, AI prompts,
  fixtures, or debugging reports without an explicitly approved data-handling
  procedure.
- Integration tests and destructive scripts must never target shared, Preview,
  or Production databases.

## Finding severity

Calibrate severity by demonstrated product impact:

- **Critical:** unauthenticated or bulk tenant compromise; destructive
  Production database access; compromise of a core credential enabling
  database or provider control; or signature/authentication bypass causing
  charges or paid access at scale.
- **High:** authenticated cross-tenant read or write; a same-tenant bypass
  granting owner, billing, destructive administration, broad PII access,
  material paid-feature or entitlement access, or equivalent control; durable
  idempotency failure causing double charge or incorrect paid access; or a
  usable staff-invite takeover.
- **Medium:** bounded same-tenant access beyond the assigned role without owner,
  billing, destructive, broad-data, material paid-access, or cross-tenant
  impact; meaningful personal-data exposure; bounded denial of service or cost
  amplification; or sensitive information disclosed through errors or logs.
- **Low:** a defense-in-depth weakness without demonstrated asset impact.

Raise or lower severity only with concrete reachability, prerequisites, scale,
data sensitivity, reversibility, and existing-control evidence. Do not lower a
finding merely because tenant isolation or validation is implemented in the
application layer.

## Scan exclusions

Do not use these as primary finding targets:

- generated outputs such as `.next/`, `out/`, `build/`, coverage output,
  `app/generated/prisma/`, and generated test/browser reports;
- vendored or installed source under `node_modules/` and package-manager stores;
- ignored local logs, screenshots, patch backups, caches, editor files, and
  untracked `.agent` artifacts; or
- purely non-security product, style, accessibility, or documentation defects.

These exclusions do not suppress:

- a dependency vulnerability that is present in the shipped dependency graph
  and reachable by Production behavior;
- insecure generation configuration or application code that consumes generated
  output unsafely;
- a test, script, workflow, or runbook that can realistically expose secrets,
  corrupt Production, or weaken a release control; or
- evidence contained in an excluded artifact that validates a reachable
  application vulnerability.

There are no repository-approved accepted risks or blanket finding
suppressions.

The [14 November WhatsApp follow-up](docs/audits/whatsapp-followup-2026-11-14.md)
closes the prior callback, rate-expiry and lease-finalization discrepancies.
Callback correlation is only an identifier: recovery still requires a signed
payload, exact sender/tenant/mode/recipient scope and durable provider-call
admission. Recovery commits the existing estimate and never initiates a resend.
Health and onboarding must conditionally consume their unexpired lease at the
final write and roll back earlier transaction effects on loss of ownership.
Rate-card compatibility preserves historical branch evidence without weakening
the general incident scope checks. These changes grant no provider access or
release approval.

## Known unresolved limitations

Treat these as review context and remediation candidates, not accepted risks:

- tenant isolation and several same-branch relationships are application-only,
  without PostgreSQL RLS or complete composite tenant constraints;
- generic foreign/nonexistent responses are not yet consistent across all
  object mutation paths;
- the process-local in-memory rate limiter resets and is not coordinated across
  server instances;
- import request parsing still buffers a bounded request in application memory;
  the 4.25 MiB request and 4 MiB source limits are abuse bounds, not streaming
  upload or malware-scanning controls;
- multiple API handlers return raw `Error.message`, which can disclose sensitive
  implementation detail;
- the repository defines no centralized security log sink, alert routing,
  health/readiness endpoint, incident contact, or monitoring-retention policy;
- repository configuration does not establish whether CSP, HSTS, WAF, or
  equivalent external platform controls are active;
- AI Reports may send selected operational context to Gemini; retiring Messages
  does not establish consent, retention, regional processing, or vendor governance.
  Those policies remain operator-owned and unverifiable from this repository; and
- the Workflow execution ADR remains Proposed. Production enablement is not
  approved until a human owner/security review covers provider processing and
  residency, Fluid Compute/runtime configuration, retention and operator
  access, benchmark evidence, SLOs, the mutation cap, and rollback authority;
- the WhatsApp communication-foundation ADR 0002 remains Proposed; ADRs 0003
  and 0004 are Accepted. No repository evidence proves Meta App Review/Advanced
  Access, real Embedded Signup, WABA or phone registration, template approval,
  signed provider delivery, webhook reachability, customer billing ownership,
  legal/privacy approval, or Preview/Production configuration;
- the configured utility rate card is an operator-maintained estimate, not
  provider-authoritative billing truth, and the repository has no automated
  rate refresh or exact-cost reconciliation; and
- WhatsApp rate limits use the same process-local limitation described above;
  the repository's database-backed `UNKNOWN`/incident view is not centralized
  alert routing, and repository evidence still does not establish durable
  external webhook/provider alerts or a stable externally reachable callback
  host.

## Review conduct

- Operational payment/history, fee-source, draft/student and bundle-component
  relationships now have composite branch foreign keys, alongside allocations.
  Direct database writes must satisfy them; inconsistent historical references
  block migration. This adds integrity, not user authorization or permission to
  reassign historical ownership.

- Trace findings from an attacker-controlled source through authorization,
  tenant scoping, data access, mutation, external action, and observable impact.
- Review route and service layers together; a safe UI or route wrapper does not
  make an unsafe exported service or helper harmless.
- Test foreign-tenant and nonexistent identifiers, lower roles, denied
  overrides, read-only branches, wrong provider mode, duplicate/reordered
  events, and retry races.
- Use synthetic or isolated Test data. Do not access Production data, trigger a
  real charge, rotate a credential, send a real message, or mutate an external
  provider while validating a finding.
- Report the affected asset, attacker prerequisites, tenant boundary, source to
  sink, concrete impact, existing controls, and a minimal remediation direction.
- Keep proof material private and redact secrets, raw personal data, and
  provider payloads.

SaaS subscription mutation access is restricted to the durable per-action
executor and adapter, enforced by the billing-dispatch-boundary test. Action
receipts preserve immutable intent, mode, independent dispatch ownership and
uncertain outcomes. A stored provider response is not domain authorization or
paid entitlement. Reconcilers may resolve only the action whose exact evidence
they validated; candidate evidence cannot resolve a source cancellation.
# Shared access and analysis ownership consolidation — 2026-09-06

Interactive policy is centralized in `services/accessPolicy.service.ts` with
pure role/override definitions and shared capability requirements. Facades
delegate; client DTOs cannot issue contexts. Direct AI services reject copied
or fabricated contexts and recheck mutable policy. Analytics route imports
must use the protected service rather than the internal raw read layer.
Billing recovery requires ownership but does not require currently paid access;
provider-authoritative billing checks remain separate. Machine entry points
retain their documented authenticated, scoped, idempotent protocols; they do
not fabricate interactive contexts or acquire a generic entitlement bypass.

Import analysis now admits a session-scoped token and expiry atomically.
Publication and failure cleanup require that token and the original revision;
duplicate or superseded attempts cannot publish run failure. The old uncalled
V1 executor and its unfenced retry/compensation path have been removed. Drain
old analysis/Workflow workers before installing migration 47 and compatible code.

### Catalogue v2 entitlement and migration boundary (2026-10-23)

WhatsApp setup, sending and workers remain held regardless of rollout flags. Signed inbound delivery and opt-out evidence still require integration and webhook ingestion controls and the existing verification checks.

BASIC/ STANDARD/ PRO are distinct identities. STANDARD and PRO grant staff, advanced analytics and AI; only PRO grants WhatsApp automation. Every existing user/API/background gate remains authoritative; queued WhatsApp dispatch rechecks current entitlement. Normal trials are STANDARD, not implicit PRO. Catalogue v2 provider keys are mode-scoped and must not reuse old PRO evidence merely because amounts match. The guarded empty-ledger migration and populated-ledger release hold are documented in [the cutover runbook](docs/billing/three-plan-cutover.md).

The [closed-history recovery](docs/billing/three-plan-cutover.md#recovery-for-the-failed-october-catalogue-on-the-november-upgrade) runs only under the production operator boundary. Keep the original ledger archive and backups private. The reviewed fingerprint binds the endpoint, failed receipt, code, preferences and evidence. It confers no access. Require independent target, backup, provider and writer checks until branch initialization completes. Never release live positions, erase provider evidence or resolve an unverified migration. A supplied fingerprint requires matching archived evidence on the target even after branch initialization. Clearing an obsolete test choice requires a terminal Test subscription in that organization and verification of owner trial and provider history. Only a verified historical settlement can be acknowledged under another webhook ID without a new entitlement.

## Independent agreement isolation — local implementation, 25 November 2026

Every customer billing command binds the authenticated owner, organization and selected branch agreement before it can admit, retry or reconcile provider work. Compare the agreement on the mandate, replacement, frozen commercial intent, action, invoice and history. A same-organization sibling is outside the command's authority. Preserve mode, signatures, durable admission and exact settlement checks. Individual branch charges never authorize an aggregate entitlement.

Use current branch capability and lifecycle at final send admission. A downgrade may suppress only work that remains safely unsubmitted. Preserve uncertain and accepted sends for real-outcome reconciliation. Directory and report access remain subject to exact membership or ownership. See [independent branch rollout and recovery](docs/billing/independent-branch-rollout.md).

## Private branch enquiries

The enquiry desk requires the existing students permission. Each new enquiry, callback, assignment, closure and admission rechecks that permission, the branch and branch writability inside the serializable transaction. Eligible callback recipients are the owning user and current branch staff with students permission. The picker returns IDs and display names only. Previous assignments confer no access. The enquiry records a private contact and preferred shift, and the provider never receives the enquiry or its callback note. The application sends no automatic messages.

A new request key is local to the branch and its fingerprint binds the actor and normalized input. A callback binds its actor and decision to the reviewed version. Conversion checks the same branch, actor, reviewed fees and version on replay, creates the normal student and any admission fee, and commits the student link in the same transaction. Use a separate seat assignment after conversion.

An explicit link to an independently admitted student requires the same writable student permission, an open enquiry at its reviewed revision, and a current active student in that branch with both the matching normalized name and phone. Review returns only matching candidate names, IDs and joining dates. This action records the selected admission without creating another student or fee.

## Reviewed QR admissions

Publishing, rotating and revoking a branch's public intake code require a signed-in actor with students and manage_branch permissions and a writable branch. Only the owner can change the form settings. The public link resolves to the branch name, the collection mode for each admission field and the current revision. Its code travels in a URL fragment and a bounded, same-origin JSON request. The server rechecks writability and reads the current settings inside the submission transaction. Missing required answers and supplied desk-only fields are rejected. A stale form revision prompts the applicant to reload. Rotation and revocation apply to new submissions. A serializable branch quota bounds pending and hourly accepted requests.

Private review uses students permission and a fresh writable-branch check in each mutation. Public callers cannot select a tenant ID, set fees, allocate seats, read the inbox or create or authenticate a student. Staff must supply a valid name and mobile number before admitting a student. Seat operations additionally require seat_allocation. Admission and the application receipt commit atomically. New receipts bind the confirmed contact details and financial choices to the decision. A changed replay conflicts. Public form values, phone numbers and printable codes must stay out of logs. Pending requests expire after 30 days. The system-owned, authenticated daily purge deletes expired, unconverted requests using branch and application identities and never changes access, fees or allocations.

## Shift waiting lists — local implementation, 30 November 2026

Reads and contact edits require the students permission. Seating additionally requires seat allocation permission. Writes recheck the branch’s writability, scope, and the expected row version. The queue does not send external messages, create fees or grant membership.

Opening the seat chooser checks the branch, offered entry and reviewed revision before resolving an active student. Final confirmation rechecks the offer and seat availability in the assignment transaction.

## Seat repairs — local implementation, 30 November 2026

Viewing repair status requires seat allocation permission. Blocking and reopening require both seat allocation access and branch management on a writable branch. Commands scope the seat in the transaction and record the authenticated actor.
