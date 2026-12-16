# Selected application presentation

## Pro hold and recovery · 16 December 2026

Use the server's cancellation action in Account Billing and the processing
page. A status check and a cancellation retry have different consequences.
Keep the unavailable plan labelled “Coming soon” and explain when the other
plans become available. In saved setup, offer Basic and Standard only after
the server confirms the rejection. Keep the original details visible.
The shared `ApprovedPaymentReminderReview` keeps manual copy available during
the hold and omits WhatsApp actions on both renewals and overdue fees.

## Desk workflows · 14 December 2026

For short desk forms use `DeskAction` and `DeskField` from
`components/operations`. `DeskSelect` reads translated option labels from the
underlying form control. Keep its name, required state and original selection
intact for submission and draft checks. Date and month fields use `DateField`,
with an explicit initial value and the branch day where available. Preserve
the hidden identifiers and the original request on retry. GET filters should
remain outside mutation forms.

Lead an enquiry with the person and callback status. Lead a waiting-list
entry with its shift and offer state. Keep a selected seat visible even if
filtering removes it from the grid. When a seat becomes unavailable, refresh
the map and ask for another selection. Show the holder, charge and date
before key handover. Show the affected student before removing access.
Keep history, return and failure states readable at phone widths. Keep
the public join form independent of signed-in providers.

See the [local workflow checks](../redesign/page-family-migration.md#library-desk-and-member-workflows)
for verification and rollout status.

## Application presentation principles

The owner's 10 November 2026 comprehensive refinement brief supersedes the frozen
`3d58864` dashboard composition and serif control rule. Keep the earlier
Standard/Pro sidebar palette, wordmark and filled active state, while using
compact expandable route groups and daily mobile navigation. Page titles may
use the display face; controls, records, support text and tabular numbers use
the shared sans-serif body face, including the existing Devanagari language
boundary. Feature, data, permission and provider contracts remain unchanged.
See the [refinement record](../redesign/ui-refinement-2026-11-10.md) and
[migration ledger](../redesign/page-family-migration.md). Implementation and local
test evidence are separate from final owner visual acceptance and release.

The application serves its [font files and license notices](../../public/fonts/application/)
from the checkout. [Font declarations](../../styles/application-fonts.css) retain
the script coverage, variable weights and fallback metrics used by the design.
When updating a font, update its versioned filenames and any preload hints in
the root layout or public display shell.

## Maintaining signed-in screens

The repository [agent instructions](../../AGENTS.md) apply the
[Lab Lords UI skill](../../.agents/skills/lab-lords-ui/SKILL.md) automatically
to signed-in application work. Use the copy in the assigned checkout when
available. Run `node .agents/skills/lab-lords-ui/scripts/review.mjs`
from the repository root for a list of suggested fixture checks. With
`--base <commit>` it includes changes brought in since that revision.
Pass individual paths before editing, for example
`node .agents/skills/lab-lords-ui/scripts/review.mjs 'app/branch/[branchId]/staff/page.tsx'`.
The helper reads paths only. Trace affected callers even if no path matches.
When a workflow changes, update the skill's test map alongside its fixture.

On a new search, immediately discard the previous keyboard target. When
removing a link or expanding a list, give focus a stable place to return.
Show the failed action in its dialog and leave a way to retry. Preserve the
current page when returning from a detail drawer. NavigationDrawer handles
same-page links in Basic and the full workspace alongside the draft guards.

## Records and form controls at every width — local, 12 December 2026

Start a record with the person or seat. Give the decision its own labeled
value and group supporting facts by meaning. Keep phone grids and desktop
grid mode on the same owners. Preserve table mode and separate opt-in actions.
`styles/record-foundation.css` covers the shared record hierarchy.
`styles/roster-fee-records.css` handles student balances, dated fees and
follow-ups. `styles/capacity-records.css` covers seats, allocations and shifts.
Basic keeps its own components and styling.

Use `components/ui/AppSelect.tsx` and `styles/choice-controls.css` for
application listboxes. A list with more than ten choices offers search.
Opening it leaves the keyboard closed on touch until a user enters the
search field. Selection, keyboard focus and hover have distinct cues.
The branch switcher retains its native control.
For a changed selection, `AppSelect` sends one bubbling input event from
the trigger after the controlled value commits. Highlighting an option,
searching the popup or choosing the current value leaves drafts alone.
When a saved settings panel remounts inside an open dialog, mark its
keyed root with `data-workspace-editor` so a completed edit expires with
the old panel. Keep read-only history filters separate from corrections.

Use `components/ui/DateField.tsx` and `styles/date-fields.css` for civil days
and months. Keep the input value in YYYY-MM-DD or YYYY-MM. Supply the
authoritative day and bounds when available. The picker opens in the shared
Dialog, including inside other editors. Date actions are local to that field.
Commit a changed picker value through the field's bubbling input event so
the workspace can retain the draft when access changes. Browsing, cancelling
and choosing the same date must leave the draft alone. Keep filters outside
mutation forms. Mark a read-only filter group inside a drawer with
`data-workspace-filter` so the dialog guard ignores those fields.
Scope that marker to temporary searches, previews and controls that save
immediately. Keep the resulting student, seat or shift selection outside
that scope. Use `notifyWorkspaceEdit` on the owning control when a genuine
button choice changes the draft. Automatic data loads stay silent.

Each mounted editor on the current route owns its draft. Use a stable
`data-workspace-editor` across review and Back, and `data-workspace-dirty`
on the nearest editor or form when its current values can be compared
with the saved values. Clearing or saving one editor must leave others
protected. For desk forms use `data-desk-initial` for controlled inputs
and mount `data-desk-dirty` only while a picker has an unsaved selection.
Shared dialogs in Basic report their dirty state through `useBasicDraft`.
Basic setup tracks changed fields separately for each save target.

When a confirmed departure closes a shared Basic editor, wait for its
draft to unregister before resuming the requested navigation once. Cancel
preserves the editor. Verify Back and Forward with a fresh edit.
Compare seating choices with their initial values independently of fee,
shift and student edits. Reselecting a dashboard student keeps the draft.
Ask before changing students or setup sections when a draft would be lost.
After a dashboard save, retain the acknowledged values if the refresh
fails. Disable further writes until Retry reads a fresh baseline. Keep
pending QR and repair editors open, including on Back, and retain the
entered values when a write fails.

Use `shiftFeeSelection` to keep admission and seat changes consistent.
Staff can link the monthly fee to a single shift or a priced bundle.
For independent shifts, keep the authorized manual amount visible and
editable. A blank amount leaves the current fee alone on a move and uses
the branch default on admission. Zero is an explicit fee. A linked price
replaces manual input and its validation until staff unlink it. Disabling
optional seating before admission clears the link. Once the profile has
saved, a seat retry must preserve the saved fee source.

Test navigation and a plan change after closing a preview, after clearing
a search, after a button-only choice and after saving a second editor.
Cancel the transition and check the actual retained values. Permission
and feature checks stay live throughout. A denial removes private records
even if an editor was dirty.

Native time and local date-time fields keep their existing timezone semantics.
Short editor actions may share a row. Leave destructive confirmations enough
space for separate, fully labeled targets.

## Branch phones — local, 12 December 2026

The [mobile plan](../redesign/mobile-workspace.md) covers the authenticated branch
screens. Below 640px the full workspace uses BranchMobileNav for primary pages
and the existing Drawer and BranchSidebar for direct secondary links. Keep one
menu trigger, the native WorkspaceSwitcher and the separate Account footer.
BranchTopSearch keeps its field near the top. The dashboard prioritizes work
before totals. RecordListPage accepts a scoped class for the roster and payment
history. Shared record spacing, seat filters and payment tabs live in
`shared-ui.css`. Basic retains its own plan-specific navigation, forms and
680px phone layout in `basic-product.css`. The Basic workspace, forms, seats and
fees each have a scoped stylesheet in `styles/basic-*.css`. Preserve the existing consent,
selection, authorization, draft and command owners in both presentations.

The second phone pass uses `mobile-forms.css` for portal fields, paired
actions, administration, setup and import. The existing Dialog owns focus and
scroll locking. Its `ui-mobile-form` opt-in keeps the body scrollable above
the actions on taller phones. Short viewports scroll the entire dialog.
`mobile-allocations.css`, `mobile-student-forms.css` and
`mobile-operations.css` contain the feature-specific layouts. DataTable's
`fitWidth` is opt-in for the short, two-column utilization table. Report
previews keep their independent scroll region.

For [record actions](../redesign/mobile-workspace.md#check-the-actions-behind-the-menus),
keep the target, consequences and any failure in the dialog that owns the
decision. ConfirmDialog uses the full content width for the description.
Dialog excludes collapsed and hidden controls from keyboard navigation.
The shift impact review separates the choice of action from confirmation.
Use the mobile action specs alongside the list and editor checks.

## Branch setup forms — local, 16 November 2026

`CreateBranchDialog` composes compact Dialog/AppPanel sections and FormField
controls for branch details, seats and shift pricing. Full outlined inputs have
44px targets and 16px phone text; shift labels remain visible when filled.
`SeatNumberingBuilder` shares this treatment with onboarding and Add Seats,
including AppButton mode choices and the existing AppSelect. Preserve the shared
portal/focus owner, validation, generation, retry identity and billing handling.
Dialog's optional `contentClassName` lets this long form scroll its fields while
keeping its header/actions stationary; existing consumers retain their defaults.
No primitive defaults or Basic-specific forms change. See the
[migration ledger](../redesign/page-family-migration.md) for local verification,
owner review and release status.

## Completion pass — local, 12 November 2026

The owner’s continuation brief finishes record interiors and deeper workflows on
this foundation. Basic’s complete organization/branch context determines header
height; narrow records give identity its own line before dues. Seat tiles expose
one availability state, selection and a consistent assignment action, with the
existing adjacent details/drawer unchanged. Guided import owns a connected desktop
record/editor workspace and compact mobile step selection; legacy import retains
its steps with compact counts. Source facts, drafts, review and recovery remain
feature-owned. Financial records group fee states, name the primary amount, use
formatted rupees and keep details available. Settings/Billing use shared section
controls with all destinations visible through a mobile selector.

See [completion work and evidence](../redesign/design-completion-2026-11-12.md).
Local verification, final owner visual acceptance and release remain separate.

The final four-area refinement starts Guided Import in its unresolved queue once,
keeps deliberate editor-return choices, and puts assignment decisions before a
collapsed inventory. Compact Analytics metrics sit above a responsive chart with
the branch summary alongside; phones use the existing AppSelect for period and
metric. `lib/feeReceiptDates.ts` owns named-month financial display dates and
minute-level timestamps with timezone context; date-only strings keep their day.
Report CSV data stays raw. Overdue, reminder, Billing and Settings labels use the
existing English/Hindi/Hinglish catalogues. Keep these styles scoped to their
feature owners rather than changing other completed screens.

| Selected rule | Shared owner | Consumers / boundary |
| --- | --- | --- |
| Existing light application palette and body-portal inheritance | scoped block in `styles/tokens.css`; `application-pilot.css` for theme behavior | Existing approved routes and collection overlays; legacy root/public unchanged |
| White compact panel, 10px radius, subtle border/shadow | `AppPanel` compact density / `shared-ui.css` | Dashboard panels and Students record surface; comfortable default unchanged |
| Sans-serif compact actions, forest primary treatment | `AppButton`, exported `appActionClassName` for real links | Dashboard navigation actions, Students header; Button remains an alias |
| Purposeful status accents and neutral summaries | existing `--ui-tone-*` contract | Attention list prioritizes actionable work; utilization advisory remains separate |
| Body, heading, script and numerical font roles | existing token file; compatibility dashboard aliases | Shared variants; Devanagari handling stays at the existing language boundary |
| Dashboard four-metric summary, attention list, charts and secondary queues | `Reference*.tsx` / `reference-dashboard.css` | Feature-specific; never turn these into generic list or chart generators |
| Record header, notices, toolbar, results and pagination | existing UI layer, record pattern | Students supplies real data/actions; no API or business logic in the pattern |
| Field validation, menus, nested overlays and focus recovery | existing FormField, RowActionsMenu, Dialog/Drawer | Keep body portals and request/component identity; no parallel overlay owner |
| Compact Students identity / allocation / financial card | feature-owned `students/StudentRecordCard.tsx`, `.ui-record-card*` in `shared-ui.css` | Students and gallery import the same card; fee arithmetic, permissions and commands stay in the feature |
| Student identity | `StudentMark` | Use the decorative reader beside the full name in student cards, tables, payments and Basic. Keep status and amount labels separate. |
| Quiet initials and focused modal headers | `Avatar tone="quiet"`, `Dialog` | The workspace sidebar and mobile menu link directly to language settings in Account Preferences. Receipts and reports retain their document language controls. |
| Staff roster and access/invitation overlays | `staff/page.tsx` composing RecordList, compact DataTable, AppPanel and Dialog | Feature-owned role, override, invitation and removal workflows; mobile context is role, important state is access, secondary detail is added date |
| Tasks list, related work and activity | `TasksContent.tsx`, `TaskRecordCard.tsx` and `ActivityContent.tsx` composing the same RecordList, compact DataTable, AppPanel and Dialog | Feature-owned assignment, due date, state and evidence links; mobile context is assignee, important values are due date/state, secondary detail is update time |
| Botanical mark on organization entry and consistent branch menu branding | existing `AppLogo markVariant="botanical"` / `LogoMark`; branch reference wordmark | Mobile carries the selected scope into the existing Dialog navigation variant; Account has its own shared collapsible sidebar. Public/legacy logo defaults stay unchanged |
| Shared sidebar presentation | `SidebarFrame`, `SidebarItem`, `account-navigation.css`, sidebar tokens in `tokens.css` | The earlier Standard/Pro design is the reference for Basic, Standard, Pro, organization, entry and Account: 230px desktop width, original two-tone wordmark, plain compact rows and filled green active item. Fixed Account/sign-out footer and independent collapse preferences remain; omit the decorative leaf footer when it competes with Account |
| Account navigation and embedded profile/security | `SidebarFrame`, `AccountSidebar`, `ProfileSecurity`, `account-navigation.css`, token-backed `entrySurface.ts` appearances | Account is the fixed workspace footer across plans; scope-marked base-layer overrides prevent dark provider classes leaking into Account and its portals |
| Cold loading and root error | `RouteLoading`, `app/error.tsx` and `isSelectedApplicationSurfacePath` | Exact current authenticated routes; full-height light cold canvas, nested loading below the persistent shell; public/auth remain excluded |
| Cookie preferences | `AnalyticsProvider` composing AppPanel, shared action styling and the existing explicit overlay theme | Current compact panel and 44px choices, including outside authenticated routes; consent storage, analytics gating, policy destination and the surrounding public theme unchanged |

## Sidebar reference correction 10 November 2026

The owner identified the pre-remote Standard/Pro sidebar as the intended shared
reference. The outlined rows and white active item introduced with the shared
frame were the wrong visual baseline. Reuse the restored shared owners rather
than copying the old generic item treatment to additional surfaces. The source
is the saved 6 November dashboard capture and the sidebar rules retained in
`ca9938b`; the refreshed implementation keeps current Account destinations,
permission filtering, mobile drawers and collapse behavior. The optional leaf
quote is omitted to keep Account visible. Local evidence and final owner review
remain separate in the [restoration report](../audits/sidebar-restoration-2026-11-10.md).

## Rollout source map

The canonical Account Billing page (`/account/billing?organizationId=...`) reuses the
SettingsWorkspace horizontal navigation/SettingsPanel owners, shared AppButton and existing checkout
and outcome dialogs. It is an exact selected authenticated route, including cold
loading/error presentation. Plan, payment and invoice state remains owned by the
billing services; the new navigation does not grant feature access. See the
[billing verification report](../audits/billing-recovery-2026-10-22.md).

| Family | Feature owners | Presentation reuse and preserved boundary |
| --- | --- | --- |
| A · Work queues | `app/branch/[branchId]/{follow-ups,renewals,overdue}` and queue components | Compact lists/cards and status panels; due cohorts, consent, partial/waived balances and reminders keep their existing commands |
| B · Payments | `app/branch/[branchId]/payments` and `components/payments` | RecordList, compact table/cards and scoped collection/receipt overlays; request identities, arithmetic and immutable evidence stay feature-owned |
| C · Seats/Shifts | `app/branch/[branchId]/{seats,allocations,shifts}` | Semantic panels and touch controls around specialized maps/capacity views; overlap and allocation semantics stay feature-owned |
| D · Attendance | `app/branch/[branchId]/attendance` and `components/attendance` | Compact result/card hierarchy around calendar and QR workflows; confirmed evidence, session identity and recovery stay feature-owned |
| E · Settings | `app/account`, branch settings/dashboard settings, organization settings and billing processing pages | Grouped AppPanel/FormField/overlay hierarchy; account identity, writable scope and provider-authoritative billing remain feature-owned |
| F · Reporting | Branch reports, analytics, AI reports and organization analytics pages | Panels, compact tables and responsive report cards; export scope/document language and advisory AI output stay feature-owned |
| G · Guided | Onboarding, invitations and branch import pages | Guided steps use shared controls without adopting record-list structure; token scope and staged import recovery remain feature-owned |
| H · Workspace | `/org` and `/org/[orgId]` pages; `/app` remains a redirect | Workspace panels and route cards; authorized organization/branch discovery and account switching stay feature-owned |

This rollout changes authenticated presentation only. Public Home, Features,
Pricing and FAQ claims need no copy change because the advertised workflows and
feature behavior do not change.

Historical extraction evidence (not the acceptance target for the 10 November refinement): the frozen fixture packet is `docs/redesign/shared-system-evidence/before`.
It uses actual production components, loaded fonts, scale 1 and the fixed
September 22 fixture. The native dashboard is 1491 × 1055 after removing the
21px synthetic ribbon. This fixture is isolated from Clerk, databases and providers.
It is presentation evidence, not evidence of production authorization.

Extraction check: 3 explicit unit files / 22 tests passed; dashboard and all
eight crops have zero differing decoded pixels against the frozen baseline.
See `comparison-extracted.json`. No schema, dependencies, environment or public
copy changes are needed; the change affects authenticated presentation only.

## Reuse rules

Import from `components/ui` and `components/tables`; `Button` is the compatibility
alias of `AppButton`. Add a typed variant to an existing owner when a real consumer
needs one. Keep its default compatible. Do not introduce another button, portal,
CRUD generator, token prefix or feature service inside this layer.

```tsx
import { RecordListPage, RecordListSurface, RecordListState } from "@/components/ui/RecordList";
import { AppButton, Dialog } from "@/components/ui";
import { DataTable } from "@/components/tables/DataTable";

<RecordListPage title={t("Students")} actions={<AppButton density="compact" variant="primary" onClick={openExistingAdmission}>{t("Add student")}</AppButton>}>
  <RecordListSurface label={t("Students")} toolbar={existingFilters} footer={authorizedCount} busy={loading}>
    {loading ? <RecordListState kind="loading" title="Loading students" /> : existingAuthorizedTable}
  </RecordListSurface>
  <Dialog density="compact" open={editing} title={t("Edit student")} onClose={closeExistingEdit}>
    {existingValidatedFields}
  </Dialog>
</RecordListPage>
```

The example shows presentation slots, not a new data abstraction. Students owns
its authorization, cursor requests, fee arithmetic, scalar-response merge and
existing command/recovery components. Result loading/error transitions replace
only the result region. Keep overlays outside that conditional region; key a
workflow by its business identity, never by language. Branch/account changes
clear branch-local UI state. Do not write searches, names, phone numbers or drafts
into a URL or telemetry. Bulk consent still uses only the loaded roster selection.

`DataTable density="compact"` is explicit; its comfortable default and persisted
global density remain compatible. Small screens use the existing card renderer;
wide tables retain a named keyboard scroll region. Names and important values
wrap in Students cards. Preserve 44px touch controls, visible focus, loading,
no-results, error/retry, restricted and readonly states. Use existing reduced
motion handling; the selected theme's fast duration is a semantic token.

The refined Students card uses one surface and identity, allocation and financial
sections. Pass authorized aggregate values into the feature-owned card; undefined
financials mean unknown and `canViewPayments=false` means restricted. Known zero
due and zero paid remain separate facts. Keep every allocation's seat, shift and
bundle/component pair. The name is a labelled entry to an existing permitted
edit/details workflow; its overflow menu is separate. Do not make the container
clickable or add field boxes/full-width action footers. `.ui-record-card-actions`
enlarges only these menu triggers to 44px; desktop menus retain their composition.

Other record families reuse that structural hierarchy, not `StudentRecordCard`.
Staff supplies member identity/email, role, access summary and added date. Keep
its authorized commands in the Staff feature. No financial Student fields belong
in a Staff card. The same `.ui-record-card*` classes can compose feature-owned
records without adding another shared component or changing primitive defaults.
Tasks follows the same structure with a task title, assignee, due date/state and
update time. Manual task edits retain their existing POST/PATCH identities and
source alerts remain links to their authorized source work. The activity view
uses recorded events and the existing dashboard read; it is not an audit log or
a new backend. A saved edit that removes a row from the current filter returns
keyboard focus to the list search.

`Avatar tone="quiet"` uses the existing muted surface/text tokens and does not
encode status. `Dialog languagePlacement="header"` integrates the existing
LanguageControls with wrapping, without changing portals, inertness, focus,
Escape or save behavior. Edit additionally opts into `ui-record-edit-overlay`
for less backdrop tint/blur; other consumers keep their existing backdrop.

`Dialog` / `Drawer` own inertness, focus restoration, Escape and scroll lock. The
compact detail treatment changes presentation only. They still portal to body;
the existing `html:has(workspace)` theme inheritance handles body-level overlays,
menus and toasts. Collection's explicit overlay scope remains supported wherever
it opens. Never move portals to make CSS inheritance convenient.

When adding a selected authenticated route, update the exact route inventory in
`lib/applicationDesignPilot.ts` so a cold loading/error boundary can opt in to
the same theme. The branch gate remains separate from the account/organization
entry selector. Retired AI Messages redirects to Follow-ups; do not activate
public or Clerk-hosted sign-in/up by prefix match. Use the existing `AppLogo` botanical option on a
selected entry/sidebar; its default is intentionally compatible with public
callers. The [bounded closeout packet](../redesign/application-closeout-review.md)
records the route and overlay audit.

Use `useTranslation()` for app-owned interface strings, `useTranslation("document")`
for output, and the public URL dictionary for marketing. Preserve stored names,
notes and AI prose verbatim. Communication language and provider templates are
independent. Hindi headings use the existing Devanagari font; language switches
must keep form values and pending financial command identities.

## Gallery and safe checks

Start the existing fixture with `pnpm exec node tests/application-design-pilot/server.mjs`.
Open `http://127.0.0.1:4187/branch/pilot/gallery?mode=after&lang=en`, replacing
`en` with `hi` or `hinglish` as needed. This is a local harness path only. It imports
AppButton/AppPanel/FormField/AppSelect/Badge/RowActionsMenu/DataTable/ViewToggle,
Dialog and the exact RecordList pattern used by Students. State/density controls
and the actual `StudentRecordCard` renderer
demonstrate the components; they are not product APIs. Synthetic names and examples
never reach a database or provider. No production gallery route or auth bypass exists.

- Scoped UI/workflow units: `pnpm exec node node_modules/vitest/vitest.mjs run --config tests/shared-system/vitest.config.ts` (explicit allowlist, throwing DB/network guard).
- Scoped fixture browsers: `pnpm exec node node_modules/@playwright/test/cli.js test --config tests/shared-system/playwright.config.ts`.
- Final dashboard evidence: `pnpm exec node tests/application-design-pilot/system-capture.mjs after`, then `pnpm exec node tests/application-design-pilot/system-compare.mjs after`. The frozen `before` packet is never overwritten.
- Focused card refinement: `pnpm exec node tests/application-design-pilot/student-card-capture.mjs after`, then `pnpm exec node tests/application-design-pilot/student-card-compare.mjs`. The separate frozen card baseline is `docs/redesign/student-card-evidence/before`; this checks one native dashboard/table frame without regenerating historical packets.
- Palette guard: `pnpm exec node tests/shared-system/check-presentation.mjs 3d58864`.
- Connected build/test: `pnpm exec node tests/dashboard-connected/start-local.mjs build`, `... start`, `... students-test`. The existing runner proves container ID/image/loopback binding/database identity. Build additionally proves transaction read-only mode. Tests use only the existing synthetic fixture and development sessions; external business providers are held. No reset/seed/migration runs here.
- Historical Batch 2: `... batch-two-test Staff` or `... batch-two-test Tasks` uses an explicit connected spec and family filter. Fixture browser specs are `staff-family.spec.ts` and `tasks-family.spec.ts`. For later families, choose explicit safe scoped files and record their exact commands in the local handoff; unchanged historical packets need not be regenerated.
- Shared changes also require lint, production build and representative existing consumers. See the exact results in the local handoff. Never run the broad database-connected repository Vitest config for a presentation change.

Palette additions belong in `styles/tokens.css`. `shared-ui.css` owns primitive
variant/pattern presentation; feature files can retain layout utilities. Existing
dashboard chart fills, matrix colors, artwork and geometry are documented
feature-specific exceptions, frozen by image comparison. The changed-file guard
flags new literal palettes and new duplicated surface styling. Palette counts
are compared per file across removed and added lines, so editing a chart label
does not classify its retained colors as new. `check-presentation.mjs --self-test`
covers retained values, added usages, file boundaries and surface owners. The
guard is deliberately not a whole-repository cleanup. A necessary new exception requires a reason in
this source map and targeted evidence.

See [the migration ledger](../redesign/page-family-migration.md).

## Restored feature navigation — 22 October 2026

The owner requested restoration of the audited omissions while retaining the new
design. Branch navigation keeps its Daily work, Seats and shifts, Fees, Reports,
and Setup and access groups. Following the owner's 23 October correction, retired
AI Messages and Draft follow-ups are removed. Dashboard setup and the authorized
WhatsApp anchor remain under Setup and access. An owner-only Workspace section
at the end of the scrollable menu holds Back to organization. The botanical
artwork sits at the bottom, after the menu. Account settings stays in the header;
another-organization setup is absent from navigation and completed onboarding.
The scrollable branch menu retains a native scrollbar so lower groups are discoverable.

The organization/branch header shows one static current-organization name and a native branch
selector, without an organization or account option in that selector. Below the
desktop breakpoint the branch selector provides a 44 px touch target;
personal Account settings omits workspace controls entirely.
the tablet header grows to fit them. Organization shells wait for initial Clerk
identity before mounting mutable forms, matching branch-shell readiness. Dialog's
shared focus owner prefers the close button unless a feature marks another
`data-dialog-initial-focus` target; confirmation cancel actions keep that priority.
Trial-banner small text uses the existing primary text token for readable
contrast. These are local behavior/accessibility repairs within the selected UI.
`AccountControl` keeps Clerk's provider surface independent of billing/preference
renders while preserving account-identity resets and the selected appearance.
Mobile search owns its arrow-key state and accepts hover selection only from
actual mouse movement. Import mapping cards and tables announce the same source
column with their ERP-field controls; uploaded header text remains unchanged.

`app/branch/[branchId]/loading.tsx` reuses `RouteLoading` beneath the persistent
workspace shell. Leaf-page loading stays inside the content region, keeping
navigation and open overlays visible without changing their focus owners or the
selected design. Six mobile diagnostic repeats passed without retries or
connected-control hidden-ancestor events; the final complete desktop/mobile
browser suite passed 255 cases with 39 conditional skips and no failures or
flaky cases. Owner presentation acceptance and release remain separate.

`DashboardOperationalPreviews` adds recent enrollments and exact recorded overdue
fee review beneath the existing dashboard grid. Existing charts, artwork, matrix,
tokens and grid geometry remain intact. These previews, paged attendance gaps,
branch billing review and saved-recipe management compose AppPanel, AppButton,
Dialog and existing pagination owners. They do not introduce a second visual
system. New application-owned labels use the existing three-language dictionary.
See the [restoration review](../redesign/navigation-restoration-review.md) for
workflow and verification evidence; local implementation is separate from owner
presentation acceptance and release.

## Basic prototype exception — 2026-10-28

The owner explicitly rejected Standard's screens and forms for Basic. The current
review prototype uses independent bp styles and native dialogs under
tests/application-design-pilot/basic-prototype, with four primary areas:
Overview, Students, Seats and Fees. This intentionally isolates hero-derived
visual exploration from Standard/Pro and the shared production UI. It is not
integrated; approved interfaces will later reuse existing domain services.
See the [current review packet](../redesign/basic-prototype-review.md).

## Earlier Basic workspace extension — superseded design, 2026-10-28

The explicit Basic hero-matching request selects a second presentation of the
same core application. `BranchAccessProvider` / `workspacePresentation` own its
server-derived selection; `components/basic` own the small navigation and hero
overview; `styles/basic-workspace.css` owns the opt-in palette and portal scope.
Existing forms, Dialog, Drawer, Toast and record pages remain shared. Literal
hero colors are a scoped reference-copy exception; they must not migrate into
the shared tokens or affect Standard/Pro. Basic does not introduce a product
interface toggle or a separate business layer. See the [review packet](../redesign/basic-workspace-review.md)
and [migration ledger](../redesign/page-family-migration.md) for local evidence,
pending owner review and unreleased status.

## Basic preview reconciliation — 2026-10-29

After incorporating merged main 22d1d09, the approved Basic prototype keeps its
four-area hero design. Its personal Account page follows main's account-only
layout, omitting workspace navigation and returning to the permitted originating
branch/area. Standard/Pro retain main's shared owners and restored dashboards;
only preview data adapters changed. See the updated
[review packet](../redesign/organization-branch-preview-review.md).

## Approved Basic integration — 2026-10-29

The owner's approved narrower Basic design is implemented in components/basic
with styles/basic-product.css. The four primary destinations are Overview,
Students, Seats and Fees. Basic owns its simple forms and numbered seat map;
shared Dialog, language preferences, WorkspaceSwitcher, receipt generation and
authorized domain services remain shared. Dialog overlays and toasts opt into
Basic's bp-prototype scope; the global/full/public palettes remain unchanged.

BranchWorkspaceShell selects this interface from effective server access. There
is no Simple/Advanced preference or production preview flag. The old shared-form
Basic scaffold is superseded and recoverable in the pre-integration checkpoint.
See the [integration review](../redesign/basic-integration-review.md) and
[migration ledger](../redesign/page-family-migration.md) for evidence and review
status. Native preview dialogs remain preview-only; production uses shared Dialog.

### Basic review confirmations — 2026-10-29

BasicStudentStatus and BasicAdmissionReview compose the existing BasicDialog/shared
Dialog owner. Status controls remain on student detail; no extra navigation area is
introduced. The admission review separates original intent from matching records
and never uses the success treatment for an unproven admission. New text uses the
existing English/Hindi/Hinglish catalogue. Receipt dates share feeReceiptDates with
the PDF; account formatting remains the owner of non-receipt dates.

## Visual consistency corrections — 7 November 2026

Fees, setup and individual student routes are explicit selected cold boundaries.
Basic draft/recovery prompts compose ConfirmDialog with the existing application
overlay theme and Basic card styling; native beforeunload remains browser-owned.
Dialog inertness is reference-counted so nested confirmations and parent forms
can close together without disabling the page. The existing root preferences
boundary installs history protection before router listeners; Basic owns when
that guard is active and which exact action can resume. Denied access has a
generic No access state, distinct from a recoverable refresh error. Shared row
menus retain keyboard entry and Escape restoration under reduced motion.

At mobile widths, dashboard controls have 44px targets and the existing named
seating tabpanel scrolls horizontally for the full-size matrix. Desktop geometry
is retained. Import source choices also have 44px targets. Basic seat assignment
uses `AppSelect` for students and current allocations, with 16px mobile text.
The branch switcher keeps its native selector. Seat summaries/cards use complete localized
messages without translating stored names or changing totals. See the
[fix report](../audits/visual-consistency-2026-11-07.md) for local evidence and
separate review/release status.

## Account navigation ownership - 2026-11-06

`SidebarFrame` owns width, collapse, branding, scroll area and bottom Account action for Basic, organization and branch shells. Account uses the same frame with Sign out in its footer. `SidebarContext` preserves accessible labels and tooltips when collapsed. The existing Drawer owns mobile focus and dismissal. `AccountSidebar` groups Profile & security, Preferences and owner-only Billing. Personal forms use SettingsWorkspace without a second sidebar; Billing uses horizontal section buttons. Keep organization/branch configuration at its original scope. See [Account review](../redesign/unified-account-review.md); local verification, owner visual review and release remain separate.

## Account visual audit after remote sync - 7 November 2026

PersonalSettings uses the shared themed ConfirmDialog for in-app unsaved-change
navigation. Cancel keeps the draft and location; Continue resumes the captured
link or history action once. Requests are scoped to the current owner and path,
and pending saves still block navigation. Browser close/reload remains native.
Account's single-row header has a 64px minimum and grows when text wraps; branch
headers retain their geometry. Personal language
controls remain centralized in Preferences as selected by the merged Account
design. See the [fresh audit](../audits/visual-consistency-remote-sync-2026-11-07.md).

At intermediate widths (641-1350px), the dashboard header explicitly places the
artwork in the first column and the title/actions in the wider second column.
Actions occupy a separate wrapping row so translated text cannot collide. This
corrects accidental automatic grid placement without changing the 1440px frozen
desktop presentation. The fresh audit includes 15 width/language combinations.

Below 640px, the shared header stacks Organization and Branch controls so their
labels cannot overlap. The static organization name wraps at its existing font
size while the native branch select retains its 44px touch target. This is scoped
to reference-topbar workspace controls; Account and Basic keep their own headers.
The fresh audit covers four page families in three languages at 320px and 390px.

## Independently billed branches

The branch access provider supplies the effective plan, lifecycle and permissions
to the shared workspace shell. Basic uses the simple workspace. Standard and Pro
use the full workspace and independently check each feature, including WhatsApp.
The import workspace follows the active branch in all three plans. The switcher
uses the authorized directory and resolves the destination before restoring a
page or form. Account Billing keeps the selected organization and branch in the
URL and labels its prices, operations and invoices with that scope.
Use the visible catalogue to show plans and check checkout eligibility separately. A coming-soon plan keeps its label and a disabled action or static preview. Preserve the actual current plan on existing mandates. The [billing fixture](../../tests/billing-verification/billing.spec.ts) covers language, stale links and current plans. The [onboarding fixture](../../tests/onboarding-browser/onboarding.spec.ts) verifies the submitted trial and future plan.

See [local verification and rollout](../billing/independent-branch-rollout.md).
