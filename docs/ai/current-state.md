# Lab Lords: Current Architecture and Implementation State

## October catalogue recovery · local, 17 December 2026

The manual migration workflow now supports [inspection and recovery of closed billing history](../billing/three-plan-cutover.md#recovery-for-the-failed-october-catalogue-on-the-november-upgrade) before normal branch initialization. The historical migrations remain unchanged. The verifier binds each supplied fingerprint to its private archive and checks owner trials, Test eligibility and paid invoice periods. An exact historical webhook replay leaves the retired settlement and branch access unchanged. A disposable PostgreSQL rehearsal recovered an interrupted catalogue receipt and a later rolled-back migration, preserved historical records and initialized both branches once. Production recovery has not been run.

## Pro sales and WhatsApp hold · local, 16 December 2026

Only Basic and Standard accept new trials, future selections, subscriptions and plan changes. Pro stays visible at ₹499 per branch per month with “Coming soon”. The same catalogue check covers checkout retries and queued changes. Existing grants, verified charges, payment recovery and cancellation keep their original identities. The [release procedure](../production-runbook.md#vercel-schedules) covers the four core jobs and the independent WhatsApp hold. This entry supersedes earlier availability and schedule descriptions. Deployment remains unverified.

For pre-hold requests, the billing coordinator retires unsubmitted Pro upgrades under lock. A failed replacement can leave the queue only after matching the cancelled, unpaid candidate to its confirmed cancellation receipt and current source. Owners can check an uncertain cancellation or retry a verified rejection without reopening checkout. Pending checkout guidance now explains why plan selection is temporarily locked.

Saved setup can switch to Basic or Standard after an explicit rejection under the owner lock. An uncertain response still retries the original command. The shared reminder review keeps manual copy available and hides WhatsApp preview and queue actions even for existing Pro accounts.

## Library desk presentation · local, 14 December 2026

The separate mobile workspace is based on merge #305 (`5d468d5f`).
It applies the shared choice, calendar and record patterns to admissions,
enquiries, waiting lists, seat repairs, expenses, lockers and attendance.
The [design guide](application-design-system.md) describes the owners.
These local changes retain the merged service contracts and migration
history. [Verification](../redesign/page-family-migration.md#library-desk-and-member-workflows)
is local and does not establish release status.

## Mobile branch workspace — local, 12 December 2026

The local workspace includes the core operations updates through `017b30be`.
Report calendar validation, task and attendance pagination, staff invite
recovery and recent import navigation use the shared presentation owners.
The [UI skill](../../.agents/skills/lab-lords-ui/SKILL.md) routes future work
to the design guide and suggests checks for changed application paths.

On phones, tablets and desktops the shared select offers optional filtering
on longer lists. The shared day and month field combines direct entry with
a calendar dialog. Student and payment grids group identity, status and
amounts. Capacity views show the seat, student, dates and individual shift
windows. Basic summarizes settled balances without a payment action.
The [migration ledger](../redesign/page-family-migration.md) separates local
verification from owner review and release.

On phones Standard and Pro open secondary destinations from More. Priority
rows, roster search, seat filters and fee amounts have compact layouts. Basic
can take the operator from a selected seat to the student picker and back.
The first selection of a student with no active allocation can keep the seat
on Basic phones. Assignment still requires an explicit action. See the
[phone review plan](../redesign/mobile-workspace.md).

The extended pass covers allocation, admissions, dues, task and attendance
editors, reporting, staff, settings and import review. The full SeatPicker
filters maps above 15 seats locally by label and availability. It keeps the
unfiltered map for selection checks and ignores late map responses after
switching shifts. The allocation dialog can reselect a student before submission
unless the student was fixed at entry. Fee-only recovery remains separate.
These selection and correction controls also apply to the shared desktop form.

Shift removal now separates impact, resolution choice and confirmation on both
phone and desktop. The client waits for the existing impact read and requires
an explicit choice for occupied shifts. Seat release, waiver, void and student
deactivation identify the affected record before submission. The existing
services continue to decide access, eligibility, capacity and final amounts.

## Branch workspace fixes — local, 10 December 2026

The Payments month and the opening date range for Reports use the organization's
calendar. Seat allocation can retry a failed fee link after saving the seat.
The student picker offers a retry when its lookup fails. Pricing carries a
selected plan through branch selection to confirmation, and onboarding reveals
invalid custom seat labels on Continue. See the [verification record](../redesign/page-family-migration.md#branch-workspace-fixes--local-10-december-2026).

## One import workspace — local, 30 November 2026

File uploads and pasted tables open the same setup workspace. Staff review
Records, Timings, Seats and assignments, then Review and import. The API assigns
`GUIDED_SETUP_V2` at creation and rejects a request for an older experience.
Opening an unmarked or November 3 draft offers a fresh upload. Those drafts
cannot be edited, prepared or submitted. Admitted commits retain their frozen
plans, ledger results and replay identities. The November 3 and November 13
entries below describe earlier releases. An authorized user on a writable
branch can start an import once this release serves traffic. Plan creation
and commit admission enforce the server-configured mutation limit.

## OpenAI import assistance — local, 30 November 2026

The existing import analysis service can use OpenAI for unresolved columns and
guided shift proposals. Model selection and prompt selection are server settings.
Local testing selected GPT-6 Luna with the contextual prompt. On five independent
synthetic worksheets it matched 94 of 100 decisions over two input orders and
two trials. The other six decisions remained open for review. See the [evaluation](../evidence/import-ai-comparison.md)
and [operator instructions](../production-runbook.md#openai-import-assistance).

## Branch lockers

In Students, authorized staff see **Allocate Seat** first in the Actions menu on both table rows and cards. **Lockers** opens the same student's key records. **Change Seat** is available for students with a current allocation. Inactive students must be reactivated to receive a seat.

In the full workspace, authorized staff can open Lockers from the sidebar, Seats or a student's actions. They can search by locker, current holder or current seat and filter available and issued keys. The student shortcut shows that student's keys and available lockers in the same branch. Staff review the handover and any optional one-time rent before confirming. Returns preserve the rental history and recorded fees. The desk collects rent through the [student fee ledger](fee-collections.md#locker-rent).

## Member-operated reception attendance · local implementation

**Scan student card** opens the staff camera. **First visit only** carries the roster search into account linking, checks the pending invitation automatically and keeps cancellation or removal under a separate control. **Every visit** opens the reception display. The phone shows the student's name, branch, current action and next step.

Attendance offers staff-assisted card scanning and student self check-in. Authorized managers can select **Link a student** or use the student drawer to issue a private invitation. The desk checks its status while the invitation is visible. The roster-free reception screen identifies the branch and rotates its QR. A linked member sees their own current visit start time and explicitly confirms arrival or departure. Staff can review the recording method in the existing register. The attendance service records the actor and preserves checkout retry identity. Deployment and a real-device pilot remain pending. [Workflow](basic-attendance.md#student-self-check-in)

The desk distinguishes cancelling a pending invitation from removing linked
access. The service checks that intent in the database update. A concurrent
claim causes a stale cancellation to return HTTP 409 and the desk refreshes
the status. See the [rollout instructions](../production-runbook.md#student-self-check-in).

## Branch expense register

**Monthly bills** shows the previous month's non-reversed payments to authorized managers. They can update the amount, note and date before confirming payment. Only the new entry changes the selected month's total. A similar manual entry prompts a warning. Reusing a previous bill twice through this action is blocked, including when two staff members try at the same time. No payment is scheduled or sent.

The **Branch expenses** action on Payments opens the same register as the Fees sidebar entry. Recording a paid bill opens its payment month. The month summary links to the fee receipts and dated historical payments behind the collection total. Owners can reverse an entry with a reason.

The branch desk records expenses already paid and shows monthly fee cash received, paid expenses and their difference. The expense report and period analytics use the shared [recorded collections calculation](../../analytics/recordedCollections.ts). The authorized CSV includes the expense rows, reversal evidence and the monthly figures.

## Independent branch billing — local, 25 November 2026

Each branch owns a quantity-one agreement and its own future selection. Onboarding creates the first agreement atomically and a forward migration initializes retained branches without copying settlement. Account Billing presents each branch's current mandate, effective access, operations and invoices. Organization-wide reporting filters eligible branches. The four core schedules retain their individual cadences. WhatsApp scheduling is paused. See [branch billing operations](../billing/independent-branch-rollout.md). Earlier dated entries describe the implementation at the time.

## Student fees, imports and branch operations — local, 2026-11-18

Monthly generation checks eligibility under the settlement lock. Free cycles
stay out of debt queues. The full workspace scopes unfinished collections to
the signed-in cashier and preserves uncertainty when payment data is unavailable.
Excel imports retain native calendar dates and reject conflicting payment
legends. Capacity edits invalidate AI reports, and AI risk labels and actions
use the branch's measured data. Shift deletion previews show each student's
eligible targets after bundle release. Seat search can match a current occupant
in any shift. User-selected date order applies to dates and timestamps.
Returning to workspaces leaves the invitation available until acceptance,
expiry or revocation. Collections planner runs with failures in every claimed
branch record `FAILED`. Mixed outcomes record `PARTIAL`. The remaining fixes and their regression
coverage are recorded in the [application logic audit](../audits/application-logic-2026-11-18.md).

## Historical trial branch billing corrections — 2026-11-18

The November 18 aggregate model quoted a branch count and compared that quantity
with historical removal schedules. The November 25 branch agreements supersede
that model. Existing aggregate disputes retain their original records for
[operator review](../production-runbook.md#trial-branch-removal-review).

## Branch setup form correction — local, 2026-11-16

Organization branch creation now uses compact shared panels and labeled form
fields. The shared seat-numbering editor also updates onboarding and Add Seats
with full outlined controls and responsive range layouts. Existing validation,
seat generation, branch requests, retry keys and billing outcomes are preserved;
API/service, schema and saved environment contracts are unchanged. Local checks,
pending owner visual review and unreleased status are recorded in the
[migration ledger](../redesign/page-family-migration.md).

## Import review navigation corrections — local, 2026-11-13

At the November 13 release, `GUIDED_CURRENT_MONTH_V1` imports retained their
mobile final-review action. Setup imports with a rendered step selector hid
the duplicate header action. Permitted review, section and saved-progress transitions close
the student editor after the existing navigation guard passes. Failed plan
requests therefore remain visible in the page alert and can be refreshed.
Unsaved edits still block navigation. The accepted visual direction, revision
checks, final confirmation and server-side import contracts are unchanged.
Mounted-browser evidence is tracked in
[PR verification](../redesign/ui-refinement-pr-readiness-2026-11-12.md).

## UI refinement PR preparation — local, 2026-11-12

The accepted presentation changes and final 320px Reports/Account corrections
are organized into focused local commits. The subsequent overall verification,
test corrections and artifact references are recorded in the
[PR verification record](../redesign/ui-refinement-pr-readiness-2026-11-12.md).
API/service, schema, dependency and saved environment contracts remain unchanged.
Local PR preparation is separate from publishing and production release.

## Final four-area UI refinement — local, 2026-11-12

Guided Import opens on unresolved records and places assignment choices ahead of
existing inventory, retaining source order and editor state. Analytics uses
compact metrics, responsive trend height, adjacent branch context and compact
phone selectors. Financial display dates share named-month and timezone-aware
helpers; reports retain their raw export contract. Overdue, reminders, Billing
and Settings use plain English, Hindi and Hinglish wording. Calculations, service
commands, tenant/permission boundaries, providers, schema and saved environment
configuration are unchanged. Focused local evidence and owner-review status are
recorded in `docs/redesign/page-family-migration.md`; this is a presentation pass,
not a new feature or release.

## Record and workflow design completion — local, 2026-11-12

The continued presentation pass repairs Basic header/record composition, simplifies
seat scan tiles, connects guided import editing with records on desktop and
compacts guided/legacy review navigation. Fee state, amount labels, receipt/report
formatting and subscription hierarchy are consistent across their existing
surfaces. Billing and Settings retain all sections through responsive navigation;
Analytics, AI priorities and remaining operational/setup records are refined.
Shared owners and feature contracts remain in place. No API/service behavior,
schema, migrations, dependency versions or saved environment configuration change.

Local verification is complete: 279 browser cases, 791 safe unit tests, 66 import/calendar checks, the four-width capture matrix, lint, TypeScript and isolated build. Intentional skips and warnings are recorded in the
[full audit report](../audits/design-completion-2026-11-12.md) and
[completion record](../redesign/design-completion-2026-11-12.md). Local synthetic
checks and isolated compilation do not establish live provider/authentication
behavior, owner acceptance or release.

## Comprehensive presentation refinement — local, 2026-11-10

The application now uses sans-serif controls and numerical values, compact
branch context, grouped Standard/Pro navigation, and permission-filtered daily
mobile destinations. The original sidebar appearance and Account footer remain.
Students exposes Import and labeled tools; fee queues and operational summaries
are compact; Seats uses a dense map and adjacent desktop details with the shared
mobile drawer. The dashboard leads with four neutral metrics and an attention
list. Subscription context, setup, import, staff invitations, reports and settings
reuse the existing shared presentation owners with less repeated introductory UI.

No API/service, schema, migration, dependency or saved environment contract is
changed. Validation and limitations are recorded in the
[refinement record](../redesign/ui-refinement-2026-11-10.md). Owner rendering
acceptance and deployment remain separate. Earlier frozen-dashboard claims below
are historical and do not constrain this newly authorized composition.

## Sidebar presentation restoration - local, 2026-11-10

The shared `SidebarFrame` and `SidebarItem` now use the earlier Standard/Pro
sidebar presentation across Basic, Standard, Pro, organization, workspace entry
and Account. The restored 230px width, original branding, compact plain rows and
filled green active item replace the rejected outlined-row design. Navigation
has one scrolling region; Account/sign-out remains in a fixed footer alongside
the desktop collapse control. The optional decorative leaf quote is omitted.
Identity-scoped collapse preferences, current Account/Billing links, permissions,
plan gates and draft protection retain their existing owners. No service, schema,
migration, dependency or environment change is required. See the
[restoration evidence](../audits/sidebar-restoration-2026-11-10.md); completed local
verification does not confer final owner visual acceptance or release.

## Remote-sync visual audit - local, 2026-11-07

The current local branch was fast-forwarded from ca9938b to fetched main 50f2fa9,
then the visual corrections were restored alongside the unified Account design.
Account now uses the shared unsaved-change confirmation and a single-row header
minimum instead of reserving branch-header space. The dashboard intermediate-width
grid also keeps its title and actions beside the artwork instead of falling into
a narrow column; the 1440px desktop rendering remains stable. Shared mobile
workspace headers stack Organization/Branch fields to prevent crowded labels. Preferences retains the sole
personal language controls; Account/Billing context and service contracts remain
unchanged. The [fresh audit](../audits/visual-consistency-remote-sync-2026-11-07.md)
records verification separately from owner visual acceptance and release.
No schema, migration, dependency or saved environment change is required.

## Visual consistency follow-up — local, 2026-11-07

Exact Basic alias/detail loading boundaries now share the selected application
canvas. Access-state actions, admission emphasis, import touch controls and seat
localization use the existing presentation owners. Mobile dashboard controls meet
the 44px target rule inside a scrollable matrix; desktop geometry is retained.
Basic in-app confirmations use the shared dialog. A root layout-phase history
dispatcher protects cancelled Back/Forward navigation before the router consumes
it, and shared inert locks tolerate simultaneous nested-dialog cleanup. Native
browser close/reload protection and recovery command identities remain intact.
Denied-access wording now reflects the existing record clearing, and row menus
focus only after their positioning render, including reduced-motion rendering.
See the [audit and verification report](../audits/visual-consistency-2026-11-07.md).
This is local implementation, not owner visual acceptance or release. No service,
schema, migration, dependency or saved environment change is required.

## Unified Account area - local, 2026-11-06

This supersedes older notes placing Account in headers and Billing under organization settings. Basic, Standard and Pro share `SidebarFrame`: Account is the fixed footer, with separate identity-scoped collapse preferences for Account and workspaces. `/account/profile` embeds provider profile/security controls and unmounts them while authentication loads or the user signs out, avoiding a provider mount race before redirect. `/account/preferences` retains existing personal defaults. Screen/document/message language and saved appearance values retain their separate scopes. Signed-in setup and workspace entry share navigation. Dialog headers no longer duplicate personal language controls; receipt/report document-language actions remain contextual.

Owner billing is `/account/billing?organizationId=...&branchId=...`. Branch context does not create a branch subscription: subscriptions, invoices, history and entitlements remain organization-wide. The page validates owned directory membership and branch containment server-side; processing independently checks ownership, and APIs retain authorization. Old organization billing/processing URLs redirect with queries, anchors and operation IDs. Organization settings retain business configuration; branch subscription controls now live in Account Billing. No schema, migration, dependency or environment change.

Billing recovery, payment-method replacement, plan changes and initial subscriptions retain the selected organization, optional branch and workspace return in their operation return path. Processing links carry that context, and older bare Account billing returns are bound to the operation organization. Query-only selection changes refresh the header return; personal navigation still preserves staff-branch context for users who also own organizations. Regression cases retain the ordinary one-organization flow and historical two-organization ownership without changing onboarding limits. Personal settings reserve space beneath the fixed save bar so final fields remain reachable on mobile and desktop. Billing preserves a valid Organization Settings origin even when branch context is selected, and resolves legacy branch return hints without `branchId` through the same owned-directory resolver used by the page and navigation. Explicit selector changes create fresh context instead of retaining an earlier origin.

See [Account review](../redesign/unified-account-review.md) for local evidence and limitations. Owner visual acceptance, merge and deployment remain separate.

## Import recovery clarification — local, 2026-11-06

The existing guided flow separates **Save draft** from **Review next student**.
Saved outcomes stay visible; advancing walks the actionable queue once and leaves
unresolved records pending. A retained ready-row editor keeps its original
revision fence if that row has left the loaded attention page. Recorded-payment
conflicts name the issue and relevant due date. Rechecking validates the draft
against the current business date without changing payment facts or saved records.
Bulk payment controls show only eligible choices and read persisted decisions
after a failed/lost response. Completed seating work collapses its assignment
list while retaining the existing correction controls. Recovery section URLs
survive refresh. History counts saved rows from the ledger-backed row status,
including older summaries without the additive `importedRows` JSON field.
Run ordering breaks timestamp ties by revision and ID. Saved financial outcomes
remain visible after a later preparation run, and the applied preparation count
remains visible when there is no useful preparation action left.
If the final import response is lost, the UI reads the matching reviewed-plan
run and shows its progress without replaying the mutation; refresh also resumes
the result rather than the earlier recovery section.
See the [same-register walkthrough](../redesign/import-decision-correction.md).
No migration, dependency or application environment change is required.

## Complete owner setup and import — local, 2026-11-05

The follow-up correction unifies readiness across filters, counts, badges,
progression and plan eligibility. Row saves show resolved/remaining reasons and
remain explicitly draft-only. Register-wide payment review previews protected
source facts, Due defaults and selected Paid confirmations. Title/repeated-header
rows remain staged for explicit exclusion; combined identities need clarification.
A separate reviewed correction supports existing-seat renaming and timing edits,
retains identity/history, and revalidates drafts without replacing the executor.

New onboarding asks for the library/centre name as `Branch.name`. The optional
parent `Organization.name` defaults to the authenticated signup name's workspace,
or `My workspace`. Existing records and frozen pending onboarding commands keep
their original meaning, hashes and trial rules. Branch/workspace settings explain
which name they change.

New `GUIDED_SETUP_V2` imports use one shared shell on Basic, Standard and Pro,
with Records, Timings, Seats and assignments, and Review and import. Existing
branch setup is immediately available. Explicit proposed seats, daily timings
and combinations remain in mapping JSON until reviewed CONFIG operations run.
Shared timing prices come from explicit setup entries, never individual fees.
Exact labels, unique explicit hours and complete component sets prepare supported
matches. Missing seating requires a choice or explicit individual/group deferral.
Assignment-only saves preserve unrelated source/financial holds. Current-month
anniversary billing, immutable plans, authorization and the durable execution
ledger remain authoritative. Earlier drafts kept their own editor until the
November 30 consolidation. See [implementation and validation](../redesign/owner-setup-import.md).

This supersedes the presentation described in the dated sections below for new
sessions only. No schema, dependency, environment or provider change is required.

## Guided import preparation — local, 2026-11-03

New marked sessions use a student help queue, grouped branch shift interpretations,
revision-fenced iterative preparation and current-month anniversary fees. The
existing JSON persistence, immutable plans and durable run ledger remain owners;
older drafts and running/completed plans retain their original policy. Gemini
receives only structural draft/answer context. Re-preparation can now produce
validated row-group shift proposals from opaque equivalence/answer bindings,
even when columns are already correct. Guided editors keep absent payment
amounts blank and retain explicit facts across fee/shift changes. See the [implementation and
validation record](../redesign/import-guidance.md). No schema, provider SDK,
pricing or Production environment change is included.

The guided presentation now uses named student cards and correction tasks, a
focused details/seating/fees dialog, and one immutable-plan financial review.
Outstanding, paid, waived, existing, future and held fee facts are separate.
Seating counts represent students rather than combined-access component links.
Preparation is offered only for unresolved columns or reusable confirmed meanings;
missing dates, payment facts and seat choices remain explicit owner decisions.
Results summarize successful session ledger operations and their original plans,
not live balances or a successful student operation treated as a payment success.
Remaining draft records retain a completion path even when the selected run
succeeded. Older sessions retain the compatibility wizard. See the
[workspace review and screenshots](../redesign/import-workspace-review.md).


## Guided onboarding and explicit trial tiers — local, 2026-11-02

The requested onboarding change replaces internal organization/shift terminology
with business/location details, physical seats, editable daily timings and
student fees, a real Basic/Standard/Pro trial choice, and a final review/import
choice. Business type is absent from the new wizard; its stored field and V1
compatibility remain. One session starts with an unanswered fee, combinations
are opt-in, and no unfinished fee becomes an implicit zero. Timings and seat
labels use the existing validation/allocation owners. Row errors and the
wizard are translated in English, Hindi and Hinglish.

`OwnerTrialGrant.trialPlan` records the chosen tier. The additive migration
defaults all historical grants to Standard without interpreting post-trial
preferences or changing dates. New explicit-tier commands use V2 hashes; saved
V1 commands retain their exact identity and Standard promise. Owner locking,
single-organization creation, one lifetime trial and account-scoped recovery
remain. No provider authorization/subscription is created by trial selection.

Basic now shares the import capability and existing import screens with
Standard/Pro through its own workspace shell and Students navigation. Server
tenant, permission, writability and import mutation limits apply;
attendance, staff, analytics, AI and WhatsApp boundaries are unchanged. Basic
trials actually select the simple workspace; other tiers select the full one.
This supersedes the older Standard-only trial and premium-import descriptions
below. Local evidence and release/rollback requirements are in the
[onboarding implementation record](../redesign/onboarding-experience.md) and
[production runbook](../production-runbook.md). No production release is implied.

## Homepage plans and public translations — local, 2026-10-31

Home now reuses `LandingPricing` summary cards for Basic ₹99, Standard ₹299 and
Pro ₹499 per billable branch per month. Each card uses the shared catalogue and
existing plan-selection flow; the full comparison stays on `/pricing`.
`/#pricing` targets the new section rather than the footer link, with one ID.
The shared pricing grid fits columns to available width, including browser zoom.
Public Hindi/Hinglish entries now cover spreadsheet import and organization-wide
branch pricing. A regression check covers dynamic catalogue labels and WhatsApp
availability notes. Features and FAQ retain the same commercial facts. No billing
policy, schema, provider configuration or production deployment changes.
Local validation and remaining release conditions are tracked in the
[three-plan audit follow-up](../audits/three-plan-system-audit-2026-10-31.md).

## Authenticated Basic integration — local, 2026-10-29

The approved cream/forest Basic interface is now implemented in components/basic
and styles/basic-product.css on codex/basic-workspace (baseline 22d1d09).
Overview, Students, Seats and Fees use the existing authenticated branch routes,
student/allocation/payment services and operational records. Basic has independent
admission, edit, seat, payment and setup forms; it does not render Standard forms.
Profile-only edits preserve existing shift-linked fee pricing; deliberate fee
changes use the existing manual-price service rules.
The shared organization, personal Account and central subscription Billing remain
separate destinations. Standard/Pro retain the full workspace.

BranchAccessProvider supplies one identity/branch-bound server access snapshot.
Effective organization access, including trial/grant/read-only rules, chooses the
workspace; selected plans and URL flags cannot choose it. Access errors block
interaction; navigation and presentation changes retain unsaved student drafts
and frozen recovery requests without dispatching them. Account return destinations
are checked against the authorized workspace directory.

AccessPolicy now checks the full-workspace requirement on interactive attendance,
imports, dashboard tasks/follow-ups, renewals and reports. Basic student fees,
allocation, setup and exact read-only receipt recovery remain available under
existing object permissions and writability rules. Existing richer-plan history
is preserved. No new schema, subscription state machine, provider integration or
production configuration is introduced. The preview defaults to an organization-
wide plan; mixed branch plans are explicitly a future-only scenario.

The dated prototype/scaffold sections below are historical. Current local evidence,
review scope and remaining release gates are in the
[Basic integration review](../redesign/basic-integration-review.md). Local checks
are not production release or a claim of owner approval of the final integration.

## Basic preview reconciled with merged main — local, 2026-10-29

The isolated uncommitted Basic workspace is now based on 22d1d09, after the owner
merged PR #284. Its approved four-area design remains independent; Standard/Pro
reuse the merged full screens. Preview Account adopts main's separate personal
page and permitted originating-workspace return. Recent students and renewals
fixture projections support the restored dashboard cards without real API calls.
Main's billing/history, AI retirement and access protections remain in place.
See the [updated preview review](../redesign/organization-branch-preview-review.md)
for test evidence and limits. Mixed branch plans remain a simulation; production
integration, visual approval of this extension and release are separate.

## Billing PR integration with main — local, 2026-10-28

PR #284 incorporates main at `5b1af1b` (navigation restoration and audit
closeout) while retaining the three-plan catalogue and dedicated Billing route.
Organization Settings retains branch removal/undo controls; complete invoice
and subscription-history browsing is available from Billing. History renders
Standard and Pro using the shared catalogue. Retired AI Messages stays retired;
plan copy describes AI reports only. The one-owned-organization rule and new
transaction/access checks from main are preserved. The separate unfinished
Basic workspace prototype is excluded from this PR update.

This integration adds no schema, dependency, environment or cron change beyond
the two existing branches. The existing three-plan cutover and Vercel Pro release
holds remain. See [merge verification](../audits/billing-pr-main-sync-2026-10-28.md).

## Remaining audit closeout — local implementation, 2026-10-25

This domain change supersedes the API/service and additional-organization
exceptions in the dated UI-only section below. One owner can create one owned
organization. The existing owner-row lock serializes all keys; valid retained
receipts replay before the limit is checked. Staff memberships and all existing
multi-organization records and authorized discovery remain available.

Seat changes use immutable actor/branch/key command receipts committed with
the replacement allocation. A lost-response retry resolves that outcome and
returns current active allocations; it cannot repeat ended source IDs. A later
move is reported explicitly before any fee adjustment. Admission recovery reuses
the saved student and freezes its persisted shift/fee choice while allowing a
different seat. Receipt screen/PDF dates share India calendar formatting.

Membership terms support reasoned correction, voiding a recording error,
cancelling a genuine upcoming membership, and recording a genuine early end.
Revision checks and serializable overlap checks protect concurrent changes.
Append-only revisions retain before/after evidence; migrated terms have an
honest baseline with unknown original author. These actions never change fees,
allocations, attendance, student status or SaaS access. Owner billing settings
offer complete keyset-paginated invoice and subscription-history browsing.
When a terminal term change removes its Manage term action, keyboard focus
returns to that term's History action after dialog cleanup removes background
inertness, without changing normal dialog return focus.
The native public Resources menu also preserves a user-opened menu through initial
hydration; pathname changes still dismiss it. Browser coverage delays JavaScript
to exercise that boundary before checking keyboard and route-change behavior.

Unused organization trends are authenticated 410 tombstones; the supported
snapshot remains. Branch trends are recalculated from mutable current records,
and organization snapshots include archived branches. Both limitations appear
in the UI; no historical snapshots were invented. AI Messages read/generation
contracts and unused generator/callers are retired. Historical drafts and lease
rows remain; AI Reports retain their publication fences.
Home, Features, Pricing, FAQ, fee-reminder examples and Terms no longer advertise
AI message drafting; Privacy describes retained historical drafts. These are
factual wording corrections within the existing public layouts and translations.

Student admission/profile/status and shift create/edit now recheck policy and
writability inside serializable writer transactions. Real PostgreSQL tests
reproduced and cover overlap and pre-transaction revocation/archive races;
deactivation/allocation's tested interleaving was already protected. This is
not a claim of universal commit-time permission revocation across all writers.
Staff removal/permission updates resolve their cold messaging dependency before
opening the bounded transaction, then recheck staff-management access inside it.
This prevents module loading from exhausting the transaction deadline while
retaining recipient invalidation and existing timeout limits.
See [closeout evidence](../audits/audit-closeout-2026-10-25.md) for final local
validation, migration handoff and remaining product/external boundaries.

## Owner UI correction — local implementation, 2026-10-23

The owner clarified that standalone AI Messages is retired and the current UI
supports one organization per account. This supersedes the AI Messages and
additional-organization navigation restoration below. The legacy page redirects
to Follow-ups; its search, dashboard shortcut and UI upgrade policy are removed.
Existing API/services and stored drafts remain outside this UI-only cleanup.

Organization/branch headers display the current organization once and offer
branch switching only. Personal Account settings has no workspace selector.
Account settings stays in the header. Branch navigation ends with an owner-only
Workspace section containing Back to organization; the botanical artwork is the
last sidebar element. Organization/account sidebars and completed onboarding no
longer advertise another organization. A sole organization opens directly from
`/org`; legacy multiple-record discovery remains readable as a compatibility
case. Account settings retains Profile, Preferences, Workspace defaults and
read-only System Info. It omits old access-link cards and the redundant outer
sidebar; a visible desktop/mobile return link goes directly to its originating
workspace. Return hints allow only internal branch/organization paths and do not
authorize access. Direct visits use the authorized directory as a fallback.
Mobile navigation uses the desktop menu styling and Lab Lords wordmark inside
the existing focus-managed drawer, with 44px links and no duplicate language row.

The owner's 24 October brand correction removes the obsolete `.in` suffix from
the shared branch sidebar. Desktop and mobile now use the landing-page name,
Lab Lords; the organization logo already uses that name. Public page copy and
feature claims do not change.

Cold route loading and initial authentication-readiness screens use the selected
light canvas. Cookie consent composes AppPanel and shared action styling while
preserving consent storage, accept/reject behavior and analytics gating. There
are no schema, migration, package or saved-environment changes. The service
contract still permits additional organization creation; enforcing one organization
server-side is a separate domain change, not implied by this presentation pass.

## Restored feature navigation — local implementation, 2026-10-22

The selected UI now exposes AI Messages, Dashboard setup, account settings,
organization return, another-organization setup, WhatsApp, import and draft
shortcuts, recent enrollments and exact overdue fee review. Search uses the same
view permissions as its destinations and opens admission correctly. Organization
overdue and billing-return links target their supported queue/anchor.

The existing dashboard notification service again includes unassigned active
students, full/near-full shift capacity and active staff invitations, each behind
its independent permissions and applicable entitlement. Activity carries record
IDs into authorized destinations. A new read-only dashboard attendance-gaps route
pages all current agreed-expectation gaps using the original attendance predicate.
Follow-ups supports phone search; Follow-ups and Renewals apply changed route
filters while preserving open edits.

Owner organization settings now calls the existing branch billing-removal and
undo APIs through explicit review and persisted request identity. Import Assistant
exposes existing saved-recipe deletion through confirmation. WhatsApp initial
failures show retry states while explicit rollout-disabled responses stay hidden.
The [restoration review](../redesign/navigation-restoration-review.md) maps all
20 audit findings to these changes and records local validation. Schema,
migrations, dependencies, saved environment files and provider activation are
unchanged. A fresh isolated local database and development Clerk sessions now
support desktop and phone-size owner review. Full repository and browser test
results are recorded in the review; external business-provider behavior and
production release remain unverified.

The subsequent desktop/mobile repair adds organization identity readiness before
mounting mutable forms, matching the branch shell. Dialogs prefer the close
action unless a workflow supplies its own initial-focus target. Workspace
selectors retain their compact desktop appearance and use 44 px touch controls
on smaller screens. Trial-banner contrast, the specific oversized-import error
and singular/plural queue confirmations are corrected. The Clerk account control
is isolated from unrelated shell refreshes. Mobile search keeps keyboard movement
inside its existing dialog instead of opening a second desktop search, and import
mapping controls identify their source columns in every layout. Browser fixtures now use
authorized synthetic organizations and current response/accessible-name contracts;
server scope, billing commands and provider gates are unchanged.

The nested `app/branch/[branchId]/loading.tsx` now reuses `RouteLoading` below
the persistent branch workspace shell. Leaf-page loading is contained inside
that shell so it does not hide navigation or its open overlays and discard
keyboard focus. Six mobile diagnostic repeats passed after this repair without
retries or connected-control hidden-ancestor events. The final complete
desktop/mobile browser suite passed 255 cases with 39 conditional skips, zero
failures and zero flaky cases; see the restoration review for the full matrix.

## Organization-connected Basic preview — 2026-10-28

The owner approved the narrowed Basic design. The isolated Vite harness now
connects it to a shared organization entry and central mock Billing, with a
consistent branch selector, identity/branch-scoped session fixtures, navigation
guards and English/Hindi/Hinglish support. Basic keeps its dedicated four-area
UI; Standard/Pro mount existing full components. This organization journey is
ready for visual review, not integrated into production.

The architecture inspection confirms one organization subscription/plan and
quantity-based billing, not independent branch plans. No schema or billing
semantics were changed. See the [preview report](../redesign/organization-branch-preview-review.md)
and [compatibility brief](../billing/branch-plan-compatibility.md).

## Basic workspace — narrowed prototype, 2026-10-28

The owner rejected reuse of Standard screens/forms and explicitly superseded
the earlier all-core-modules requirement. Basic's review scope is Overview,
Students, Seats and Fees, with only necessary setup/account/subscription access.
The standalone Vite prototype in tests/application-design-pilot/basic-prototype
now owns these screens and the add-student → seat → fee journey at plan=BASIC.
Its synthetic fixtures require no database, sign-in or provider. The owner has
approved this design; the organization extension above adds tab-session
persistence. Integration with domain services remains separate.
See the [current review packet](../redesign/basic-prototype-review.md).

The prior implementation below is retained uncommitted for history and is not
the approved product. Its tests do not establish acceptance of the new design.

## Earlier Basic workspace implementation — superseded design, 2026-10-28

`codex/basic-workspace` is based on billing revision `c63fb1f`; PR #284 is not
assumed merged. Basic uses the landing hero's simple overview/navigation and
scoped shared controls. Standard, Standard trial and Pro keep the full workspace.
`BranchAccessProvider` supplies one server-derived access snapshot to the shell,
billing banners and capability hooks. Selected plans and preview parameters do
not select the production interface. Polling (30 seconds while visible), focus,
billing events and known effective dates refresh access. Server mutations retain
the existing independent authorization and writability checks.

Core pages remain mounted across plan changes, preserving permitted drafts.
Account/branch identity changes and explicit membership loss clear records and
drafts. Transport errors retain drafts behind a blocking retry dialog. NONE with
READ_ONLY renders a recovery-oriented simple shell without granting writes.
Basic overview uses existing dashboard and shift/multi-shift seat-map services;
no hidden premium dashboard is mounted. Billing retains its single management
flow, with static workspace previews and capability-specific downgrade copy.
No schema, price, entitlement, provider, migration or production setting changed.
[Local verification and review evidence](../redesign/basic-workspace-review.md)
remain separate from owner review and release.

## Three-plan catalogue — isolated implementation, 2026-10-23

The working tree uses BASIC 99 / STANDARD 299 / PRO 499 INR per active branch/month.
Release is prepared for PR review and remains undeployed, with a guarded empty-ledger migration
and separate TEST/LIVE v2 provider mappings. See [cutover and evidence](../billing/three-plan-cutover.md).


Shared branch capability denial copy now names Pro for WhatsApp and Standard
for staff, analytics and AI, including owner/staff Hindi and Hinglish messages.
The release inventory supplies a read-only aggregate precondition report; the
owner-managed Pro upgrade and all Production/Live cutover gates remain outstanding.

## Dedicated billing and recovery — local implementation, 2026-10-22

Owners manage SaaS billing at `/org/[orgId]/billing`: current access, Basic, Standard and
Pro comparisons, Razorpay authorization/recovery, scheduled changes,
cancellation undo, invoices with cursor pagination, and subscription history.
Organization Settings retains workspace configuration and links to Billing.
Legacy Settings billing queries and anchors forward without losing the selected
plan or return path. Shared feature gates refresh from server entitlement after
billing changes; stale responses cannot overwrite a newer scope or refresh.
The summary distinguishes the canonical billed plan from effective feature access
during a complimentary replacement grant. An authenticated subscription during an
active owner trial exposes the existing confirmed cancellation flow before the
first plan charge, preserving the original trial end date. Billing summary and
payment-method labels use the English, Hindi and Hinglish interface boundary.

Successful scheduled-undo and exact-settlement recovery now confirm the matching
durable provider-action receipt in the same transaction as the domain outcome.
This permits later changes while retaining independent unresolved cancellation
or replacement fences. Reconciliation also repairs matching receipts left behind
by an older successful adoption. Receipt confirmation handles a concurrent
ADMITTED-to-UNKNOWN transition and rolls back adoption if ownership changed.
The owner Retry entry point routes uncertain scheduled undo through its own
provider-read-only recovery path; recovery does not replay queued mutations.

Razorpay invoice reads now paginate completely and fail closed on incomplete,
duplicate, foreign or bounded-out histories. Replacement discovery checks exact
cycle count, quantity, offer absence and explicit zero prior charges. Authorization
expiry rechecks uncharged provider/local state under its lease before cancellation.
Local/unrecognized deployment environments reject LIVE mode. Pricing, plan
entitlements, trial rules, callback/webhook verification and commercial evidence
requirements are unchanged. See the [verification report](../audits/billing-recovery-2026-10-22.md).
Real Test checkout exposed a payment-response contract mismatch: Razorpay may
omit `payment.subscription_id`. Settlement now accepts that absence only when
the fetched invoice binds the exact payment and authorized subscription in both
directions; an explicit conflicting identity still fails. All remaining frozen
commercial terms and captured-payment checks remain mandatory.
Future-start Test authorization also exposed Razorpay's auto-refunded INR 5
verification token. The exact fully refunded card/UPI token can establish only
authorization for an authenticated, uncharged candidate with unchanged future
terms and complete empty invoice history. Signature verification now records
the exact callback pair in the scoped append-only service audit before provider
reads, allowing later reconciliation without treating browser payment hints as
proof. Pre-fix quarantines without that proof remain held. Paid cutover still
requires exact captured invoice evidence.

The real Test account also rejected a plan update on a domestic-card mandate.
Stored `CARD` identity does not establish international-card update eligibility,
so the October Workspace V2 implementation routed card plan and quantity
changes through explicitly authorized replacements for all stored cards; it does not relabel their payment method or add a provider
capability field. Card-only Checkout can authorize a replacement card with the
multi-method flag off. In the October model, UPI/eMandate replacements and
proactive payment-method switching required the flag. Branch agreements use it
only to select the methods offered in Checkout. Unknown methods remain blocked. Existing
provider-scheduled updates retain their exact undo and recovery paths.
The Billing confirmation explains the new authorization and safe-cycle timing;
returning a Checkout payload does not itself grant access or mark the new plan
paid. Retry consumers also reopen a reusable Checkout nested in the owned
operation response, preserving the same candidate and change identity. The
complimentary-access notice requires the matching recorded grant, no revocation
or quarantine, and current server entitlement; candidate status alone is not
an access claim. Pending trial branches share retry/discard guards with paid
branch changes, and uncertain candidate creation cannot be locally abandoned.
For an unpaid future-start source, the replacement preserves the original start
and trial dates and requires the existing safe lead time. After the undo window
closes, exact candidate authorization can permit immediate retirement of the
still-unpaid authenticated source only after fresh provider and local evidence
proves matching future terms and no charges or invoices. Paid sources keep the
cycle-end path. Both paths retain durable cancellation admission, read-only
recovery after ambiguity and the separate exact-paid promotion requirement.
Confirmed immediate source retirement is retained during subsequent access reconciliation using the exact scoped confirmation/recovery audit, so it does not revoke an activated branch. Terminal state or admission alone does not resolve uncertain cancellation.
This work is isolated on `codex/billing-recovery`; it is not a production release.

## Branch analytics payment boundary — local remediation, 2026-09-29

The interactive branch snapshot and payment trend separate general analytics
access from finance access. An entitled analytics viewer with an explicit
`view_payments` denial can still read student and seat analytics; payment-derived
amounts, counts and rates are omitted or denied server-side. The legacy
dashboard payment trend now checks payment-view access, while complete AI
reports retain their separate payment checks. Local unit and route regressions
cover the split; connected
role/database and browser verification remains pending. No schema or environment
change is needed for this boundary. The public report capability claims remain
accurate under the narrower permission rule, so Home, Features, Pricing and FAQ
need no wording change.

## Authenticated application presentation rollout — 2026-09-28

The selected dashboard and approved Students hierarchy are the visual foundation.
Local presentation migrations now cover A · Work queues (`f7f70d1`), B · Payments
(`b12befc`), C · Seats/Shifts (`e38a090`), D · Attendance (`c4a3e00`), E · Settings
(`21e1834`) and F · Reporting (`c39b252`), followed by G · Guided (`6dd008c`)
and H · Workspace (`8b69d4a`). The local integration check fix is `0973c71`.
The [migration ledger](../redesign/page-family-migration.md) maps each route to
its family and separates local evidence, owner presentation approval and release;
the [design source map](application-design-system.md) names shared and feature
presentation owners. The available A–F fixture packets are local visual evidence,
not proof of connected authorization, provider behavior or release.

The rollout composes semantic tokens, AppPanel, RecordList, compact tables and
feature-owned cards/overlays where each workflow fits. Settings and billing retain
their identity, permission and provider gates; queues and Payments retain due
arithmetic, command identities and receipts; Seats/Shifts and Attendance retain
capacity and confirmed visit semantics; Reporting retains authorized export
scope, document language and advisory AI boundaries. Guided imports and workspace
selection retain their tenant and recovery boundaries. No schema, environment,
provider or public feature/copy behavior is changed by this presentation work.
Family-specific owner review and production release remain pending.

## Batch 2 Tasks presentation — 2026-09-28

Tasks now composes the existing RecordList page/surface/states, compact DataTable,
panels and Dialog. A feature-owned mobile card presents title, assignee, due
date/state and update time. The source-work links and recent-activity view use
their existing authorized dashboard reads and recorded events. Manual task
create/edit, assignment, due-date and state requests retain their paths, bodies
and server authorization. No backend, schema, provider, Students, selected
dashboard or public presentation changed. The isolated fixture has 20 passing
browser checks across four widths and three languages; scoped dashboard
contracts/service/route tests have 26 passes, typecheck and scoped lint pass.
The connected runner could not start its exact disposable container because
Windows reserved its existing loopback port; connected Tasks claims remain
unverified until that target is available. See the [Batch 2 review](../redesign/batch-two-review.md).
Owner presentation review and production release remain separate pending steps.

## Batch 2 Staff presentation — 2026-09-27

Staff now composes the existing RecordList page/surface/states, compact DataTable,
quiet Avatar and compact panels/overlays. Its mobile cards retain identity/email,
role, access summary and added date. Role/invitation/override/removal commands,
validation and owner/entitlement/writability boundaries remain feature-owned.
Local verification: 15 fixture browser checks, 33 scoped service/route checks,
12 localization checks, lint/build and two actual connected checks passed. The
connected checks restore the synthetic member's access and language preference;
financial aggregates remain unchanged. Legacy Staff GET returns the same generic
500 for foreign and missing branch IDs; backend correction is outside this
presentation scope. See the Batch 2 review handoff when complete. Owner approval
of the reused Students hierarchy is separate from Staff review and release.
Staff is also enabled in the existing selected-theme route allowlist. Its shared
consumers passed 28 scoped checks and two unchanged Students narrow-screen checks;
tokens, primitive defaults, Students/dashboard code and public presentation are
unchanged. Historical screenshots are reused rather than regenerated.

## Shared selected presentation and Students family — 2026-09-27

The focused Students refinement replaces its four-box grid renderer with one
feature-owned `StudentRecordCard`: quiet initials, labelled name workflow entry,
separate 44px menu, all seat/shift pairs, primary due amount, secondary monthly
fee/paid values and joining metadata. The gallery imports this same renderer.
Edit opts into an integrated, wrapping language header and softer backdrop, with
primary Save / secondary Cancel. Default shared consumers and desktop table
composition remain compatible. No read, command, validation or financial rules
change. The owner approved this refined presentation on 2026-09-27 for Batch 2,
Staff then Tasks. That approval is distinct from local tests and production
release; this local migration has not been released. See the
[approval ledger](../redesign/page-family-migration.md) and
[focused evidence](../redesign/student-card-refinement.md).

The selected dashboard's recurring palette, compact panels/actions and font
roles now extend the existing semantic token and UI owners. Its full composition
and eight crops match the frozen `3d58864` fixture exactly. The real Students page
uses the reusable RecordList presentation, compact table/detail variants and
stable result-state regions. Existing admission, editing, consent, allocation,
attendance and financial command logic remain feature-owned. Latest-request
guards protect roster/supporting reads; branch/account identity clears local
state, while language changes retain drafts and command identity.

The existing isolated harness has a gallery importing these production owners.
There is no application gallery route, new API, dependency, schema or migration.
Public pages and their separate language/theme system remain unchanged. See
[shared presentation guidance](application-design-system.md) and the
[page-family ledger](../redesign/page-family-migration.md). This historical
foundation run migrated Students; Batch 2 advanced Staff and Tasks before the
later application-family rollout.

## Full selected dashboard implementation — 2026-09-27

The owner's new scope replaces the earlier dashboard-pilot composition limits
below. The branch dashboard now uses the full selected image composition and a
permission-shaped `DashboardService` aggregate. The additive operations include
explicit attendance expectations, independent membership terms, first-observed
occupancy history, manual tasks, focused fee follow-ups and persistent personal
notification acknowledgement. Existing collection, anniversary fee, attendance,
provider, localization and tenant boundaries remain authoritative; public pages
remain unchanged. Visual acceptance is reserved for the owner.
Renewal notifications link to the membership-terms setup section. The setup
section follows same-route query changes and keeps tab navigation in the URL,
subject to the viewer's existing permissions.
Attendance expectations and membership terms now page their records and active
student choices independently with full scoped totals. The student cursor uses
immutable ID order without placing names in URLs; a focused same-branch student
can be selected outside the current page. Save locks paging and selection until
the write and refresh finish. Separate live page requests are not one database
snapshot, so concurrent membership changes can change totals.

The chart shows current settlement of the selected month's due-date cohort;
cash collected this month is a separate measure. Historical occupancy begins
only at actual snapshots. See [dashboard operations](dashboard-operations.md)
for source definitions, authorization, sparse states and migration requirements.
The [local handoff](../redesign/reference-dashboard-handoff.md) contains the
native reference comparisons, connected preview instructions and exact checks.
The dated pilot sections below are historical records, not current design gates.

## Dashboard component reconstruction — 2026-09-25

The approval-gated dashboard pilot now has two source-backed Action Center
groups in one full-width low-count section, four distinct summary metrics, a
14-day actual daily-collections bar series with a seven-day filter of those
same observations, and independent billed/collected/outstanding facts. Current
shift allocation is an eight-bin scaled share per shift with exact counts;
attendance remains separate, and missing or zero-capacity shift data is not
presented as available seats. Upcoming fees and Follow-ups are semantic
desktop tables with compact mobile reflow of the same records. Activity shows
only actual recorded events, and the two secondary Quick Actions remain
capability-gated. The photo and quotations remain removed.

Only pilot presentation, localization strings, synthetic tests and visual
evidence changed. Existing authorized reads, tenant checks, monetary meanings,
payment idempotency/recovery, public pages, schema and environment did not.
See the [frozen component specification](../redesign/dashboard-component-spec.md)
and [native-scale target/render comparisons](../redesign/dashboard-component-evidence/README.md).
This direction still requires explicit visual approval before wider rollout.

## Dashboard reference geometry correction — 2026-09-25

The local dashboard pilot now uses a direct responsive grid for collections,
seating/attendance, the activity rail, and the two record worklists. At a 1440px
desktop viewport the dashboard-only sidebar is 232px, the main columns follow a
2 : 1.35 : 1 ratio, and the worklists begin within the first viewport. The
Action Center uses compact cards for the two supported priority groups, while
the four summary cards stay concise. Current slot allocation is visualized
from existing snapshot counts; the collections bars remain the authorized
14-day daily series. Phone layouts put worklists before supporting charts.
The DOM and keyboard order follow that responsive placement; keyed panels keep
fee selections through a viewport change. Missing shift-slot detail is shown
as unavailable, not inferred from physical-seat counts.

This is presentation work on the existing dashboard reads and actions. Source
meanings, tenant checks, permissions, language preferences, collection recovery,
and public pages are unchanged. The browser comparison, exceptions, and checks
are recorded in [the dashboard refinement](../redesign/dashboard-refinement.md).
The design remains local and approval-gated; it has not been rolled out.

## Dashboard-only operational refinement — 2026-09-23

The existing dashboard pilot now has one compact ordered Action Center, four
summaries, a 5/4/3 collections-chart/slot-attendance/activity grid, and upcoming fees
and follow-ups beneath the main panels. Mobile puts worklists before supporting
visuals. The daily chart differences consecutive all-time cumulative observations
from the existing authorized payment-trend endpoint; it does not split a monthly
total into invented bars. Longer definitions use accessible disclosures.
Monthly billing, collections and
all-period outstanding amounts are explicitly different. Slot utilization is not
physical-seat attendance; missing attendance is not inferred absence. All data
comes from existing authorized reads; no server/domain or provider behavior changed.

Confirmed collection refreshes the dashboard without remounting its receipt or
same-request workflow. Branch/user changes reset private state and cancel stale
publications; language changes preserve workflow state. The synthetic harness now
uses actual built fonts with browser glyph evidence and a four-viewport dashboard
matrix. No public copy or additional application route family was redesigned.
See [the refinement, metric definitions and evidence](../redesign/dashboard-refinement.md).
This remains local and approval-gated, not deployed or approved for wider rollout.

## Authenticated application design pilot — 2026-09-22

A local, approval-gated design pilot now applies the approved botanical public
identity to the branch dashboard, Students, Seats, and the shared collection
dialog only. Route-scoped tokens keep all other authenticated routes on their
existing theme, while an explicit dialog overlay class carries the same tokens
through the existing body portal. The branch sidebar uses task-oriented groups
on pilot routes and retains every route, permission check, entitlement lock,
owner return path, activation state, and billing/read-only banner.

The pilot also makes the dashboard Add Student action capability-aware, retains
student allocation projections after a scalar edit, removes student names from
allocation query strings, and clarifies partial-payment review, uncertain
same-request recovery, and immutable receipt presentation. Server-side tenant,
permission, seat/allocation, finance, receipt, and provider behavior is
unchanged. A Clerk/DB/provider-free component harness supplies visibly labelled
synthetic desktop/mobile and language evidence; it is not a production auth
bypass or connected-environment verification.

See [the implementation and approval note](../redesign/application-design-pilot.md).
The shared design is not approved yet, and no application-wide rollout should
start until explicit owner approval. This records local implementation only,
not deployment.

## Public proof and identity refresh — 2026-09-21

Home replaces its plan introduction with a labelled sample payment/receipt.
No customer aggregates, quotes or logos are published without public-use approval;
the small public-proof registry is empty and renders this product example.
`/#pricing` targets the footer Pricing link; `/pricing` and its actions remain.
Public wordmarks now read Lab Lords, with the existing approved symbol reused in
icons and sharing artwork. Page-specific metadata explicitly includes sharing
images/alt text, and Home has one WebSite node. The established routes, 18-entry
sitemap, retired audience notices and protected-route rules are unchanged.
See the [evidence and validation record](../redesign/public-proof-and-metadata.md)
and [rendered metadata audit](../redesign/public-metadata-audit.md). This describes
local implementation, not deployment or a changed Google display.

## Library-only public content correction — 2026-09-21

Current positioning is self-study libraries, study halls, reading rooms and
study rooms in India. The approved public wording and visual theme are retained.
Partial payments, receipts, follow-ups, supervised QR attendance and personal
English/Hindi/Hinglish choices now extend existing public content. Owner-confirmed
availability and read-only Vercel deployment evidence are recorded separately in
[public claims](../product/public-claims.md). This is not a fresh production smoke test.
The two older coaching/tuition URLs remain reachable with a library-focus notice,
`noindex, follow` and specific library/contact links. Current promotion and the
18-entry sitemap omit those two audience pages. Historical records below retain
their original dated scope. Runtime access, prices and entitlements are unchanged.

## Public marketing page completion — 2026-09-21

The local botanical public site now includes `/about`, `/faq` and
`/how-it-works`, with 20 public sitemap destinations. Features and Pricing
remain dedicated routes; Home has a shorter plan introduction. Navigation
adds a Resources disclosure and current-page indication while preserving
legacy homepage fragments. Shared FAQ answers connect the relevant pages.

Pricing and the comparison read `publicBillingPlans()` and retain internal
plan IDs and existing authentication-aware actions. The setup walkthrough
matches organization, first branch/seats/shifts, plan and import-choice order.
Contact handles prospective-customer questions; Support provides practical
help, existing policy guidance and the same email-draft bug-report mechanism
with native field validation. No contact backend was added.

The approved palette, fonts, assets, component conventions and motion remain.
Policy substance and dates are unchanged; policy sharing metadata is now
page-specific. Solution routes and SEO titles remain stable, with additional
illustrative examples and crosslinks. Unsupported new follow-up claims were
removed pending release evidence; attendance, receipt and newer renewal
workflows are not newly promoted. Authentication, tenancy, billing services,
schema, migrations and provider operations are unchanged.

See [audit, claim evidence and verification](../redesign/public-site-completion.md).
This records local implementation, not production deployment.

> Last verified: 2026-09-06 (release verification; older sections retain their original evidence)
>
> Repository anchor: consolidation through ac639e9; subsequent release verification is linked in the final dated update
>
> Scope: repository implementation only

This document is a durable orientation map for engineers and AI agents. It records what the repository implements at the anchor above, which surfaces are gated or incomplete, and where the authoritative evidence lives.

It is **not** a deployment record. The repository cannot prove which migrations have been applied to Preview or Production, which feature flags are enabled, whether provider accounts are ready, or whether scheduled jobs and webhooks are currently healthy. Verify those facts in the target environment before operational work.

### 2026-09-12: personal interface and document localization

The local implementation adds English, Hindi and Hinglish catalogs under
`lib/i18n`, used by operational screens and shared controls. Separate
`User.interfaceLanguage` and `User.documentLanguage` fields default to English
and use the existing current-user settings service/API. The preference provider
now sits below Clerk at the root and resets only on identity change; branch
navigation and language switching preserve active form and retry state.
Receipts retain the existing canvas/jsPDF snapshot renderer and use explicit
document language with grapheme-safe wrapping. The existing AI report download
and printable template use that same independent document preference; stored
AI prose is untouched. See [localization guidance](../localization.md) for the
glossary, boundaries and test surfaces.

The standalone AI Messages/reminder-generation page and generation-only controls
are explicitly excluded pending a separate retirement cleanup. No draft or AI
implementation is removed. WhatsApp automation, reminder and delivery controls,
AI reports and import assistance remain in scope. Provider templates and existing
message-language mappings are unchanged. This entry records local code only;
it is not evidence of a Production release.

The September 5 sprint adds replacement provisioning protocol version 2 using
existing billing-change fields and audit history. Provider intent and dispatch
are durable; uncertain creation recovery reads provider state without creating
or cancelling again. Source cancellation has a separate processing attempt and
immutable admission fence. Candidate reconciliation cannot resolve that action;
uncertain source outcomes use source-specific read-only recovery. Live checkout
retirement is held until provider terminality. Negative candidate lifecycle is
projected independently of paid evidence; HALTED remains recoverable, and source
cancellation requires fresh exact candidate evidence. Legacy cancellation now
uses durable operations and preserves client keys and customer history.
See [the execution checkpoint](hardening-sprint-2026-09-05.md).

Branch detail/settings staff projections now require the staff entitlement as
well as branch management permission. Complete AI reports require payment-view
permission, and navigation gates match the route. Daily analytics ranges are
validated in the route and all three helpers with a 31-point maximum matching
the existing UI presets.

The sprint also adds branch/kind AI ownership and sender/message receipt keys,
atomic draft replacement, full-day-aware creation validation, allocated-bundle
component protection and explicit import payment-method issues. The schema now
has 41 migrations; the new draft uniqueness preflight blocks historical
duplicates without deleting them. See the runbook for required writer drain and
rollout/rollback compatibility.

## Basic attendance — working-tree implementation, 2026-09-11

The branch Attendance page and Students Attendance & QR drawer now provide
daily marks, visits, overnight open-visit review, date-range history, reasoned
versioned corrections/voids and supervised staff QR scanning. Storage is four
additive attendance tables plus a student target in the existing AuditLog;
fees, allocations, membership, Renewals and Collections remain independent.
Normal operations use students permission; corrections also use manage_branch.
See the [feature contract](basic-attendance.md),
[verification record](basic-attendance-verification-2026-09-11.md) and
[runbook](../production-runbook.md). No Production migration/deployment is
implied by these implementation notes.

## Refresh contract

Architecture consolidation continues from `6ee00d0`. The next additive migration
extends branch FKs to payments, payment history, student fee sources, drafts and
bundle components; see [the outcome matrix](architecture-consolidation-2026-09-05.md)
for the broader A–F scope and incomplete outcomes. Prior hardening remains intact.

Refresh this snapshot whenever a change materially alters architecture, route or
service ownership, schema, external integrations, release gates, implemented
features, or known limitations. Re-inspect the relevant code, schema, migrations,
tests, and workflows; then update both the verification date and repository
anchor. Do not turn an environment or provider assumption into deployment truth.

## Product and architecture

Lab Lords is a multi-tenant SaaS micro-ERP for self-study libraries, study halls, reading rooms, and study rooms in India. It manages organizations and branches, students, seats and shifts, allocations, branch fee collection, staff access, analytics, AI-assisted review, data imports, and Lab Lords subscription billing.

The dominant application flow is:

```text
Browser page or component
  -> Next.js App Router API route
  -> Clerk session resolution
  -> owner/staff authorization
  -> subscription entitlement and writable-state checks
  -> domain service or deterministic analytics
  -> Prisma
  -> PostgreSQL
```

AI extends this flow; it does not replace domain services:

```text
Prisma-backed domain data
  -> deterministic analytics / validation
  -> deterministic risks, actions, and guardrails
  -> Gemini narrative or configured import mapping assistance (Gemini or OpenAI)
  -> sanitization and deterministic fallback
  -> persisted advisory result or reviewed import plan
```

Import Assistance V2 adds a durable execution path without moving business
truth into the orchestrator:

```text
Authenticated import start / confirmed immutable plan
  -> PostgreSQL ImportRun and deterministic ImportRunItem ledger
  -> Workflow 4.6 receives one opaque run ID
  -> bounded Workflow step claims at most 25 persisted items
  -> transaction-aware domain service rechecks authorization and writability
  -> business mutation and item success marker commit together
  -> redacted progress/results remain in PostgreSQL
```

Uploaded bytes, staged rows, branch configuration, complete mutation payloads,
and authorization conclusions do not cross the Workflow input/output boundary.

Razorpay webhook processing keeps public input and provider truth separate:

```text
Bounded raw bytes (512 KiB maximum)
  -> HMAC and payload hash over the exact bytes
  -> JSON parsing and atomic expiring receipt claim
  -> provider-authoritative reconciliation outside the claim transaction
  -> exact-token/attempt finalization
```

An unexpired duplicate is acknowledged as in progress without repeating
provider reconciliation. An expired receipt can be reclaimed, while the stale
processor cannot finalize or clear its successor's claim.

WhatsApp adds independently gated onboarding, template, outbox, and webhook
paths:

```text
Authenticated organization owner + one-time hashed connection intent
  -> short database claim/lease
  -> server-side Meta code exchange and provider-authoritative WABA/phone checks
  -> idempotent system-user and WABA-subscription reconciliation
  -> short lease-owned sender/audit finalization transaction

Owner-managed catalogue installation
  -> local provisioning claim commits
  -> provider lookup/create outside the transaction
  -> lease-owned provider-authoritative template/binding finalization

Authorized branch manual request or deterministic planner
  -> current student/payment/recipient/consent/template validation
  -> atomic outbox + frequency + estimated-budget reservation
  -> bounded dispatcher claim commits
  -> one approved Utility-template request outside the transaction
  -> lease-owned ACCEPTED/FAILED/UNKNOWN finalization

Signed webhook receipt
  -> durable receipt lease
  -> append-only status event / timestamp-safe projection
  -> exact STOP opt-out and future unsubmitted-message cancellation
```

Meta calls never run inside a domain transaction. Ambiguous message acceptance
becomes `UNKNOWN`, keeps estimated budget committed, and is not retried
automatically. Repository capability is not deployment readiness: all new
provider/planner flags fail closed and no real customer operation is verified.

### Declared runtime

The versions below come from `package.json` at the repository anchor:

- Next.js 16.2.5 with the App Router
- React 19.2.6 and TypeScript 5
- Tailwind CSS 4 and shared CSS design tokens
- Prisma 7.8 with PostgreSQL
- Clerk through `@clerk/nextjs`
- Google Gemini through `@google/genai`
- OpenAI Responses through the server-side import REST client
- Razorpay through the repository's server-side REST client and hosted Checkout script
- Vercel Workflow 4.6.0 through `workflow`, with Next.js integration and a
  PostgreSQL business ledger
- Vitest 4.1 and Playwright 1.62
- pnpm as the package manager

Prisma connects with `@prisma/adapter-pg` when `DATABASE_URL` is a normal PostgreSQL URL. It uses Prisma Accelerate when `ACCELERATE_URL` is set or the database URL uses the `prisma://` scheme. Application code must use the shared client in `lib/prisma.ts`.

## Identity, tenancy, and authorization

Clerk is the identity provider. `proxy.ts` protects authenticated page families
such as `/account`, `/app`, `/branch`, `/onboarding`, and `/org`. API routes are
included in the middleware matcher but are not covered by `isProtectedRoute`.
User-facing API handlers call `getSessionUser()` and enforce authorization;
machine-owned cron routes instead verify `CRON_SECRET`, Workflow's internal endpoint
uses the framework-controlled provider boundary, and the Razorpay webhook
verifies its raw-body signature before processing. The public Meta endpoint at
`/api/whatsapp/webhook` is also deliberately outside Clerk: GET uses Meta's
bounded verification challenge, and POST verifies HMAC-SHA256 over untouched
bounded raw bytes before parsing or storing receipt metadata.

`lib/auth.ts` maps a Clerk identity to the local Prisma `User`:

- first by unique `clerkId`;
- then, for legacy/seeded users, by normalized primary email;
- otherwise by creating a new local user;
- with unique-constraint handling for concurrent first requests.

The tenant hierarchy is `User -> Organization -> Branch`:

- an organization has one owner;
- operational records belong to a branch directly or through a branch-owned relation;
- staff membership is branch-specific and has role `MANAGER` or `STAFF`;
- organization owners are implicitly allowed for their own branches;
- staff permissions come from the role matrix plus optional per-action overrides;
- subscription entitlements can further restrict staff management, advanced analytics, and AI;
- mutation routes must also respect organization access mode and branch billing state.

Normal application queries and services enforce tenant isolation, but the schema
does not define PostgreSQL row-level security or composite same-branch foreign
keys for every related record. Organization owner details, settings, branch
lists, and subscription-billing entry points use a combined organization/owner
lookup and one typed generic not-found response before loading billing state.
Some unrelated ID-first mutation paths still distinguish an existing foreign
record from a nonexistent record. Every read and mutation must therefore
preserve explicit organization/branch scoping, and uniform generic tenant-safe
not-found behavior remains a required target outside the corrected owner and
billing boundary.

## Domain model

`prisma/schema.prisma` is the database contract. The main model groups are:

- Identity and tenancy: `User`, `Organization`, `Branch`, `Staff`, `StaffPermissionOverride`, `StaffInvite`.
- Operations: `Student`, `Seat`, `Shift`, `MultiShift`, `MultiShiftComponent`, `SeatAllocation`.
- Branch fee collection: `Payment`, immutable `PaymentResolutionEvent`, and
  `AuditLog`.
- AI: `BranchAIReport` and `MessageDraft`.
- Imports: `ImportSession`, `ImportRow`, `ImportQuestion`, `ImportCommit`,
  `ImportRowEvaluation`, `ImportPlan`, `ImportRun`, `ImportRunItem`, and
  `ImportRecipe`.
- SaaS billing: `BranchBillingAgreement`, `OwnerTrialGrant`, `SaasRazorpayPlan`, `RazorpayPlanProvisioning`, `BillingOffer`, `OrganizationOfferGrant`, `OrganizationSubscription`, `OrganizationBillingChange`, `OrganizationBillingChangeAudit`, `OrganizationSubscriptionInvoice`, `OrganizationSubscriptionHistory`, and `RazorpayWebhookEvent`.
- WhatsApp: organization-owned `WhatsAppSender`, leased connection and template
  provisioning state, branch settings/rules, provider-authoritative templates
  and managed bindings, current and append-only consent, explicit student
  recipients, manual-send requests, one durable `WhatsAppMessage` outbox with
  payment-source joins and append-only events, leased webhook receipts, and
  append-only audit evidence.

Two payment domains must not be confused:

1. `Payment` represents fees owed by a student to a branch. It has `DUE`, `PAID`, and `WAIVED` states.
2. `BranchBillingAgreement` identifies the branch buying a Lab Lords plan. Its `OrganizationSubscription` rows and related invoices record its Razorpay charges. Historical aggregate records retain their original scope.

## Implemented product surfaces

### Workspaces and onboarding

- Clerk-backed sign-in and sign-up are wired.
- Workspace routing chooses between onboarding, an organization workspace, or the most relevant staff branch.
- Onboarding creates the owner profile update, organization, first branch, shifts, optional multi-shifts, seats, and owner staff membership in one Prisma transaction.
- Onboarding creates BRANCH_V3, the first branch agreement and its selected
  future plan in the setup transaction. An eligible owner receives the single
  30-day trial. The old organization-only POST returns `410 ONBOARDING_REQUIRED`.

- Onboarding requires an owner-bound UUID request key and freezes the validated
  setup command in account-scoped browser storage before dispatch. The service
  serializes an owner's commands and commits an `OnboardingRequest` receipt with
  the new workspace. The receipt stores a versioned canonical hash and result
  IDs, not the request body; matching retries return only the original linked
  IDs. An owner with an existing organization can add branches there. A
  second onboarding key cannot create another workspace or renew the trial.
  Restrictive receipt relations preserve the original result across archival.

Authoritative code: `lib/auth.ts`, `lib/workspaceRouting.ts`, `services/user.service.ts`, `services/onboarding.service.ts`, and `app/api/onboarding/route.ts`.

### Branch operations

- Student create, import, update, status changes, fee-source links, billing start date, and paginated listing are implemented.
- Student deactivation offers KEEP by default; paid and waived resolutions appear
  only when the viewer has their respective fee permissions. The server still
  checks those actions and branch writability for each status command. Staff
  review the balances again if a fee was added or its remaining amount
  changed. Recording a missing earned fee on departure also requires permission
  to generate fees.
- Leaving ends enrollment and seat assignments. On a student's return, staff enter the
  actual rejoining day and see the first new fee date before confirming. Basic
  and full student views can open the enrollment history on the same record.
- Seats can be created individually or generated from a numbering configuration.
- Branches have primary shifts and composed multi-shifts.
- Allocation capacity and picker maps omit retained MultiShifts with inactive,
  foreign, missing, or incomplete component sets; management can still see
  those bundles for repair and historical fee links.
- Shift deletion is soft deletion and requires an explicit resolution for affected allocations.
- Shift deletion shares the allocation writer's serializable/retry protocol.
  Targets must be active in the source branch; manual assignments must exactly
  cover the current active source rows. Ending/reallocating a bundle component
  ends its active siblings for that student and seat before any replacement.
- Seat allocations preserve history through `startDate` and nullable `endDate`.
- Allocation history groups bundle components by bundle, student, seat and
  exact assignment period, so later assignments and same-name students remain
  distinct in both grid and table views.
- Allocation writes use serializable transactions with retry handling and validate branch ownership, active student/shift state, exact conflicts, and time overlaps for both the seat and student.
- Allocation student/seat/shift/MultiShift links additionally use branch-scoped
  composite foreign keys, backed by the explicit allocation `branchId`.
- Releasing one allocation belonging to a multi-shift releases the complete related bundle.
- The change-allocation dialog treats a successful seat/shift move as committed even
  if its optional student fee PATCH fails. It keeps a fee-only retry available,
  refreshes allocation rows, and hides fee controls from allocation-only staff.
- The allocation picker reads only active same-branch student IDs and names
  under allocation permission; full student-directory and optional fee-profile
  access remain independently permission-gated.
- Student creation and its optional admission payment are atomic, but an
  optional initial seat allocation runs afterward. Allocation failure leaves
  the student and admission payment committed.
- Branch search, settings, dashboards, notifications, and workspace switching are wired to real API routes.

Authoritative code: `services/student.service.ts`, `services/seat.service.ts`, `services/shift.service.ts`, `services/multiShift.service.ts`, and `services/seatAllocation.service.ts`.

### Student fee collection

- Monthly and admission payment records are implemented.
- Monthly catch-up and replay use typed
  `(studentId, type, periodStart)` uniqueness plus duplicate skipping. Admission
  and the first monthly cycle can safely coexist at the joined-date
  `periodStart`, while a second monthly row for the same cycle remains blocked.
- Paid and waived mutations are server-confirmed and paid/waived status is not inferred by the client.
- Current transitions are not terminal: the service permits `PAID -> WAIVED`
  and `WAIVED -> PAID`, and a waiver retains earlier payment metadata.
- Each real transition to `PAID` or `WAIVED` appends an immutable payment
  resolution event in the same transaction as the payment mutation and existing
  audit. Events snapshot the trusted payment and actor/source context; repeated
  target-status commands create no event, and later corrections preserve every
  earlier event. The ledger begins with this migration and does not invent
  events for historical resolutions.
- Marking paid records the method/reference, writes an audit entry, and removes obsolete AI message drafts for the student.
- Current organization grace controls the overdue classification of open fees
  in lists, dashboards, reports, analytics and past-due reminders. In the
  Overdue queue, age starts at one on the first day after grace expires.
- `/api/cron/payments/daily` requires `Authorization: Bearer <CRON_SECRET>`.
  It generates dues for active students in operating branches, including
  temporarily read-only branches, and checks the effective closure deadline
  after acquiring the branch lock. A replacement subscription becoming current
  preserves the day branch access was restored.
- The branch payments page fences tab/month/deep-link reads and pagination by
  active query and request version, so obsolete responses cannot replace the
  current rows, counts, cursor, loading state, or error.

Authoritative code: `services/payment.service.ts`, `analytics/payment.analytics.ts`, and the payment API routes.

### Staff and access control

- Owners, managers, staff, role defaults, per-user permission overrides, and entitlement-aware access are implemented.
- Staff invitations use unpredictable email-bound tokens containing an email hash and random secret; the email hash is checked at acceptance.
- Invite creation, listing, acceptance, expiry, and revocation are implemented.
- Server-side authorization remains authoritative; client capabilities only control presentation and recovery links.
- `view_whatsapp`, `send_whatsapp`, `manage_whatsapp`, and
  `receive_whatsapp_reports` are overridable branch actions. WhatsApp actions
  also require the internal
  `WHATSAPP_AUTOMATION` entitlement, which is present only on explicit `PRO`
  in catalogue v2 and absent from BASIC, STANDARD and normal Standard trials. PR2 defines `send_whatsapp` for forward-compatible RBAC;
  it does not expose a send route.

Authoritative code: `services/staff.service.ts`, `services/staffInvite.service.ts`, `services/staffInviteSecurity.ts`, `lib/branchCapabilities.ts`, and `app/api/branches/[branchId]/access/route.ts`.

### WhatsApp managed Utility delivery, reports, and operations

The outbound workflows described below are paused in this release. The release hold takes precedence over operator flags for onboarding, manual queuing, sending, planning, health and maintenance. Signed inbound status and opt-out evidence still requires both integration and webhook ingestion controls.

The [13 November 2026 local audit](../audits/whatsapp-integration-2026-11-13.md)
adds current creator-permission checks before dispatching queued manual reminders
and service notices, and retains committed dispatcher counts on later batch
failure. Automatic due-today/past-due candidates and their source fingerprints
now consistently use fees remaining after collections and waivers, including
shared-phone groups. Branch controls expose unsaved drafts, discard, inline validation,
saved-state activation prerequisites and unassignment confirmation; disabling
delivery preserves an edited draft. Organization sender-read failures have a
separate retry state. These are local changes, not provider/release evidence.
The [14 November follow-up](../audits/whatsapp-followup-2026-11-14.md) fixes the
five remaining source discrepancies. Signed callbacks can bind a missing provider
ID using exact scoped correlation and replay orphan evidence without another send.
Rate-expiry maintenance advances across batches and shares incident identity with
dispatch while preserving historical branch scope. Health and onboarding final
writes conditionally fence their current, unexpired lease; losing that fence rolls
back the transaction. PR #295 review additionally corrected health claims to use
each sender's actual claim time rather than the batch start, preserving a full
two-minute lease for later senders. Dispatcher acceptance counts recognize the
same admitted attempt already completed by a matching signed callback, without
rewriting its status, budget or event history. This is local implementation and
verification evidence; provider readiness and deployment remain separate.

The working tree extends the PR2 sender foundation with a deliberately narrow
official Meta Cloud API delivery capability. It is repository implementation,
not evidence that any environment or provider account is ready.

- `lib/metaWhatsApp.ts` pins Graph API `v25.0`. The two PR3 provider writes are
  controlled creation at `POST /{WABA_ID}/message_templates` and one individual
  approved template at `POST /{PHONE_NUMBER_ID}/messages`. The client has no
  free-form, media, marketing, authentication/OTP, arbitrary-template,
  arbitrary-recipient, reply, credit-sharing, or provider-billing method.
- `lib/whatsappManagedTemplates.ts` defines a versioned deterministic catalogue
  for `en_IN` and `hi` only. Template creation hardcodes `UTILITY`, uses typed
  components and synthetic samples, and requires owner authorization plus the
  integration/template-write/mode/canary gates. Provisioning leases local work,
  queries before create, and reconciles ambiguous creation before deciding
  `UNKNOWN`; only an exact `APPROVED`/`UTILITY` provider template activates a
  binding.
- `WhatsAppStudentRecipient` proves which exact current normalized phone may be
  used for a student through an assigned sender. Individual and bounded bulk
  routes record versioned operational consent and mapping atomically. Existing
  consent starts `UNKNOWN`; phone change, inactivation, disable, and exact STOP
  update local mapping/future-message state without deleting history or calling
  Meta.
- Branch settings separate delivery, automation activation, deterministic stage
  rules, language/tone, local send time, frequency ceilings, configuration
  revision, and a monthly estimated budget. Existing branches remain disabled.
  Existing students are `LEGACY`; only prospective `MANUAL` enrollment is
  welcome-eligible, while imports are `IMPORT`. Disabling branch delivery
  atomically cancels safe unsubmitted manual and automatic rows and releases
  reserved budget; disabling automation cancels automatic rows only. Both
  preserve accepted/ambiguous history.
- Manual payment-reminder preview and commit accept payment identifiers rather
  than final delivery values. The server resolves tenant-owned payments,
  students, recipients, consent, approved binding, current amount/due date,
  grouping, typed variables, schedule, and configured estimate. A reminder
  covering several fees identifies the total and the oldest due date. Commit binds an
  idempotency key to the request hash and atomically creates the manual request,
  grouped outbox messages, `WhatsAppMessagePayment` links, frequency keys, and
  budget reservations; it makes no provider call.
- The bounded planner persists circular recipient and payment-event keyset
  cursors with the same transaction as its outbox reservations. Shared-phone
  recipient groups are never split across candidate construction; DUE counts
  select only whole groups whose complete source rows fit the per-run ceiling,
  and event cursors wrap so an ineligible fixed head cannot starve later work.
  Send-time source verification also fails closed if an exact source group
  exceeds either scan ceiling.
- The bounded dispatcher leases due outbox rows and revalidates current tenant,
  entitlement, writability, sender, mapping/consent, template, source,
  schedule/frequency, mode/gates, and reserved budget before setting
  `SUBMITTING`. It commits before calling Meta. A valid response requires one
  `wamid`; definite rate limits are bounded, definite rejection fails safely,
  and ambiguous timeout/network/`5xx`/invalid-success state becomes terminal
  `UNKNOWN` with no blind retry.
- Signed webhooks lease durable receipts, append deduplicated status evidence,
  retain seven-day orphan events that precede API finalization, opportunistically
  purge at most 100 expired orphans for the receipt's resolved senders, and project
  sent/delivered/read/failed without timestamp regression. Only bounded
  authoritative billable/category and recipient values are stored; provider
  pricing metadata is not an exact charge, so `actualCostMicros` remains null.
  Exact `STOP`/`LABLORDS_STOP_UPDATES` handles the full opt-out; exact scoped
  report commands affect report consent only. No raw body/text/error is stored,
  no payment is mutated, and no automatic reply is sent. Report confirmations
  retain and deduplicate by inbound provider message identity, so distinct
  messages from one phone remain ordered and independently processed.
- Student phone/inactivation and payment-resolution services reconcile only
  local unsubmitted delivery state inside their existing transaction when the
  delivery schema can exist. Payment transitions lock linked outbox rows,
  re-derive a still-justified grouped manual/automatic collection row around
  its remaining DUE sources while retaining one reservation, and cancel/release
  it when no complete valid candidate remains. Submitted history and unrelated
  later dues are untouched. These paths do not call Meta and do not alter payment
  identity, immutable resolution evidence, or allowed transitions.
- Daily branch and owner-only organization reports are deterministic aggregate
  snapshots, not generated prose. A subscription is self-service and becomes
  active only after exact signed `START REPORTS <code>` confirmation proves the
  current assigned sender/phone; plaintext challenges are returned once and are
  never persisted. Exact scoped `STOP REPORTS` and the managed reply pause only
  report consent, while existing full `STOP` retains its broader behavior.
- Report snapshots are immutable and hash-validated at dispatch. They contain
  bounded aggregate student, shift-slot, payment, dues, overdue, and WhatsApp
  outcome metrics calculated and labelled at one UTC transaction-snapshot
  `metricsAsOfAt`; no student, staff, phone, payment, seat, attendance claim, or
  variable branch list is rendered. Snapshot identity includes the scheduled
  cutoff, so same-cutoff subscriptions share one row and different cutoffs each
  receive an independent row/source/dedupe identity. Catch-up ends before the
  earlier of cutoff plus one hour or next local midnight; untrustworthy work is
  incident-backed and skipped before Meta. Branch reports use branch budget plus
  the automatic daily limit. Consolidated reports use a distinct organization
  report budget and are the only messages permitted without a branch.
- Typed service notices support only branch closure, changed hours, and
  maintenance windows. Copy, reason labels, languages, and variable contracts
  come from the managed Utility catalogue. Audience selection uses current
  active branch mappings and operational consent, deduplicates shared phones,
  contains no names, rejects more than 500 recipients atomically, and requires
  explicit estimate confirmation and full branch-budget reservation.
- The dispatcher retains one outbox and now selects a purpose-specific source
  verifier. Report/notice validation does not weaken collection validation.
  Live automatic work additionally requires the separate automation canary.
  The estimate rate card has a required UTC expiry and reservations/submissions
  fail closed when it is not yet effective or expired.
- Sender safety, operational incidents, provider-health reconciliation, webhook
  health, and cron-run evidence provide local containment and inspectability.
  Threshold breaches pause the sender locally; `UNKNOWN` remains terminal and
  never automatically retries. A durable pause-request/admission handshake
  blocks new calls and drains earlier admissions without putting Meta inside a
  domain transaction. Resume checks exact current queued bindings and templates
  required by enabled/configured functionality, not every optional language and
  catalogue key. Health work performs bounded provider reads only,
  and later valid signed status evidence may resolve uncertainty without a
  resend. Incident/job details are bounded and exclude recipient/content data.

The mutation paths are intentionally closed:

| Entry point | Local effect | External effect and authority |
| --- | --- | --- |
| Owner sender connection, registration, assignment, sync, disconnect | PR2 sender/template/audit state | Existing bounded onboarding mutations or provider reads; owner, entitlement, writability, onboarding flag, mode, and onboarding Live canary |
| `POST .../managed-templates/install` | Lease/provisioning/template/binding/audit state | The only new template mutation; owner plus template-write flag and delivery Live canary; query/reconcile before create |
| Recipient, settings, delivery, automation, and manual-reminder branch routes | Consent/mapping/settings/rules/manual request/outbox/budget only | No provider call; branch permission, payment permission where applicable, entitlement, writability, and tenant checks |
| Payment/student domain mutations | Refresh, cancel/suppress, or stale only eligible local unsubmitted recipient/message state | No provider call; existing payment/student transaction remains authoritative |
| Authenticated WhatsApp planner cron | Deterministic leases and automatic outbox/budget reservations | No provider call; planner flag plus tenant/entitlement/configuration eligibility |
| Authenticated WhatsApp report cron | Snapshot-first branch/organization report outbox and budget reservations | No provider call; independent report/planner flags, confirmed recipient, source authority, mode, and automatic canary |
| Authenticated WhatsApp send cron | Lease and final message/budget/event state | The only new message mutation; message-write flag, mode, delivery canary, and full send-time revalidation |
| User report/notice routes | Confirmation/subscription, immutable snapshot, typed notice, outbox, and budget state | No provider call; current tenant/permission/owner checks and explicit estimate confirmation |
| Authenticated WhatsApp health cron | Sender/template/safety/incident projections and bounded job evidence | Read-only Meta reconciliation only; independent health flag, mode, and health canary |
| Authenticated WhatsApp maintenance cron | Expiry, safe lease recovery, completion, stuck-work detection, and bounded retention | Local database work only; no provider call and no submitted-history deletion |
| Signed public webhook | Receipt/event/status/template/opt-out projection | No outbound provider or payment action; raw-byte HMAC, replay lease, bounded parsing |

Local Development and Vercel Preview accept `TEST`; Vercel Production accepts
`LIVE`; tests inject a fake provider. Integration, onboarding, managed-template,
message-write, collection-planner, report, report-planner, service-notice,
provider-health, operations-UI, and webhook flags all fail closed.
`WHATSAPP_LIVE_CANARY_ORG_IDS` gates Live onboarding, the delivery canary gates
Live template/manual message writes, and automatic Live collection/report work
requires membership in both delivery and automation canaries. Provider-health
reads have a distinct health canary. Empty or malformed lists enable nothing.
The utility rate, rate-card version, strict UTC effective time, and strict UTC
expiry are required for reservations and submission; they are never inferred
from Meta status metadata.

The organization WhatsApp panel adds managed-template installation, consolidated
report, organization report-budget, sender-safety, rate-card, incident, and
health state. Branch settings expose delivery/budget/rules/prospective automation,
self-service daily reports, typed service notices, and permitted operations.
Daily report panels load their own 20 most recent persisted message outcomes
after report authorization, scoped to the actor's subscription, tenant,
purpose, snapshot and provider mode. History exposes masked recipient and
delivery metadata, distinguishes accepted from delivered, and shows an
unavailable state on read failure.
Entitled branch WhatsApp viewers can enter a restricted WhatsApp workspace
without branch-settings or report-recipient permission. Its assignment response
projects operations and service-notice availability independently of reports;
the panel loads authorized incidents and notices even when report access is
denied or a report read fails. General branch settings still require branch
management permission, and the service rechecks notice writes and incident
acknowledgement server-side.
For an entitled organization owner, the sender projection separately exposes
operations availability and writable operations management. Organization
incident and sender-safety reads start independently of report requests;
onboarding controls continue to use their own write/configuration gate.
Student management retains explicit recipient/consent controls, and the overdue
workspace keeps deterministic official-reminder preview/queueing separate from
AI review/copy. Operations projection is server-side and hidden by default.
Server services remain authoritative; UI visibility or preview is never send
authorization. Existing AI drafts never enter reports, notices, or the outbox.

No real Meta App Review/Advanced Access, app, Embedded Signup, WABA, template
creation/approval, phone registration, message send, webhook delivery, customer
asset, legal/privacy approval, effective rate-card signoff, Preview/Production
configuration, deployment, migration, schedule, health reconciliation, or Live
canary has been verified from repository evidence. ADR 0002 remains Proposed;
ADRs 0003 and 0004 are Accepted, but those acceptances do not authorize provider
setup, legal/privacy approval, deployment, migration, or rollout.

Authoritative code: `lib/metaWhatsApp.ts`, `lib/whatsappFeature.ts`,
`lib/whatsappManagedTemplates.ts`, `lib/whatsappCost.ts`,
`lib/whatsappMessageState.ts`, `services/whatsapp*.ts`, WhatsApp API/cron routes,
the three WhatsApp migrations, focused tests, Accepted ADRs 0003/0004, and
Proposed ADR 0002.

### Deterministic analytics

- Branch and organization snapshots are implemented for student status, seating, shift-slot utilization, collections, outstanding dues, and overdue balances.
- Capacity is measured in shift slots, not only physical seats. Compatibility fields named `totalSeats` or `occupiedSeats` may therefore contain slot counts; use the explicit occupancy snapshot fields when changing analytics.
- Branch and organization trend routes are implemented.
- Advanced branch and organization analytics require the corresponding staff permission/ownership and the `ADVANCED_ANALYTICS` entitlement.

Authoritative code: `analytics/`, `services/seat.service.ts`, and `app/api/analytics/`.

### Import assistant

The persisted import wizard accepts CSV, XLS, XLSX, PDF, and pasted tables. A
complete request is capped at 4.25 MiB; the source is capped at 4 MiB, 2,000
rows, 64 columns, and 8 KiB per cell. XLS/XLSX inspection also caps declared or
measured expanded content at 32 MiB, exposes sheets and header candidates, and
requires a sheet choice for multi-sheet workbooks. PDF remains text-extraction
beta without OCR or visual-table guarantees. Parsers stop accumulating at the
row ceiling plus one rather than materializing an arbitrarily large valid
source before rejecting it.

The flow is:

1. Validate request size, file signature/type, encoding, parser structure, and
   positional headers before persisting raw rows in chunks.
2. Profile the source, run deterministic mapping first, and send the configured import provider only
   sanitized aliases for ambiguous headers plus masked value shapes and
   structural source/branch summaries.
3. Sanitize the model response and use deterministic fallback when it is
   absent, invalid, low-confidence, or duplicates a target.
4. Normalize and validate students, seats, shifts, allocations, duplicates,
   conflicts, and payment decisions; student/configuration labels and planned
   shift overlaps and multi-shift component cardinality/combination uniqueness
   follow the same deterministic domain rules used at mutation time, and
   Indian 10/11/12-digit phone forms share the student service's canonical
   duplicate identity. Preserve manual corrections by advancing the draft
   revision.
5. Publish a complete immutable evaluation set for the current revision.
6. Compile an immutable, canonical-hash plan with
   `READY_ROWS_ONLY` or `REQUIRE_ALL_ROWS_READY`. A plan whose deterministic
   item count exceeds `IMPORT_MAX_PLANNED_MUTATIONS` is non-runnable; expansion
   stops at cap plus one so historical payment fan-out cannot allocate the
   entire over-limit plan first.
7. Bind the confirmed plan/revision to an idempotent PostgreSQL run and start
   Workflow using only the run ID.
8. Apply deterministic configuration, student, allocation, and payment-cycle
   items in short transactions. Each transaction rechecks the requesting
   user's current permission, entitlement, branch writability, object scope,
   plan revision, linked prices/bundle structure, exact existing payment-cycle
   facts, and lease, then commits the mutation with its success marker.
9. Preserve redacted entity-ID/count results, progress, retry/cancellation
   state, and partial outcomes. Ready-only plans remain partial while reviewed
   rows are unresolved, and every terminal repair run idempotently projects its
   row results even when the session was already partial. Repair publishes a
   new revision and plan.

There is no whole-file transaction. `REQUIRE_ALL_ROWS_READY` is a pre-run gate;
already successful items remain committed if a later runtime item fails.
Deterministic keys, request hashes, one-active-run enforcement, leases, bounded
attempts, and compare-and-set completion make retries replay-safe rather than a
rollback mechanism. Repair reuses prior successful row mutations only when
their canonical semantic hashes still match the reviewed data. Configuration
claiming also holds dependent multi-shifts until their seat/shift prerequisites
have settled. A run that succeeds for every scheduled item but deliberately
leaves blocked, skipped, or otherwise unscheduled rows is completed with issues,
so the session remains partial and those rows can be repaired through a newer
revision.

The initial analysis run is created in the same transaction as its session and
rows. If Workflow dispatch fails, create/analyze/commit/retry still return the
durable run ID with `dispatchRequired`; an authorized resume POST rechecks the
same commit-start trust boundary before re-dispatch. Stale attached runs are
reconciled with provider state: an active provider owner is retained, while a
terminal or missing owner is database-fenced by its exact ID before a
replacement Workflow can attach. Provider lookup failures retain the existing
owner for a later retry. Provider Workflow IDs are not returned by polling or
session detail.

Organization-scoped recipes are available through branch-authorized routes.
They retain only source type, a server-computed normalized-header signature,
normalized column mappings, goal, and entity types—never samples, row values,
branch configuration, or import/payment/default/conflict options.

At first commit a saved plan with a conflicting confirmed legend for a
source-derived payment status requires corrected labels and a new review.
For manually edited rows, revalidation compares the uploaded status word with
the saved payment status. A shift edit preserves the owner's shift choice but
cannot confirm a disputed payment. First commit also checks the frozen row
evaluation for plans saved after an earlier legend correction.
Replays and dispatch of an already-started run use its existing ledger.
Exact remaining payment-cycle review is exposed from immutable plan items by a
tenant-authorized, required-permission-checked API page of at most 100 cycles;
the plan response retains only bounded per-student aggregates. Terminal or
inactive-draft staging receives a 30-day `purgeAfter`. The daily
`/api/cron/imports/daily` job drains at most 20 batches of 100 sessions, rechecks
deadlines under lock, terminalizes stale active runs and nonterminal items,
scrubs run-item execution payloads/errors, and reports any remaining backlog
while retaining redacted run history. Operators verify the deployed release,
configured mutation cap and retention schedule in the target environment.

Production enablement remains blocked pending the human decisions listed in
the Proposed Workflow ADR: provider/security and data-residency approval,
Fluid Compute/runtime confirmation, measured 100/500/2,000-row benchmarks, a
benchmark-derived mutation cap with two-times passing headroom, recorded
analysis/completion SLOs, monitoring, and rollback authority. Installed code is
not evidence of that approval.

Authoritative code: `importing/`, `lib/importFeature.ts`, the import-session and
recipe API routes, `app/api/cron/imports/daily/route.ts`, the import wizard under
`app/branch/[branchId]/onboarding/import/`, the V2 migration, and
`docs/decisions/0001-managed-workflow-for-import-execution.md` (Proposed, not
Accepted).

### Lab Lords subscription billing

Current purchases and billing controls operate on branch agreements. The ledger also retains original aggregate subscription and invoice history.

- Organization owner and subscription-billing APIs scope the initial lookup by
  both organization and owner ID. Foreign and nonexistent organization IDs
  receive the exact same generic 404 response, route status mapping is typed,
  and rejected requests perform no Razorpay read or mutation.
- `BASIC` is displayed as Basic and costs INR 99 per active branch per month.
- `STANDARD` is displayed as Standard and costs INR 299 per active branch per month.
- `PRO` is displayed as coming soon at INR 499 per active branch per month. New purchases and trials are closed.
- Standard grants staff management, advanced analytics and AI access. Pro adds
  `WHATSAPP_AUTOMATION`. The release hold blocks outbound work even with that entitlement.
  Entitlement is separate from integration readiness.
- A branch agreement owns one current position, one pending replacement, its
  future selection and its own quantity-one charge. The branch lifecycle and
  evidence decide access independently of sibling plans.
- Owner trial state, branch activation/removal, plan changes, cancellation, recovery, payment-method replacement, invoices, subscription history, and provider reconciliation are modeled.
- Account Billing and the operation processing page let the owner resume an eligible branch payment recovery after its 15-minute confirmation window. Retry reconciles the original subscription before returning a hosted recovery link, card checkout or the confirmed outcome.
- If provider evidence puts a branch recovery under manual review, Account Billing directs the owner to the original receipt. **Check payment status** rechecks that subscription with Razorpay. The receipt stays open while evidence is uncertain and can resolve when the matching captured payment and invoice arrive.
- Plan changes on branch CARD, UPI and eMandate subscriptions, including
  eligible trial-time changes, use separately authorized replacement subscriptions and controlled cutover. The stored CARD
  enum cannot distinguish provider-eligible international mandates from domestic
  mandates, so no new card update is inferred safe from that enum. Existing
  provider-scheduled card changes still support exact undo and reconciliation.
  Unknown recurring methods remain unavailable.
- Provider mutations and scheduled-update Undo use branch agreement leases plus
  exact attempt fencing. Ambiguous outcomes and expired attempts enter manual
  review without automatic resubmission; owner retry reconciles provider state,
  adopts an exact target when safe, and records SYSTEM history for manual-review
  and resolution outcomes. Before its cutoff, branch removal Undo withdraws
  its unadmitted cancellation and restores the branch in one transaction.
- Replacement-candidate cleanup uses the same durable attempt boundary. Lost or
  malformed cancellation responses are quarantined, unresolved deadline/owner
  retry is provider-read-only, and an exact terminal candidate is adopted
  atomically with pending-slot release and any branch restoration. A definite
  provider rejection still requires a confirming read before a later explicit
  cancellation may be submitted.
- Future-start replacement never silently extends the source's start or the
  owner trial. An exactly authorized candidate with the same frozen future
  start permits immediate retirement of a provably uncharged authenticated
  source after the undo cutoff. Fresh complete empty invoices, explicit zero
  paid count, absent local/provider paid periods and unchanged scoped records
  are required; changed or ambiguous evidence retains manual review. Paid source
  retirement remains at cycle end, and candidate promotion still needs exact
  paid evidence.
- New authorizations and billing changes persist an immutable versioned
  commercial tuple covering provider mode, source/target subscription, plan,
  quantity, offer-adjusted amount, currency, and cadence. Replacement target
  IDs are bound exactly once after creation; historical intent is never rebuilt
  from the current plan catalog.
- Initial subscription checkout now persists its complete tenant/mode/change,
  billing-model, plan, quantity, offer, start, expiry, and cycle-count intent and
  one-time call admission before Razorpay creation. An ambiguous response is not
  cancelled or repeated. Owner retry discovers the exact provider tuple with
  reads only, adopts exactly one uncharged `CREATED` object under the original
  attempt fence, and keeps zero, multiple, authorized, charged, wrong-mode, or
  unreadable outcomes in auditable manual review.
- Checkout callbacks, webhooks, owner retries, and reconciliation share exact
  commercial-evidence validation. Paid periods require a fully settled invoice
  and captured payment with exact subscription/invoice/payment linkage, amount,
  currency, plan, quantity, offer, and period. Mismatches preserve confirmed
  local commercial state and enter auditable manual review; manual reconciliation
  performs provider reads only and adopts state only from exact evidence. The
  full invoice collection is checked before selection: incomplete paid siblings
  and duplicate current invoices remain manual review even when an explicit
  payment ID is available.
- Entitlement and billing-experience reads use the same stored-evidence resolver.
  `AUTHENTICATED` is mandate readiness, while `ACTIVE` and a raw future
  `paidThrough` remain insufficient. A branch without an exact
  current settlement or applicable grant fails closed to read-only Basic. Trials and exact bounded
  replacement access remain independent grants.
- Razorpay plan provisioning uses database leases and provider-mode-aware catalog records.
- Billing preflight and maintenance scripts load `BILLING_ENV_FILE` through a
  shared allowlist, reject conflicting ambient database/provider identities,
  and report Prisma connection precedence without connection details. Supported
  historical maintenance `--apply` paths require an explicit deployment, provider mode,
  database-resident identity fingerprint, and organization allowlist before
  any scoped query, write, or provider fetch; dry-run remains the default.
- Webhook processing verifies the raw-body HMAC, persists unique event receipts
  and detects event-ID collisions. A verified receipt triggers provider
  reconciliation in the original branch scope. Aggregate receipts retain their
  historical identity and cannot dispatch a new mutation.
- `scripts/reconcile-legacy-paid-entitlements.ts` provides the repository-owned
  read-only-first transition path. It is organization/mode/target/database bound,
  emits pre/proposal/post counts, applies only a freshly confirmed exact proposal,
  re-fetches provider evidence before its fenced transaction, never mutates
  Razorpay, and records ambiguous evidence for manual review.
- The historical workspace-promotion command exits before opening a database.
- `/api/cron/billing/hourly` processes billing deadlines and requires `Authorization: Bearer <CRON_SECRET>`.

Branch billing is available by default. The installation-wide write pause and provider-specific recurring-method configuration are described in [provider setup](../workspace-billing-rollout.md).

Authoritative code: `services/billing*.ts`, `services/ownerTrial.service.ts`, `services/razorpayPlanCatalog.service.ts`, `lib/billing*.ts`, `lib/razorpay.ts`, the organization billing API routes, and `app/api/razorpay/webhook/route.ts`.

### Public website and telemetry

- The subsequent 2026-09-20 messaging update adopts the supplied HTML prototype
  in the existing content registries, homepage, Features, Pricing and seven
  solution pages. Six core feature cards, the four-step setup, FAQs and closing
  use direct everyday wording. The homepage reuses the catalogue-backed pricing
  component; no second price list or `/how-it-works` route is introduced (links
  retain `/#how-it-works`). Trial copy specifies eligibility after first-branch
  setup. Titles, canonicals, policy wording and application behavior are retained.
- The 2026-09-20 botanical public-page revision replaces the earlier study-room
  hero with the supplied dashboard-led composition, forest-green actions,
  warm-paper surfaces and botanical accents. Its sample seat overview is local
  UI state only, explicitly labelled as sample data, and performs no tenant read
  or mutation. The 17 marketing/legal routes, sign-in, sign-up and invitation
  presentation use the new visual direction. Clerk redirects, explicit invite
  acceptance, runtime pricing, plan eligibility and consent behavior are
  preserved. See [the botanical implementation record](../redesign/botanical-public-pages.md)
  for scope and verification; this is local implementation, not deployment.
- The 2026-09-20 original-brand correction now covers all 17 public routes,
  following the owner's instruction to extend the initial visual milestone
  while retaining its sentences. The shared public shell provides Playfair
  Display/Inter, the supplied palette, an open-book/leaf identity and finished
  botanical artwork. Public controls explicitly use Inter, and all Features
  card groups stack at narrow widths. The complete homepage, Features, Pricing, Contact, Support,
  five policy pages and seven software pages share that presentation. A frozen
  before/after browser comparison preserves all 39,421 main-text characters,
  759 content blocks, 17 titles and 737 control records; only the footer wordmark
  changes visually. Shared account/plan actions, runtime pricing, analytics
  consent and authenticated surfaces retain their behavior. See the
  [rollout report](../redesign/public-rollout-report.md) for local verification
  and remaining limits; this is not deployment evidence.
- The 2026-09-20 local public redesign uses a scoped warm-paper/forest theme and
  server-composed marketing shell. The homepage presents features, benefits,
  setup, synthetic interactive examples and FAQs. Dedicated `/features` and
  `/pricing` pages join the seven retained software routes; contact, support and
  policy layouts share the public shell. Pricing still comes from
  `publicBillingPlans()` and selected-plan continuation still uses the existing
  billing helpers. Account/provider ordering, authenticated styles, permissions,
  financial behavior and localization preferences are unchanged. See the
  [redesign implementation record](../redesign/implementation.md) for scope and
  validation; this is local implementation, not deployment evidence.
- Landing, product-specific SEO pages, contact, support, privacy, terms, refund, shipping/delivery, and cookie pages are implemented.
- Google Analytics is initialized only after routing reaches a known public page when a measurement ID is configured and begins with denied consent. Explicit public page views can be sent without analytics storage; custom events still require accepted consent. The application drops queries, fragments, sensitive routes, and referrers from explicit tracking and sets safe URL defaults at initialization. Provider-managed Enhanced Measurement settings and actual network payloads still need separate verification, especially after client navigation from a public page into a sensitive route.
- The support/bug-report form opens a pre-filled email through `mailto:`; there is no server-side support-ticket or email-delivery integration.

Authoritative code: `app/layout.tsx`, public pages under `app/`, `components/analytics/AnalyticsProvider.tsx`, `lib/tracking.ts`, and `components/feedback/BugReportForm.tsx`.

## AI behavior

All Gemini calls originate on the server through `ai/llm/gemini.client.ts`. The client reads `GEMINI_API_KEY`, supports JSON response schemas, normalizes configured model aliases, and tries configured/default fallback models only for transient-unavailable failures. Missing credentials and unusable responses return typed/null failures so callers can fall back.

### Branch AI report v2 — local, 12 December 2026

`GET /api/ai/branch/[branchId]` requires:

- an authenticated local user;
- branch `analytics` and `view_payments` authorization for the entire response;
- the `AI_ACCESS` entitlement;
- a writable branch/workspace;
- the route's process-local request limit.

`runBranchAI()` then:

1. Checks branch AI settings and validates the newest JSON against the v2 schema, branch, local day, timezone and payment grace setting. Legacy rows remain in history and cannot be returned even while a generation is running.
2. Reads branch aggregates in one repeatable-read transaction. The [snapshot service](../../services/branchReportSnapshot.service.ts) measures remaining fee balances, distinct debtors, follow-ups due, recorded fees due in the next seven days, money received this month and in two completed seven-day windows, and current seat allocations per active shift. Follow-up edits can bypass the branch change timestamp, so cache reuse also compares the actual aggregates.
3. Returns an eligible cached report within the five-minute cooldown, flagging changes, or later when unchanged. For generation it claims the existing branch/REPORT lease under a short branch lock. A five-minute expiry controls takeover. Only rows without a lease use the old ten-minute status timeout.
4. The [assessment](../../ai/branchReport.ts) orders overdue fees, open scheduled follow-ups due, active students without a slot, and upcoming fees. If all active students have slots, a full shift alongside spare capacity also prompts review. More than five overdue fees or more than 30% of active students with overdue fees raises the urgency. An empty branch skips Gemini.
5. Rechecks access and settings before the server-side Gemini call and inside publication. Only existing anonymous counts go to Gemini. An optional plain-English observation and question are advisory. Missing or invalid output leaves the locally calculated assessment and a localized summary. The same presentation supplies the screen, print and offline HTML with an independent document language.
6. Publishes `BranchAIReport` and completion atomically only for the current unexpired token. Cleanup releases only its own token. Gemini runs outside transactions.

The reports page calls this GET route automatically when mounted. A page view can therefore cause a Gemini call when the cache or staleness rules permit it. Refresh can also trigger a call.

The December UI update puts the first review link next to the advisory summary.
The [report dialog](../../app/branch/%5BbranchId%5D/ai/reports/page.tsx)
uses the existing account preference for reports and receipts. Selecting a
language saves that field immediately. A failed save retains the choice for
retry and blocks both output buttons until the choice is saved or reverted.
Changing the document language leaves the interface and English AI comment
unchanged and does not request another report. A transient refresh failure
keeps the last valid report visible. Loss of access or disabled AI clears it.

Known failure semantic: admission advances `aiLastCalledAt` before Gemini. Owned cleanup clears RUNNING without restoring that timestamp, preserving existing failure cooldown behavior. A stale owner cannot clear or publish over a successor.

### Overdue message drafts

Message generation is human-triggered and does not send messages.

- GET reads current overdue students and returns matching cached drafts with `allowGeneration: false`. A versioned source marker covers payment identities, remaining balances, due dates, elapsed overdue days and student facts; an older or mismatched marker is outdated. GET never invokes Gemini.
- POST regenerates only explicitly selected student IDs and requires analytics plus payment-view permission, AI entitlement, writability, and a process-local route limit.
- Overdue payments are grouped into one target per student.
- A branch/DRAFTS token reserves the five-minute cooldown before a single Gemini request covers the selected targets. Cached GET and POST metadata include the durable cooldown even after failed publication.
- The prompt includes student name, oldest due date, total due, payment count, and days overdue; it does not include the stored phone number.
- Invalid/missing Gemini output is replaced with deterministic English or Hinglish text.
- Gemini runs outside the database transaction. DRAFTS publication locks selected students and then the branch with NOWAIT, rechecks the current token, branch state, authorization and exact source before and after replacement, and rolls back the whole batch if any input changed or the lock is busy. The response re-reads current overdue membership/freshness; the UI suppresses outdated text and copy. The versioned action retains the unique branch/student/language/action key; other language/tone/include variants remain separate. Ambiguous historical duplicates block migration rather than being deleted.
- This AI draft UI remains review/copy only and has no provider integration. The
  separate PR3 official reminder flow rebuilds content from trusted typed values
  and managed Utility templates; it never reads `MessageDraft.message`.

### Import mapping

The import assistant uses Gemini by default or OpenAI when explicitly configured.
Deterministic mapping handles known headers before any call. For only the
ambiguous columns, the provider receives sanitized positional/header aliases, masked
value shapes, fill/uniqueness counts, and a branch summary of counts and
booleans. It does not receive raw row values, complete branch configuration,
seat/shift names, or fees. Sanitized AI suggestions still pass through
deterministic normalization, validation, user review, immutable planning, and
service-layer authorization before any data is committed.

### Legacy or currently unwired AI files

The following modules exist but are not referenced by current application routes or pages:

- `ai/readers/org.reader.ts`
- `ai/readers/payment.reader.ts`

`hooks/useAnalytics.ts` is an empty file; current Google Analytics behavior is implemented through `AnalyticsProvider` and `lib/tracking.ts`.

## External integrations and deployment truth

| Integration | Repository truth | Deployment state |
| --- | --- | --- |
| PostgreSQL / Prisma | Required; schema and 41 timestamped migrations exist, including the three additive WhatsApp expansions, exact billing commercial evidence, the additive Razorpay webhook claim, and durable initial-subscription provisioning intent/audit state | Database target, applied migration set, backups, and health are unknown |
| Clerk | Real auth and local-user linking are implemented | Active instance, keys, redirect/origin configuration, and account health are unknown |
| Gemini | Reports, message drafts, and import mapping are wired with fallbacks | API key, selected model availability, quota, and data-processing configuration are unknown |
| OpenAI | Opt-in import column mapping and guided shift suggestions with deterministic fallback | Customer enablement requires project configuration, model access, evaluation and provider processing review |
| Razorpay | Server API client, Checkout, exact-byte bounded webhook signatures, token-fenced webhook receipts, provider-authoritative reconciliation, and plan catalog are implemented | Operators verify the target mode, recurring-method approvals, webhook reachability, write-pause setting and provider health in the deployment environment. |
| Meta WhatsApp Cloud API | Direct bounded `v25.0` provider client, owner-bound Embedded Signup, sender/branch state, phone registration, template/health reads, managed Utility creation, individual approved Utility-template delivery, deterministic aggregate reports, typed notices, durable outbox, signed status/scoped/full STOP processing, safety/incidents, and expiring estimated-cost controls exist; arbitrary delivery and credit sharing do not | App Review/Advanced Access, app/config/system-user credentials, Test/Live assets, callback reachability, flags/canaries, template approval/category, current rate-card signoff, customer billing/legal ownership, `UNKNOWN` operations, alerts, and provider health are unknown |
| Vercel Workflow | Workflow 4.6 integration, opaque-ID orchestration, and a PostgreSQL import ledger/runner are implemented | Production approval, Fluid Compute/runtime setup, provider retention/residency review, feature flag, mutation cap, benchmarks, SLOs, and active-run health are unknown |
| Vercel Schedules | Four authenticated GET schedules cover daily admissions, daily payments, hourly billing and daily import retention. WhatsApp has no static jobs. | Verify registered schedules, protection and execution history after promotion. |
| Google Analytics | Consent-aware GA bootstrap and event helpers are implemented | Measurement ID and live collection state are unknown |
| Support email | Public pages and `mailto:` bug reports are implemented | Mailbox monitoring and response operations are unknown |

Never infer a deployed state from local `.env` files, ignored Vercel metadata, seed data, or repository defaults. Use the target environment's approved operational checks without printing secrets.

## Verification and test evidence

At this anchor the repository contains focused WhatsApp unit, component,
provider-contract, service, route, webhook, and migration-contract coverage in
addition to the existing Vitest/Playwright suites, plus 41 timestamped migration directories. These
counts are orientation data, not invariants.

### Automated coverage by area

- Auth and routing: `tests/unit/lib/auth.test.ts`, `tests/unit/proxy.test.ts`, and workspace-routing tests.
- Core services: integration suites under `tests/integration/services/` for organizations, branches, onboarding, students, seats, shifts, multi-shifts, allocations, payments, staff, invites, trials, billing, and entitlements.
- API authorization and behavior: route suites under `tests/unit/api/`.
- Imports: `tests/unit/importing/`, import route tests, and `tests/integration/importing/import-commit-flow.test.ts`.
- Import Workflow uses the separate `pnpm test:workflow` configuration in
  `vitest.workflow.config.ts`; normal import ledger/runner behavior also has
  focused unit coverage.
- Billing: extensive unit suites for policies, replacement trust/access, reconciliation, payment methods, deadlines, migration contracts, plan catalog, and checkout UI; integration billing lifecycle suites; browser billing specs.
- WhatsApp: feature/mode/canary and rate-card failures, the intentionally narrow
  provider contract, managed catalogue/provisioning, recipient/consent mapping,
  manual reminder queueing, settings/schedule/state reducers, dispatcher,
  webhook status/STOP behavior, student/payment reconciliation, migration SQL,
  route security boundaries, staff permission/entitlement behavior, report
  confirmation/metrics/snapshots/planning, service notices, safety/incidents,
  health/maintenance/job evidence, and accessible report/operations UI.
  Automated tests inject or mock provider/browser behavior and must not contact
  Meta.
- Analytics: payment analytics integration coverage, analytics component tests, and audit scripts.
- UI: selected component/page unit tests and Playwright specs under `tests/browser/`.

`vitest.config.ts` runs tests sequentially to reduce test-database collisions. Coverage targets only `services/**/*.ts` and `utils/**/*.ts`, with 70% line and function thresholds; it is not whole-repository coverage.

`.github/workflows/ci.yml` provisions PostgreSQL, applies migrations, and runs lint, Vitest, build, and coverage on pushes and pull requests to `main`. It does **not** run `pnpm test:browser`, so the Playwright suite is not currently a CI gate in that workflow.

Production migrations have a separate manually dispatched workflow requiring the exact confirmation string and the protected `PRODUCTION_DIRECT_DATABASE_URL` secret.

### Known verification gaps

- Real PostgreSQL generation ownership and caller suites exercise report takeover/stale completion, draft concurrency, cooldown metadata and failed batch rollback. They do not exhaust every report cache/narrative combination.
- DB-free regressions exercise canonical overdue-source freshness, simulated provider latency, cached reads and cooldown. Real PostgreSQL writer/publisher interleavings and browser review remain unverified until an exactly verified disposable target is available.
- AI verification scripts exist, but scripts are not equivalent to repeatable CI coverage.
- Browser tests exist but are not run by the main CI workflow.
- Repository tests do not prove deployment-pinned Workflow resume behavior,
  provider-region/retention settings, Fluid Compute configuration, benchmark
  headroom, or Production SLOs.
- The V2 domain mutation-plus-marker boundary has been exercised against an
  independently isolated local PostgreSQL container. The integration test
  injects a database failure before the success marker, proves the domain write
  rolls back, then replays the same lease and idempotent commit request without
  duplication. This does not prove Vercel deployment-pinned resume behavior or
  staging-equivalent provider/database performance.
- `pnpm benchmark:import-v2` records a synthetic local 100/500/2,000-row parser
  and immutable-plan expansion matrix, including configuration, allocation,
  current-payment, and 12-/24-month historical-payment fan-out. The dated local
  evidence is under `docs/evidence/`; it is compile-only and therefore does not
  establish the Production mutation cap or owner-approved SLOs.
- Passing repository tests cannot establish provider configuration, signed webhook delivery, cron execution, deployed migrations, or production data integrity.
- WhatsApp tests cannot establish Meta App Review/Advanced Access, current
  account permissions, a real Embedded Signup exchange, WABA/system-user state,
  template creation/approval/category, phone registration, a real message
  submission or status/STOP delivery, callback reachability, customer billing
  ownership, rate-card accuracy, legal/privacy approval, operator handling of
  `UNKNOWN`, report/notice Utility eligibility, circuit-breaker calibration,
  provider-health accuracy, or Test/Live deployment configuration.

## Known limitations and cautions

- `lib/rateLimit.ts` stores buckets in an in-memory `Map`. Limits are process-local, reset on restart, and are not coordinated across server instances.
- Tenant isolation is application-enforced rather than backed by database RLS.
- Foreign-existing and nonexistent resource IDs do not yet receive uniform
  tenant-safe responses across all mutation paths.
- The system-owned student fee job accrues dues while an operating branch is
  temporarily read-only, stops at its closure and resumes from reopening. It
  cannot grant a subscription or initiate a provider charge.
- Branch billing is the default. Deployment, actual provider activity and Live
  verification require their own release evidence.

- Import V2 is durable and replay-safe but is not one database transaction for
  the whole file; no mode reverses already committed items.
- Import requests are still buffered in application memory. The 4.25 MiB
  request and 4 MiB source caps bound that exposure but do not provide streaming
  upload or malware scanning.
- PDF import is text-only beta and cannot reconstruct scanned or visually
  positioned tables without upstream OCR/reformatting.
- Workflow-backed Production execution is not approved merely because the
  dependency and code exist. The feature flag must remain held until the
  Proposed ADR's approval, benchmark, cap, SLO, monitoring, and rollback gates
  are satisfied.
- Trend analytics recompute from mutable current tables rather than immutable historical snapshots; some current status, shift, and archived-branch state affects past-looking results.
- Basic attendance is implemented in the working tree; see the
  [attendance contract](basic-attendance.md) for storage, permissions and
  verification/deployment status. Allocation data is not attendance evidence.
- Soft-deleting a Shift does not repair existing MultiShift components or
  MultiShift-linked student fees, so a bundle can retain an inactive component.
- User and organization timezone fields default to `Asia/Kolkata`, but billing
  cycle and day calculations use runtime-local dates rather than the stored
  organization timezone.
- A failed AI report generation can still advance `aiLastCalledAt` and impose cooldown.
- AI message generation is review/copy only and is structurally excluded from
  the official provider-delivery path.
- WhatsApp managed Utility delivery, reports, notices, and operational controls
  exist in the repository but every new provider/planner/operations flag defaults
  held. New tables, provider credentials, schedules, callback, App Review/
  Advanced Access, approved Utility templates, customer-owned billing, current
  rate card, legal/privacy gate, Test/Live assets, threshold calibration, and
  external behavior have not been verified in Preview or Production.
- WhatsApp ADR 0002 remains Proposed; ADRs 0003 and 0004 are Accepted.
  Implementation and ADR acceptance do not approve onboarding or rollout. The
  repository now has a scoped incident/`UNKNOWN` queue and cron evidence, but no
  centralized Meta alert delivery, stable callback hostname, automatic rate-card
  refresh, exact provider-cost reconciliation, status page, or proven operator
  response process.
- Import staging retention depends on deployed `purgeAfter` transitions and a
  healthy authenticated daily cron; repository code cannot prove either is
  operating in Production.
- Support forms rely on the user's local email client.
- Several legacy/unwired AI files and one empty analytics hook remain in the tree.

## Documentation status at this anchor

This file supersedes architecture/status claims in older phase-oriented or generated documents when they conflict with current code.

- `product.md` is retained as a historical phase roadmap and now points here for current status.
- The stale generated application knowledge graph and contradictory AI production checklist were removed when this bridge was created.
- The two tracked `.agent` policy files are compatibility adapters only. Other local `.agent` logs, screenshots, generated metadata, and patch backups are ignored and are not repository authority.
- `docs/decisions/0001-managed-workflow-for-import-execution.md` remains
  **Proposed**. This snapshot records implemented code and explicit rollout
  blockers; it does not convert the proposal into an Accepted decision.
- `docs/decisions/0002-whatsapp-communication-foundation.md` also remains
  **Proposed**. Customer/provider setup and Production activation are not
  approved by the presence of foundation code.
- `docs/decisions/0003-whatsapp-template-delivery-and-collections.md` is
  **Accepted** by the recorded human repository owner. It accepts the narrow PR3
  architecture, not provider setup, security/legal approval, or deployment.
- `docs/decisions/0004-whatsapp-daily-reports-and-operational-hardening.md`
  is **Accepted** by the recorded human repository owner. Reports, notices,
  health reads, schedule activation, and Live rollout still require separate
  provider, security, legal/privacy, and operations approval.

When this document and the implementation disagree, inspect the current schema, migrations, services, API routes, and tests, then update this document in the same change.

Billing and WhatsApp ownership now additionally use 55 composite foreign keys
and five presence/identity checks (migration 20260905173000). Exact relationships
and preflight counts live in `prisma/tenant-relationship-contracts.json` and
`prisma/preflight/billing-and-whatsapp-tenants.sql`. Import run links and the
WhatsApp grouped-payment join remain under consolidation; this is not a claim
of complete tenant coverage.

Migrations 44/45 complete scoped import staging/run links and grouped WhatsApp
payment links. ImportTargetReference provides typed live references for persisted
import IDs while preserving detached history. Database triggers cover existing
writers, including atomic item completion after payload redaction. Domain
services still re-resolve target ownership and interactive authorization before
mutation; stored JSON is never authorization. The overall consolidation remains
in progress; see the outcome matrix.

SaaS mutations now share `billingProviderAction.service.ts` and migration 46's
immutable BillingProviderAction rows. CONFIRMED responses are independent of
local finalization and never establish entitlement. Read-only reconcilers resolve
only the matching purpose. The canonical cancellation entry point is
BillingService.requestCancellation; historical access/cancellation policy is in
legacyCommercialCompatibility. See `commercial-consolidation-contracts.md` for
all ten call sites and evidence-gated legacy retirement.
# Architecture consolidation update — 2026-09-06

Migration 48 extends typed tenant integrity to retained retry-plan student
inputs. Fresh bootstrap and repeat execution have passed with all 48 migrations
on `lab_lords_final_fresh_test`; no sample/customer/provider rows were seeded.

The modular monolith now has a shared server-derived AccessPolicy boundary,
delegating StaffService/OrganizationService facades, protected interactive
analytics service, direct AI context rechecks, and common billing recovery
ownership reads. Role defaults and explicit overrides have one implementation.
The uncalled V1 import executor and two obsolete unscoped AI scripts are removed.
Active imports retain Workflow and atomic item/domain finalization. Analysis
now adds session token/expiry fencing (migration 47) to existing revision CAS.
See [access/worker contracts](access-and-worker-contracts.md), the complete
[complete relationship catalog](tenant-relationship-coverage.md), and the
[execution matrix](architecture-consolidation-2026-09-05.md). The isolated
bootstrap applies all maintained migrations and required billing identity;
Production migration versus fresh cutover remains an evidence-dependent choice
in the production runbook. Historical LEGACY access and the unresolved daily
dues cron writability policy are unchanged.

## Release verification update — 2026-09-06

The focused [release-candidate evidence](release-candidate-verification-2026-09-06.md)
adds real development Clerk sign-in, canonical V2 onboarding, owner/staff/foreign
browser checks and a real local Workflow import with persisted results. Narrow
browser-harness corrections refresh real saved sessions, use an owner-scoped
billing fixture and repair stale/ambiguous selectors. Four dashboard collection
labels use the existing accessible muted-text color after a demonstrated desktop
contrast failure; authorization/calculations and schema are unchanged.
The former empty `lab_lords_final_fresh_test` now contains
synthetic browser fixtures and must not be treated as an empty bootstrap target.

Read-only Vercel metadata identifies Production at ca5e9b5; database/provider
inventory is still unavailable. Migrate-existing is the conditional recommendation
after clean preflights and proven drain; no fresh-cutover preservation evidence
or Production execution approval has been established. The two stale public
visual baselines need owner disposition; actual fonts load successfully.

## Renewals & dues — 2026-09-08

The branch navigation exposes `/branch/[branchId]/renewals`, backed by
`RenewalsService` and authenticated GET/PUT routes under `/api/branches/[branchId]/renewals`.
The service streams 250-row batches in a repeatable-read snapshot and retains at
most one requested page plus a cursor sentinel. Exact counts reflect name/phone
search across all matching periods. Queries do not generate payments. Expected
anniversary fees cover today and the next three/seven days; recorded earlier
unpaid periods remain independently visible. Outstanding totals exclude future
records and projections. Overdue uses the organization's saved grace setting.

`RenewalFollowUp` is a small latest-state record keyed by student/type/period,
with a branch-scoped student foreign key and author reference. It follows an
expected cycle into a generated payment without coupling contact dates to fee
dates. View access reuses `view_payments`; editing reuses `paymentsRecord`.
The page reuses the extracted `MarkPaidDialog`, payment API, approved WhatsApp
reminder review, and shared manual reminder text. Collection refreshes the queue
and totals; saving a follow-up updates the displayed row immediately. Copying a
reminder is explicitly unconfirmed delivery and creates no delivery evidence.

This is local implementation status, not deployment evidence. Apply the additive
renewal-follow-up migration before releasing the new application; see the
production runbook's renewal handoff. No environment or cron changes are needed.

## Collection and receipt flow — 2026-09-10

The current application adds `FeeCollection` and immutable same-student/branch
allocations, with whole-rupee collected/waived counters on existing Payment rows.
Payments, Renewals and the student fee drawer share Collect fee and retrievable
receipt history. Partial fees stay DUE. Actual collections and original fee
amounts remain distinct; receipt snapshot facts are retained across later edits.
Owner voids retain evidence and reverse only collection effects, preserving
separate waiver decisions. Imports do not create receipts or infer collection
dates and cannot overwrite ledger-backed fees. Reminder/outbox reconciliation
uses remaining balances and rejects voided acknowledgement evidence.

See [the collection contract](fee-collections.md) for precise historical,
waiver, acknowledgement and retry semantics. Apply the additive collection
migration before application code. No new product flags, provider services or
environment variables are introduced. Implementation status is not deployment
approval or evidence.

## Public website localization — 2026-09-21

The approved public site now shares its renderers across English (existing
URLs), Hindi (`/hi`) and Hinglish (`/hinglish`). An explicit 13-page map controls
localized routes, public navigation, metadata alternates and the 44-URL sitemap.
Five English policies and two non-indexable retired notices remain unlocalized.
Prepared server dictionaries provide initial translated HTML; client controls
receive only their route's messages. No runtime translation provider is used.

Public URL language takes priority in the existing single HTML-language applier;
the authenticated interface, document and communication preferences keep their
separate behavior. Support drafts survive language navigation in memory only.
Clerk protection and auth/billing destinations retain their original behavior.
See [localization boundaries](../localization.md) and the
[public implementation and validation report](../redesign/public-localization.md).
This is local implementation status, not deployment evidence. No schema,
migration, environment, provider or production-data change is required.

## Basic PR #287 review corrections — 2026-10-29

This release added status confirmation to Basic student detail. The current
workflow keeps the same balance and receipt history. It closes seat allocations
on departure and uses the confirmed rejoining day for a new fee anniversary
as described in Branch operations above.

Uncertain Basic admissions no longer infer success from matching profile fields.
The legacy POST has no durable admission receipt: matching students are review
candidates only. The original request and draft remain saved; recovery never reposts
or continues allocation automatically. Explicit manual closure keeps the draft and
does not assert that admission succeeded. Profile-edit and exact payment recovery
retain their existing paths.

Basic receipt timestamps, fee periods and receipt-history labels use the shared
India-calendar helpers also used by PDF content. The full workspace's collection
history label uses that same timestamp owner. General account date preferences and
document-language selection remain unchanged. No schema or provider change.
See [review-fix evidence](../redesign/basic-pr-287-review-fixes.md).

## Enquiry callbacks — local implementation

Full-workspace operators can open the queue from **Students → Tools → Enquiry callbacks**. **Add enquiry** saves the prospect to All open. **Record callback** lets the operator schedule a follow-up or close the enquiry with an outcome. The review dialog confirms fees before admission. The phone link uses the device’s normal dialler.

The **Enquiry callbacks** screen in both branch workspaces covers staff-recorded walk-ins, calls, referrals and other enquiries. Staff can assign a branch colleague, record a call, change the callback date, close the enquiry or admit the applicant after reviewing fees. Due and personal lists come from open enquiries and the branch's current local calendar day. Each record shows its recent callback history. Before creating or linking a student, the admission transaction locks the enquiry in its branch and checks the saved decision. A matching retry succeeds without creating another student or fee. A competing decision requires a refresh. The student, any admission fee and the enquiry update commit together. Existing renewal follow-ups and dashboard tasks keep their own purpose. [Enquiry service](../../services/enquiry.service.ts)

## Reviewed QR admissions — local implementation

The desk compares submitted mobile numbers with valid Indian mobile numbers already stored in the same branch, including historical local and trunk-prefix formats.

The Students screen in both workspace layouts includes **QR applications**. Under **QR form settings**, the owner chooses which name, mobile and preferred shift fields a student must fill, may skip or leaves for the desk. Name or mobile must be required. The owner can try a draft before saving, including before the branch publishes a link. Managers with student access can enable, replace or revoke the branch link and download its QR.

The form at `/join` reads its code from the fragment, shows the branch name and configured fields, and submits a pending application. An open form prompts a reload if the owner changes its settings. Staff confirm the full name and mobile, fees and seating decision. Completing a partial application uses the normal student and fee transaction. See [the proposed boundary](../decisions/0012-reviewed-qr-admissions.md) and [the intake service](../../services/admissionIntake.service.ts).

If receipt is uncertain, the open form keeps the original submission ID and answers together in memory. The applicant can retry those answers or ask the desk to correct them. A different payload under the same ID conflicts while the application is pending. The public endpoint keeps a generic response after staff review removes the contact details.

## Shift waiting lists — local implementation, 30 November 2026

Each active queue entry has its own **Confirm a seat** action for staff with write and allocation access. It prompts for a dated offer if needed. An unmatched applicant can be registered in a separate Students tab and checked again without losing the queue position. Only a successful assignment moves that person to History. If the seat was just taken, the offer stays open for another choice.

The waiting list opens from Seats or Shifts, with the selected primary shift carried into the queue. Staff can add a prospect or look up a registered student, contact applicants in order and renew or close a dated offer. **Confirm a seat** checks for a matching active student and opens the offered shift’s seat map. A new prospect must complete admission first. The seat becomes occupied when staff choose **Assign seat** and the assignment succeeds.

The seating transaction appends a digest of the allocation ID and seat ID to the entry’s existing join fingerprint. An identical retry succeeds while that assignment remains active. Other confirmations, including retries for older seated entries without this receipt, prompt staff to refresh the waiting list.

## Seat repairs — local implementation, 30 November 2026

On Seats, authorized managers can mark an unallocated seat under repair, record the reason and later reopen it. The seat’s status is visible in the map and list. A repair blocks assignment across shifts. Repair records retain the reason, actor, time and revision. Assignment, moves, shift reassignment and imports use the same block.
