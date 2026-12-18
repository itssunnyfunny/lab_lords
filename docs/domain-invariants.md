# Domain invariants

## Locker inventory and rent

- **Must preserve—enforced:** A locker label is unique within its branch. Each locker has at most one open rental across all shifts. Its rental, student and optional fee share the branch, and the fee belongs to that student. Returns target a specific rental and retain the original operator and timestamp.
- **Service-layer contract—not DB-enforced:** Issue requires a currently active student. An exact actor-bound retry returns the original rental, including after return. Changed requests conflict. An optional fee creates one due atomically with the rental. Existing seat allocation, anniversary billing and membership remain independent.

## Recorded operating expenses

- **Service-layer contract—not DB-enforced:** A manager can reuse a non-reversed paid expense from the same branch in the immediately following calendar month. The source determines the category. Recording requires a separate confirmation and a payment date no later than today. A serializable transaction limits each source to one reuse across staff. Reversing the new record preserves its history and consumes the original reuse. A manual correction requires a fresh entry.

- **Must preserve—enforced:** A branch, recording actor and request ID identify one expense. Amounts are positive whole rupees. Reversals retain the original payment date, category and amount, and require a reason, actor and timestamp.
- **Service-layer contract—not DB-enforced:** A paid expense uses a calendar date in the organization’s timezone. A month’s surplus is recorded dated fee collections plus eligible legacy cash received, less expenses paid that month. Voids and reversed expenses are excluded. Income excludes inferred dates, imported resolutions, waived sums and open debt. A reversal corrects the original month's register. No money moves when recording or reversing an expense.

## Pro and WhatsApp release hold

- **Service-layer contract—not DB-enforced:** Only Basic and Standard are available for new trials, future branch choices, checkout and upgrades. Previously committed setup receipts can replay. A retained Pro mandate or trial keeps its original identity and dates. Reconciliation, recovery, cancellation and same-plan payment-method servicing remain available for existing obligations. An open or failed Pro checkout cannot be reused to acquire Pro.
- **Service-layer contract—not DB-enforced:** A held, unsubmitted Pro change cannot block cancellation of the current mandate. Retire it under the agreement lock without losing its key or sequence. For a failed replacement, require proof that the exact unpaid candidate was cancelled and released. Preserve the failed authorization receipt. Conflicting provider, payment or ownership evidence requires reconciliation before advancing the queue.
- **Service-layer contract—not DB-enforced:** The WhatsApp hold overrides outbound rollout flags and pauses worker execution. Signed status and opt-out processing retain their operator gates, signature checks, tenant checks and replay protection.

## Independent branch agreements — local implementation, 25 November 2026

- **Must preserve—enforced:** Every new workspace uses BRANCH_V3 and assigns each branch one agreement in its tenant. Current and pending provider positions are unique to that agreement. Its catalogue subscription has quantity one. The original aggregate ledger retains its historical ownership.
- **Service-layer contract—not DB-enforced:** A future selection, browser callback or authorization page never proves settled coverage. Interactive access combines the exact branch's evidence, bounded trial or authorization grant, lifecycle, role and permission overrides. Organization totals for premium reports identify their eligible branch scope.
- **Service-layer contract—not DB-enforced:** A converted branch can retain the remaining verified period of its retired aggregate source. It cannot apply that invoice to a successor. The original owner trial keeps its consumed identity, tier and dates.
- **Must preserve—enforced:** Agreement mutations do not change student fee anchors, enrollment periods, dues, receipts, allocations, staff permissions or shared sender ownership. The existing system-owned student-fee accrual and branch closure/reopening rules apply through plan changes.

See the [initialization and recovery rules](billing/independent-branch-rollout.md).

An owner can resume an unsettled recovery on the branch's current mandate after the local confirmation deadline. Each explicit resume checks the original operation and subscription against provider evidence. A hosted link or embedded card checkout only continues payment collection. Restoring paid coverage requires the matching captured payment, invoice and paid period.

## Complete owner setup — 5 November 2026

- **Must preserve—enforced:** The new onboarding library/centre answer persists
  as `Branch.name`; the optional workspace answer/suggestion persists as
  `Organization.name`. Existing stored names and pending serialized commands
  are never automatically renamed or reinterpreted. Trial and receipt rules below
  are unchanged.
- **Must preserve—enforced:** `GUIDED_SETUP_V2` retains the guided current-month
  policy below, including cycle **period starts** as `billingStartAt`. Missing
  seating is a required decision, separate from explicit `allocation.deferred`.
  Legacy skip-conflict/unknown-allocation flags cannot silently defer V2 seating.
- **Must preserve—enforced:** Proposed configuration stays staged, with explicit
  hours, components and shared prices. Preparation and approval require branch
  setup permission. Creation uses the reviewed CONFIG ledger; overlaps, duplicate
  combinations, ownership, revision and current availability are checked before
  execution. Individual fees cannot redefine shared configuration prices.
- **Must preserve—enforced:** Group and individual assignment-only answers retain
  student/payment facts and unresolved source holds. Automatic preparation may
  match an explicit seat label, exact unique hours or a complete component set;
  it cannot invent a free-seat choice or convert absence into deferral.

As of 30 November 2026, file and paste creation always use this setup.
Unmarked drafts and drafts marked `GUIDED_CURRENT_MONTH_V1` are retired.
Their source must be uploaded afresh before further editing or a new commit.
Retirement does not rewrite existing drafts or admitted runs. Identical commit
replays use the recorded plan and operations.

## Guided import policy — 3 November 2026

- **Must preserve—enforced:** The current setup retains the
  original joining date and persist the first tracked cycle's **period start**
  as `billingStartAt`, even when no payment is created. Only eligible dues in
  the current month whose due date has arrived are scheduled. Normal generation
  must not recreate excluded historical cycles.
- **Must preserve—enforced:** A new guided commit is fenced to its reviewed
  runtime-local business date. Started runs and identical request replays retain
  their immutable outcomes. Partial/unclear financial facts and existing identity
  matches remain unresolved rather than becoming new unpaid balances or edits
  to established financial history.
- **Must preserve—enforced:** Confirmed grouped interpretations target only
  matching mutable staged rows under the expected revision. Analysis publication
  retains lease/revision fences and manual corrections; AI gets whitelisted
  structural context only. Unrecognized nonempty source columns need an explicit
  mapping or ignore decision. See [evidence](redesign/import-guidance.md).
- **Must preserve—enforced:** Guided payment editors retain absence separately
  from recorded/owner-entered amounts. Fee, shift and fee-link changes cannot
  manufacture payment facts or overwrite an explicit amount, even one equal to
  the previous fee. AI draft proposals may reuse only an uncontradicted confirmed
  shift meaning for equivalent source spellings; manual work remains unchanged
  and all financial/source holds and allocation validation still apply.


## Audit follow-ups — 25 October 2026

- **Must preserve—enforced:** An owner can create at most one owned organization
  through onboarding. The owner User row lock serializes different keys; valid
  retained receipts replay first. Existing multiple owned records remain
  readable/authorized; staff memberships do not count as ownership.
- **Must preserve—enforced:** Actor/branch/key seat-move receipts are immutable
  and commit atomically with allocation history. Replays reauthorize, reject a
  changed request hash and return current active rows. Read-only lookup grants
  no new write. Admission recovery keeps the saved student's shift/fee choice.
- **Must preserve—enforced:** Membership changes require an expected revision
  and reason. Revisions are append-only. VOIDED means a recording error;
  CANCELLED is only for a genuine term before it starts; early end records a
  genuine shorter term. Only ACTIVE terms block overlap or produce reminders.
  Correction excludes itself. Fees, allocations, attendance, student status and
  SaaS access remain independent.
- **Service-layer contract—not DB-enforced:** Shift/membership overlap is
  checked within serializable transactions with bounded whole-operation retries.
  Student create/profile/status and shift create/edit recheck policy/writability
  inside the writer. This addresses tested pre-transaction revocations, not
  universal commit-time revocation across all writers.
- **Must preserve—enforced:** AI Messages endpoints are authenticated tenant-safe
  410 tombstones. Historical drafts/leases remain; payment writers retain drafts.
  AI Reports publication ownership remains active. Unused organization trends
  returns 410 while supported snapshots remain available.

These entries supersede descriptions of active draft generation and unrestricted
additional-owner onboarding below. For later decisions on read-only fee accrual,
see the branch access rules below. Historical analytics limitations are recorded in
the [closeout evidence](audits/audit-closeout-2026-10-25.md).

This document records business behavior that must survive refactors. It is a
bridge between the schema, services, routes, and tests; it is not a substitute
for inspecting them before a change.

Every statement uses one of these labels:

- **Must preserve—enforced**: enforced by the database, current application
  code, or both, and covered by current behavior/tests.
- **Service-layer contract—not DB-enforced**: required behavior enforced by
  normal service paths, but the schema alone cannot protect it. New write paths
  and maintenance scripts must call the service or reproduce the checks and
  transaction semantics.
- **Known discrepancy—do not rely on**: current behavior is inconsistent,
  incomplete, or likely defective. Do not encode it as a product guarantee;
  resolve it deliberately with tests before depending on it.

## Dashboard operations

- **Must preserve—enforced:** Dashboard responses omit forbidden data sources;
  advanced collections charts additionally require payment-view permission and
  ADVANCED_ANALYTICS. Failed reads are unavailable, never a fabricated zero.
  Financial sums preserve partial balances, waivers, legacy statuses and voids.
  The chart's rate uses collected and collectible billed values from the same
  fee cohort; calendar-month cash receipts are a separate metric.
- **Service-layer contract—not DB-enforced:** Attendance expectations are
  explicitly configured weekdays and local deadlines. Gaps do not create
  absences or visits. Independent membership terms neither generate monthly
  fees nor deactivate students nor grant SaaS access. Configuration requires
  manage_branch and students; existing anniversary billing remains unchanged.
- **Must preserve—enforced:** New operational evidence starts empty. Occupancy
  snapshots are first-observed branch/day/shift counts with a recorded timezone
  and observation time, and snapshots/events reject updates and deletes.
  Missing historical observations stay unknown. Current utilization divides
  active allocations by all physical seats times active shifts.
- **Service-layer contract—not DB-enforced:** Completing a task or follow-up
  does not settle debt, send a message or mark attendance. Explicit saving of a
  completed contact through the original renewals flow reopens contact work.
  Notification read/snooze/dismiss state is private to user and branch, does not
  resolve source work and is re-authorized at mutation time.

See [dashboard operations](ai/dashboard-operations.md),
`services/dashboard.service.ts`, `services/renewals.service.ts`, and dashboard
unit/API/integration coverage.

## Tenant and identity boundaries

- **Must preserve—enforced:** Interface and document language are independent
  preferences of the authenticated user, defaulting to English. They do not
  modify message languages, provider templates, date/number preferences, stored
  content, receipt snapshots, financial/attendance command identities or retry
  state. Changing language does not remount an active workflow. Preference events
  from a previous Clerk identity must not affect the current user.
  (`services/user.service.ts`, `components/settings/UserPreferencesApplier.tsx`,
  `components/settings/UserPreferencesBoundary.tsx`, `lib/i18n`,
  `tests/unit/lib/localization.test.ts`, `tests/localization-browser`)

- **Must preserve—enforced:** A user is unique by Clerk identity. Email is
  normalized before persistence and is also unique. An email already linked to
  a different Clerk identity must not be silently relinked. Concurrent account
  creation is resolved through the database uniqueness constraint.
  (`prisma/schema.prisma`, `lib/auth.ts`)
- **Must preserve—enforced:** An organization has one owner. A user's branch
  membership is unique for `(userId, branchId)`.
  (`prisma/schema.prisma`, `services/staff.service.ts`)
- **Service-layer contract—not DB-enforced:** Every tenant-owned read and write
  must be scoped through the organization or branch authorized for the current
  user. A globally unique child ID is not evidence that the caller may access
  the child.
- **Service-layer contract—not DB-enforced:** Related student, seat, shift,
  allocation, payment, message, and audit records must belong to the same
  branch. Several models use independent foreign keys or unscoped IDs, so the
  database does not prove this relationship. In particular, do not bypass the
  same-branch checks in the services.
  (`prisma/schema.prisma`, `services/student.service.ts`,
  `services/seatAllocation.service.ts`, `services/payment.service.ts`)
- **Must preserve—enforced:** Allocation, payment/student, payment-resolution,
  payment-audit, draft/student, student fee-source and MultiShift-component links
  use branch-scoped composite foreign keys. A component branch is inherited from
  its parent bundle by nested Prisma writes. Draft student deletion nulls only
  studentId, preserving branch history. Database integrity remains distinct from
  caller authorization; other relationship coverage is tracked in the ongoing
  architecture consolidation matrix.
- **Known discrepancy—do not rely on:** Foreign and nonexistent IDs do not yet
  have one uniform response. Some scoped staff and MultiShift operations make
  both cases indistinguishable, while payment, allocation, and student mutation
  paths may return forbidden for an existing foreign record and not found for a
  missing record. Generic tenant-safe not-found behavior is the target policy,
  not a universal current guarantee. Organization owner access and its billing
  APIs are not part of this discrepancy: they use a combined organization/owner
  lookup and the same typed generic not-found result. (Tenant-safe API tests and
  service tests under `tests/integration/`)

## Roles, permissions, and projections

- **Must preserve—enforced:** The organization owner implicitly has every
  application action and is not restricted by branch staff membership.
- **Must preserve—enforced:** The base role matrix is:
  - `MANAGER`: manage branch, students, seat allocation, view/generate/mark
    paid/waive payments, analytics, and view/send/manage WhatsApp actions.
  - `STAFF`: manage students and seat allocation, view/mark paid payments, and
    view/send WhatsApp actions.
  - Organization management and staff management remain owner-only.
  (`types/staff.ts`, `services/staff.service.ts`)
- **Must preserve—enforced:** Per-user grant/deny overrides apply only to the
  supported operational actions. They must not be used to grant owner-only
  organization or staff-management powers. Analytics and staff-management
  access must also satisfy the relevant plan entitlement. WhatsApp actions are
  overridable but additionally require `WHATSAPP_AUTOMATION`; branch
  `manage_whatsapp` does not grant organization-owned sender connection,
  registration, template-sync, assignment, or disconnect authority.
  (`services/staff.service.ts`, staff integration tests)
- **Known discrepancy—do not rely on:** Broad public “Staff access requires
  Standard or Pro” copy does not describe downgrade behavior precisely. Existing
  membership can still authorize permitted core operations on Basic; invitation
  acceptance, listing/managing staff and premium operations remain gated.
  `tests/integration/services/basic-workspace.test.ts` records the current
  behavior. Owner policy/copy resolution is pending; presentation work must not
  silently revoke existing memberships or grant premium access.
- **Must preserve—enforced:** Branch detail responses are permission-shaped.
  A caller with only payment access, for example, must not receive unrelated
  student, seat, allocation, or staff data.
  (`services/branch.service.ts`, branch-details-projection unit tests)
- **Service-layer contract—not DB-enforced:** API routes must authenticate,
  authorize the action, and pass tenant-scoped identifiers before calling
  unscoped helpers. UI visibility is not authorization.

## Organizations, branches, trials, and entitlements

- **Must preserve—enforced:** Onboarding creates a BRANCH_V3 organization,
  its first branch agreement and the branch's selected future plan in the same
  transaction as the setup receipt and owner trial decision. Subsequent branches
  require their own future plan. They open during the owner's existing trial
  or enter pending activation if the trial has ended.
- **Must preserve—enforced:** User-initiated operational mutations require both
  the role/action permission and a writable branch entitlement. `ARCHIVED`,
  `PENDING_ACTIVATION`, and `REMOVAL_SCHEDULED` branches reject those mutations.
  A scheduled or archived branch with valid Standard or Pro coverage permits
  authorized reads of attendance and outstanding dues. Its premium mutation
  entitlements are empty. Pending activation grants no full-workspace access.
  (`services/entitlement.service.ts`, entitlement integration tests)
- **Must preserve—enforced:** System-owned monthly generation accrues student
  dues in operating branches during temporary subscription restrictions.
  Removal-scheduled branches accrue before their effective closure. Generation
  stops at that instant even when archival runs late. Pending and archived
  branches are excluded. The writer rechecks the current time after acquiring
  the branch lock. Renewal projections use the same window. A reopened branch
  resumes on the day access is restored. Promotion of an already-authorized
  replacement preserves that date. Fees from the closed gap stay excluded.
  Existing debts and receipts retain their normal access rules. The job can write
  student fees and cannot grant SaaS access or initiate a provider charge.
  (`app/api/cron/payments/daily/route.ts`, `services/payment.service.ts`)
- **Must preserve—enforced:** Branch agreement access uses these evidence rules.
  - an active owner trial grants its explicitly recorded BASIC, STANDARD or PRO
    tier. Historical grants and V1 onboarding commands retain STANDARD. A separately
    recorded replacement grant or independently verified higher paid tier can raise
    access without rewriting the trial promise;
  - ordinary paid access requires the subscription mode to match the runtime
    provider mode and a current `paidThrough` returned by the shared exact-
    settlement resolver. A raw date or provider status is insufficient: the
    stored subscription pointers, immutable applied commercial intent, paid
    invoice, captured payment, amount, currency, plan, quantity, offer,
    cadence, and period must form one exact tuple;
  - `PENDING` or `PAUSED` may remain writable through an already-paid period,
    with warning state;
  - `HALTED`, an expired paid period, or an untrusted current subscription is
    read-only unless a separately authorized replacement is inside its trusted
    grace window.
  (`lib/billingState.ts`, `services/entitlement.service.ts`, entitlement tests)
- **Must preserve—enforced:** When Razorpay cancels a current branch mandate
  during a paid cycle, an exact replay of its confirmed invoice and captured
  payment preserves the original history and write access through the existing
  cutoff. It cannot renew access or create another settlement. If both provider
  period dates are absent, check for competing paid invoices against the stored
  cycle. Conflicting evidence still requires review. When a payment lacks
  the invoice ID for its confirmed receipt, invoice and cancellation webhooks
  share one review for the original applied intent, even after expiry or
  during a later payment recovery. Each delivery retains its own retry state.
  (`services/billingReconciliation.service.ts`, billing integration tests)
- **Must preserve—enforced:** A historical organization subscription grants
  no automatic branch write access. Any already-recorded coverage from a
  retired aggregate mandate ends at its recorded cutoff and requires exact
  settled evidence in the same tenant and provider mode. Historical invoices
  retain their original subscription. An initialized branch with no trial,
  settled period or authorized replacement grant is read-only.
- **Must preserve—enforced:** An owner trial is granted once, lasts 30 days, is
  bound to its organization, and is not extended by adding branches. A migrated
  trial is available only to an organization that has never been billed.
  (`services/ownerTrial.service.ts`, owner-trial integration tests)
- **Must preserve—enforced:** New explicit-tier onboarding binds `trialPlan` into
  a V2 request hash and stores it on the owner grant in the setup transaction.
  Neither replay, another request key, a post-trial preference nor a later plan
  change restarts the trial or rewrites its tier/dates. Existing V1 hashes remain
  byte-compatible and preserve Standard access. Trial selection creates no
  provider subscription, mandate, charge or paid-settlement evidence.
- **Must preserve—enforced:** Student spreadsheet import is a core capability
  for Basic, Standard and Pro, including active supported paid access after the
  trial. `students` permission, tenant/branch ownership, branch writability,
  validation, duplicate checks and mutation limits still apply.
  Branches without current write access cannot mutate import data. This does not grant
  attendance, staff controls, analytics, AI generation or WhatsApp to Basic.
- **Must preserve—enforced:** Branch creation, scheduling removal, Undo,
  discarding pending activation and reopening require the organization owner.
  Each branch has its own quantity-one mandate and ordered changes. Removing
  or discarding a branch must leave another active or pending branch. This
  organization-level count protects business continuity. It does not set a
  price, quantity or entitlement on another agreement.
- **Must preserve—enforced:** Scheduled removal freezes operational writes.
  The branch retains its records. A live branch mandate has a separate
  cancellation intent. Undo requires the original branch operation, an open
  cutoff and a cancellation that can still be withdrawn safely. Archival waits
  for the effective date and the required same-mode terminal evidence. An
  unresolved provider action keeps the branch scheduled for reconciliation.
  Reopening uses the same agreement and the unexpired original trial, or
  requires branch activation when that trial has ended. The branch retains its
  student records and fee history.
  (`services/independentBranchLifecycle.service.ts`, branch lifecycle integration tests)
- **Must preserve—enforced:** Each canonical onboarding command requires an
  authenticated-owner-scoped, bounded idempotency key and a stable versioned
  hash of the validated setup input. The original workspace, branch, trial
  decision (and any new grant), and durable receipt commit together. An exact
  replay returns only that
  owner's original linked result without another setup or trial mutation;
  changed input under the same key conflicts. Owners with an existing
  organization manage additional branches in that organization. A different
  key cannot create another organization through onboarding or renew the trial.
  The browser must retain the frozen account-scoped command before dispatch
  and through uncertain responses; a missing or unsafe pending command cannot
  be silently replaced. When the server confirms the held plan was rejected
  under the owner lock with no receipt or existing workspace, an explicit
  available-plan choice may start a new command with a fresh key. Preserve
  the rest of the setup and recheck the saved command under the browser lock.
  Receipt identity is retained without automatic expiry,
  and archiving the result does not free its key. Physical result deletion is
  restricted until a separately approved key-retention design exists.
  (`services/onboarding.service.ts`, `app/api/onboarding/route.ts`,
  `app/onboarding/page.tsx`, `prisma/schema.prisma`)

## Students and fee sources

- **Must preserve—enforced:** A newly created student starts `ACTIVE` and is
  owned by one branch. Within a branch, normal creation rejects a duplicate
  normalized `(name, phone)` identity; the same pair may exist in another
  branch. Imported rows without a phone do not participate in this identity
  check. Import duplicate review canonicalizes valid Indian 10-digit, leading
  zero, and `91`-prefixed phone forms before building that identity.
  (`services/student.service.ts`, student integration tests, import duplicate
  tests)
- **Service-layer contract—not DB-enforced:** The normalized student identity
  rule is application-enforced; there is no matching database unique key. New
  import or bulk-write paths must preserve the intended duplicate behavior.
- **Service-layer contract—not DB-enforced:** An imported student may retain a
  null phone while permitted name or fee fields are edited. An unchanged phone
  is omitted from profile updates; adding or changing a phone still requires
  the normal validation, identity check, and WhatsApp reconciliation.
- **Must preserve—enforced:** A student's current recurring fee has exactly one
  source: manual amount, an active same-branch Shift, or a same-branch
  MultiShift. Selecting a manual fee clears linked fee-source IDs. Updating a
  linked source price updates the student's current `monthlyFee`; it does not
  rewrite existing payment rows.
  (`services/student.service.ts`, `services/shift.service.ts`,
  `services/multiShift.service.ts`)
- **Must preserve—enforced:** Inactive means the student left the branch.
  Attendance records absences. Departure closes the enrollment, ends active
  seat allocations. When departure must record an earned fee, the actor also
  needs `generate_payments`. A denied catch-up leaves the enrollment active.
  Staff can keep previously recorded fees due, collect them, or waive them
  with the relevant settlement permission. Collection and waiver compare
  every open fee ID and remaining amount with the staff confirmation. A
  change requires a fresh review before the departure can proceed. Inactive students accrue no fees and cannot receive
  a new allocation. Reactivation requires a confirmed actual rejoining day,
  starts a new schedule on the same student record and leaves seats available
  for separate assignment. The first new fee is due one calendar month after
  rejoining. Stored original enrollment dates, prior cutoffs, payments and
  receipts remain historical evidence. Unknown legacy departure dates remain
  unknown. Replaying the same rejoining day cannot move the schedule.
- **Must preserve—enforced:** Monthly generation rechecks the student's
  status, branch, fee, enrollment anniversary and billing cutoff under the settlement lock before
  inserting a staged cycle. Free anniversaries generate no collectible fee.
  Before a positive manual or linked rate becomes zero, the rate edit and
  generation of any missing accrued monthly dues for active students commit
  together at the outgoing rate. Creating such dues requires payment-generation
  permission. Existing typed periods and legacy due-day rows count as covered.
  Moving a student from a zero fee to a positive fee preserves completed free
  periods, including when the price comes from a linked shift or multi-shift.
  The next anniversary uses the new price. A historical zero-value due cannot
  enter the payment or renewal worklist. A deactivation dialog may describe
  the balance as clear only after an authorized, successful payment read.
- **Known discrepancy—do not rely on:** Creating a student and an admission
  payment commits before the optional initial seat allocation, which is made in
  a separate operation. If allocation fails, the student and payment remain.
  Do not describe the combined workflow as atomic.
  (`services/student.service.ts`)

## Seats, shifts, MultiShifts, and allocations

- **Must preserve—enforced:** A seat label is database-unique within a branch
  using its exact stored value. Batch generation additionally rejects
  case-insensitive duplicate labels and creates the batch atomically.
  (`prisma/schema.prisma`, `services/seat.service.ts`, seat integration tests)
- **Service-layer contract—not DB-enforced:** The case-insensitive seat-label
  rule is stronger than the schema's exact-value unique constraint. All seat
  creation paths must apply it consistently.
- **Must preserve—enforced:** A shift supplies both start and end time or
  neither. Missing times and equal endpoints represent a full-day interval.
  Overnight intervals are supported, and intervals that only touch at a
  boundary do not overlap. Active shifts in a branch must not overlap.
  Onboarding and branch draft validation use those same full-day semantics.
  (`utils/shiftTime.ts`, `services/shift.service.ts`, shift-time and shift tests)
- **Must preserve—enforced:** A branch retains at least one active shift.
  Removing a shift is a soft inactivation, closes or reallocates its direct
  active allocations, and clears students' direct `feeLinkedShiftId` references
  to that shift.
- **Must preserve—enforced:** Shift deactivation and allocation creation share
  serializable transactions with bounded whole-operation retry. Manual resolution
  requires every current active source allocation exactly once; all targets must
  be active in that branch. Affected bundle siblings are closed together by
  student, seat, and bundle identity. Validation failure rolls back all changes.
  The deletion preview evaluates capacity and each student's overlapping
  assignments after those releases. A bulk target must accommodate every
  affected student. The preview reports how many allocations cannot fit across
  all eligible targets, accounting for students competing for the same slots.
  The writer rechecks the owner's assignments at confirmation.
- **Service-layer contract—not DB-enforced:** Shift overlap and the minimum-one-
  active-shift rule are service checks, not schema constraints. Writes that
  bypass `ShiftService` can violate them.
- **Must preserve—enforced:** Creating or updating a MultiShift requires at least
  two distinct, active, same-branch shifts. Component order does not define
  identity; another bundle with the same unordered shift set is rejected. Its
  name is unique in the branch by the database's exact-value comparison.
- **Must preserve—enforced:** MultiShift component-set changes are rejected while
  the bundle has active allocations. The check and update share the serializable
  allocation transaction protocol. Name, price and component-order-only edits
  remain supported; linked monthly fees retain their existing update behavior.
- **Known discrepancy—do not rely on:** Soft-deleting a component Shift does
  not remove or rewrite `MultiShiftComponent` rows and does not clear students'
  `feeLinkedMultiShiftId`. An existing MultiShift can therefore retain an
  inactive component and linked fees even though new bundles require active
  components. (`services/shift.service.ts`, `services/multiShift.service.ts`)
- **Must preserve—enforced:** Deleting a MultiShift first removes current and
  historical references that would block deletion, including student fee links
  and allocation bundle references, and then deletes the bundle.
  (`services/multiShift.service.ts`, MultiShift integration tests)
- **Service-layer contract—not DB-enforced:** Unordered MultiShift component
  uniqueness and component same-branch membership are application checks, not
  one database constraint.
- **Must preserve—enforced:** An active seat allocation is represented by
  `endDate = null`. Release or change closes the old row instead of erasing it,
  preserving allocation history.
- **Must preserve—enforced:** A new allocation requires an active student, seat,
  and shift or MultiShift in one branch. A MultiShift allocation uses exactly
  that bundle's component shifts. A seat and a student must each be free from
  active allocations in the same or overlapping shift interval. Releasing one
  component of a bundle ends the whole bundle allocation.
- **Service-layer contract—not DB-enforced:** Active-allocation uniqueness and
  overlap exclusion are protected by a serializable service transaction with
  bounded retry, not by a partial unique or overlap constraint. All
  competing allocation writes must use this path.
  (`services/seatAllocation.service.ts`, seat-allocation integration tests)
- **Must preserve—enforced:** `SeatAllocation.branchId` participates in composite
  foreign keys to its student, seat, shift, and optional MultiShift. PostgreSQL
  rejects cross-branch links, including historical rows. These constraints do
  not authorize actors or enforce active-state, overlap, or bundle completeness.

## Attendance

- **Must preserve—enforced:** Student self check-in requires a current, explicit account-to-student link and a fresh code issued for the same branch. The member can only check themselves in or confirm checkout of their exact versioned visit. Audit and operation receipts identify the signed-in user. Revocation removes member access and unclaimed invitations. Replaying a completed identical request under a still-authorized account returns its saved result, including after the reception code changes.
- **Service-layer contract—not DB-enforced:** The supervised student-card QR retains its original staff-only meaning. The separate member path requires a writable Standard or Pro workspace. Desk membership management needs both students and manage_branch permissions. The member role itself grants no staff capabilities. [Self check-in workflow](ai/basic-attendance.md#student-self-check-in)

- **Must preserve—enforced:** Attendance marks and visits have same-branch
  student foreign keys, unique student/day marks and a partial unique index for
  one nonvoid open visit per branch/student. Timestamps are UTC instants;
  attendance dates use the organization's timezone (Asia/Kolkata fallback).
  Existing visits retain their attribution timezone through corrections.
- **Service-layer contract—not DB-enforced:** PRESENT means an explicit mark
  or valid visit; ABSENT is explicit; NOT_MARKED has neither. Manual marks never
  invent visit times. Attendance does not modify fees, membership or allocations.
  Today's roster includes unseated active students once, even with MultiShift;
  historical views show recorded facts, never a reconstructed active roster.
- **Must preserve—enforced:** Attendance writes use serializable transactions,
  sorted student locks, transaction-time AccessPolicy checks, request-bound
  durable receipts and atomic AuditLog before/after evidence. Attendance audit
  and command evidence cannot be updated/deleted. Version checks reject stale
  marks/corrections; checkout names the specific visit, including on retry.
- **Service-layer contract—not DB-enforced:** Staff attendance requires students
  permission and writable branch access; historical marks, edits and voids also
  require manage_branch and a reason. Inactive students cannot check in but
  retain history and can check out. Visits cannot overlap or precede joining;
  future/impossible times and visit/ABSENT conflicts are rejected. Resolve the
  conflicting mark explicitly before check-in or moving a visit to that day.
  Overnight visits remain open on their original attendance date. No synthetic
  departure, midnight closure or historical backfill is created.
- **Service-layer contract—not DB-enforced:** Stable student QR identifiers are
  opaque, contain no personal/financial data and grant no authorization. Every
  lookup/write requires signed-in branch access. Scanning is supervised, uses
  explicit check-in/check-out confirmation, and is not proof of identity.
  Reads are paginated, ranges are at most 93 days, bulk is at most 50 selected
  students, and new visits are limited to 100 per student/local day.

## Member payments and billing cycles

- **Must preserve—enforced:** New collections retain the original whole-rupee
  fee, one student/branch/method per collection, immutable allocations and one
  branch-unique receipt snapshot. Composite foreign keys enforce allocation
  student/branch ownership; deferred checks reconcile stored balances with
  nonvoid allocations. DUE means a collectible balance remains. Receipt/PDF
  actions run after financial commit and cannot record another collection.
- **Service-layer contract—not DB-enforced:** Collection writes require
  `paymentsRecord`, writable entitlement and transaction-time ownership/balance
  checks. All competing fee writers take the student lock first. A stable
  branch/request key is bound to canonical input; changed-payload reuse fails.
  Voids are owner-only, require a reason, reverse allocations once and preserve
  separate waived rupees. They never initiate a refund.
- **Must preserve—enforced:** For ledger-backed fees, waivers forgive only the
  remainder and never erase collected money. Fully collected fees have no debt
  to waive. Historical records receive no invented receipt or collection date;
  imports cannot overwrite ledger-backed fees. The historical transition entry
  below describes legacy records, not new collection correction semantics.
  See [collection contract](ai/fee-collections.md).

- **Must preserve—enforced:** Renewals & dues is a read-only projection of
  recorded DUE periods plus eligible anniversary fees from today through the
  next three/seven days. Expected fees are not confirmed debt. Existing typed
  monthly identities (including PAID/WAIVED) suppress projections; the legacy
  same-due-date generation guard also suppresses a second expected entry.
  Inactive students retain recorded debts but have no projections. Follow-up
  dates never change fee dates, billing anchors, student status or allocations.
  (`services/renewals.service.ts`, renewal integration and date tests)
- **Service-layer contract—not DB-enforced:** Renewal follow-ups store the latest
  note, contact outcome, next contact date and author per student/type/period.
  Reads require `view_payments`; writes reuse `paymentsRecord` (view and mark-paid
  permissions plus writable entitlement). Each write re-resolves the student in
  the authorized branch and an unresolved payment or eligible projected cycle.
  The student/branch composite foreign key protects storage integrity, not actor
  authorization. Follow-ups survive conversion from projection to payment;
  collections and waivers remove the resolved period from this queue without
  deleting its follow-up. Manual copy is never recorded as delivery.

- **Must preserve—enforced:** Monthly periods are anchored to the student's
  joined calendar date. For cycle `N`, the period starts at joined date plus
  `N` months and its end/due date is joined date plus `N + 1` months. Generation
  includes only cycles due through the requested as-of date, skips periods that
  start before `billingStartAt`, and includes only active students.
  (`utils/studentBillingCycles.ts`, `services/payment.service.ts`, billing-cycle
  and payment tests)
- **Must preserve—enforced:** A payment is database-unique by
  `(studentId, type, periodStart)`. An admission charge and the first monthly
  charge may therefore coexist at the joined-date period start, while duplicate
  monthly charges for one student and cycle remain forbidden. Monthly
  generation and catch-up remain retry-safe through this typed key plus
  duplicate skipping. (`prisma/schema.prisma`, payment integration tests)
- **Must preserve—enforced:** Payment states are `DUE`, `PAID`, and `WAIVED`.
  For historical non-ledger records, previously recorded `DUE -> PAID`,
  `DUE -> WAIVED`, `PAID -> WAIVED`,
  and `WAIVED -> PAID` transitions remain readable. New interactive collection
  cannot collect a waived balance; repeating a mutation to its current target state is an
  idempotent no-op. A waiver after payment retains the existing `paidAt`,
  method, and reference metadata. Retired historical message drafts remain
  unchanged. (`services/payment.service.ts`, payment integration tests)
- **Must preserve—enforced:** Every effective transition to `PAID` or `WAIVED`
  through a supported payment, student-inactivation, or import path appends one
  immutable `PaymentResolutionEvent` in the same transaction as the payment
  mutation and existing `AuditLog`. The event derives branch ownership and its
  payment snapshot from trusted before/after payment rows. Historical resolution corrections append a
  new event without rewriting prior events, while a target-status no-op creates
  neither an audit nor an event. New collection voids retain their own correction
  evidence and payment audit rather than fabricating a PAID/WAIVED transition.
  The restrictive payment and branch relations
  prevent deleting domain history through those parents. Historical resolutions
  from before the event-ledger migration are deliberately not backfilled as if
  their original transition facts were known.
  (`services/paymentResolutionEvent.service.ts`, payment, student, and import
  integration tests)
- **Must preserve—enforced:** Overdue is derived for open `DUE` balances after
  the due date plus the organization's current `paymentGraceDays`, measured in
  the organization calendar. Zero grace means overdue the next day. A change
  reclassifies existing fees without changing ledger or delivery history. The
  Overdue queue counts its first day after grace as one day overdue.
  Automatic past-due WhatsApp stages remain on their due-date offsets and skip
  fees still in grace. `WAIVED` payments are excluded from
  open debt. Historical non-ledger waived rows are excluded from revenue;
  ledger-backed fees retain collected revenue and subtract only waived rupees.
  (`lib/utils/paymentStatus.ts`, `analytics/payment.analytics.ts`, payment
  analytics integration tests)

## SaaS subscriptions and provider events

- **Must preserve—enforced:** Exact outcome recovery and confirmation of its
  matching provider-action receipt commit together. A recovered undo or settled
  update must not leave its own ADMITTED/UNKNOWN receipt blocking later billing
  work. Confirmation is scoped to organization, branch agreement, immutable action identity,
  provider mode/subscription and dispatch attempt; it cannot resolve an unrelated
  cancellation or replacement. A lost confirmation race rolls back adoption.
  (`services/billingProviderAction.service.ts`, `billingMutation.service.ts`,
  `billingReconciliation.service.ts`, recovery-dispatch unit and mutation integration tests)


- **Must preserve—enforced:** Organization details, settings, branch lists, and
  subscription-billing owner entry points resolve the organization with both
  `id` and `ownerId`. Acting on billing also requires the exact branch and its
  agreement before loading active operation data or performing provider work.
  Foreign and nonexistent organization IDs return the exact same generic 404
  body. HTTP mappings use typed errors rather than authorization/not-found
  message matching. (`services/organization.service.ts`, `lib/billingHttp.ts`,
  organization access route and integration tests)
- **Must preserve—enforced:** Subscription and billing mutation APIs are
  owner-only. Provider mode is part of the trust boundary: TEST records cannot
  grant or mutate LIVE access, and vice versa.
- **Must preserve—enforced:** Billing preflight and maintenance commands isolate
  the selected allowlisted environment and fail on conflicting ambient
  database or Razorpay identities. Maintenance apply runs are fenced by the
  expected deployment, provider mode, database-resident identity fingerprint,
  and explicit organization allowlist before any scoped query, write, or
  provider fetch.
  (`scripts/billing-operation-target.ts`, billing-operation target tests)
- **Must preserve—enforced:** Each branch agreement has one current and one
  pending-replacement subscription slot. Previous rows retain their original
  agreement and replacement lineage. Organization-only slots belong to
  historical aggregate billing.
- **Must preserve—enforced:** Branch plan and trial-time plan changes that
  replace an existing CARD, UPI or eMandate require explicit authorization.
  An identified CARD, UPI or eMandate source can be replaced when the owner
  changes the plan or payment method. An unknown source method requires
  reconciliation. Account capability configuration selects the methods offered
  by Checkout. Historical native scheduled changes retain their original
  evidence and recovery protocol.
  (`services/billingReplacementPolicy.ts`, `services/billingMutation.service.ts`,
  `services/billing.service.ts`, replacement-policy and billing integration tests)
- **Must preserve—enforced:** Provider subscription status alone never grants
  paid access. Entitlement and billing-experience reads accept `paidThrough`
  only when the stored current pointers resolve back to an applied immutable
  commercial intent and its exact current-period paid invoice/captured payment
  tuple. Reconciliation advances `paidThrough` only from that same tuple.
  Subscription, invoice, payment, provider mode, plan, quantity, offer, amount,
  currency, cadence, and period must agree; `amount_due` must be zero and the
  invoice must be fully settled. The fetched collection count must be complete,
  every paid item must carry subscription/payment/period identity, and an
  explicit payment ID never bypasses duplicate-current-period detection.
  (`services/billingPaidEvidence.service.ts`,
  `services/billingReconciliation.service.ts`, paid-evidence and billing tests)
- **Must preserve—enforced:** Every new subscription authorization or billing
  change freezes versioned commercial intent before its provider mutation. The
  source subscription, provider mode, operation, plan, quantity, offer-adjusted
  total, currency, period, and interval come from that snapshot; a replacement
  provider subscription ID is bound exactly once after provider creation. Both
  callbacks and reconciliation use the same validator and never reconstruct
  historical intent from the current plan catalog. A mismatch preserves the
  previously confirmed subscription, plan, quantity, and `paidThrough`, revokes
  invalid provisional replacement access, and enters
  `MANUAL_REVIEW_REQUIRED`. (`prisma/schema.prisma`,
  `services/billingCommercialEvidence.service.ts`,
  `services/billingReconciliation.service.ts`, exact-evidence and billing tests)
- **Must preserve—enforced:** Initial Razorpay subscription creation persists an
  immutable organization/mode/change/billing-model/plan/provider-plan/quantity/
  offer/start/expiry/total-count intent and a one-time provider-call admission
  before the create request. The same tuple is sent in provider notes. An
  ambiguous create is never automatically cancelled or repeated; retry performs
  provider reads only. Exactly one matching uncharged `CREATED` object may be
  adopted with the original lease and attempt fence. No match, multiple matches,
  authorized or charged state, wrong tenant or mode, provider-read failure, and
  local-finalization failure remain typed manual review and append immutable
  operation-audit evidence. (`services/billingProvisioning.service.ts`,
  `services/billing.service.ts`, provisioning unit/integration tests)
- **Must preserve—enforced:** Checkout completion verifies the server signature,
  retrieves provider-side objects, and matches expected organization intent,
  subscription, payment, plan, quantity, and payment state before trusting the
  result.
- **Must preserve—enforced:** A payment without direct `subscription_id` needs
  reciprocal fetched invoice/payment identity to settle a paid period. For
  authorization only, the verified callback's exact payment/subscription pair or
  the previously confirmed local payment/immutable-intent pointers bind the
  payment. Unverified client payment IDs and contradictory provider identity
  never substitute for those proofs. Provider settlement ordering uses the same
  second precision in live evidence validation and stored paid-access resolution.
  (`services/billingCommercialEvidence.service.ts`,
  `services/billingPaidEvidence.service.ts`, billing callback and evidence tests)
- **Service-layer contract—not DB-enforced:** A signature-verified callback claim
  records its exact organization/agreement/change/mode/subscription/payment binding in an
  append-only service audit before provider reads. Recovery cannot substitute an
  unverified payment hint or invent historical proof. A fully refunded INR 5
  card/UPI verification token is authorization-only evidence for an exact,
  future-start authenticated unpaid candidate with complete empty invoices;
  it never creates paidThrough. The paid-invoice path still requires capture.
- **Must preserve—enforced:** Replacement creation freezes its provider start,
  expiry and total count and records dispatch before creation. Recovery fetches
  the retained provider ID or discovers one exact uncharged candidate, without
  another create or duplicate cleanup. No match, multiple live matches, and
  authorized/charged matches stay in manual review. Source cancellation uses
  its own processing attempt and immutable admission audit; neither candidate
  evidence nor overwritten lifecycle fields permits replay. A failed source
  action is recovered by source-specific provider reads: terminal source truth
  or the retained confirmed cancellation response and exact scheduled boundary.
  Ambiguous scheduled-change flags remain held. Checkout replacement waits for
  provider-confirmed terminality, and legacy cancellation preserves the supplied
  idempotency key without compensating reversal.
  (`services/billingReplacement.service.ts`, billing-mutation fault tests)
- **Must preserve—enforced:** Retiring an unpaid future-start source immediately
  is permitted only after the replacement's undo cutoff, before its effective
  date, and after exact candidate authorization or settlement. The source must
  be AUTHENTICATED with no local paid period, confirmed paid pointers or invoice.
  Source, candidate and frozen intent must have the same still-future start;
  mode, provider identity, plan, quantity, total count and offer must agree.
  Provider reads require explicit zero paid count, absent current periods and a
  complete empty invoice collection, followed by a fresh source read and an
  unchanged local source/candidate check before dispatch. The existing durable
  CANCEL_SOURCE admission applies; ambiguity is read-only on retry and never
  grants paid promotion. The response or recovery must prove exact terminal
  unpaid source state. Paid sources retain cycle-end cancellation, and owner
  trial dates are not extended to make replacement possible.
  (`services/billingReplacement.service.ts`, billing-mutation integration tests)
- **Must preserve—enforced:** A webhook is only a signed reconciliation trigger,
  not proof of quantity or entitlement. The public body is bounded to 512 KiB;
  its signature and payload hash are verified over the same untouched bytes
  before JSON parsing. Event IDs are deduplicated with a payload hash; reuse
  with a different payload is rejected. A short token-fenced receipt claim
  commits before provider reconciliation, active nonowners acknowledge without
  reconciling, and expired claims are reclaimable. Provider work remains outside
  the claim transaction, and only the exact token/start/lease/attempt identity
  may finalize success or retryable failure. Deployment must hold webhook
  ingress and prove the prior unfenced worker drained before the token-fenced
  worker is promoted; additive columns do not make those worker protocols safe
  to overlap. (`app/api/razorpay/webhook/route.ts`,
  `services/billing.service.ts`, `docs/production-runbook.md`, billing webhook
  and reconciliation tests)
- **Must preserve—enforced:** Billing-change idempotency keys are globally
  unique and may be replayed only with the same payload and agreement. Each
  branch agreement’s changes have a monotonic FIFO sequence, use database locking/leases, reject a
  stale worker, and do not allow a later intent to pass an unresolved earlier
  intent. The source subscription is immutable for the mutation.
  (`services/billingMutation.service.ts`, billing-mutation integration tests)
- **Must preserve—enforced:** Every provider subscription mutation, including
  cancellation of a scheduled update or replacement candidate, is finalized
  only by the exact lease and attempt that submitted it. A timeout, network
  failure, provider 5xx, HTTP 408,
  malformed success, expired in-flight lease, or post-provider finalization
  failure is quarantined as `MANUAL_REVIEW_REQUIRED` and is never automatically
  resubmitted. Retry reads provider state first; only a definitely rejected or
  pre-provider failure may issue a second mutation after a read confirms the
  provider object is still nonterminal, while exact target or terminal-
  cancellation evidence may be adopted without another write. Manual-review and
  reconciliation outcomes append deduplicated SYSTEM subscription-history evidence.
  (`services/billingMutation.service.ts`, `services/billingDeadline.service.ts`,
  billing-mutation and billing-deadline integration tests)
- **Must preserve—enforced:** Owner-visible manual-review operations are read
  and reconciled without a provider mutation. Pending, rejected-but-unresolved,
  malformed, or mismatched evidence remains quarantined with a typed error;
  only an exact frozen authorization or settlement may adopt provider state.
  Replacement adoption is explicitly fenced to the same failed row and cannot
  promote, grant access, cancel a source subscription, or issue another charge
  while evidence remains unresolved. (`services/billing.service.ts`,
  `services/billingReplacement.service.ts`, billing reconciliation tests)
- **Must preserve—enforced:** Local billing undo cannot pass an in-flight,
  awaiting-payment, manual-review, or unclassified failed provider mutation.
  Undoing branch removal restores the branch and withdraws any still-queued
  cancellation in one transaction. Recovery of a dispatched candidate
  cancellation uses the same agreement's immutable provider-action receipt.
  An uncertain outcome requires read-only reconciliation.
- **Must preserve—enforced:** Retrying a pending branch opens its own Account
  Billing checkout. Discard requires an idle agreement, no nonterminal mandate
  and another billable branch. Pending replacement, unresolved operation or
  active mutation lease keeps the branch available for recovery.
- **Must preserve—enforced:** Replacement access remains fail-closed until the
  replacement is authenticated or active and its lineage, plan, and quantity
  exactly match the approved intent. A mismatch removes provisional trust and
  requires manual review. (Billing replacement trust/access unit tests)

## WhatsApp managed Utility delivery and collections

- **Must preserve—enforced:** Automatic due-today and past-due reminder values
  and fingerprints use the existing remaining-fee calculation after collections
  and waivers, for both individual and shared-phone groups. The planner, safe
  refresh and send-time verification share this candidate builder; message
  creation never changes payment truth. (`services/whatsappPlanner.service.ts`)
- **Must preserve—enforced:** Dispatch rechecks the persisted creator's current
  branch membership and original action permissions for manual reminders and
  service notices. Missing/revoked authority suppresses only safely unsubmitted
  work and releases its reservation; a storage failure is not treated as proven
  revocation. Report and automation source authorization remain purpose-specific.
  (`services/whatsappDispatcher.service.ts`)
- **Must preserve—enforced:** Signed statuses can recover an unbound provider ID
  through bounded local callback correlation only for the exact organization,
  sender, provider mode and normalized recipient of an admitted `SUBMITTING` or
  `UNKNOWN` message. Binding commits its estimate and clears the dispatch lease;
  existing orphan statuses are attached and projected using the same ordering as
  provider-response finalization. Missing or mismatching evidence stays orphaned;
  no recovery sends a message or replaces another message's provider ID.
  (`services/whatsappWebhook.service.ts`, `lib/whatsappWebhookProjection.ts`)
- **Must preserve—enforced:** Dispatcher acceptance evidence can recognize a
  matching admitted attempt already completed by its signed callback. It checks
  tenant, sender, recipient, attempt count, committed acceptance and the attached
  provider event; a returned provider ID must also match. Recognition changes
  only job counts, never message status, budget or events. Acceptance does not
  imply delivery; even a later provider delivery failure retains acceptance.
  (`services/whatsappDispatcher.service.ts`)
- **Must preserve—enforced:** Expired-rate maintenance excludes senders already
  covered by an unresolved incident for the current rate-card version, allowing
  subsequent bounded runs to reach later senders. Dispatch and maintenance share
  sender incident identity; older branch-scoped evidence retains its validated
  branch. Cross-tenant or incompatible dedupe collisions are rejected.
  (`services/whatsappMaintenance.service.ts`, `services/whatsappIncident.service.ts`)
- **Must preserve—enforced:** Each health lease starts when that sender is
  claimed, not when the sequential batch started. Health finalization checks
  exact sender identity, eligible status and the unexpired lease token. A lost claim
  rolls back template, sender, safety and incident changes; failure finalization
  cannot clear a successor's lease. Onboarding's final conditional intent consume
  likewise rolls back sender and audit writes if its owner/organization/mode
  lease is lost or expired. (`services/whatsappHealth.service.ts`,
  `services/whatsappConnection.service.ts`)

- **Must preserve—enforced:** A Meta Cloud sender belongs to one organization,
  and `(provider, providerMode, phoneNumberId)` is database-unique. A connected
  phone cannot be represented as independent same-mode senders for two
  organizations. Sender disconnect is a status transition rather than row
  deletion, and restrictive historical relations preserve provider identifiers,
  templates/bindings, recipient and consent history, messages/events, signed
  receipts, and audit evidence. (`prisma/schema.prisma`,
  `services/whatsappSender.service.ts`)
- **Service-layer contract—not DB-enforced:** Every sender, settings, recipient,
  template, message, payment, and event operation must independently prove the
  authorized organization and branch. Separate foreign keys do not prove that a
  branch, sender, student, payment, mapping, consent, template, or message belongs
  to the same tenant. Foreign and nonexistent identifiers remain generic.
  (`services/whatsappAuthorization.service.ts`, `services/whatsapp*.ts`)
- **Must preserve—enforced:** Customer-supplied business, WABA, and phone IDs are
  hints only. Embedded Signup completion exchanges the one-time code on the
  server, validates the expected app and scopes, resolves the authorized WABA,
  fetches its phone list, and verifies membership before persisting identifiers.
  Connection state is owner/organization/mode-bound, stores only a SHA-256 hash
  of 32 random bytes, expires, and is lease-fenced. TEST and LIVE assets remain
  isolated and wrong-environment configuration fails closed.
  (`services/whatsappConnection.service.ts`, `lib/metaWhatsApp.ts`,
  `lib/whatsappFeature.ts`)
- **Must preserve—enforced:** OAuth codes, customer access tokens, the global
  system-user token, app secret, webhook verification token, registration PIN,
  raw signup session, raw webhook body, inbound text, and raw provider errors are
  neither persisted nor logged. Secrets remain server-only.
- **Service-layer contract—not DB-enforced:** The customer owns its WABA, number,
  business assets, payment method, and Meta charges. Lab Lords uses delegated
  access and estimated usage only. No path may share credit, aggregate billing,
  fund customer usage, retain customer credentials, use WhatsApp Web automation,
  or treat local disconnect as a destructive provider action.
- **Must preserve—enforced:** Provider-written templates come only from the
  versioned deterministic catalogue in `lib/whatsappManagedTemplates.ts`.
  Creation hardcodes `UTILITY`; a send requires an active binding whose catalogue
  key/version/hash matches a provider-authoritative `APPROVED` and `UTILITY`
  template. Installation queries provider truth before create and reconciles an
  ambiguous create by name; unresolved ambiguity remains `UNKNOWN`. Template
  sync stays bounded and provider-authoritative. Reclassification, rejection,
  pause, disablement, staleness, or incompatible content deactivates the binding
  and suppresses safe unsubmitted work without erasing history.
  (`services/whatsappTemplateProvisioning.service.ts`,
  `services/whatsappTemplate.service.ts`)
- **Must preserve—enforced:** `WhatsAppConsent` is unique by
  `(senderId, phoneE164, consentType)`, begins `UNKNOWN`, and changes only through
  append-only trusted snapshots. Send eligibility additionally requires an
  active `WhatsAppStudentRecipient` that joins the same organization, branch,
  student, assigned sender, exact normalized current phone, and current
  `OPTED_IN` operational consent with the reviewed policy version. Existing
  students are not backfilled or opted in, repeated consent is a no-op, several
  students may intentionally share one guardian number, and phone changes or
  reactivation never transfer consent. (`services/whatsappConsent.service.ts`,
  `services/whatsappRecipient.service.ts`)
- **Must preserve—enforced:** Existing students migrate to enrollment source
  `LEGACY`; normal application creation records `MANUAL`, and import creation
  records `IMPORT`. Welcome automation is prospective and can select only a
  manually enrolled active student created after `automationEnabledAt`; it does
  not backfill legacy/imported students. (`services/student.service.ts`,
  `utils/studentBillingCycles.ts`)
- **Must preserve—enforced:** Branch delivery, automation activation, rules,
  local send time, daily/cycle frequency ceilings, configuration revision, and
  monthly estimated budget are separate controls. Delivery and automation begin
  disabled, enabling requires an assigned active same-tenant sender and all
  required approved Utility bindings, and automation begins prospectively. A
  manager cannot raise the owner-controlled budget. Branch delivery disable
  atomically cancels every safely unsubmitted manual and automatic message and
  releases `RESERVED` budget so an old manual batch cannot send after re-enable;
  automation-only disable cancels automatic rows only. Both preserve rows,
  accepted/ambiguous history, events, and committed budget.
  (`services/whatsappAutomation.service.ts`)
- **Must preserve—enforced:** Manual reminder preview is read-only and resolves
  all final phone, payment, amount, due-date, grouping, template, variables,
  schedule, and estimate values from tenant-scoped database state. Commit accepts
  at most 100 payment IDs and 50 final recipient groups, requires
  `send_whatsapp` plus payment visibility and branch writability, binds a bounded
  idempotency key to a canonical request hash, revalidates eligibility, and
  atomically creates one grouped message with payment joins and reservations.
  For several fees, the recipient sees the total pending and the oldest due
  date, including when every fee is still within grace.
  It makes no Meta call. (`services/whatsappMessage.service.ts`)
- **Must preserve—enforced:** `WhatsAppMessage` is the single durable outbox.
  Its dedupe/frequency keys, non-null provider message IDs, and non-null lease
  tokens are unique; message events are append-only and deduplicated. Provider
  response/webhook events require a provider message ID; pre-provider `SYSTEM`
  suppression events keep that field null rather than fabricating a Meta ID.
  `WhatsAppMessagePayment` is the narrow many-to-many source join for grouped
  reminders and never replaces `Payment` as financial truth. Estimated and
  actual costs use INR micros while branch budget configuration uses paise;
  budget reservation/release/commit and frequency reservation occur atomically.
  A configured, versioned, effective rate card is an estimate, not a Meta invoice.
- **Must preserve—enforced:** The automation planner advances durable circular
  compound-key cursors instead of rescanning fixed head pages. Recipient work
  advances only at a complete shared-phone boundary, and collection candidates
  are built only when every current DUE source row for that phone group fits the
  bounded scan; a truncated source set must fail closed rather than appear
  debt-free. Payment-resolution scans remain bounded and revisit unfinished
  events after reaching the tail. (`services/whatsappPlanner.service.ts`)
- **Must preserve—enforced:** No Meta call runs inside a domain transaction.
  Template provisioning and message delivery follow: short authorization/claim
  transaction, a short final admission transaction, commit, bounded provider
  request, then lease-owned finalization. The final admission atomically checks
  full/requested pause state and stamps `providerCallAdmittedAt`; unadmitted
  stale submissions are safely requeued while admitted stale submissions become
  `UNKNOWN`.
  The dispatcher rechecks provider mode, integration/message flags, Live
  delivery canary, tenant, entitlement, writability, sender assignment, consent
  and mapping, approved managed binding, source payments/events, schedule,
  frequency, and reserved budget immediately before submission.
  (`services/whatsappTemplateProvisioning.service.ts`,
  `services/whatsappDispatcher.service.ts`)
- **Must preserve—enforced:** Meta message submission has no application
  idempotency key. A valid response must contain exactly one bounded provider
  message ID before local `ACCEPTED`. Definite bounded rate-limit failures may be
  retried under a lease; ambiguous timeout/network/`5xx`/invalid-success results
  and stale `SUBMITTING` leases become terminal `UNKNOWN`, keep budget committed,
  and are never automatically retried. Only stale pre-submission claims may be
  requeued, and a stale worker cannot finalize newer state.
  (`lib/metaWhatsApp.ts`, `services/whatsappDispatcher.service.ts`)
- **Must preserve—enforced:** The signed public webhook is bounded to 512 KiB,
  verifies HMAC-SHA256 over exact raw bytes before parsing, durably leases
  replay-safe receipts, and appends deduplicated sent/delivered/read/failed
  events. Status projection uses provider time and precedence without regression;
  events that arrive before API finalization may remain seven-day orphans for
  later attachment. Each successfully claimed signed receipt opportunistically
  purges at most 100 expired unattached events for the exact senders resolved
  from that receipt; the sender/deadline predicates are rechecked when deleting.
  Optional signed pricing/category/billable metadata is not an exact
  charge, so webhook processing never derives `actualCostMicros`. It never
  changes payment truth or sends a reply. (`services/whatsappWebhook.service.ts`,
  `lib/whatsappMessageState.ts`)
- **Must preserve—enforced:** Only normalized inbound text exactly `STOP` or the
  exact managed quick-reply payload `LABLORDS_STOP_UPDATES` opts out. Processing
  is idempotent, changes only effective consent transitions, disables mappings,
  cancels/suppresses future unsubmitted messages for that sender/phone, preserves
  accepted history, stores no raw text, sends no reply, and never interprets
  `START`, `PAID`, or natural language as consent or payment evidence.
- **Must preserve—enforced:** Payment resolution and student mutation paths may
  reconcile local unsubmitted messages/mappings inside their existing domain
  transaction only when delivery state can exist; they never call Meta. A
  payment transition locks each linked message and leaves submitted history
  immutable. A scheduled or pre-submission-claimed grouped manual/automatic
  collection row may remain only when other current DUE payments still derive a
  complete eligible managed message; the same row is requeued with recomputed
  payment/student joins, binding, typed variables, preview, and fingerprint and
  retains exactly one reservation. Otherwise it is cancelled and its reservation
  is released. Payment identity, immutable `PaymentResolutionEvent`, allowed
  payment transitions, anniversary-based generation, and later dues remain
  authoritative and unchanged. Messaging cannot create, resolve, waive, or mark
  a payment paid.
  (`services/payment.service.ts`, `services/student.service.ts`,
  `services/whatsappPaymentReconciliation.service.ts`,
  `services/whatsappRecipient.service.ts`)
- **Must preserve—enforced:** Existing AI `MessageDraft` records remain
  historical evidence, not current copy suggestions, templates or outbox rows. The
  provider client exposes only controlled managed Utility-template creation and
  one approved individual template send; there is no free-form, media,
  marketing, authentication/OTP, arbitrary-recipient/template, automatic-reply,
  or AI-to-provider capability.

## WhatsApp aggregate reports and operational hardening

- **Must preserve—enforced:** A report subscription is self-service only and
  proves control of the exact normalized WhatsApp phone through a signed inbound
  `START REPORTS <code>` challenge for the exact assigned sender. The ten-
  character challenge is stored only as a sender/subscription/phone-bound hash,
  expires after 15 minutes, and allows at most five failures. Confirmation
  rechecks current owner or staff membership, tenant and branch scope, sender
  assignment, entitlement, writability, and every report permission inside the
  transaction before activating `OWNER_REPORT` consent. No owner or manager may
  confirm another user's phone. (`lib/whatsappReportConfirmation.ts`,
  `services/whatsappReport.service.ts`, `services/whatsappWebhook.service.ts`)
- **Must preserve—enforced:** Normalized report confirmation commands retain the
  inbound provider message ID. Repeated copies of one provider identity are
  deduplicated, while distinct message IDs from the same sender/phone remain in
  provider envelope order.
- **Must preserve—enforced:** Branch reports require the current user to hold
  `view_whatsapp`, `receive_whatsapp_reports`, `view_payments`, and `analytics`
  for that branch, plus `WHATSAPP_AUTOMATION` entitlement and writable scope.
  Organization reports are owner-only. Removal, permission loss, sender
  reassignment/disconnect, owner change, or user-phone change makes affected
  subscriptions stale or paused and cancels only safely unsubmitted report
  rows; it never transfers consent or deletes submitted history.
- **Must preserve—enforced:** Exact signed `STOP REPORTS`, the exact managed
  `Stop reports` quick-reply label, and its compatibility payload opt out only
  `OWNER_REPORT`, pause matching subscriptions, and cancel unsubmitted reports.
  Existing exact full `STOP` also pauses reports while preserving its broader
  operational-consent behavior. Neither command sends a reply, logs raw text,
  or changes payment truth.
- **Must preserve—enforced:** Every daily report message references an immutable,
  versioned, hash-validated snapshot created before its outbox row. Snapshots
  contain aggregates only and bind one canonical UTC `metricsAsOfAt`. Payments,
  active-student state, shift-slot capacity/use, canonical open dues/overdue,
  and aggregate WhatsApp outcomes are calculated and labelled at that one
  transaction-snapshot instant. They contain no student, staff, phone, payment,
  seat, or variable branch list and never describe shift-slot allocation as
  attendance. Delayed sends reuse the original snapshot.
- **Service-layer contract—not DB-enforced:** Report day/cutoff calculations use
  the organization's IANA timezone. Reports are prospective, schedule only in
  the reviewed 18:00–23:30 local window (default 21:00). Catch-up ends
  exclusively at the earlier of one hour after cutoff or next local midnight;
  a planner does not synthesize a full historical backlog. A missed window or
  unprovable canonical metrics set creates bounded safe `REPORT_FAILURE`
  evidence and skips/suppresses before provider submission. Branch report
  metrics and organization totals share the same canonical definitions.
- **Must preserve—enforced:** Snapshot identity is `(scope, scopeKey,
  localReportDate, scheduledCutoffAt, metricsVersion)`. Same-scope subscriptions
  with the same cutoff share one immutable snapshot. Different per-subscription
  cutoffs create distinct snapshots, source fingerprints, and message dedupe
  identities and may both be delivered during their own trust windows.
- **Must preserve—enforced:** Branch daily reports use the existing branch
  estimated monthly budget and automatic daily frequency reservation.
  Organization reports use the distinct owner-configured organization report
  budget and may have a null branch; they must never consume an arbitrary
  branch's budget. Snapshot creation, idempotent outbox creation, frequency
  reservation, and budget reservation are atomic. Cancellation releases only a
  `RESERVED` estimate; accepted or ambiguous work remains committed.
- **Must preserve—enforced:** Operational service notices are limited to the
  server-owned `BRANCH_CLOSED`, `HOURS_CHANGED`, and `MAINTENANCE_WINDOW`
  contracts, reason labels, typed dates/times, and managed Utility templates.
  There is no browser-authored provider text, AI copy, promotion, media, payment
  link, OTP, or generic broadcast. The audience is derived from current active
  branch mappings for the assigned sender with current `OPERATIONAL` opt-in,
  deduplicated by phone, and contains no student name. More than 500 unique
  recipients rejects the whole request before reservation.
- **Must preserve—enforced:** Notice preview is read-only. Queueing requires a
  bounded idempotency key, explicit estimated-charge confirmation, no more than
  30 days of scheduling horizon, a safe local send time, current authorization,
  exact provider-approved Utility binding, and an atomic full-audience branch-
  budget reservation before one outbox row per unique phone. Cancellation and
  completion reconcile only safe local rows; a notice with already submitted
  recipients may be `PARTIAL` and history remains immutable.
- **Must preserve—enforced:** Collections, branch reports, organization reports,
  and service notices share the one `WhatsAppMessage` outbox but have separate
  strict source validators. Only organization reports may omit `branchId`.
  Every dispatcher claim rechecks its purpose-specific immutable source,
  subscription or consent, permissions, sender, managed binding, language,
  schedule, frequency, budget, flags, canaries, rate card, and safety state
  immediately before the provider call. Existing collection validation remains
  unchanged.
- **Must preserve—enforced:** The operator-owned INR rate card has a version,
  strict UTC effective time, and strict UTC expiry. Preview may describe an
  unavailable estimate, but reservation/planner/dispatcher work fails closed
  before effectiveness and at expiry. Estimated cost is never presented as a
  Meta invoice or exact charge.
- **Must preserve—enforced:** Live automatic collection and report work requires
  the organization in both the manual-delivery canary and the separate
  automation canary. Report, report-planner, notice, provider-health, operations-
  UI, and Live automation gates are independent and false/empty by default;
  malformed canary input enables no organization. Machine cron authentication
  does not bypass tenant entitlement, current source eligibility, or sender
  safety.
- **Must preserve—enforced:** Sender safety is local and conservative. Three
  ambiguous outcomes or ten reviewed sender/provider failures in a rolling ten-
  minute window pauses new submissions; an invalid individual destination does
  not count. A pause request blocks every new provider admission, remains
  pending until earlier durable admissions drain, and becomes fully paused only
  when no admitted `SUBMITTING` message remains. Manual pause makes no Meta
  mutation. Owner-only resume requires
  explicit confirmation, a current rate card, active unrestricted sender,
  recent successful unrestricted read-only reconciliation, healthy exact
  bindings for current queued work, and healthy templates for currently enabled
  or configured functionality, with no blocking critical incident. Unused
  languages and optional templates do not block resume, but each send still
  fails closed without its exact binding. Resume never retries an `UNKNOWN` row
  or removes incident history.
- **Must preserve—enforced:** Operational incidents are tenant-scoped,
  deduplicated, and contain only bounded safe codes/details. Every ambiguous
  submission and stale `SUBMITTING` lease has inspectable evidence and is never
  automatically retried. A later valid signed provider status may project the
  original row and resolve its incident without resending. Acknowledgement
  records human awareness only; it cannot invent provider resolution.
- **Must preserve—enforced:** Provider-health reconciliation is read-only and
  bounded to WABA, phone/registration/quality/restriction, subscribed-app, and
  template status/category queries. It uses database leases, mode/health
  canaries, and fixed timeouts; an ambiguous read preserves prior provider truth.
  It may not register a phone, subscribe an app, create a template, send a
  message, remove an asset, or share credit. Webhook-stale incidents require
  recent provider activity that made a callback reasonably expected; idle sender
  silence alone is not an incident.
- **Must preserve—enforced:** Cron run evidence contains integer-only aggregate
  counts and bounded status/error codes—never IDs, names, phones, amounts,
  message content, or secrets—and expires after 30 days. Daily maintenance may
  expire confirmation challenges and old pending subscriptions, recover safe
  stale leases, reconcile notice completion, detect stuck work, and delete
  unreferenced report snapshots older than 400 days in bounded batches. It never
  deletes accepted message, consent, or audit history, resolves a payment, or
  calls Meta.

## Imports and AI boundaries

- **Must preserve—enforced:** READY/WARNING rows are eligible; unresolved required
  decisions and failed work need attention; skipped/imported rows are separate.
  Optional warnings, Due payments and explicit seating deferrals must not keep
  students in actionable help. Draft saves report resolved/remaining decisions;
  only reviewed execution imports live student/payment/allocation records.
- **Must preserve—enforced:** Bulk current-month Due choices cannot overwrite
  source/confirmed payment facts. Selected Paid choices require eligible current
  dues and confirmed methods. Future anniversary dues retain normal generation.
- **Must preserve—enforced:** Existing-seat corrections retain IDs and allocation
  history. Timing corrections preview overlap, combined-access and linked-price
  consequences; fixed fees and recorded payments remain unchanged. Applying a
  reviewed correction advances draft revisions while retaining confirmations and
  source evidence. Proposed additions still wait for final import.

- **Must preserve—enforced:** Import sessions are authenticated and scoped to a
  branch. Creating or mutating a session requires student-management permission
  and a writable branch; committing also checks every additional permission
  required by the reviewed rows, including branch, allocation, and payment
  actions. Session, plan, run, recipe, and row identifiers are resolved with an
  authorized branch or organization boundary; foreign and nonexistent import
  resources receive the same generic response.
  (`importing/services/import-session.service.ts`,
  `importing/services/import-run.service.ts`,
  `importing/services/import-recipe.service.ts`, import route tests)
- **Must preserve—enforced:** Import request and parser limits are 4.25 MiB for
  the complete request, 4 MiB for the source file or decoded text, 2,000 data
  rows, 64 columns, 8 KiB per cell, and 32 MiB of declared or measured expanded
  workbook content. Row accumulation stops at the ceiling plus one instead of
  fully materializing an oversized source. Type/signature and UTF-8 validation
  fail closed; malformed CSV quoting is rejected. Blank and duplicate headers
  remain positionally distinct instead of silently overwriting cells.
  (`importing/http/import-request.ts`,
  `importing/parsers/import-parser-guards.ts`, parser tests)
- **Must preserve—enforced:** Multi-sheet workbooks require an explicit sheet
  choice and support an explicit one-based header row. PDF import is text-only
  beta extraction; it does not promise visual-table reconstruction or OCR and
  every extracted row remains subject to review.
  (`importing/parsers/xlsx.parser.ts`, `importing/parsers/pdf.parser.ts`)
- **Must preserve—enforced:** Native Excel calendar dates use the workbook's
  date system and retain their calendar day across display formats. A confirmed
  payment legend gives each normalized label a single meaning. Historical
  conflicting labels are classified as unclear. Before the first commit of
  a saved plan that imports payment statuses, the owner must resolve a
  conflicting legend and review the recalculated revision. A whole-row
  manual edit does not establish a payment decision. If its saved status
  disagrees with the uploaded label under the confirmed legend, the payment
  field requires review unless a recorded field-level choice supports it.
  Unrelated corrections such as shift assignments survive this review.
  First commit checks frozen evaluations for this disagreement. Already-started
  runs recover through their existing mutation ledger.
  (`importing/parsers/xlsx.parser.ts`, `importing/utils/row-normalizer.ts`,
  `importing/services/import-run.service.ts`)
- **Must preserve—enforced:** An authorized user on a writable branch can
  stage an import on any supported plan. Plan compilation fails closed unless
  `IMPORT_MAX_PLANNED_MUTATIONS` is a configured positive integer, and a plan
  whose deterministic mutation-item count exceeds that cap is published as
  non-runnable. Compilation short-circuits at cap plus one before sorting or
  expanding the rest of a high-fan-out payment history. Repository defaults do
  not supply a Production cap.
  (`lib/importFeature.ts`, `importing/services/import-plan.service.ts`,
  `importing/services/import-run.service.ts`)
- **Must preserve—enforced:** V2 draft mutations advance `draftRevision`.
  Published row evaluations cover the complete staged row set for exactly that
  revision, and a plan can run only when the active evaluation revision still
  matches. `ImportRowEvaluation` and `ImportPlan` rows are update-immutable;
  repair creates a new revision and plan instead of rewriting reviewed history.
  (`importing/services/import-evaluation.service.ts`,
  `importing/services/import-plan.service.ts`,
  `prisma/migrations/20260818090000_add_import_assistance_v2/migration.sql`)
- **Must preserve—enforced:** A V2 commit requires a published deterministic
  plan, its exact `planVersion`, an explicit readiness policy, and the current
  target revision. `REQUIRE_ALL_ROWS_READY` blocks before a run when any
  non-skipped row is unresolved; `READY_ROWS_ONLY` omits unresolved rows. Neither
  policy promises one file-wide transaction or rollback of already completed
  items.
  (`importing/utils/import-plan-compiler.ts`,
  `importing/services/import-run.service.ts`)
- **Must preserve—enforced:** A successful execution whose immutable plan still
  leaves any blocked, skipped, or otherwise unscheduled non-imported row is
  `COMPLETED_WITH_ISSUES`, and its session remains `PARTIAL`. It must not be
  projected as fully committed, because unresolved rows need a new reviewed
  revision and plan. Replaying another partial repair still projects newly
  successful entity IDs onto its rows even when the session was already
  `PARTIAL`.
  (`importing/services/import-runner.service.ts`,
  `importing/services/import-run-lifecycle.service.ts`, runner lifecycle tests)
- **Must preserve—enforced:** Import run requests use a caller idempotency key
  plus a canonical request hash. Reusing the key for different content is a
  conflict; replaying the same request returns the same durable run. PostgreSQL
  enforces one active run per non-purged session and unique run-item identities.
  Claimed items use bounded batches, expiring leases, attempt limits, and
  compare-and-set completion so replay cannot duplicate a completed item.
  Workflow retry exhaustion is projected into the PostgreSQL ledger with a
  redacted terminal error: ready-row runs fail remaining independent items,
  while require-all runs fail one item and skip unscheduled work. Successful
  mutations are never rolled back. A successful `READY_ROWS_ONLY` run remains
  `COMPLETED_WITH_ISSUES`/`PARTIAL` while its immutable plan contains blocked,
  explicitly skipped, or ready-without-mutation rows; terminal replay always
  idempotently projects the current run's successful entity IDs onto rows,
  including consecutive partial repair runs.
  Repair may reuse a successful row mutation only when its persisted canonical
  mutation hash still matches the current reviewed data; a semantic mismatch
  blocks repair instead of silently linking stale results. Configuration claims
  are dependency-fenced so seat and shift items settle before a multi-shift
  that references them becomes claimable.
  (`importing/services/import-run.service.ts`,
  `importing/services/import-runner.service.ts`, V2 migration and tests)
- **Must preserve—enforced:** An attached Workflow provider run may be replaced
  only after the provider reports it terminal or missing while the PostgreSQL
  ledger remains active. Replacement clears the exact prior provider ID under
  a row lock and compare-and-set check, moves the ledger to retryable, and lets
  the next Workflow compete through the normal single-owner attachment fence.
  Provider lookup failures retain the existing owner and remain retryable;
  active provider runs are never replaced.
  (`importing/services/import-workflow.ts`,
  `importing/services/import-run.service.ts`, dispatch-recovery tests)
- **Must preserve—enforced:** Each import mutation transaction rechecks the
  current branch configuration against the reviewed item. Fee-linked shift or
  multi-shift prices and active branch-owned components must still match, and
  multi-shift allocations must retain the exact reviewed ordered component
  structure. An existing monthly payment with the same student/period key may
  be reused only when branch, monthly type, amount, period end, due date,
  allowed status transition, and any already-final payment metadata match the
  immutable cycle; otherwise the item fails stale instead of claiming the
  reviewed mutation occurred.
  (`importing/services/import-run-executor.service.ts`,
  `services/payment.service.ts`, import executor/payment exactness tests)
- **Must preserve—enforced:** Reviewed student names and approved new seat,
  shift, and multi-shift labels use the same normalized length/shape rules as
  their domain services. Approved missing shifts are checked against active
  branch shifts and against one another with the same overlap semantics as
  `ShiftService`; adjacent boundaries remain valid. Approved new multi-shifts
  require at least two distinct primary shifts and cannot duplicate an
  order-independent existing or planned component combination. Immutable plan
  revalidation repeats these deterministic checks before a run can start.
  (`importing/validators/`,
  `importing/services/import-plan-configuration.service.ts`, validation parity
  and configuration tests)
- **Service-layer contract—not DB-enforced:** Workflow orchestration is a
  scheduler, not the system of record or an authorization decision. Workflow
  inputs and step outputs contain opaque run/session identifiers, revisions,
  hashes, cursors, and counts only. Personal row values and branch configuration
  stay in PostgreSQL and are loaded only inside bounded execution steps that
  recheck tenant ownership, current permission, entitlement, and writability.
  (`importing/workflows/`, `importing/services/import-run-executor.service.ts`)
- **Must preserve—enforced:** Successful run-item results are restricted to
  entity IDs and numeric counts; error code/message fields are bounded and
  sanitized. Execution payloads are cleared after terminal item handling.
  (`importing/services/import-runner.service.ts`)
- **Must preserve—enforced:** Organization recipes are reached through a
  branch-authorized API but persist only source type, a server-computed
  normalized-header signature, normalized source-column/target mappings, goal,
  and entity types. They must never persist samples, row values, branch
  configuration, payment/default/conflict options, or model rationale.
  (`importing/services/import-recipe.service.ts`, recipe tests)
- **Must preserve—enforced:** Staging PII receives a 30-day `purgeAfter`
  deadline after a terminal state or draft inactivity. The authenticated daily
  retention job is idempotent and explicitly bounded to 20 batches of at most
  100 sessions per invocation, reports any remaining backlog, rechecks the deadline under a row
  lock, locks attached run ledgers, and terminalizes any remaining active runs
  and nonterminal items with consistent counters. It then scrubs retained
  run-item payloads and errors and deletes the session and its staged
  rows/evaluations/plans. A stale waiting, queued, retryable, or running ledger
  state must not retain expired staging indefinitely. Redacted run history
  survives through nullable references.
  (`importing/services/import-retention.service.ts`,
  `app/api/cron/imports/daily/route.ts`, retention tests)
- **Service-layer contract—not DB-enforced:** Import provider mapping output is untrusted
  input. It must be parsed, sanitized, confidence-gated, and replaced with
  deterministic mapping when unusable. Imported rows must still pass normal
  service authorization, tenant, duplicate, fee, and allocation rules.
- **Must preserve—enforced:** Import mapping runs deterministic mapping first.
  The selected server-side provider receives only sanitized aliases for ambiguous headers, masked value
  shapes and structural counts, and a branch summary made of counts/booleans;
  raw row values, complete headers, seat/shift names, fees, and branch
  configuration are not sent to the model. OpenAI also receives the target fields
  already matched locally and can propose a shift only from the opaque, confirmed
  answer bindings above. Its failures fall back locally.
  (`importing/ai/import-column-mapper.ai.ts`, AI privacy tests)
- **Must preserve—enforced:** Gemini is called only from server-side code. Branch
  report risks, health score, and actions remain deterministic; Gemini supplies
  validated narrative with deterministic fallbacks. Opening the reports page
  can trigger generation through its GET route when cache and staleness rules
  allow it.
- **Must preserve—enforced:** The branch report separates remaining balances
  through today from recorded open fees due tomorrow through seven days ahead.
  Overdue is a subset of outstanding after the organization's grace period.
  Multiple fees for one student count once in the share of active students
  with overdue fees. Week comparisons use receipts over two consecutive
  seven-day windows ending before today's local midnight. Projected renewals
  and imported paid markers do not represent money received.
  (`services/branchReportSnapshot.service.ts`, `ai/branchReport.ts`)
- **Must preserve—enforced:** Retired overdue-message GET and POST return 410
  after authentication and tenant-safe authorization; they never read/generate
  message content or invoke a provider.
- **Service-layer contract—not DB-enforced:** AI output is advisory. It must not
  decide authorization, tenant scope, entitlement, payment truth, provider
  reconciliation, or an automatic external action.
- **Known discrepancy—do not rely on:** Retiring overdue drafting does not
  establish consent, retention, regional or vendor policy for remaining AI Reports.
  Vercel Workflow Production use remains subject to the
  human approval and provider/data-residency review recorded in the Proposed
  import-execution ADR; do not infer approval from installed code.

## Time and money semantics

- **Must preserve—enforced:** Member fees and payments are represented as
  integer major currency units in operational domain code; the current product
  presents them as INR. SaaS billing persists both major-unit `amount` and
  provider `amountSubunits`; Razorpay INR conversion is exactly 100 subunits per
  major unit and accepts positive integers.
  (`lib/billingPlans.ts`, billing provider/services, money and billing tests)
- **Known discrepancy—do not rely on:** Validation ceilings differ between
  forms, routes, and services. There is no single repository-wide maximum
  amount, seat count, or student count unless a specific path defines one.
- **Known discrepancy—do not rely on:** Existing first-enrollment anniversary
  generation retains its runtime-local calendar to preserve saved schedules.
  New rejoining anniversaries use India calendar dates. Legacy dates can differ from the organization's
  local calendar at a timezone boundary. Financial chart ranges, daily buckets
  and labels use the organization's timezone (default `Asia/Kolkata`).
  (`prisma/schema.prisma`, `utils/studentBillingCycles.ts`)

## Analytics

- **Must preserve—enforced:** AI Reports admission is serialized per branch and
  generation kind. Only the current unexpired token publishes; stale cleanup
  cannot clear a successor. Provider calls stay outside publication transactions.
  Reports retain their cache/staleness rules. DRAFTS lease records are historical;
  no draft claim, provider generation, publication or cleanup path remains active.
- **Must preserve—enforced:** Report confirmation/stop redelivery is deduplicated
  by sender and provider message ID, atomically with challenge mutation, even
  across different webhook batches. Full STOP and outbox delivery rules remain
  unchanged. (`services/whatsappWebhook.service.ts`)
- **Must preserve—enforced:** Import payment aliases are explicit normalized
  values. Unsupported nonempty methods, including cheque, create
  `INVALID_PAYMENT_METHOD` row errors; empty optional methods remain optional.

- **Must preserve—enforced:** Daily trend ranges contain at most 31 points,
  preserve existing month-to-date and 30-day presets, and require real dates in
  ascending order before any per-day snapshot queries. AI report access requires
  `analytics` and `view_payments` for the entire cached/generated response.
- **Must preserve—enforced:** Branch detail and settings response staff
  projections require `manage_branch` and `STAFF_MANAGEMENT`, including counts
  and nested identities. Ownership alone does not bypass this entitlement.

- **Must preserve—enforced:** Capacity and utilization are measured in
  seat-shift slots, not distinct physical seats: physical seats multiplied by
  active shifts. Organization rollups use the same slot unit. Legacy fields
  named `totalSeats` may therefore represent slots in analytics output.
  (`analytics/`, analytics tests)
- **Must preserve—enforced:** Branch analytics requires the analytics action and
  the `ADVANCED_ANALYTICS` entitlement. Financial branch analytics additionally
  require `view_payments`, including payment-derived counts, rates and scores;
  an explicit payment-view denial does not remove separately authorized student
  and seat analytics. Restricted finance is omitted rather than represented as
  zero. Organization snapshots require owner access and include only branches
  with the required entitlement, identifying the included and excluded scope. Raw
  analytics helpers are not tenant authorization boundaries and must be called
  only after route/service authorization.
  (`app/api/`, `services/entitlement.service.ts`, analytics route tests)
- **Must preserve—enforced:** Payment analytics use the payment semantics above:
  due means `DUE` through end-of-day, overdue uses the organization's grace
  setting, and waived balances are excluded from open debt and billable
  revenue while receipts collected before a waiver remain collected revenue.
- **Must preserve—enforced:** A daily payment-trend point includes only fees
  due and receipts recorded through that plotted day's end. The monthly summary
  still covers the whole selected month. These are recomputed from mutable
  current records, subject to the historical limitation below.
- **Known discrepancy—do not rely on:** Trend analytics recompute past-looking
  values from today's mutable tables rather than immutable historical
  snapshots. Student status and the active-shift set are current, not reliably
  as-of the plotted date. The eligible branch scope is evaluated at read time. Do not describe these trends as a complete historical ledger.

## Change checklist

Before changing any rule above:

1. Inspect the schema, service, route authorization, and relevant tests.
2. Decide whether the rule belongs in a database constraint, a transaction, or
   a service boundary; do not silently reduce its enforcement strength.
3. Add regression coverage for tenant separation, authorization, retry or
   idempotency behavior, and failure rollback where applicable.
4. Update this document when an enforced rule, service-only contract, or known
   discrepancy changes.

- **Must preserve—enforced:** Subscription replacements, commercial intents,
  invoices, billing audit/history and attached Razorpay webhook subscriptions
  agree on organization. WhatsApp branch, sender, consent, template, message,
  report, receipt and incident links agree on each shared organization, branch
  or sender dimension declared in `prisma/tenant-relationship-contracts.json`.
  Optional references may detach only their foreign ID; ownership is retained.
  Database constraints do not authorize actors or establish provider truth.

- **Must preserve—enforced:** Import rows, evaluations, plans, runs and items
  agree with linked parents on branch. Questions reference rows in their own
  session. Grouped WhatsApp payment sources agree with the message branch.
  Persisted import target IDs populate a typed reference ledger in the same
  transaction; live student, seat, shift, bundle, allocation and payment targets
  have branch-scoped foreign keys. Deleted target snapshots remain historical
  evidence, not writable targets. Staging retention removes its owned ledger.

- **Must preserve—enforced:** Every SaaS subscription-changing provider action
  goes through the durable billing executor. Distinct source/candidate/create
  actions have distinct immutable identities and outcomes. ADMITTED or UNKNOWN
  cannot be replayed by lease expiry or a new client key. CONFIRMED responses
  are reusable evidence; paid entitlement still requires exact settlement.
# Consolidation invariants — 2026-09-06

- **Must preserve—enforced:** Retained import-plan input student IDs have
  branch-scoped typed ledger references, in addition to staged output and run
  item targets. Foreign historical targets block migration; missing historical
  targets detach, while new missing/foreign references are rejected.

- **Must preserve—enforced:** Shared AccessPolicy derives branch membership,
  role/overrides and scope from the database; returned interactive contexts are
  frozen and runtime-issued. AI services recheck policy and reject fabricated
  contexts. Contexts are not cached globally or used as permanent grants.
- **Must preserve—enforced:** Explicit permission denials and entitlement
  failures protect complete AI/staff/analytics responses. Billing recovery
  remains owner-accessible while branch or workspace is read-only.
- **Must preserve—enforced:** Import analysis publication/cleanup match the
  session's unique analysisLeaseToken and original draftRevision. Expiry
  permits a new token; old success/failure cannot mutate or release it. Workflow
  and existing atomic mutation item finalization remain the active executor.
- **Service-layer contract—not DB-enforced:** System contexts remain the
  authenticated cron/provider entry points and persisted Workflow ownership
  protocols documented in [access/worker contracts](ai/access-and-worker-contracts.md).
  The daily student fee job follows the operating-branch accrual window
  described in the organizational invariants above.

## Three-plan catalogue v2 — 2026-10-23

- **Must preserve—enforced:** BASIC/STANDARD/PRO cost 99/299/499 INR monthly for one branch. Each branch selects its own plan and has an independent billing period. Standard and Pro receive staff, advanced analytics and AI; only Pro receives WhatsApp entitlement. Provider configuration and operation permission checks remain additional requirements.
- **Must preserve—enforced:** a catalogue migration must not reinterpret old internal PRO payment evidence as new Pro. The v2 migration refuses a populated billing ledger; see [cutover](billing/three-plan-cutover.md). Paid facts, uncertain provider writes and frozen commercial snapshots are not rewritten.
- **Service-layer contract—not DB-enforced:** A new 30-day owner trial uses its explicitly persisted Basic, Standard or Pro tier; historical grants retain Standard. A recorded replacement grant may raise explicit access but cannot reduce remaining paid/trial access. A selected plan or mandate authorization alone is not paid settlement. Downgrades preserve records and follow the established boundary.

- **Service-layer contract—not DB-enforced:** The separate [closed-history recovery](billing/three-plan-cutover.md#recovery-for-the-failed-october-catalogue-on-the-november-upgrade) requires an exact failed catalogue receipt, checked legacy state, held writers and verified external obligations. Preserve the original plan identities and frozen commercial snapshots in the private archive. Only project old internal PRO as STANDARD in the current schema. An inactive user's preference cannot prove that a mandate or remaining service period has ended. Require an elapsed and fully settled invoice period and consistent captured amounts. A new webhook ID for the exact same retired settlement cannot extend coverage or change an agreement. Contradictory evidence requires reconciliation.

## Narrow Basic workspace — 2026-10-29

- **Must preserve—enforced:** Basic's interactive scope is students, seats/shifts,
  student fees/receipts, reviewed imports and necessary setup/account/subscription access. Attendance,
  operational dashboard tasks/follow-ups, renewal centres and reports
  require effective Standard/Pro access through AccessPolicy, independently of
  navigation. Existing AI, analytics, staff-management and Pro-only WhatsApp
  entitlement requirements remain. Existing authorized staff memberships are
  retained on downgrade; their core object permissions still apply.
- **Must preserve—enforced:** Each branch resolves its own effective plan,
  eligible features, lifecycle status, permissions and writable state. The interface consumes this projection and never grants access. Trial,
  temporary grant and scheduled boundaries retain their existing semantics.
- **Must preserve—enforced:** Basic uses the existing operational records and
  anniversary fee rules. Downgrades do not delete balances, waived amounts,
  partial collections, receipts or allocation history. Receipt recovery reads
  require the exact actor, branch and idempotency key, and may succeed read-only;
  a new collection still rechecks branch writability.
- **Service-layer contract—not DB-enforced:** UI drafts and frozen requests are
  identity/branch-bound. Navigation, refresh or workspace selection never
  automatically dispatches an uncertain mutation. The server remains authoritative
  for tenant scope, permissions, entitlements and idempotency.

### Basic lifecycle, uncertain admission and receipt display — 2026-10-29

- **Must preserve—enforced:** Basic status changes reuse StudentService and the
  authorized branch status route with KEEP. Inactivation ends every active
  allocation while preserving dues and payment evidence. Reactivation confirms
  the actual rejoining day and previews the first due date. The new enrollment
  has its own anniversary. The original joining date, prior periods and fee
  history remain available.
- **Service-layer contract—not DB-enforced:** A matching profile is not evidence
  that an uncertain admission request committed. The legacy admission endpoint
  has no operation-specific recovery receipt. Basic retains the request's original
  financial intent and draft for explicit record review, without automatic retry,
  success notification or continuation to seat assignment. Manual recovery closure
  is not confirmation of admission and keeps the saved draft.
- **Must preserve—enforced:** Receipt collection timestamps and fee-period dates
  use the recorded India calendar on screen and in PDF content, independently of
  account timezone. Receipt-history labels and void evidence retain this calendar;
  stored timestamps, financial snapshots and document language are unchanged.

## Branch enquiries and callbacks

- **Must preserve—enforced:** Each private enquiry belongs to one branch. Its owner or eligible staff member, next local calendar date and open status determine the callback lists. Recording an outcome and updating, reassigning or closing its callback commit together. The callback history is append-only through the service. Closed and admitted entries leave the due queue.
- **Must preserve—enforced:** An enquiry can convert from OPEN once. The normal admission transaction creates the student and optional admission fee, then saves the same-branch student link, reviewed-decision fingerprint and conversion time. Matching command replays have no additional effect. A competing edit or changed review requires reading the current record. Conversion does not allocate a seat.
- **Service-layer contract—not DB-enforced:** The assignee must be the organization owner or a current staff member of this branch with students permission. All write paths recheck this. A saved historical user link is evidence of responsibility at the time, not authorization.
- **Must preserve—enforced:** If a prospect already completed admission, staff can explicitly link the open enquiry to an active student in the same branch after reviewing a match on both normalized name and phone. Confirmation rechecks the exact student and enquiry revision. Linking moves only the enquiry and creates no student, payment or allocation.

## Reviewed QR admission applications

- **Must preserve—enforced:** The branch owner sets each public field to required, optional or desk-only. The public form must require a name or mobile number. Staff must complete both for a normal admission. Editing a form preserves its active QR code. Saving requires the current revision and the server validates new submissions against the active settings.
- **Must preserve—enforced:** A published branch intake code stages applications only. Applications require a staff decision and cannot grant membership, pricing or seating. A phone can belong to more than one applicant. Staff can review same-phone matches. Normal duplicate name-and-phone checks still apply.
- **Service-layer contract—not DB-enforced:** A retry of a pending QR application must match the normalized name, mobile and preferred shift for its branch and submission ID. A mismatch must leave the stored application untouched and must not acknowledge a correction. Review still removes submitted contact details.
- **Must preserve—enforced:** Normal desk admission and QR review use the same transactional student and admission-fee creation. QR approval links the saved student to its application in that transaction. Matching approvals replay the recorded outcome. A changed decision conflicts. Staff must explicitly choose to defer seating or choose a seat for the saved student. A failed allocation leaves the saved admission in the seating queue. A successful assignment and its receipt share the existing serializable allocation transaction and a branch-scoped student foreign key.
- **Must preserve—enforced:** Expired pending requests cannot become admissions. Decline removes submitted contact details. Retention does not delete linked admissions, their fees, or their historical approval receipts.

## Shift waiting lists — local implementation, 30 November 2026

Waiting entries are branch- and shift-scoped. A live queue permits one normalized name and phone per shift, so different family members can share a telephone. Skipping an earlier waiting applicant requires a recorded reason. Confirmation resolves a unique active member by branch, name and phone and uses the existing allocator in the same serializable transaction as the queue transition. Expiry uses the branch organization’s calendar.

- **Service-layer contract—not DB-enforced:** A seated entry accepts a confirmation retry only for the original offer version and the original active allocation for the same branch, student, shift and seat. A conflicting choice, later move or missing assignment receipt requires a refresh.

## Seat repairs — local implementation, 30 November 2026

Blocking requires a seat with no active allocations. The repair revision prevents stale reopening, and a repair cannot evict or move a current student. Assignment availability excludes blocked seats. Historical occupancy snapshots and the physical utilization denominator still count physical seats.
