# Application page-family migration

## Basic review fixes · 16 December 2026

Compared with `57ed170b`, leaving Seats clears the student, source and
destination of a move. A new Overview selection keeps its requested shift.
Fees separate the overdue portion from total remaining dues. The Basic
workspace loads waived rows through the existing payments permission and
merges them by ID, keeping the waiver when the reads overlap. Student and
fee searches accept local phone prefixes. If student access is revoked,
staff can explicitly close uncertain admission recovery and keep the draft
without viewing student details or replaying the request.

Scoped ESLint, 46 unit cases, the presentation guard, production build and
18 authenticated Basic browser cases passed. The initial desktop test tried
to navigate before restored access reached the roster. After waiting for the
roster response, 76 checks passed at 390 and 1440px and four cases skipped
inapplicable widths. The 12 focused checks at 320 and 834px passed. The
local comparison covers seven paired examples at all four widths. Commands
and local evidence are in `test-results/basic-review-310/checks.md`.

No changes to public features, plans, prices or limits require new wording
on Home, Features, Pricing or FAQ. Owner acceptance and release are pending.

### Basic audit after the main update

The audit starts at `bc974c8c`. Profile edits preserve untouched fields after a
refresh. Setup recovery checks the actual shift and its normalized times.
Seat moves retain the selected bundle, check other shift times and reload
after a conflicting booking or repair. Staff can distinguish a replayed move
from the current allocation.

Payment drafts require review when the list of dues or balances changes.
A missing response keeps the operation key. Collection requests include the
existing signed-in account check. A viewer can look up a receipt after losing
collection access. Unrelated work preserves deferred payment and move keys.
A failed refresh keeps active Basic editors open with a retry action.
Historical payments without receipts are labelled, and closing the receipt
prevents a delayed download.

Scoped lint, the presentation guard and 48 unit cases passed. Focused browser
checks at 390 and 1440px exercised interrupted writes, permission changes,
QR settings, altered dues and disputed seat moves. Local regression results,
authenticated checks and paired samples are tracked separately under
`test-results/basic-audit-310/`. No public capability, price, limit or plan
changed. Home, Features, Pricing and FAQ need no wording change. Owner review
and release remain pending.

## Basic daily work on phones and desktop · 16 December 2026

Compared with `59358fd7`, the four Basic destinations still use the Basic
palette, navigation and services. Overview links to the records behind the
counts. The student list keeps filters across profile visits. Profiles group
seat and shift information, monthly fees and outstanding dues. Student and
setup forms explain invalid values in place and keep independent drafts.

Seat selection works in either order for an unseated student. Changing the
student, shift or source allocation invalidates the old seat. A long map has
search and availability filters, plus repair controls for authorized staff.
The shared choice control handles student and allocation selection. A recovered
assignment refreshes the map without posting it again.

Fees group balances and waivers by student. Partial payments show the resulting
balance, retain amounts typed before changing the selected dues and identify
locker rents. The history list supports retry without dropping earlier pages.
The existing receipt and collection services remain authoritative.

The worktree doctor, scoped lint, 39 database-free unit tests, presentation
guard against `59358fd7` and offline production build passed. In the
visual-consistency suite, 66 Basic checks passed at 390 and 1440px. Another
17 targeted checks passed at 320 and 834px. Seven viewport-specific cases
skipped their inapplicable widths. The comparison covered ten paired screens
at all four widths, Hindi and Hinglish at 320px, payment and receipt updates,
and admission through seat assignment, moving and reactivation. Its first
capture stopped at the browser's unsaved-seat prompt. The harness now
accepts that prompt between isolated samples. All 18 authenticated Basic
browser cases passed with a Clerk development owner and a disposable
PostgreSQL database created from the current migrations. The lifecycle
check assigns a seat through the signed-in branch API. The receipt check
creates its own collection. All 25 Basic service tests passed on a separate
disposable database. Local commands and results are in the ignored
`test-results/basic-plan-1216/checks.md`.

The original and updated local examples use synthetic records. No change to
plan entitlements, prices or customer promises requires copy changes on Home,
Features, Pricing or FAQ. Visual approval and release remain pending.
## Pro and WhatsApp hold

On 16 December 2026 the local checkout based on `59358fd7` marked Pro as coming soon in English, Hindi and Hinglish. Public pricing, branch creation, trial selection and Account Billing retain Basic and Standard. The [four scheduled jobs](../production-runbook.md#vercel-schedules) exclude WhatsApp. The former five-minute sender no longer requires a merge hold. See the [public copy record](../product/public-claims.md). Owner review and deployment remain separate.

Local verification used a sample owner and a fresh disposable PostgreSQL instance. The 1,185-test unit selection passed, followed by a focused 72-test run that included the new Pro sales cases. All 317 integration cases passed. Lint, the presentation guard and the offline production build passed. The homepage baselines were reviewed at 390 and 1440px, then verified with updates off. Four signed-out Clerk continuation cases were skipped in the offline configuration.

The ignored gallery under `test-results/pro/gallery` compares five views at 320, 390, 834 and 1440px. The interactive comparison covers pricing, an old Pro link, trial selection and the branch plan menu. Shared checkout validation used the Windows launcher until a separate interactive preview held the slot. The owner authorized serial checks outside the launcher for the remainder of this task.

The browser checks passed for billing (21), onboarding (10), public pages (28) and branch navigation (16). The navigation fixture verifies direct plan URLs. The billing fixture simulates the payment script for button clicks. The pending-save test now follows the existing workspace confirmation after saving before checking the Basic hold notice. It passed at all four widths. No workspace transition logic changed.

### Follow-up review of pre-hold requests

Compared with `8e1f9315`, Account Billing and the processing page now distinguish checking a cancellation from retrying one. A pending checkout explains why plan selection is locked. A rejected saved setup offers Basic and Standard with the original details. Renewals and overdue fees keep manual reminder copy while WhatsApp actions are hidden.

The sample-owner browser checks passed for billing (18), saved setup (12) and reminders (8). Three billing cases passed on rerun after replacing an obsolete expectation for the unavailable Pro button. The local gallery under `test-results/pro/round2/gallery` compares the first hold and the follow-up at 320, 390, 834 and 1440px. The separate interactive guide also keeps the original version available. The unit selection passed 712 cases. All 142 billing mutation and onboarding integration cases passed against a fresh disposable PostgreSQL database with simulated providers. Physical devices, owner acceptance and production deployment remain unverified.

## AI report integration with the mobile workspace · 16 December 2026

After integrating `59358fd7`, the report keeps the mobile workspace layout
and its data timestamp. The [phone journey](../../tests/visual-consistency/mobile-operations.spec.ts)
now follows the overdue action to the collections queue. The report reuses
the shared recorded collections calculation. No schema changes are required.

The Windows launcher ran `pnpm prisma validate`, `pnpm prisma generate` and
`pnpm prisma migrate deploy` with a new, disposable PostgreSQL 16 instance.
All 3,759 tests in 432 files passed with `pnpm test`.
`pnpm test:workflow --configLoader runner`, `pnpm test:worktrees`,
`node tests/shared-system/check-presentation.mjs origin/main` and
`git diff origin/main --check` passed. The local `pnpm test:coverage` rerun
was stopped to free the shared slot. Coverage, lint and build await PR CI.
The browser results below predate integration. Report, mobile and localization
browser checks on the combined changes remain pending.

## AI report layout and document controls · local review, 15–16 December 2026

The [report](../../app/branch/%5BbranchId%5D/ai/reports/page.tsx) opens
with the first check and a direct link to its queue. The remaining checks,
weekly comparison and unused shift slots follow the four fee figures. On narrow
screens, large figures get a full row. Download or print uses the shared dialog
and picker. It keeps a failed language choice available for retry. A delayed
account read updates an untouched picker. No report regeneration is needed
for either operation. The existing plan, permission, branch and data checks
are unchanged.

Local Chrome covered 320, 390, 834 and 1440 px, Basic denial, restricted
staff, Standard and Pro, English, Hindi and Hinglish. The [report](../../tests/application-design-pilot/reporting-family.spec.ts)
and [account](../../tests/application-design-pilot/settings-family.spec.ts) checks
passed 44/44 with no serious or critical axe violations in the report screen.
The [localization checks](../../tests/localization-browser/localization.spec.ts)
cover the account selector and completed receipt. Two stale test assumptions
were corrected after the initial failures. Basic names the branch and required
plan. Interface language is selected in preferences before collecting a fee.

Synthetic comparisons kept the 12 December UI frozen. The local, ignored
`test-results/ai-ui/` directory holds the guide, gallery, matching source
hashes, full commands in `handoff.md` and 80 screenshots. All 160 gallery
image checks and 248 layout checks passed. Both versions opened the same ₹4,200
worklist at phone and desktop widths. The guide exercised language isolation,
refresh failure and recovery. The picker, failed save, saved choice and
disabled exports were captured on each screen size.

Commands ran from the assigned checkout. The two ignored config wrappers
reuse the repository fixtures with installed Chrome and isolated output
directories. The first selects the four visual projects. The second preserves
the desktop and mobile localization projects.

```powershell
$runner = '.\scripts\worktree-run.ps1'
$checkout = (Get-Location).Path
$expected = 'codex/ai-reports'
node scripts/worktree-setup.mjs doctor --expect codex/ai-reports
node "$HOME/.codex/skills/lab-lords-ui/scripts/review.mjs" 'app/branch/[branchId]/ai/reports/page.tsx' 'components/ai/BranchReportContent.tsx' 'components/ai/reportDocument.ts' 'components/settings/LanguageControls.tsx' 'components/settings/useLanguagePreference.ts' 'lib/i18n/analytics.ts' tests/application-design-pilot/reporting-family.spec.ts tests/localization-browser/localization.spec.ts
node tests/shared-system/check-presentation.mjs HEAD
& $runner -Worktree $checkout -ExpectedBranch $expected pnpm test:unit tests/unit/lib/localization.test.ts tests/unit/lib/branch-capabilities.test.ts tests/unit/components/AppSelect.test.tsx tests/unit/components/date-display-preferences.test.ts tests/unit/components/report-default-dates.test.tsx tests/unit/analytics/branch-health-consistency.test.ts tests/unit/analytics/branch-report-cache.test.ts tests/unit/api/ai-entitlement.route.test.ts tests/unit/services/branchReportSnapshot.test.ts
$env:PLAYWRIGHT_REVIEW_EVIDENCE_DIR='test-results/ai-ui/final-evidence'; $env:VISUAL_AUDIT_RUN_ROOT='test-results/ai-ui/final-browser'; $env:VISUAL_AUDIT_PORT='4367'; & $runner -Worktree $checkout -ExpectedBranch $expected pnpm exec playwright test --config test-results/ai-ui/all.config.ts reporting-family.spec.ts settings-family.spec.ts -g 'reporting pages|AI report|document controls|failed refresh|real account settings' --workers=2
& $runner -Worktree $checkout -ExpectedBranch $expected pnpm exec playwright test --config test-results/ai-ui/local.config.ts -g 'language save|late preference save|personal choices|full collection' --workers=1
& $runner -Worktree $checkout -ExpectedBranch $expected node test-results/ai-ui/pair.mjs --capture
& $runner -Worktree $checkout -ExpectedBranch $expected pnpm lint
& $runner -Worktree $checkout -ExpectedBranch $expected node scripts/verify-offline-build.mjs
git diff --check
```

The branch check and UI skill review completed. The presentation guard,
manual review of untracked styles, 77 unit tests in nine files, eight
localization checks, lint, offline production build and diff check passed.
The build also verified both import workflows.

The [public wording review](../product/public-claims.md) still applies.
Home, Features, Pricing and FAQ describe the same advisory summaries and
plans. No public copy changes were needed. Physical devices, a live model and
production data were outside this check. Owner acceptance and release remain
pending.

## Branch AI report — local, 12 December 2026

The [report page](../../app/branch/%5BbranchId%5D/ai/reports/page.tsx)
uses the shared branch guard, compact panels, action buttons and language
preferences. The linked review list, balances, two completed weeks of
collections and shift capacity use the same [report content](../../components/ai/BranchReportContent.tsx)
as the printed and downloadable document.

All 12 [reporting browser checks](../../tests/application-design-pilot/reporting-family.spec.ts)
passed locally on desktop and mobile. They cover the screen, refresh, loss of
access, Hindi and Hinglish at 320 px, print mode and the offline HTML download.
The report screen had no serious or critical axe findings in either viewport.
The desktop, mobile and shift captures are local in
`test-results/reporting/application-rollout-evidence/reporting/`. The earlier
checked-in captures show the retired design.
Owner visual review remains pending. This change has not been released.

## Monthly fee choices during seat changes · 16 December 2026

At `1733c708` the 390px browser checks reproduced two mismatches.
Adding an independent shift hid the manual fee on a move. Unchecking
optional seating left the admission fee source locked to a shift even
though the student request no longer included a link.

All three seat dialogs now use `shiftFeeSelection`. One shift or a priced
bundle can supply a linked price. Otherwise, an authorized manual amount
stays visible. Linking pauses the manual draft and its validation.
Unlinking restores it. Turning off optional seating clears an unsaved
link without changing the fee on a student already saved before a seat
retry. Blank uses the branch default for a new student and leaves the
fee alone on a move. Zero explicitly sets the recurring fee to zero.

### Local verification

Checks ran serially through the Windows launcher on
`codex/mobile-workspace-ui`. Reports are under `test-results/fee-choices-1216`.

- All 69 unit tests passed. They include a rejected move, an interrupted
  fee update, bundle pricing, permission checks and admission recovery.
- All 40 seating and draft cases passed at 320, 390, 834 and 1440px.
  The fee cases check the visible input and actual intercepted payloads.
- Seven of eight adjacent phone cases passed initially. The 320px Edit
  Student size check could measure during the dialog entrance. After waiting
  for the animation it passed three times at each phone width with the same
  44px target and 16px font requirements.
- ESLint on the changed TypeScript files, the review helper, the presentation
  guard, the whitespace check and the provider-isolated production build passed.
- The comparison verified 16 original and updated pairs, including a failed
  fee update followed by a fee-only retry. The guide initially tried to click
  below the phone viewport. Scrolling the frame into view fixed the check.
  Phone and desktop guide checks passed, along with keyboard toggles in
  Hindi and Hinglish at 320px.

<details>
<summary>Reproduction commands</summary>

```powershell
pnpm test:unit AddStudentDialog UpdateAllocationDialog allocation-student-selector allocation-capacity seat-picker student.service student-validation formValidation allocation seatPicker students-api fee-source
pnpm exec playwright test --config tests/visual-consistency/playwright.config.ts --workers=1 --output test-results/fee-choices-1216/seating '--reporter=list,json' seat-drafts.spec.ts --timeout=45000 --project=mobile-390 --project=desktop-1440 --project=mobile-320 --project=tablet-834
pnpm exec playwright test --config tests/visual-consistency/playwright.config.ts --workers=1 --output test-results/fee-choices-1216/adjacent '--reporter=list,json' mobile-allocations.spec.ts mobile-student-forms.spec.ts -g 'student admission and editing|selected seat stays|120-seat map|active allocation cards' --project=mobile-320 --project=mobile-390 --timeout=45000
pnpm exec eslint 'components/allocations/shiftFeeSelection.ts' 'components/allocations/UpdateAllocationDialog.tsx' 'components/allocations/AllocateSeatDialog.tsx' 'app/branch/[branchId]/students/AddStudentDialog.tsx' 'tests/visual-consistency/seat-drafts.spec.ts' 'tests/unit/components/AddStudentDialog.test.tsx' 'tests/unit/components/UpdateAllocationDialog.test.tsx'
node scripts/verify-offline-build.mjs
pnpm exec playwright test --config tests/visual-consistency/playwright.config.ts --workers=1 --output test-results/fee-choices-1216/mobileRepeat '--reporter=list,json' mobile-student-forms.spec.ts -g 'student admission and editing' --project=mobile-320 --project=mobile-390 --repeat-each=3 --timeout=45000
pnpm exec eslint 'tests/visual-consistency/mobile-student-forms.spec.ts' 'tests/dashboard-connected/audit-followups.audit.ts'
node .agent/interactive-review/fee-choices/pair.mjs --verify --resume
node .agents/skills/lab-lords-ui/scripts/review.mjs --base 1733c708
node tests/shared-system/check-presentation.mjs 1733c708
git diff --check 1733c708
```

</details>

The connected admission audit now uses the localized link and seat names
and checks fee restoration before the saved-profile retry. Its disposable
Clerk and database fixture was unavailable, so it was not run. Browser
checks used synthetic records in Chromium. Physical device checks, owner
acceptance and deployment remain separate. No public promise changed on
Home, Features, Pricing or FAQ. No billing rules, access checks, schemas,
schedules, dependencies or environment settings changed.

## Draft recovery and saved dashboard values · 16 December 2026

At `57c820b3`, the browser checks reproduced the Basic confirmation loop
in QR settings and seat repairs, loss of acknowledged dashboard values after
a failed read, resets on reselecting a student and warnings for undone seat
choices. The tests use an isolated branch and hold or reject requests in the
browser. No production records or external providers are involved.

- In Basic, Cancel retains the value. Continue releases shared editors and
  resumes the captured destination once. Forward and a new edit must warn
  again. During a pending QR or repair command, Back keeps the editor open.
  A rejected repair keeps its reason and error visible until dismissal or retry.
- Dashboard threshold, attendance expectations and membership terms retain
  the values confirmed by a write when the next read fails. Retry only reads.
  A failed write leaves the draft editable. Choosing the same student
  preserves edits. Changing students or sections with a draft requires
  explicit discard.
- Changing an allocation, assigning a new seat and adding a student compare
  seating with the original selection. Undoing a seat choice preserves
  independent changes to shifts, fees and student details.

### Local verification

The Windows worktree launcher ran one job at a time on
`codex/mobile-workspace-ui`. Browser sessions used one worker with synthetic
records. Logs and per-run reports are under `test-results/draft-recovery-1216`.

- The database-free unit run passed 186 tests in 19 files. Six initial failures in the
  hook simulator came from reusing the parent's saving state for the child's
  student ID. The simulator now assigns separate hook slots.
- The 320px and 834px run passed 20 tablet and small-phone checks.
- The 390px and 1440px run passed 55 cases.
  One phone-only touch-target check skipped on desktop and passed on mobile.
  Neither browser run needed retries.
- ESLint passed on the 14 changed TypeScript files.
- `node .agents/skills/lab-lords-ui/scripts/review.mjs --base 57c820b3`,
  `node tests/shared-system/check-presentation.mjs 57c820b3`,
  `git diff --check 57c820b3` and `node scripts/verify-offline-build.mjs`
  passed.
- The local comparison initially sent Back before the dirty state appeared.
  It now waits for the editor to register. `node .agent/interactive-review/draft-recovery/pair.mjs --verify`
  checked 16 original and updated pairs and the phone and desktop guide.

<details>
<summary>Unit, browser and lint commands passed to the worktree launcher</summary>

```powershell
pnpm test:unit basicNavigation workspace-navigation-guard BranchWorkspaceShell dashboard-setup DashboardSettingsContent AddStudentDialog UpdateAllocationDialog AllocateSeatDialog allocation-student-selector AppSelect admission-intake dashboard
pnpm exec playwright test --config tests/visual-consistency/playwright.config.ts --workers=1 --output test-results/draft-recovery-1216/adjacent '--reporter=list,json' visual-consistency.spec.ts seat-drafts.spec.ts dashboard-drafts.spec.ts -g 'releases Back once|dashboard save refresh keeps|dashboard same student|deselecting the proposed seat|returning to the current seat|deselecting a seat preserves' --project=mobile-320 --project=tablet-834 --timeout=45000
pnpm exec playwright test --config tests/visual-consistency/playwright.config.ts --workers=1 --output test-results/draft-recovery-1216/verified '--reporter=list,json' dashboard-drafts.spec.ts seat-drafts.spec.ts visual-consistency.spec.ts -g 'blocks Back during a pending save|dashboard |viewing attendance expectations|membership term dates|releases Back once|Basic Back and Forward|Basic link and programmatic|Basic pending operations|Basic repair reason|Basic QR preview|resetting optional seating|deselecting|reverting a new allocation|returning to the current seat' --timeout=45000 --project=mobile-390 --project=desktop-1440
pnpm exec eslint 'app/branch/[branchId]/students/AddStudentDialog.tsx' 'components/allocations/AllocateSeatDialog.tsx' 'components/allocations/UpdateAllocationDialog.tsx' 'components/basic/BasicWorkspace.tsx' 'components/dashboard-features/DashboardSettingsContent.tsx' 'components/dashboard-features/shared.tsx' 'lib/i18n/dashboardFeatures.ts' 'tests/visual-consistency/dashboard-drafts.spec.ts' 'tests/visual-consistency/visual-consistency.spec.ts' 'tests/visual-consistency/seat-drafts.spec.ts' 'tests/unit/components/dashboard-setup-pagination.test.tsx' 'components/basic/BasicDrafts.tsx' 'components/admissions/AdmissionDesk.tsx' 'components/operations/SeatRepairButton.tsx'
```

</details>

Home, Features, Pricing and FAQ promises are unchanged. These fixes cover
signed-in editing and navigation only. No schema, environment,
authorization, billing or scheduler changes are needed. Physical devices,
live authentication, owner acceptance and release remain separate.

## Workspace drafts across plan changes · 16 December 2026

Against `01af4252` at 390px, four new checks reproduced a lost Basic
rejoining date, renewal notes disappearing behind a transition, QR
requirements resetting after opening an applicant, and a warning after
reverting to the saved QR value. All four passed after the fixes.

The branch shell checks all edited, mounted forms on the current page.
A downgrade keeps the confirmation open if a feature gate removes an
editor. Denied access still removes private content immediately. Basic
tracks shared QR and repair dialogs and keeps edits to separate setup
cards independent. The tests cover search without selection, custom
controls, closing nested editors, reverting, saving, cancelling and retrying.
The desktop shift test also caught a validation message moving the
Reserved switch during the first click. Untouched names now wait for
editing or submission before showing errors.

### Local checks

The Windows launcher ran the following checks serially with synthetic
records. Evidence is under `test-results/workspace-drafts-1216`.
The Playwright command uses `pnpm exec playwright test --config tests/visual-consistency/playwright.config.ts`
with `--project=mobile-390 --project=desktop-1440 --timeout=42000`.
The output and JSON reports use a separate name for each run.

- `--workers=2 visual-consistency.spec.ts -g 'calendar access refresh|Basic |renewal notes|access (401|403|404)'` passed 64 cases. Two phone-only
  cases skipped on desktop and passed on mobile.
- `--workers=2 draft-choices.spec.ts draft-filters.spec.ts whatsapp-controls.spec.ts desk-controls.spec.ts waiting-list-retry.spec.ts`
  passed 63 cases initially. The three WhatsApp failures passed on
  rerun after giving the full settings fixture priority and allowing a
  stable page load. The notice test also targets the exact date inputs.
- `--workers=2 dashboard-drafts.spec.ts whatsapp-controls.spec.ts visual-consistency.spec.ts -g 'dashboard threshold|attendance expectations|membership term dates|losing WhatsApp|drafts must be saved|Basic repair reason|Basic QR preview|publishing a QR|Basic rejoining|QR settings survive|QR settings stay|a calendar-only|renewal notes'` passed 25 cases. The desktop QR
  pagination case stopped before the app mounted. Chromium reported
  `ERR_NETWORK_IO_SUSPENDED` for the main script.
- `--workers=1 dashboard-drafts.spec.ts whatsapp-controls.spec.ts visual-consistency.spec.ts draft-choices.spec.ts -g 'dashboard threshold|attendance expectations|membership term dates|losing WhatsApp|drafts must be saved|Basic repair reason|Basic QR preview|publishing a QR|Basic rejoining|QR settings survive|QR settings stay|a calendar-only|renewal notes|reserved switch|Basic setup saves|QR preview|saving a QR'` passed 36 cases, including the
  affected desktop case. Across overlapping runs 142 distinct browser cases passed
  when counted once per title, spec file and viewport.
- `pnpm test:unit BranchWorkspaceShell workspace-navigation-guard desk-form-draft waiting-list-actions enquiry-desk allocation-student-selector whatsapp-collections-ui workspacePresentation admission-intake basic-workspace SettingsWorkspace seat-numbering renewals.test.ts AppSelect UpdateAllocationDialog AllocateSeatDialog AddStudentDialog whatsapp-foundation whatsapp-reports-ui seat-repair DashboardSettingsContent dashboard-setup-pagination BasicReceipt basicNavigation seatNumbering whatsappConsent` passed 201 tests in 24 files.
- `pnpm exec eslint` on the 46 changed TypeScript paths,
  `node .agents/skills/lab-lords-ui/scripts/review.mjs --base 01af4252`,
  `node tests/shared-system/check-presentation.mjs 01af4252`,
  `git diff --check 01af4252` and `node scripts/verify-offline-build.mjs`
  passed.
- `node .agent/interactive-review/workspace-drafts/pair.mjs --verify --resume`
  completed 16 original and updated pairs after a desktop fixture timeout.
  The local comparison covers QR settings after reviewing an applicant,
  restoring a requirement, a student lookup and adding a seat range at
  320, 390, 834 and 1440px. The guide and gallery are local review aids.

Home, Features, Pricing and FAQ need no copy changes. These changes
preserve existing signed-in workflows, entitlements and plan limits.
No service, schedule, schema, migration or environment changes.
Live Clerk sessions, physical devices, owner acceptance and release
remain separate.

## QR sample forms and seat search · 16 December 2026

At 390px on `8dad55ea`, typing a name in the QR preview replaced the
settings draft. Closing the preview lost the edited requirement on the
next Basic refresh. Typing in an open preview without changing a setting
also gave a false warning, as did clearing a search on a 16-seat map. All three
checks failed before the fix. The preview form and search group now opt out of tracking.

With only those two exclusions, a downgrade could still discard a seat
or shift selection after searching. Two additional checks caught this.
Seat and shift buttons now notify the workspace of a choice. Searching,
toggling Available only and clearing leave a real edit intact. The checks
also cover a changed monthly fee and cancelling the transition with an
unsaved QR setting. The guard itself and the public intake form are unchanged.

The Windows launcher ran the checks serially with synthetic data.
Browser commands below use
`pnpm exec playwright test --config tests/visual-consistency/playwright.config.ts --workers=2`
at 320, 390, 834 and 1440px. Evidence is under `test-results/draft-guard-1216`.

- `visual-consistency.spec.ts -g 'QR |seat search and clearing|seat selection alone|student fee history search|calendar-only rejoining'`
  passed 48 cases.
- `visual-consistency.spec.ts -g 'QR preview|seat search and clearing|seat selection alone'`
  passed 24 overlapping cases after expanding the write check to cover the seat allocation endpoint.
- `mobile-allocations.spec.ts join-retry.spec.ts waiting-list-retry.spec.ts`
  passed 38 cases and skipped 10 phone-only cases at wider widths.
- `pnpm test:unit BranchWorkspaceShell AppSelect UpdateAllocationDialog AllocateSeatDialog AddStudentDialog allocation-student-selector desk-form-draft workspace-navigation-guard`
  passed 43 tests in seven files.
- `pnpm exec eslint components/allocations/SeatPicker.tsx components/admissions/IntakeFormSettings.tsx tests/visual-consistency/visual-consistency.spec.ts`,
  `node tests/shared-system/check-presentation.mjs 8dad55ea`,
  `git diff --check` and `node scripts/verify-offline-build.mjs` passed.
- `node .agents/skills/lab-lords-ui/scripts/review.mjs components/admissions/IntakeFormSettings.tsx components/allocations/SeatPicker.tsx`
  identifies the access refresh tests for both controls. The local gallery and
  interactive guide passed checks for all 16 comparison pairs, sample
  isolation and reset.

Home, Features, Pricing and FAQ need no copy changes. The same signed-in
actions and permissions remain available. No schema, migration or environment
changes. Live Clerk, device and owner review remain separate.

## Locker fees, applications, attendance and seating · 15 December 2026

On `62463c6f` a 390px access refresh dropped a dropdown-only change in
both QR form settings and the admission seating decision. Filtering fee
history raised a false warning. Three checks failed and the unchanged
choice passed. On the update, the confirmation keeps both edits through
Cancel. A successful settings save, a dismissed choice and a history
search or month filter leave no draft. Access denial still clears drafts.

Two ₹200 charges for the same student now show L-11 and L-12 on their
cards and waiver confirmations. Cancelling the first waiver and confirming
the second affected L-12 alone. The desk can cancel a pending attendance
invitation only while it is unclaimed. If the claim wins, the account
remains linked and removal needs a fresh decision.

A primary shift edit now updates the bundle immediately. Seat changes
retain shift names, including after a partial bundle selection. Read-only
staff with viewing permission can open the exact allocation from the
drawer and desktop panel. Release stays disabled. A waiting-list search
with no usable phone shows the names and how to proceed.

### Local regression checks

The Windows launcher serialized these runs. Local reports are under
`test-results/ui-findings-1215`. Browser fixtures used synthetic data.
The following arguments follow
`pnpm exec playwright test --config tests/visual-consistency/playwright.config.ts --workers=2`.
Reruns overlap. Width-specific skips are excluded from passes.

- `visual-consistency.spec.ts -g 'QR .*dropdown|student fee history search'`
  passed 16 cases after the initial reproduction with
  `--workers=1 --project mobile-390 --timeout=20000`.
- `visual-consistency.spec.ts -g 'calendar access refresh|access (401|403|404)'`
  passed 52, including the saved settings case.
- `card-details.spec.ts mobile-corrections.spec.ts -g 'locker|waiver|fee cards'`
  passed 10 and skipped two.
- `capacity-records.spec.ts mobile-seat-actions.spec.ts mobile-allocations.spec.ts waiting-list-retry.spec.ts`
  passed 50 and skipped 18 before expanding read-only coverage.
- `date-fields.spec.ts choice-controls.spec.ts join-retry.spec.ts` passed 56.
- `capacity-records.spec.ts mobile-seat-actions.spec.ts choice-controls.spec.ts`
  passed 42 and skipped six after the desktop panel and keyboard timing changes.
- `pnpm exec playwright test --config tests/shared-system/playwright.config.ts --workers=1 attendance-family.spec.ts`
  passed 12. The conflict response is simulated in the browser.
- The local replay of `tests/browser/renewals.spec.ts` passed 12 with
  `pnpm exec playwright test --config .agent/renewals-offline/playwright.config.ts --workers=1`.
  It used the same assertions and API fixtures with synthetic navigation
  and identity. The test now verifies and closes the collection receipt
  before checking the refreshed filters on Standard.

`pnpm test:unit member-attendance memberAttendanceAccess locker-rentals renewals UpdateAllocationDialog AllocateSeatDialog waiting-list-actions BranchWorkspaceShell AppSelect workspace-navigation-guard`
passed 64 tests.
`pnpm test:unit allocation-student-selector AddStudentDialog desk-form-draft studentRejoiningDate`
passed 21.
`pnpm test --maxWorkers=1 tests/integration/services/student-self-attendance.test.ts`
passed seven tests on an empty disposable PostgreSQL 15 database after
71 migrations. These included accepting just before cancellation and
racing both operations. The test database was removed.

The local comparison initially expected a desktop drawer and clicked the
waiver menu during a focus refresh. The guide now inspects the desktop
side panel and focuses payment history before choosing a charge. The
gallery shows 36 pairs at 320, 390, 834 and 1440px. Its checks loaded
both images for each task and width. The local comparison also verified
that a sample waiver stays in the chosen frame, reset restores the two
charges and a QR edit survives simulated access refresh.

Scoped `pnpm exec eslint` initially reported a purity issue in the
dropdown's keyboard timing. Using the event timestamp fixed it. ESLint
passed on all 28 changed TypeScript files, including the new service test.
`node .agents/skills/lab-lords-ui/scripts/review.mjs` covered all 14
affected presentation paths. `node tests/shared-system/check-presentation.mjs 62463c6f`,
`git diff --check` and `node scripts/verify-offline-build.mjs` passed.
The build generated 82 pages and verified both import workflows.

Home, Features, Pricing and FAQ need no copy change. These corrections
preserve the advertised capabilities. Deploy the attendance handler and
controls together as described in the [runbook](../production-runbook.md#student-self-check-in).
No new schema, migration, environment or scheduling change is needed.
Live Clerk, physical devices, owner approval and deployment remain open.
The [16 December hold](#pro-and-whatsapp-hold) supersedes the earlier merge restriction for the five-minute WhatsApp sender.

## Basic student actions · 15 December 2026

At 320px on `ea7d1c34`, the new browser assertion caught “student”
breaking inside the word in Add student. The student roster now gives
Add student its own row on phones. QR applications and Import students
can wrap onto separate rows. The shorter search hint fits in English,
Hindi and Hinglish. The first tablet seat has no leading separator and
desktop fee labels stay inside their column. The final student was
reachable above daily navigation before and after the change.

Local checks used the Windows launcher, one worker and synthetic data.
Reports and 24 screenshot pairs are under `test-results/basic-repair-1215`.

- `pnpm exec playwright test --config tests/visual-consistency/playwright.config.ts --workers=1 completion-records.spec.ts visual-consistency.spec.ts -g 'Basic|calendar access refresh'`
  passed 60 cases and skipped four phone-only cases at wider widths.
- After the tablet and desktop adjustments, the same command with
  `completion-records.spec.ts -g 'Basic'` passed 12 overlapping cases.
  The checks measure word boundaries and search text, open the last
  record and check the fee label and arrow at 320, 390, 834 and 1440px.
- `pnpm test:unit basicNavigation localization BasicReceipt BranchWorkspaceShell workspacePresentation`
  passed 59 tests in six files.
- `pnpm exec eslint components/basic/BasicWorkspace.tsx lib/i18n/basicProduct.ts tests/visual-consistency/completion-records.spec.ts`,
  `node tests/shared-system/check-presentation.mjs ea7d1c34`,
  `git diff --check` and `node scripts/verify-offline-build.mjs` passed.
  The build generated 82 pages and verified both import workflows.

Only signed-in Basic presentation changed. Home, Features, Pricing and
FAQ need no copy changes. Physical device and owner review remain open.
The Vercel deployment of the preceding revision failed after compilation.
The sender was still scheduled on that revision. See the later [Pro and WhatsApp hold](#pro-and-whatsapp-hold).

## Calendar draft protection and public pages · 15 December 2026

The original `047c0fa7` lost a calendar-only rejoining date on the next
Standard-to-Basic access poll at 320, 390, 834 and 1440px. The new picker
notifies the owning field once when React commits a changed value. The
existing workspace confirmation keeps the draft through Cancel. Continuing
twice moves to Basic without reactivating the student. Month and year
browsing, closing the picker, selecting the same value, and filtering
attendance history or payments leave the workspace guard alone. Closing
Reactivate Student discards the draft, so a later refresh on the same page
does not ask about a closed form.

Local Chromium reports and the 20-pair comparison gallery are in
`test-results/ui-calendar-public-1215`. The visual fixtures used synthetic
students and access responses. Both versions were checked with the same
date and branch. The gallery, sample write, restart and independent preview
states passed. Physical devices and owner review remain outstanding.

Through the assigned launcher, `pnpm exec playwright test --config tests/visual-consistency/playwright.config.ts date-fields.spec.ts visual-consistency.spec.ts desk-controls.spec.ts --workers=3 --fully-parallel`
passed 126 cases with six phone-only exclusions at larger widths. After
the closed-editor correction, a focused run of the first two files with
`-g 'date-fields.spec.ts|calendar access refresh|Basic access refresh errors|access (401|403|404)'`
passed all 64 cases. This covered Standard and Pro, Today, Clear, keyboard
selection, temporary refresh failures and revoked access. The earlier
and focused runs overlap. `pnpm test:worktrees` passed all 17 cases.

The earlier public run stopped at a development authentication redirect
to `offline-build.invalid`. The [offline public configuration](../worktrees.md#public-pages-without-a-clerk-instance)
serves a local build and simulates the signed-out client only in Playwright.
Home, Features, Pricing and FAQ already describe the independent branch
plans documented in [public claims](../product/public-claims.md). The
pricing and FAQ tests now check those facts. The Windows landing baselines
show the current branch-plan sentence, which wraps to one fewer line at
390px. No public wording, provider checks or plan rules changed.

After `node scripts/verify-offline-build.mjs` generated 82 pages and
verified both import workflows, `pnpm exec playwright test --config playwright.public-offline.config.ts --workers=3 --fully-parallel --update-snapshots=none`
passed 134 cases in desktop and mobile Chromium. Matching the earlier
report by file, title and project accounted for all 154 cases. All 132
previously failing cases and both previous successes passed on the
first attempt in the final run. The same 20 cases were skipped
because they require a real Clerk instance. This run did not exercise
the provider handshake or real sign-in.

`pnpm test:unit studentRejoiningDate BranchWorkspaceShell workspacePresentation workspace-navigation-guard desk-form-draft public-localization public-site.test PublicProofSection PublicConsent AddStudentDialog EditStudentDialog`
passed 75 tests in 11 files. Scoped `pnpm exec eslint` passed for the
13 changed application, browser, configuration and launcher files.

## Mobile workspace PR checks · 15 December 2026

Compared `codex/mobile-workspace-ui` with `5d468d5f` using the Windows
worktree launcher. Local reports are in `test-results/pr-mobile-ui-1214`.
These are Chromium checks with synthetic records. Physical device testing,
owner acceptance and deployment remain separate.

- `pnpm test:coverage --maxWorkers=1` passed 3,725 tests across 428 files.
  The test run and both import browser journeys used disposable PostgreSQL.
  The workflow, worktree and organization model checks passed. Lint passed
  with one warning in generated coverage output. The offline build generated
  82 pages and verified both import workflows.
- The visual consistency and shared system suites passed 672 applicable
  cases across 320, 390, 834 and 1440px. Four passed on rerun after a host
  pause. The suites skipped 124 width-specific cases. All 99 billing and
  36 onboarding checks passed after isolating the seat repair server action
  from the onboarding fixture.
- The Basic organization preview now reserves space for its bottom
  navigation. The normal seat assignment and payment journey passed on
  mobile. The branch-switch test checks the accessible heading and the
  pending balance after releasing a delayed response. It passed at all
  four widths.
- The initial comparison reproduced 46 failures against `5d468d5f` in
  the same synthetic fixtures. It covered failing cases and the complete
  localization suite. Saved Clerk sessions were unavailable for connected
  browser checks.

### Browser test follow-up

The organization journeys now use the branch sidebar or mobile More menu
and check the return to the same roster. Navigation tests cover Profile &
security, Preferences and branch removal in Account billing, including
cancel, retry with the original request key and undo. Dashboard checks
cover the four current metrics, the actionable count, empty and restricted
states, and the destinations for follow-up work.

Language changes while a dialog is open use the existing preference refresh
helper. The tests check the draft and submitted values across language
changes. Only the attendance fixture needs Standard access. The localization
server now serves the app's fonts so the Hindi receipt test can download
and check the PDF.

The reports in `test-results/ui-regression-1215` match all 46 earlier
failures by file, test title and Playwright project. All 46 passed on the
branch, with no new skips or retries. The wider rerun passed 81 cases.
The table gives the arguments to `pnpm exec playwright test --config`
through the worktree launcher. The standard projects used
`--fully-parallel --workers=3`. The native project used one worker.

| Config and selection | Passed | Previously failing | Report |
| --- | ---: | ---: | --- |
| `tests/application-design-pilot/organization-preview/playwright.config.ts` | 28 | 6 | `org.json` |
| `playwright.localization.config.ts` | 16 | 8 | `languages2.json` |
| `tests/application-design-pilot/playwright.config.ts reference.spec.ts` | 20 | 16 | `dashboard2.json` |
| `tests/navigation-restoration/playwright.config.ts -g 'restored navigation stays\|branch billing removal\|account settings retain\|cold loading fills'` | 16 | 16 | `nav.json` |
| `tests/application-design-pilot/reference.playwright.config.ts --project=desktop-native -g 'native reference geometry'` | 1 | 0 | `native.json` |

The four standard widths skipped the native-only case by design. It
passed at 1491px, including the dashboard accessibility scan and reduced
motion. `pnpm exec eslint` on the seven changed test and fixture files,
`node tests/shared-system/check-presentation.mjs 5d468d5f`,
`node scripts/verify-offline-build.mjs` and `git diff --check` passed.

This follow-up changed tests, fixtures and local validation evidence.
No production UI, public copy, domain rules, database schema or deployment
settings changed.

## Student icons · 14 December 2026

`StudentMark` replaces initials in student cards, the roster table, payment
cards, collection history, and Basic student and fee views. The inline reader
uses one of five existing ink colors based on the displayed name. Different
students can have the same color. Renaming a student can change the color.
The icon is decorative and excluded from screen reader names. Staff, tasks,
account avatars and the narrow roster's name-first layout remain unchanged.
The [design guide](../ai/application-design-system.md) and both copies of the
UI helper cover these student and payment consumers.

The change needs no external image service, new personal data, database,
schema, migration or configuration. It leaves permissions, actions, fee
values, enrollment status and public product claims unchanged. Home, Features,
Pricing and FAQ need no wording changes.

### Local checks in the mobile worktree

The base remains `5d468d5f`. The guarded Windows launcher and detached commit
are listed in the full UI review below. All examples use synthetic records.

- `pnpm test:unit tests/unit/components/record-pattern.test.tsx tests/unit/components/AddStudentDialog.test.tsx tests/unit/lib/student-roster.test.ts tests/unit/pages/student-deactivation.test.tsx tests/unit/pages/payments-request-order.test.tsx tests/unit/lib/basicNavigation.test.ts`
  passed 69 tests. `pnpm test:unit tests/unit/theme-contract.test.ts tests/unit/application-pilot-theme.test.ts tests/unit/components/record-pattern.test.tsx`
  passed 26 tests including the overlapping record checks. The first theme
  run found a constructed CSS token name. The reader now lists each token
  explicitly.
- `pnpm exec playwright test --config tests/visual-consistency/playwright.config.ts completion-records.spec.ts card-details.spec.ts completion-financial.spec.ts --workers=3 --output test-results/student-mark/views`
  passed 36 checks. `pnpm exec playwright test --config tests/shared-system/playwright.config.ts student-card.spec.ts payments-family.spec.ts --workers=3 --output test-results/student-mark/cards '--reporter=list,json'`
  passed 20 with 12 deliberate viewport skips.
- `node .agent/mark-widths.mjs` checked five screens at 320, 390, 834 and
  1440px. The first visual review found the dark theme's light ink on
  Basic. Sharing the light theme's text tokens on the reader corrected it.
  `node .agent/mark-narrow.mjs` refreshed the narrow Basic captures.
- `node .agent/interactive-review/library/mark-pair-final.mjs --verify`
  checked the rendered colors, matching roster and fee icons, search,
  and isolated comparison at 390 and 1440px. `node .agent/mark-gallery.mjs`
  verified 22 pairs across seven views in
  `test-results/student-mark/gallery/application-review.html`. The gallery
  compares the previous round to this change. The live guide retains the
  original merge as its starting point.
- `pnpm lint`, `pnpm exec eslint components/ui/StudentMark.tsx`,
  `node scripts/verify-offline-build.mjs`, `git diff --check`,
  `node tests/shared-system/check-presentation.mjs 5d468d5fd6f50a799a7e0d733a50bcbaf7ea301e`
  and `node .agents/skills/lab-lords-ui/scripts/review.mjs @paths` passed.
  The new icon was also inspected directly. Physical device checks,
  owner review and release remain separate.

## Full UI review · 14 December 2026

The default [UI handoff](../../.agents/skills/lab-lords-ui/SKILL.md) now opens
with a screenshot gallery. The hands-on comparison is separate. The review
helper also includes Basic, task activity, imports and the shared workflow
tests. The installed and project copies agree. The local gallery is
`test-results/ui-review-20261214-1214/gallery/application-review.html`
in the detached mobile-ease checkout. Its images use sample data only.
Navigation in the gallery never reloads an app preview.

The review corrected tests that still looked for native dates, shift buttons
and the previous onboarding steps. The recovery check verifies the selected
plan, fee, seats and workspace across response loss and account changes.
The visual server retries connection resets only for shift reads. Organization
screens use the sample slot counts. Synthetic seat trends now use occupied
places divided by shift capacity. The previous preview returned collected
amounts as percentages. The mobile test reads the actual chart table.
These are review and test changes only. No product UI, domain, data access,
schema, deployment or public wording changed in this verification round.

### Local checks on 5d468d5f

The Windows commands below ran through
`scripts/worktree-run.ps1 -Worktree $checkout -ExpectedCommit 5d468d5fd6f50a799a7e0d733a50bcbaf7ea301e`
for suites, preview servers and builds. Evidence is under
`test-results/ui-review-20261214-1214`. The local .agent launchers keep
the comparison source and generated screenshots out of Git.

- `pnpm exec playwright test --config tests/visual-consistency/playwright.config.ts --workers=3`
  passed 404 initially. Two Basic tests hit a connection reset and 94 cases
  skipped by design. `pnpm exec playwright test --config tests/visual-consistency/playwright.config.ts visual-consistency.spec.ts --grep 'Basic Back and Forward|Basic pending operations' --project desktop-1440 --project tablet-834 --project mobile-390 --project mobile-320 --workers=1`
  passed all eight, including both failed IDs.
- `pnpm exec playwright test --config tests/shared-system/playwright.config.ts --workers=3 --output test-results/ui-review-20261214-1214/shared '--reporter=list,json'`
  passed 249, skipped 30 and failed 17. The failing cases included the old
  selectors and browser suspensions. With the first run's failure list copied
  to a separate directory, `pnpm exec playwright test --config tests/shared-system/playwright.config.ts --workers=2 --last-failed --output test-results/ui-review-20261214-1214/rerun-shared '--reporter=list,json'`
  passed all 17. The reports matched every failed ID to a passing retry.
  Across both suites 672 cases passed and 124 were skipped. Reruns add no
  extra cases to this count.
- `pnpm test:unit tests/unit/components tests/unit/pages tests/unit/utils tests/unit/lib/attendance.test.ts tests/unit/lib/attendance-camera.test.ts tests/unit/lib/attendance-qr.test.ts tests/unit/lib/branch-dashboard.test.ts tests/unit/lib/branch-tool-titles.test.ts tests/unit/lib/dashboard-fixture.test.ts tests/unit/lib/dashboard-presentation.test.ts tests/unit/lib/desk-form-draft.test.ts tests/unit/lib/expense-navigation.test.ts tests/unit/lib/feeReceiptDates.test.ts tests/unit/lib/member-attendance.test.ts tests/unit/services/admission-intake.test.ts tests/unit/services/branch-expense.test.ts tests/unit/services/enquiry.test.ts tests/unit/services/locker-rentals.test.ts tests/unit/lib/student-roster.test.ts`
  passed 513 tests after updating three date field checks. The overlapping
  `pnpm exec vitest run --config tests/account-navigation/vitest.config.ts --maxWorkers 1 --testTimeout 15000`
  passed 847. `pnpm preview:operations --only working --verify-design`
  passed all 20 operations checks and the font check.
- `node .agent/review-widths-1214.mjs`, `node .agent/refresh-organization.mjs`
  and `node .agent/refresh-analytics.mjs` drove
  `node --import tsx tests/visual-consistency/sweep.mjs` and
  `node tests/visual-consistency/desktop-comparison.mjs`. The final inventory
  covers 33 routes at 320, 390, 834 and 1440px with no failed captures, page
  errors, failed API responses or page overflow. Contrast passed on all 33
  at 390px. The desktop check identified the four dashboard media rules and
  found no changed pixels at 1440px when removing them. This compares
  responsive rules on the same markup.
- `node .agent/interactive-review/library/gallery-pair.mjs --verify` passed
  the eight synthetic tasks in both versions at 390 and 1440px and the guide
  checks. The initial screenshot pass timed out on cold starts and a polling
  dashboard. `node .agent/interactive-review/library/recover-pair.mjs --verify`
  completed all 120 pairs. `node .agent/interactive-review/library/chart-pair.mjs --verify`
  refreshed both analytics images after using the gallery's original access
  fixtures. An initial capture without them timed out waiting for seat data. The 390px organization example deliberately
  shows analytics unavailable. Native picker popups that Chrome cannot capture
  are represented by the focused field.
- `node .agent/review-gallery.mjs` opened all 540 images and checked the 124
  screens at each width, including the comparison controls and navigation.
  The gallery opened no browser dialogs. The optional live preview still asks
  before resetting an example.
- `pnpm lint` and `node scripts/verify-offline-build.mjs` passed, including 82
  static pages and two import workflows. After the sample chart correction
  `pnpm exec playwright test --config tests/visual-consistency/playwright.config.ts mobile-operations.spec.ts --project mobile-320 --project mobile-390 --workers=2 --output test-results/ui-review-20261214-1214/final-operations` passed all ten tests.
  `pnpm exec eslint tests/application-design-pilot/synthetic-api.ts tests/visual-consistency/mobile-operations.spec.ts`
  and `pnpm exec tsc --noEmit --incremental --tsBuildInfoFile test-results/ui-review-20261214-1214/types.tsbuildinfo` passed. The chart library logged initial sizing
  warnings during browser checks. The rendered chart was visible and the
  table showed 13% for two occupied places out of sixteen.
- `node .agents/skills/lab-lords-ui/scripts/review.mjs @paths` covered the
  changed and untracked code paths. `node tests/shared-system/check-presentation.mjs 5d468d5fd6f50a799a7e0d733a50bcbaf7ea301e`
  and `git diff --check` passed. The additional scan of 15 untracked UI
  files found a staff selection inset using a theme token.
- The previous live comparisons were restored. Local HTTP checks returned
  200 on 3015, 3018, 4201 and 4202 and 302 on 3016 and 3017 once startup
  finished. The two application previews reported the expected before and
  after versions of 5d468d5f.

This is local browser evidence. Real devices, production data, external
providers, owner approval and release are outside the review.

## Library desk and member workflows

Local review on 14 December 2026. The separate mobile checkout advanced
56 commits from `017b30be` to `5d468d5f` (merge #305). The comparison
uses the merged source as the original and the mobile changes as the
updated version. Eight migration files arrived with the merge. The UI pass
adds no database, API, service, package or environment changes. Only the
local Prisma client was regenerated. No migrations ran.

### What changed on the desk

- Students keeps QR applications in Tools on phones. A cancelled decline
  preserves the application and a stale seat requires a new choice. Public
  applicants can see the original answers when retrying an uncertain receipt.
- Enquiries lead with callback status, assignee and date. Waiting-list offers
  keep the selected seat visible even after a filter hides it. Repair actions
  explain when the current allocation has to be managed first.
- Locker handover and return show the holder, charge date, amount and history.
  Attendance names the selected student and checks for a newly accepted
  invitation before offering another removal attempt.
- Expenses separate the summary, bills and register. On phones, expenses
  stay in Fee tools wherever available. Desk fields keep their form names,
  validation and draft checks. Basic retains its own navigation and access
  rules.

See the [shared owners](../ai/application-design-system.md) and
[public wording](../product/public-claims.md). The [UI skill](../../.agents/skills/lab-lords-ui/SKILL.md)
also maps the new workflows to desk, admission, seat and attendance checks.

### Local verification of merge #305

Windows suites, builds and the preview used
`scripts/worktree-run.ps1 -Worktree $checkout -ExpectedCommit 5d468d5fd6f50a799a7e0d733a50bcbaf7ea301e`
from the mobile checkout. Synthetic visual runs set `VISUAL_AUDIT_PORT`
to 4364. Each run kept evidence in a separate `test-results/flow-<run>`
directory.

- `node scripts/worktree-setup.mjs doctor --expect 5d468d5fd6f50a799a7e0d733a50bcbaf7ea301e` and `pnpm prisma generate` passed.
- `pnpm test:unit tests/unit/components/AddStudentDialog.test.tsx tests/unit/components/tasks-save-during-search.test.tsx tests/unit/lib/application-design-pilot.test.ts tests/unit/lib/basicNavigation.test.ts tests/unit/lib/branch-tool-titles.test.ts tests/unit/lib/desk-form-draft.test.ts tests/unit/lib/expense-navigation.test.ts tests/unit/lib/member-attendance.test.ts tests/unit/lib/seat-view-state.test.ts tests/unit/pages/branch-expenses.test.tsx tests/unit/pages/enquiry-desk.test.tsx tests/unit/pages/member-attendance.test.tsx tests/unit/pages/waiting-list-actions.test.tsx tests/unit/services/admission-intake.test.ts tests/unit/services/branch-expense.test.ts tests/unit/services/enquiry.test.ts tests/unit/services/locker-rentals.test.ts tests/unit/services/seat-map.test.ts tests/unit/lib/localization.test.ts tests/unit/components/AppSelect.test.tsx tests/unit/components/AllocationsTable.test.tsx tests/unit/components/allocation-student-selector.test.tsx tests/unit/pages/payments-request-order.test.tsx tests/unit/pages/student-deactivation.test.tsx tests/unit/lib/student-roster.test.ts` passed 207 tests.
- `pnpm exec vitest run --config tests/shared-system/vitest.config.ts --maxWorkers 1` passed 187 tests in 29 files.
- **merged-mobile** — `pnpm exec playwright test --config tests/visual-consistency/playwright.config.ts mobile-workspace.spec.ts mobile-seat-actions.spec.ts mobile-allocations.spec.ts mobile-shift-removal.spec.ts mobile-operations.spec.ts mobile-student-forms.spec.ts --project mobile-320 --project mobile-390 --workers=2` passed 49 of 50. Expenses displaced the first payment at 320px in Hinglish. After using Fee tools, **mobileRetry** passed all eight with `pnpm exec playwright test --config tests/visual-consistency/playwright.config.ts mobile-workspace.spec.ts --project mobile-320 --project mobile-390 --workers=2`.
- **newdesk** — `pnpm exec playwright test --config tests/visual-consistency/playwright.config.ts desk-controls.spec.ts waiting-list-retry.spec.ts join-retry.spec.ts --project mobile-320 --project mobile-390 --project tablet-834 --project desktop-1440 --workers=2` passed 32 of 36. Four keyboard tests sent an arrow before the calendar had focus. **deskRetry** waited for the focused date. `pnpm exec playwright test --config tests/visual-consistency/playwright.config.ts desk-controls.spec.ts --project mobile-320 --project mobile-390 --project tablet-834 --project desktop-1440 --workers=2` passed all 12. Matching the latest results by file, title and project across these four runs gives 86 distinct passes.
- **newpilot** — `pnpm exec playwright test --config tests/shared-system/playwright.config.ts student-card.spec.ts attendance-family.spec.ts --grep 'QR seating|locker|attendance route|member access removal' --project mobile-320 --project mobile-390 --project tablet-834 --project desktop-1440 --workers=2 --output test-results/flow-newpilot/focused` passed its applicable checks. A fast in-memory retry on desktop exposed a focus race after member removal. Focus now follows the rendered result and the confirmation cleanup.
- **finalPilot** — `pnpm exec playwright test --config tests/shared-system/playwright.config.ts student-card.spec.ts attendance-family.spec.ts --grep 'QR seating|locker|attendance route|member access removal|changed invitation' --project mobile-320 --project mobile-390 --project tablet-834 --project desktop-1440 --workers=2 --output test-results/flow-finalPilot/focused` passed 18 cases. The allocator test explicitly skips two widths to target one phone card and one desktop table.
- `pnpm lint` and `pnpm exec eslint components/attendance/ReceptionTools.tsx tests/application-design-pilot/attendance-family.spec.ts` passed.
- `node scripts/verify-offline-build.mjs` passed before and after the focus fix, including TypeScript, all 82 static pages and both import workflow manifests. The build masks provider settings and uses an unavailable database target.
- `node tests/shared-system/check-presentation.mjs 5d468d5f`, `git diff --check` and local document link checks passed. A separate scan of 15 untracked components and styles found no literal palette additions or unowned shadows.
- `node .agents/skills/lab-lords-ui/scripts/review.mjs --base 017b30be` and targeted path checks covered the added workflows. `node --check .agents/skills/lab-lords-ui/scripts/review.mjs` passed. Both copies passed `python ~/.codex/skills/.system/skill-creator/scripts/quick_validate.py <skill-directory>` with isolated validator dependencies. The files matched. Both instruction routes and implicit use were verified along with 14 example mappings.
- `node .agent/interactive-review/library/pair.mjs --verify` first exposed the desktop focus race. The initial guide test also dismissed the browser's reset confirmation. The corrected local check `node .agent/interactive-review/library/verify-live.mjs` passed all eight scenarios in both versions at 390px and 1440px. The guide check switched views, preserved an open draft and accepted the reset before changing tasks. A first connection probe ran while the build held the slot. The subsequent probe verified both source identities and all six local endpoints.

The comparison uses separate browser memory and simulated server replies.
These checks provide local evidence only. Database integration, provider
behavior, real QR scans, physical phones, owner review and deployment are
separate.

## Core operations and automatic UI review — local, 14 December 2026

The detached mobile workspace integrated 27 commits through `017b30be` on
`origin/main`. The [UI skill](../../.agents/skills/lab-lords-ui/SKILL.md)
and [repository instructions](../../AGENTS.md) cover signed-in UI work,
including features with secondary actions. The installed copy and the
Lab Lords rule in the local Codex home also support older worktrees.
These local settings do not travel with Git.

### What changed

- Clear a search without changing the shift. Reset both with Clear filters.
  The roster now uses the singular form for one result. Returning to this
  month restores focus to the month control.
- Branch search clears the old keyboard selection as soon as the query changes.
  Reopening an active link or jumping to a section dismisses the mobile menu.
  Cancelling a draft warning keeps the menu and the draft.
- Reports keep their existing range checks when edited by calendar. Tasks
  keep their search and save behavior. Attendance keeps the current list
  page when returning from history. Analytics labels the refresh time.
- Staff can distinguish active links by role, creation time and expiry.
  A failed revocation keeps the confirmation open. On success, focus moves
  to the remaining list after the dialog releases its focus lock. Expanding
  older imports focuses the first new file, including long translated names.

These changes use existing APIs and authorization. There is no migration,
schema, dependency, environment or provider change. The [public wording
review](../product/public-claims.md) covers Home, Features, Pricing and FAQ.
Owner acceptance, physical devices and release remain separate.

### Local checks

Windows application suites and builds used `scripts/worktree-run.ps1` with
`-Worktree` set to the mobile checkout and `-ExpectedCommit 017b30be580ff7d17894f895d71a674073673115`.
Browser checks used synthetic data and local fixtures. Visual runs set
`VISUAL_AUDIT_PORT` to 4364 and wrote separate output under
`test-results/flow-<run>/focused`. The following runs include the initial failures and their reruns.

- **sync** — 20 passed. Four invite failures exposed generic recovery copy.
  `pnpm exec playwright test --config tests/visual-consistency/playwright.config.ts operations-filters.spec.ts record-filters.spec.ts secondary-actions.spec.ts --project mobile-320 --project mobile-390 --project tablet-834 --project desktop-1440 --workers=2`
- **syncnav** — 14 passed, 14 width-specific skips. Four failures exposed a missing organization snapshot in the fixture.
  `pnpm exec playwright test --config tests/visual-consistency/playwright.config.ts refinement.spec.ts sidebar.spec.ts --project mobile-320 --project mobile-390 --project tablet-834 --project desktop-1440 --workers=2`
- **syncmob** — 66 passed.
  `pnpm exec playwright test --config tests/visual-consistency/playwright.config.ts mobile-workspace.spec.ts mobile-operations.spec.ts mobile-administration.spec.ts mobile-seat-actions.spec.ts mobile-allocations.spec.ts mobile-shift-removal.spec.ts mobile-student-forms.spec.ts mobile-corrections.spec.ts --project mobile-320 --project mobile-390 --workers=2`
- **fixes** — 12 passed, four width-specific skips. Four failures showed that restoring focus could run before the drawer was interactive.
  `pnpm exec playwright test --config tests/visual-consistency/playwright.config.ts secondary-actions.spec.ts branch-search.spec.ts revisit-navigation.spec.ts --project mobile-320 --project mobile-390 --project tablet-834 --project desktop-1440 --workers=2`
- **fixnav** — Four passed with the missing data supplied.
  `pnpm exec playwright test --config tests/visual-consistency/playwright.config.ts sidebar.spec.ts --grep 'every sidebar uses' --project mobile-320 --project mobile-390 --project tablet-834 --project desktop-1440 --workers=2`
- **verified** — 24 passed, including both invite recovery paths, returning to a second attendance page after a history error, opening older imports and the singular roster count.
  `pnpm exec playwright test --config tests/visual-consistency/playwright.config.ts secondary-actions.spec.ts record-filters.spec.ts completion-attendance.spec.ts --project mobile-320 --project mobile-390 --project tablet-834 --project desktop-1440 --workers=2`

Matching the six Playwright JSON reports by file, test title and project
gives 124 distinct passing cases, with no unresolved failures. The additional
command `pnpm exec playwright test --config tests/shared-system/playwright.config.ts shared-system.spec.ts --grep 'failed edits retain|admission validation' --project desktop-1440 --project mobile-390 --workers=2`
passed four cases for failed edits, retained drafts and bulk consent.

- `pnpm test:unit tests/unit/components/AllocationsTable.test.tsx tests/unit/components/SettingsWorkspace.test.tsx tests/unit/components/DashboardSettingsContent.test.tsx tests/unit/pages/student-deactivation.test.tsx tests/unit/pages/payments-request-order.test.tsx tests/unit/lib/localization.test.ts tests/unit/lib/seat-view-state.test.ts tests/unit/lib/student-roster.test.ts tests/unit/components/AddStudentDialog.test.tsx tests/unit/components/UpdateAllocationDialog.test.tsx tests/unit/components/AppSelect.test.tsx tests/unit/components/allocation-student-selector.test.tsx tests/unit/components/report-default-dates.test.tsx tests/unit/components/date-display-preferences.test.ts tests/unit/utils/studentRejoiningDate.test.ts tests/unit/components/tasks-save-during-search.test.tsx tests/unit/lib/accountNavigation.test.ts tests/unit/theme-contract.test.ts` passed 143 tests in 18 files.
- `pnpm exec vitest run --config tests/shared-system/vitest.config.ts --maxWorkers 1` passed 185 tests in 29 files.
- `pnpm preview:operations --only working --verify-design` passed all 20 steps. The local chart fixture logged transient size warnings.
- `node tests/shared-system/check-presentation.mjs 017b30be` passed for tracked files.
- `node --check .agents/skills/lab-lords-ui/scripts/review.mjs` and the Codex skill validator passed. Both skill copies match and allow implicit use. Eight path examples covered navigation, staff, dates, tokens, follow-ups, billing, student cards and an unmapped file. A fresh agent found the helper on a staff review without being told its name. On a checkout without the new staff checks the installed helper recommended the available shared fixture.
- `pnpm lint` and `git diff --check` passed. A separate check of the 11 new application components and styles found no hard-coded colors.
- `node scripts/verify-offline-build.mjs` ran the production build with provider settings masked and an unavailable database target. Compilation, TypeScript, 76 static pages and both import workflow manifests passed.
- `node .agent/updated-review.mjs` verified 32 screen states, 84 image links and narrow viewport fit in `test-results/updated-workflows.html`. The helper and screenshots are local artifacts, separate from the skill.
- `python ~/.codex/skills/.system/skill-creator/scripts/quick_validate.py .agents/skills/lab-lords-ui` and the equivalent check of the installed copy passed with the validator dependencies isolated in `.agent/skill-validation-deps`. Both metadata files enable implicit invocation.

## Records and field controls across screen sizes — local, 12 December 2026

[Interaction checklist](mobile-workspace.md#review-across-screen-sizes) · [Shared owners](../ai/application-design-system.md) · [Public wording](../product/public-claims.md)

The previous pass gave most dialog pairs the same layout and compressed
student and fee cards into a continuous list. Reading a name, a fee balance
and a seat assignment required following several equally prominent lines.
The new pass separates records and puts related facts together across the
phone list and the tablet and desktop grids. Change and End stay separate.
Confirmations can stack, while short editor actions can share available space.

StudentRecordCard, the payment and overdue pages, RenewalsContent and
BasicWorkspace keep their own data sources. The roster separates seat and
joining date from paid, waived, monthly and outstanding amounts. Payment cards
distinguish a partial collection from the remaining balance. The breakdown
can open without starting payment. Basic no longer suggests assigning a seat
when none is recorded or taking a payment on a settled account. Staff, task
and other shared records also use the revised spacing and type.

The capacity pages and AllocationsTable group seat, occupant, status, exact
shift windows and dates. A separate count for displayed bundles uses the
selected tab. Server totals still count allocation rows. Shared styles live
in record-foundation, roster-fee-records, capacity-records, choice-controls
and date-fields, imported by `app/globals.css`. The Basic stylesheet and
mobile form and allocation rules handle their own exceptions.

AppSelect keeps long labels readable and offers search for more than ten
choices. DateField adds a day or month dialog to the native value and input.
The calendar uses the interface language, respects supplied date limits
and closes without changing values on Escape. Reports and attendance retain
branch dates, collection months follow India time, and early membership ends
use the recorded start even after a correction draft. Import, rejoining,
follow-up, renewal, setup and service notice editors retain their existing
submission paths. Time and local date-time inputs keep browser pickers.

### Local verification

Worktree identity passed `node scripts/worktree-setup.mjs doctor --expect e9b079b4fdd70f6eac577b49ec1d06ae0aab71a0`.
The shared launcher used the following prefix from this checkout.

```powershell
& .\scripts\worktree-run.ps1 -Worktree . -ExpectedCommit e9b079b4fdd70f6eac577b49ec1d06ae0aab71a0
```

The first card and dropdown run used the launcher. The long-list assertion
also counted the workspace branch selector. It now checks only the active
listbox. A narrow case timed out during a reload. The full dropdown
suite passed on rerun. Lint passed through the launcher. A library-features
coverage run occupied the shared slot. The owner explicitly approved running
the remaining isolated checks one job at a time alongside it. Idle duplicate
launcher requests were cancelled. Direct runs rechecked the directory and
commit and used `pnpm.cmd` on Windows. Browser checks used a local synthetic
Vite fixture, Chrome emulation and separate ignored output folders.

- `pnpm test:unit tests/unit/components/AllocationsTable.test.tsx tests/unit/components/SettingsWorkspace.test.tsx tests/unit/components/DashboardSettingsContent.test.tsx tests/unit/pages/student-deactivation.test.tsx tests/unit/pages/payments-request-order.test.tsx tests/unit/lib/localization.test.ts tests/unit/lib/seat-view-state.test.ts tests/unit/lib/student-roster.test.ts tests/unit/components/AddStudentDialog.test.tsx tests/unit/components/UpdateAllocationDialog.test.tsx tests/unit/components/AppSelect.test.tsx tests/unit/components/allocation-student-selector.test.tsx tests/unit/components/report-default-dates.test.tsx tests/unit/components/date-display-preferences.test.ts tests/unit/utils/studentRejoiningDate.test.ts` passed 107 tests in 15 files.
- `pnpm exec vitest run --config tests/shared-system/vitest.config.ts --maxWorkers 1` passed 184 tests in 29 files.
- `pnpm exec playwright test --config tests/visual-consistency/playwright.config.ts date-fields.spec.ts choice-controls.spec.ts --project mobile-320 --project mobile-390 --project tablet-834 --project desktop-1440 --workers=2` passed all 32 tests.
- `pnpm exec playwright test --config tests/visual-consistency/playwright.config.ts completion-records.spec.ts card-details.spec.ts capacity-records.spec.ts completion-financial.spec.ts --project mobile-320 --project mobile-390 --project tablet-834 --project desktop-1440 --workers=2` passed 52 tests.
- `pnpm exec playwright test --config tests/visual-consistency/playwright.config.ts mobile-shift-removal.spec.ts mobile-corrections.spec.ts mobile-seat-actions.spec.ts mobile-allocations.spec.ts mobile-workspace.spec.ts mobile-operations.spec.ts mobile-student-forms.spec.ts mobile-administration.spec.ts --project mobile-320 --project mobile-390 --workers=2` passed 64 of 66. Both failures counted the branch option along with the shift destination. Scoped the assertion to the open listbox and reran all five shift-removal cases at every width.
- `pnpm exec playwright test --config tests/visual-consistency/playwright.config.ts date-fields.spec.ts mobile-shift-removal.spec.ts --project mobile-320 --project mobile-390 --project tablet-834 --project desktop-1440 --workers=2` passed 40 tests. The date checks include the cleared collection month label. Deduplicating the four Playwright result files by file, test title and project gives 160 passing combinations and no unresolved failures.

Local screenshot helpers ran as `node --import tsx .agent/record-sweep.mjs after '390,320,834,1440'` and `node --import tsx .agent/record-refresh.mjs after '390,320,834,1440' 'tasks,organization,basic-fees,basic-student-detail,renewals,overdue,reports,attendance,payments'`. The first sweep exposed a task fixture mismatch, missing organization context, an out-of-order Basic status and a weak amount fallback. Corrected the fixtures and styling, then refreshed those views. The viewer labels the partial billing fixture. `node .agent/record-review.mjs` verified 46 screen states, 210 image links, 37 comparisons and a narrow viewer in `test-results/application-review.html`. The helper scripts and screenshots are local review artifacts.

`node scripts/verify-offline-build.mjs` passed with the usual two-worker budget,
synthetic process-only settings, an unreachable database and both import
workflows verified. `pnpm lint`, `node tests/shared-system/check-presentation.mjs e9b079b4`
and `git diff --check` passed. The presentation guard covers tracked diffs.
The five new stylesheets were also checked for literal palette and shadow
values and missing token names.

The rejoining, service-notice and dashboard settings test selectors
now target the exact input label so they do not match its calendar trigger.
No connected suites, live tenants, provider messages or payments were used.
No schema, migration, environment file, dependency, entitlement or API changes
are needed. Rollback is a presentation revert. Test on device with touch,
software keyboard and screen reader, then obtain owner acceptance before
release. These remain separate from local evidence.

## Shift decisions and record confirmations — local, 12 December 2026

[Decision checklist](mobile-workspace.md#check-the-actions-behind-the-menus) · [Shared owners](../ai/application-design-system.md) · [Public wording](../product/public-claims.md)

The earlier phone runs opened the shift editor but skipped the deletion menu.
A failed impact read left an empty dialog because the failure was inside a
section that required a successful response. For occupied shifts the old
screen also preselected a bulk move or ending all assignments. It now offers
Retry or Cancel if the read fails. An occupied shift starts at a choice of
actions. Staff review affected students and choose any required destination
before confirming. Back keeps draft choices. Renaming remains a separate save.
The same logic applies on desktop. The last active shift stays protected.

The compact seat drawer can inspect conflicts and open the relevant allocation.
Single and bundle release failures stay inside the confirmation. Review screens
identify the waiver balance from the loaded record, the receipt being voided
and the student being deactivated. Shared confirmation descriptions now use the
full content width. Keyboard focus skips collapsed controls.
The changes are in the shifts, seats, students and payments pages,
`CollectionHistory`, `Dialog`, `ConfirmDialog`, the mobile allocation and
student styles, the management translations and three new mobile specs.

### Local checks

The checkout passed `node scripts/worktree-setup.mjs doctor --expect e9b079b4fdd70f6eac577b49ec1d06ae0aab71a0`.
The equivalent Windows launcher prefix from the mobile worktree was

```powershell
& .\scripts\worktree-run.ps1 -Worktree . -ExpectedCommit e9b079b4fdd70f6eac577b49ec1d06ae0aab71a0
```

- `pnpm test:unit tests/unit/services/shift-deletion-preview.test.ts tests/unit/services/multi-shift-availability.test.ts tests/unit/components/UpdateAllocationDialog.test.tsx tests/unit/components/AllocationsTable.test.tsx tests/unit/pages/student-deactivation.test.tsx tests/unit/pages/payments-request-order.test.tsx tests/unit/lib/localization.test.ts` passed 83 tests in seven files.

For local Chrome the command after the launcher began with
`pnpm exec playwright test --config tests/visual-consistency/playwright.config.ts`.
Each run used a separate output directory and local synthetic records.

- `mobile-shift-removal.spec.ts mobile-seat-actions.spec.ts mobile-corrections.spec.ts --project mobile-320 --project mobile-390` passed all 22 initial phone cases.
- `mobile-shift-removal.spec.ts mobile-corrections.spec.ts mobile-seat-actions.spec.ts mobile-allocations.spec.ts mobile-workspace.spec.ts mobile-operations.spec.ts mobile-student-forms.spec.ts mobile-administration.spec.ts --project mobile-320 --project mobile-390` passed 64 of 66 after adding coverage of keyboard focus in collapsed details. Both widths exposed the hidden button in the blocked-seat drawer.
- `mobile-seat-actions.spec.ts mobile-workspace.spec.ts mobile-shift-removal.spec.ts -g 'blocked seats|release errors|bundle components|long workspace|fees stay|last shift stays|empty shift and a bundle' --project mobile-320 --project mobile-390` passed all 14 checks after explicitly excluding controls inside the closed disclosure, including both previously failing cases. The runs overlap.
- `mobile-shift-removal.spec.ts --project desktop-1440` passed all five desktop cases, including the separate empty-shift and bundle warnings.

`pnpm lint` and `node scripts/verify-offline-build.mjs` passed. The production
build used synthetic process-only authentication settings and verified both
import workflows. The read-only Git diff guard
`node tests/shared-system/check-presentation.mjs e9b079b4` passed on tracked
changes. Its duplicate queued launcher invocation was cancelled before it ran. Checked untracked stylesheets separately for literal
palette values and hard-coded shadows. `git diff --check` passed.

Local review helpers `node .agent/confirmations.mjs` and
`node .agent/check-confirmations.mjs` assembled and checked 18 pairs of phone
screens in `test-results/mobile-confirmations.html` from the combined and
focused reruns. The gallery shows the same action at 320 × 720 and 390 × 844.
Both the helpers and the screenshots are ignored local artifacts.

### Owner review and release

The browser tests exercise synthetic responses, including rejected writes.
The service, authorization, capacity and fee rules, request bodies and
transaction owners remain unchanged. No new database, schema, migration,
dependency or environment requirement. No shared data or connected provider
was used. Real phone usability and owner release approval remain pending.
Rollback is a UI code revert.

## Mobile forms, records and secondary pages — local, 12 December 2026

[Signed-in route and action checklist](mobile-workspace.md#inside-the-workflows) · [Shared UI rules](../ai/application-design-system.md) · [Public copy review](../product/public-claims.md)

Open Allocations and choose a student. Previously the selected seat lost its
label, correcting the student meant starting over and a long list made it hard
to locate one free seat. The full picker now shows the student and shift
together, keeps the selected seat readable and offers a local search and
availability filter for maps over 15 seats. A search or a new selection never
commits an assignment. Changing the student clears the old draft choices,
respects the original seat and shift context and preserves the separate
fee-retry state. A saved combination and two independent shifts remain distinct.

The review also covered admission, changes to current allocations, fee history,
receipts, attendance, work lists, reports, staff permissions, settings, imports,
organization totals, Basic and Account. On narrow screens, forms use larger
controls, the balance and payment preview appear earlier, and tall forms keep
actions within reach. Short screens still let the user scroll to the last field.
Shared changes include the seat picker, invalid-field focus and billing context.
No new route, permission, entitlement, API, stored preference or public claim
is required.

### Local checks

All suites and helpers used the Windows launcher from this detached checkout.
The equivalent prefix with a relative checkout path is shown below.

```powershell
& .\scripts\worktree-run.ps1 -Worktree . -ExpectedCommit e9b079b4fdd70f6eac577b49ec1d06ae0aab71a0
```

- `pnpm test:unit tests/unit/components/allocation-student-selector.test.tsx tests/unit/components/UpdateAllocationDialog.test.tsx tests/unit/components/AllocationsTable.test.tsx tests/unit/components/AddStudentDialog.test.tsx tests/unit/components/EditStudentDialog.test.tsx tests/unit/components/DashboardSettingsContent.test.tsx tests/unit/components/SettingsWorkspace.test.tsx tests/unit/pages/onboarding-recovery.test.tsx tests/unit/pages/payments-request-order.test.tsx tests/unit/lib/localization.test.ts` passed 88 tests in 10 files after guarding focus for non-DOM rendering.
- `pnpm test:unit tests/unit/components/AccountBillingNavigation.test.tsx tests/unit/components/BillingPriceSummary.test.tsx` passed 28 tests in two files. `pnpm lint` passed.
- `pnpm exec vitest run --config tests/shared-system/vitest.config.ts --maxWorkers 1` initially passed 183 of 184 tests. An admission test stopped at the new nested grid. It now renders the actual seat buttons and checks both labels and disabled states. The Vitest results cache showed all 29 allowlisted files passing after the rerun. Some tests overlap with the targeted run.
- `pnpm exec node tests/shared-system/check-presentation.mjs e9b079b4` passed against tracked changes. Checked the four new stylesheets separately for literal palette values, new hard-coded shadows and trailing spaces.
- `node scripts/verify-offline-build.mjs` passed the production build and verified both import workflows with synthetic process-only auth settings.

Playwright used local Chrome with the synthetic pilot, isolated run folders and
a loopback server. The exact command prefix after the launcher was
`pnpm exec playwright test --config tests/visual-consistency/playwright.config.ts`.

- `mobile-allocations.spec.ts mobile-operations.spec.ts mobile-student-forms.spec.ts --project mobile-320 --project mobile-390` passed 24 of 26. A blur error moved the dialog during the tap to switch seat creation modes. The corrected form validates an empty seat on submission. Both widths were rerun.
- `mobile-administration.spec.ts account.spec.ts completion-import.spec.ts completion-financial.spec.ts mobile-workspace.spec.ts -g 'settings keep|shift utilization|staff role details|branch chooser|import editor|Preferences own|guided correction|seat correction|report preview|billing purpose|priority row|seat filters|fees stay' --project mobile-320 --project mobile-390` passed 24 of 26. The two billing failures exposed a missing section name and heading order. The billing overview now leads with the page title and groups the workspace details.
- `mobile-allocations.spec.ts mobile-workspace.spec.ts mobile-operations.spec.ts mobile-student-forms.spec.ts mobile-administration.spec.ts --project mobile-320 --project mobile-390` passed all 44 checks on the combined phone rerun, including the 120-seat search and the empty-seat error.
- `completion-financial.spec.ts account.spec.ts -g 'billing purpose|Account leave confirmation' --project mobile-320 --project mobile-390 --project desktop-1440` passed all six checks, including account drafts, Back and Forward and the corrected billing overview.
- `mobile-allocations.spec.ts mobile-student-forms.spec.ts mobile-administration.spec.ts completion-receipts.spec.ts -g 'switching from a single seat|student balances|import editor|Basic and full receipts|120-seat map' --project mobile-320 --project mobile-390` passed all 10 checks, including Basic and full receipts, corrected seat creation, import editing and student-specific receipt history. These checks overlap with the full phone run.

### Offline review

Local helpers `node --import tsx .agent/flow-capture.mjs before 390` and
`node --import tsx .agent/flow-capture.mjs after 390` compared the original
checkout and the working copy. The same sample records were used on both
sides. The samples cover unavailable analytics, a map with 120 seats,
attendance rows and receipts limited to the selected student. The service
already filters by student. Only the fixture needed that correction.
The attendance capture passed on retry after a navigation timeout.
`node .agent/workflow-gallery.mjs` assembled 38 English screen pairs in
`test-results/mobile-workflows.html`. `node .agent/check-workflows.mjs` verified
image loading, navigation and horizontal fit at 320, 390 and 1366px. The
helpers and captures are ignored local files. `git diff --check` passed.

### Owner review and release

Local checks use synthetic records. Test physical keyboards, text scaling,
camera and QR behavior on real phones before release. Repeat with the branch's
languages, restricted roles and long labels. Live identity, payment processing
and connected writes were outside this review. No shared or production data
was used. Release and device sign-off remain pending. Rollback is a UI code
revert. There is no database, migration, dependency or environment change.

## Mobile branch workspace — local, 12 December 2026

[Phone plan and owner tasks](mobile-workspace.md) · [Shared owners](../ai/application-design-system.md) · [Public wording](../product/public-claims.md)

The full branch phone layout puts priority work before totals and gives the daily
bar one menu for secondary destinations. Student search, seat filters and fee
states stay visible. Basic retains its own navigation and offers a shortcut
between the seat map and the student picker. A seat selected first can stay
selected for the first student without an active allocation on Basic phones.
Changing students or shifts clears that choice. All writes still require an
explicit action and existing checks.

The English Chrome fixture at 390 × 844 used the same synthetic records before
and after. The top of the first student record moved from 364 to 259 CSS pixels
from the viewport top, the first seat from 451 to 342, and the first fee record
from 394 to 293. This measures space available for records. It does not measure
real task completion time.

### Local evidence

The detached worktree passed `node scripts/worktree-setup.mjs doctor --expect e9b079b4fdd70f6eac577b49ec1d06ae0aab71a0` for checkout identity.
The commands below used this Windows launcher prefix from the mobile checkout.

```powershell
& .\scripts\worktree-run.ps1 -Worktree . -ExpectedCommit e9b079b4fdd70f6eac577b49ec1d06ae0aab71a0
```

- `pnpm test:unit tests/unit/components/BranchSidebar.test.tsx tests/unit/components/BranchWorkspaceShell.test.tsx tests/unit/components/WorkspaceSwitcher.test.tsx tests/unit/components/reference-dashboard.test.tsx tests/unit/pages/payments-request-order.test.tsx tests/unit/pages/student-deactivation.test.tsx tests/unit/lib/basicNavigation.test.ts tests/unit/lib/localization.test.ts tests/unit/lib/seat-view-state.test.ts tests/unit/lib/student-roster.test.ts` passed 80 tests in 10 files.
- `pnpm exec vitest run --config tests/shared-system/vitest.config.ts --maxWorkers 1` passed 184 tests in 29 files. Some overlap with the targeted suite.
- `pnpm exec playwright test --config tests/visual-consistency/playwright.config.ts refinement.spec.ts completion-records.spec.ts visual-consistency.spec.ts -g 'roster|Basic|daily mobile|mobile dashboard' --project mobile-320 --project mobile-390` passed 25 checks. One navigation was interrupted by a reload during editing and passed in the broader run.
- `pnpm exec playwright test --config tests/visual-consistency/playwright.config.ts mobile-workspace.spec.ts refinement.spec.ts completion-records.spec.ts completion-financial.spec.ts visual-consistency.spec.ts dashboard-responsive.spec.ts account.spec.ts -g 'priority row|long workspace|seat filters|fees stay|seat tiles|fee states|daily mobile|roster|seat details|mobile workspace header|Basic|mobile dashboard|admission has' --project mobile-320 --project mobile-390` passed 43, skipped one outside its target width and exposed two overdue examples missing the service's overdue flag in the fixture.
- `pnpm exec playwright test --config tests/visual-consistency/playwright.config.ts completion-financial.spec.ts refinement.spec.ts completion-records.spec.ts -g 'fee states|grouped navigation|seat details|seat tiles|Basic keeps long' --project desktop-1440 --project mobile-390 --project mobile-320` passed 12 with three viewport skips. Both overdue cases passed after correcting the sample data.
- `pnpm exec playwright test --config tests/application-design-pilot/playwright.config.ts pilot.spec.ts -g 'baseline and after modes use the same real shell|compact shell mounts one reachable navigation drawer|English, Hindi, and Hinglish are selected'` passed 11 with one desktop skip. The first run had four language failures from incomplete preference data. The rerun used the shared settings fixture.
- `pnpm exec playwright test --config tests/visual-consistency/shared-regression.config.ts student-card.spec.ts shared-system.spec.ts payments-family.spec.ts seats-shifts-family.spec.ts -g 'short cards|long names|name and menu|restricted, readonly|newest roster|failed supporting reads|real payments page|seat map, allocations' --project mobile-390` passed all eight.
- `pnpm exec node tests/shared-system/check-presentation.mjs e9b079b4` passed the changed-file guard. `pnpm lint` passed.
- `node scripts/verify-offline-build.mjs` passed the production build and both workflow manifest checks with synthetic process-only Clerk settings after the clean checkout lacked build-time Clerk values. No database connection or persistent configuration change was required.
- Local review helpers `node .agent/mobile-capture.mjs before`, `node .agent/mobile-capture.mjs after`, `node .agent/mobile-gallery.mjs` and `node .agent/check-gallery.mjs` produced and verified the eight comparisons in `test-results/mobile-review.html` at 390px and 1366px. Helpers and captures are ignored local artifacts.

`git diff --check` passed. The review file and linked documentation were present locally.

### Owner review and release

Owner review on physical Android and iOS devices is pending. Connected browser
selectors and plan fixtures were updated, but connected suites were not run
without an isolated authenticated test target. No production data was used.
No release or owner acceptance is recorded. This change needs no migration,
dependency or environment update. Reverting the UI change restores the prior
layouts and Basic selection behavior.

## Workspace usability review — local, 10 December 2026

The working design is on `codex/core-operations-design`. Use the working and
reference links below to compare the same route with local sample data. The
[interactive walkthrough](http://127.0.0.1:4201/__review?view=changes) provides
a separate example for each change. Its account, student and staff retry links
simulate a single failed read in the reviewer's tab.

| Area | Change to review | Working | Reference |
| --- | --- | --- | --- |
| 1–2 · Language | The workspace sidebar and mobile navigation link to the language fields in Preferences. The panel distinguishes immediate language saves from edits saved through the form. | [Preferences](http://127.0.0.1:4201/account/preferences#language) | [Preferences](http://127.0.0.1:4202/account/preferences) |
| 3–5 · Navigation | Full-plan mobile navigation says Payments. Browser titles and desktop/mobile search feedback follow the interface language. Basic retains Fees. | [Branch](http://127.0.0.1:4201/branch/pilot) | [Branch](http://127.0.0.1:4202/branch/pilot) |
| 6 · Account | A failed profile or preferences read offers Retry in place. | [Profile](http://127.0.0.1:4201/account/profile) | [Profile](http://127.0.0.1:4202/account/profile) |
| 7–8 · Students | Clear an active search or shift while matching students are visible. A failed read identifies the student directory and offers retry. | [Students](http://127.0.0.1:4201/branch/pilot/students) | [Students](http://127.0.0.1:4202/branch/pilot/students) |
| 9–10 · Payments | An empty tab names its fee status and month. This month returns to the current ledger month. | [Empty month](http://127.0.0.1:4201/branch/pilot/payments?month=2020-01&status=WAIVED) | [Empty month](http://127.0.0.1:4202/branch/pilot/payments?month=2020-01&status=WAIVED) |
| 11–12 · Attendance | Previous page returns to the preceding roster. Open visits and filtered views explain empty results and active filters can be cleared. | [Attendance](http://127.0.0.1:4201/branch/pilot/attendance) | [Attendance](http://127.0.0.1:4202/branch/pilot/attendance) |
| 13 · Analytics | Last refreshed displays the actual successful fetch time when available. | [Analytics](http://127.0.0.1:4201/branch/pilot/analytics) | [Analytics](http://127.0.0.1:4202/branch/pilot/analytics) |
| 14–16 · Tasks | Search waits for a pause in typing. Empty filtered results offer Clear filters. Previous page uses the current filter's cursor history. | [Tasks](http://127.0.0.1:4201/branch/pilot/tasks) | [Tasks](http://127.0.0.1:4202/branch/pilot/tasks) |
| 17 · Reports | The date fields explain missing, reversed, or overlong ranges. A valid range can be previewed and exported. | [Reports](http://127.0.0.1:4201/branch/pilot/reports) | [Reports](http://127.0.0.1:4202/branch/pilot/reports) |
| 18–19 · Staff | A failed invitation read offers Retry. Revoking a link asks for confirmation and identifies the invitation by role and expiry. | [Staff](http://127.0.0.1:4201/branch/pilot/staff) | [Staff](http://127.0.0.1:4202/branch/pilot/staff) |
| 20 · Imports | Recent imports shows the number displayed and expands the rest of the returned history. The sample contains ten. | [Imports](http://127.0.0.1:4201/branch/pilot/onboarding/import) | [Imports](http://127.0.0.1:4202/branch/pilot/onboarding/import) |

The changes are scoped to presentation and fixture verification. Account
identity, branch permissions, financial records, attendance mutations and
invitation authorization continue to use the existing server handlers.
Home, Features, Pricing and FAQ already describe the same product capabilities.
Owner review and release are pending.

Local checks used the worktree launcher with the assigned design branch.
`pnpm lint` passed. The nine affected files selected with `pnpm test:unit`
passed all 63 checks for account navigation, localization, sidebar and settings
components, analytics loading, student roster, payment request ordering,
report validation, and historical imports. `tsc --noEmit` and
`git diff --check` passed.

`pnpm preview:operations --only working --verify-design` passed the 20
walkthrough checks with a 1360 px desktop viewport and a 390 px phone viewport.
The run checked Hindi search feedback, retained the first character typed into
mobile search, and verified that editing a task still triggers the unsaved-draft
confirmation. It exercised the three single-failure recovery links, cancelled
and confirmed sample invitation revocation, and opened the tenth import.

The production build passed on this worktree on 10 December 2026.
`node scripts/verify-offline-build.mjs` ran the ordinary `pnpm build` with
synthetic Clerk settings and an unreachable database. Turbopack compiled in
29.9 seconds, TypeScript passed, all 76 static pages generated and the
manifest check verified both import workflows. The application serves the
same five font families from versioned local WOFF2 files, including the
Devanagari subset and italic display face. The initial sandboxed compiler
stalled during bundling. The successful run used the guarded Windows launcher
outside the sandbox with a 6144 MiB job limit.

The production route manifest and server output contained all 14 checked
account, organization and branch page bundles. A loopback production server
served all 30 WOFF2 files referenced by the compiled CSS with the original
bytes and a one-year immutable cache header. The 20-change browser walkthrough
also passed against the local sample data, including browser loads for all
five font families.

The build-fix regression pass added coverage for the referenced WOFF2 files
and preload targets, plus builds with missing or conflicting Clerk settings.
The 13 affected unit files selected with `pnpm test:unit` passed all 97 tests.
`pnpm test:worktrees` passed all 17 checks on Windows.

## Branch workspace fixes — local, 10 December 2026

| Feature | Reproduction on main | Expected after the fix |
| --- | --- | --- |
| 1. Payments | Open a month containing a fee at local midnight on the first day from a different timezone. | The list, counts and month heading agree with the organization's calendar. Earlier unpaid fees still appear under Due. |
| 2. Reports | Open Reports in Kolkata just after midnight on January 1 while it is still December 31 UTC. | The initial date range is January 1 through January 1. |
| 3. Seat assignment | Assign a seat and link its fee. Let the assignment succeed and the fee request fail, then retry. | Retry sends only the saved fee request. Closing the dialog refreshes the saved seat. |
| 4. Allocation student picker | Open Allocate seat when the student lookup fails. | The picker shows the lookup error and offers Retry. |
| 5. Pricing | Choose Pro on Pricing, select an organization, then choose Manage branch plan. | The selected branch opens the Pro confirmation. Navigation alone starts no billing operation. |
| 6. Onboarding | Collapse a custom seat range that no longer matches the physical count and press Continue. | The editor reopens with the mismatch visible. Correcting the range allows setup to continue. |

Local checks ran through `scripts/worktree-run.ps1 -Worktree . -ExpectedBranch codex/feature-repairs` from the worktree based on `main` at `231017a8`.

- The seven initial regression files produced 11 failures on the original code. A separate report-only rerun confirmed the incorrect dates in Kolkata and New York after correcting the test's HTML selector.
- `pnpm test:unit --reporter=default --reporter=json --outputFile.json=test-results/feature-unit.json` passed 2,752 tests in 335 files. The final focused selection passed 134 tests in 13 files, including historical month boundaries and a daylight-saving transition at midnight.
- `pnpm test:unit tests/unit/pages/payments-request-order.test.tsx tests/unit/services/list-pagination.test.ts tests/unit/api/branch-payments.route.test.ts` passed all 31 tests in a separate Payments rerun. The saved full-suite report also records 10 report checks, three seat-save retry checks, one failed student lookup and recovery check, 18 Account Billing navigation checks, and nine onboarding recovery checks.
- `pnpm test --maxWorkers 1 tests/integration/services/payment.test.ts tests/integration/services/seatAllocation.test.ts tests/integration/services/onboarding.test.ts tests/e2e/onboarding.test.ts` passed 91 tests in four files on a fresh PostgreSQL 15 database.
- `pnpm test --maxWorkers 1 --reporter=default --reporter=json --outputFile.json=test-results/integration-full-1796900750954/vitest.json tests/integration` passed all 851 tests in 69 files on a newly migrated PostgreSQL 15 database. The report matched every integration test file on disk, with zero skipped tests and exit code 0. The disposable database container was removed.
- `pnpm exec playwright test --config tests/onboarding-browser/playwright.config.ts --grep "custom seat labels validate their count"` passed both desktop and mobile Chromium cases using synthetic responses and local font assets.
- `pnpm lint` and `node scripts/verify-offline-build.mjs` passed. The build type-checked, generated 76 static pages and verified both import workflows.

These repairs require no schema migration or deployment configuration change.

Owner visual review and release are pending.

## Import upload and column review — local, 30 November 2026

Operators can switch between a pasted table and a selected file without losing
either draft. A selected worksheet and header row stay with the file. Changing
branches starts a fresh upload. A manual column choice replaces the previous
suggestion's confidence and explanation. Reset restores the original suggestion.
The downloaded workbook identifies the data worksheet and explains current-month
payment tracking for full guided imports.

Every new upload opens Records, Timings, Seats and assignments, then Review
and import. The history list distinguishes resumable drafts from older uploads.
An older upload opens its status and saved-work totals when available. Owners
can inspect saved students before starting another upload. A pending save has
a refresh action to check its progress.

Local Chromium exercised the real screens at 1440, 834, 390 and 320 px
using synthetic requests and captured local fonts.

- `pnpm exec playwright test --config tests/shared-system/playwright.config.ts guided-family.spec.ts import-source.spec.ts --grep 'import assistant|import review' --workers=2 --max-failures=2` passed 16 checks covering source switching, worksheet selection, upload retry, the encoded request limit, PDF confirmation, review permissions and manual mapping reset. Selected captures use `PLAYWRIGHT_REVIEW_EVIDENCE_DIR=test-results/single-import-ux`.
- `pnpm exec playwright test --config tests/visual-consistency/playwright.config.ts completion-import.spec.ts completion-legacy.spec.ts --workers=1 --timeout=120000 --max-failures=1` passed 27 cases covering correction, confirmation, stale reviews, recovery after a lost commit response and read-only historical drafts. Nine combinations were skipped because the inline editor appears only at desktop width. Results and screenshots use `VISUAL_AUDIT_RUN_ROOT=test-results/single-import-completion`. Both suites use `PILOT_FONT_STATIC_ROOT=test-results/whatsapp-audit-2026-11-13/fonts`.
- `node node_modules/vitest/vitest.mjs run --config tests/import-browser/vitest.config.ts --bail=1` passed both connected scenarios at 1440 and 390 px. The run verified the disposable PostgreSQL container ID, image, loopback port and database identity before applying migrations. It exercised real route handlers, row corrections, reviewed commits, both allocation and payment recovery, and PDF confirmation with mocked authentication and a mocked import provider. The temporary container and volume were removed after the run.
- `pnpm exec vitest run --config vitest.unit.safe.config.ts tests/unit/importing/import-template-workbook.test.ts tests/unit/lib/localization.test.ts` passed nine tests across two files. The workbook tests generate and read the Full and Students templates using synthetic branch data.
- `pnpm exec node tests/shared-system/check-presentation.mjs HEAD` passed.
- `pnpm exec vitest run --config vitest.unit.safe.config.ts tests/unit/importing tests/unit/api/import tests/unit/lib/importFeature.test.ts tests/unit/services/access-boundary.test.ts --testTimeout 90000 --reporter=dot` passed 464 tests in 67 files.
- `pnpm exec vitest run tests/integration/importing --reporter=dot --testTimeout 90000` passed 49 tests across four suites. The run used a new loopback PostgreSQL database with a checked identity, all 63 migrations and synthetic data. It covered read-only history, configuration corrections, protected drafts, admitted commits and replay.
- After removal of the rollout switch, the 464 unit tests, 49 database tests and both connected browser scenarios passed again. The connected scenarios staged, reviewed and committed imports with no enablement variable. The plan route tests also verified that a missing mutation limit still returns HTTP 503.
- `pnpm exec node scripts/verify-offline-build.mjs` passed TypeScript, generated 76 static pages and verified both import workflows. The build manifest includes row preview and plan creation. The retired session preview and question endpoints are absent.
- `pnpm lint` exited successfully with two unused-directive warnings in generated workflow and coverage files. `git diff --check` passed.

Owner visual acceptance and production release remain pending.

## Branch tool navigation, local checks

The four branch desks and Lockers use their localized sidebar labels for browser titles and Next.js route announcements. In Basic and Full, switching branches from a desk asks before discarding an edited form. Month and search filters, reverted values and saved entries allow immediate switching. Database-free tests cover the route labels and form state. Visual owner review and release are pending.

## Locker desk

The locker list and handover form use the existing branch navigation, panel, input, button and collection-dialog owners. Local implementation covers inventory, returns, rental history and collection. Visual owner review and production rollout are pending.

## Student QR attendance

The Attendance header offers **Scan student card**. The self check-in panel separates one-time linking from the shared reception display. The linking dialog inherits the register search, keeps the student’s name and phone visible, and separates account removal from the regular steps. On a phone, the student sees a single confirmation followed by their status and the next step. Unit tests cover the confirmation states. A physical camera scan, owner review and release are pending.

## Branch expenses desk

The expense register uses the shared panel, dialog, fields and buttons for month navigation and reviewing previous payments. Staff can adjust and record a bill once, see the recorded amount and date, and compare the month’s fees with recorded expenses. The register warns about similar manual entries. Export and owner reversal stay in the register. Unit and integration checks cover a shorter month, branch isolation and concurrent staff. Owner review and release are pending.

## Independent branch navigation and Billing — local, 25 November 2026

Account Billing uses the branch directory and existing plan confirmation and operation panels. Switching to Basic uses the existing simple shell. Standard and Pro retain the full shell and refresh individual capabilities. The local desktop and phone navigation fixture covers delayed access responses, incompatible routes, mixed branch totals and revoked membership. Owner design review, real mandate approval and release are separate milestones.

The default branch billing pass added explicit branch scope to processing and recovery views, and distinguished the source subscription’s renewal, the replacement’s planned first charge and its Undo deadline. The final local browser suites passed 42 billing, 12 branch-navigation and settings, and two Basic pending-save cases. The price summary also identifies the current plan rate when the next commitment awaits confirmation.

[Desktop and mobile evidence and commands](../evidence/branch-plans-browser-2026-11-25.md)

On 26 November, Account Billing and the processing page gained a **Resume payment recovery** action for an eligible branch receipt. Six local Chromium cases at 1440, 390 and 320 px exercised leaving a simulated hosted checkout, returning 16 minutes later, and continuing through a fresh hosted link or embedded card checkout.

For a recovery under manual review, **Check payment status** opens the original receipt. At all three widths, Chromium verified that the owner could reload both screens, check again after an inconclusive response and see confirmation after simulated settlement, with Razorpay Checkout unavailable.

## Branch and seat setup forms — local, 2026-11-16

Families H/G/C: organization Add Branch retained a narrow unsectioned form and
tiny underline-only shift fields. It now uses compact Dialog/AppPanel/FormField
owners with Branch details, Seats and Shifts & Pricing sections, full outlined
controls, visible currency labels, translated shift labels and responsive grids.
The shared SeatNumberingBuilder correction reaches onboarding and Add Seats.
Native form submission retains inline validation; editing is disabled while the
existing create request is pending. Dialog's optional `contentClassName` keeps
this form's scrolling fields separate from its stationary header/footer; this
also prevents blur-time error messages moving Create Branch during a pointer
click. Other dialogs retain their defaults. The shared dialog still owns focus
and dismissal. Validation, defaults, range generation, overlap checks, API payloads,
idempotency keys, activation/checkout handling and server authorization are
unchanged. No schema, migration, dependency or saved environment change is needed.

Other reviewed forms already use the current owners: Organization Settings,
Account Preferences, onboarding main fields, Students, Staff, Tasks, Attendance,
fee collection and Shift/Bundle dialogs. Add Seats' existing outer mode choices
are token-based and remain unchanged. No general form/palette rewrite was made.
Home, Features, Pricing and FAQ need no marketing copy change.

Local verification uses only synthetic browser data and the guarded unit suite.
Commands and results:

- `pnpm lint`: passed, zero errors; two existing unused-disable warnings in
  generated workflow/coverage JavaScript.
- `pnpm exec tsc --noEmit`: passed.
- `pnpm exec node node_modules/vitest/vitest.mjs run --config tests/shared-system/vitest.config.ts --maxWorkers=1`:
  29 files / 181 tests passed. The initial sandbox temp-directory rename failed
  before tests ran; rerunning with process-only TEMP/TMP set to the workspace's
  `test-results/branch-form-temp` fixed it. No saved environment was changed.
- After adding the optional Dialog content slot,
  `pnpm exec node node_modules/vitest/vitest.mjs run --config tests/shared-system/vitest.config.ts tests/unit/components/record-pattern.test.tsx tests/unit/lib/localization.test.ts --maxWorkers=1`:
  2 files / 17 tests passed with the same temporary-directory override.
- `pnpm exec node tests/shared-system/check-presentation.mjs HEAD`: passed.
- `git diff --check`: passed.
- `pnpm exec node scripts/verify-offline-build.mjs`: passed production build,
  TypeScript, 76 static pages and the two-workflow manifest check. The connected
  wrapper (`pnpm exec node tests/dashboard-connected/start-local.mjs build`)
  stopped at its unavailable verified Docker container; no database fallback
  was attempted. The existing offline wrapper uses an unreachable local database
  and disables provider writes. Its sandboxed attempt stalled; the successful
  run used automatic tool approval outside the sandbox.
- Final catalogue-only follow-up:
  `pnpm exec node node_modules/vitest/vitest.mjs run --config tests/shared-system/vitest.config.ts tests/unit/lib/localization.test.ts --maxWorkers=1`:
  7 tests passed, including placeholder parity for the new shift labels/error.

Browser commands use process-only
`PILOT_FONT_STATIC_ROOT=test-results/whatsapp-audit-2026-11-13/fonts` (captured
self-hosted assets through the existing loader) and
`PLAYWRIGHT_REVIEW_EVIDENCE_DIR=test-results/branch-form-review`. The local fixture
server could not be reached in the sandbox; automatically approved runs outside
it retain the same synthetic-only API and provider boundaries.

`pnpm exec node node_modules/@playwright/test/cli.js test --config tests/shared-system/playwright.config.ts workspace-entry-family.spec.ts guided-family.spec.ts seats-shifts-family.spec.ts shared-system.spec.ts --grep 'create branch keeps|translated branch forms|real organization selection|Hindi and Hinglish workspace|overview retains|empty organization directory|onboarding keeps|guided entry|seat map|gallery renders'`
passed 30 checks with 6 intentional desktop-only skips; four new branch tests
identified a missing owned overlap-error translation and a test expectation
that incorrectly expected an arbitrary synthetic server error to be exposed.
The overlap error is now catalogued; unknown errors retain their generic safe
message. The focused rerun verifies those corrections:

`pnpm exec node node_modules/@playwright/test/cli.js test --config tests/shared-system/playwright.config.ts workspace-entry-family.spec.ts --grep 'create branch keeps'`:
4/4 passed at 1440, 834, 390 and 320px. Together the final affected checks are
34 passed / 6 intentional skips. English/Hindi/Hinglish screenshots are in
`test-results/workspace-entry-evidence/create-branch-*.png`; local desktop and
phone captures were visually inspected. Screenshots are synthetic presentation
evidence, not connected authorization/provider verification.

New browser assertions
cover required-field errors on the first pointer submit, custom seat-count
validation, shift editing/overlaps, failed-submit draft preservation, normalized
payloads and stable retry keys, success reset, focus restoration, 44px fields,
16px phone input text and English/Hindi/Hinglish overflow checks. The initial
broader run also found an unrelated existing tablet import-history selector
expectation (`All imports` button versus the rendered history link). The
test-only follow-up below resolves it; the application workflow is unchanged.

Owner visual acceptance is pending. Source publication is separate from
deployment and release confirmation; the checks above establish local evidence.

### Tablet import test follow-up — local, 2026-11-16

`guided-family.spec.ts` previously treated every project not named `mobile*` as
desktop. At 834px the intended `lg` breakpoint hides the wizard's All imports
button and exposes ContextualBackLink's Back to import history link. The test
now selects the accessible history link/button union, requires exactly one
visible enabled action and verifies its destination. Read-only confirmation
remains disabled, and error recovery/console-error assertions are preserved.
Only the browser test and this evidence record change in this follow-up. No
runtime, domain, schema, migration, dependency or saved environment changes;
Home, Features, Pricing and FAQ need no marketing change.

Verification uses the existing synthetic fixture, captured self-hosted fonts
and process-only overrides from the branch checks above, with
`PLAYWRIGHT_REVIEW_EVIDENCE_DIR=test-results/tablet-import-review` to preserve
historical captures. No database or external provider was used.

- `pnpm exec node node_modules/@playwright/test/cli.js test --config tests/shared-system/playwright.config.ts guided-family.spec.ts --project=tablet-834 --grep 'import review handles'`:
  passed, 1/1.
- `pnpm exec node node_modules/@playwright/test/cli.js test --config tests/shared-system/playwright.config.ts guided-family.spec.ts`:
  passed, 20/20 with no skips or retries at 1440, 834, 390 and 320px, including
  onboarding validation/localization, invitation states, import staging/retry
  and read-only import history navigation.
- `pnpm exec eslint tests/application-design-pilot/guided-family.spec.ts`:
  passed, no warnings.
- `git diff --check`: passed.

No production build or application unit rerun is needed for this test-selector
and evidence-only correction; the prior application build/unit results remain
recorded above.

## WhatsApp settings controls — local, 2026-11-13

Family E's branch and organization WhatsApp panels reuse SettingsField,
AppButton, Badge and ConfirmDialog for explicit saved/unsaved state, discard,
bounded input validation, delivery/automation prerequisites, unassignment
confirmation and sender-read retry. Disabling delivery remains available with
an invalid draft and preserves the draft. English/Hindi/Hinglish feedback uses
the existing catalogue. No shared visual defaults or public claims changed.

The [audit record](../audits/whatsapp-integration-2026-11-13.md) separates the
local unit/browser/build evidence, remaining backend issues, owner visual
acceptance (pending) and release (not performed). The isolated browser suite
uses synthetic routes and the existing fixture's shared font loader; it is not
provider or connected authorization evidence.

The [14 November follow-up](../audits/whatsapp-followup-2026-11-14.md) closes the
five backend findings and reruns all 24 mounted WhatsApp checks at 1440, 834,
390 and 320 pixels, including Hindi/Hinglish, keyboard behavior, axe and overflow
assertions. The approved visual owners and controls are unchanged by these
backend fixes. Owner visual acceptance remains pending; no release was performed.

## Comprehensive refinement — 10 November 2026

The owner's attached brief authorizes the application-wide presentation changes
and supersedes the previous frozen dashboard/artwork and serif-action constraints.
All existing page families retain their shared owners and feature-owned behavior.
The [refinement worklist](ui-refinement-2026-11-10.md) tracks implementation and
fresh verification. The 33-page baseline contains 66 captures at 1440/390px.
Final local verification passed: 791 safe unit tests, 235 executed browser cases,
132 route captures, TypeScript, lint (two existing generated warnings) and the
guarded production build. The [full report](../audits/ui-refinement-2026-11-10.md)
records exact evidence and limitations. Final owner acceptance is pending review;
no release or deployment is performed.
The prior restoration and remote-sync evidence below remains historical.

Sidebar reference correction, 10 November 2026: the owner rejected the shared
outlined-row sidebar used in the remote-sync audit and selected the earlier
Standard/Pro sidebar for every application navigation surface. The shared frame
now restores that presentation across all plans, organization, entry and Account;
the optional leaf footer is omitted to protect the fixed Account action. Local
implementation and checks are recorded in the [restoration report](../audits/sidebar-restoration-2026-11-10.md).
The owner's choice of reference is explicit; final review of the restored
rendering and Production release remain separate.

Remote-sync follow-up, 7 November 2026: the current branch incorporates main
50f2fa9 and preserves the unified Account/sidebar design alongside the earlier
visual corrections. Four additional issues were corrected: native Account in-app
leave prompts, excessive Account mobile header space and misplaced dashboard
header content at intermediate widths, and overlapping mobile workspace labels. The
[fresh audit](../audits/visual-consistency-remote-sync-2026-11-07.md) records the
full local rerun. Owner visual acceptance and release remain separate.

Visual consistency follow-up, 7 November 2026: the requested corrections cover
exact route boundaries, access states, primary actions, import touch targets,
seat localization and Basic confirmations. The dashboard changes are mobile-only;
the desktop baseline is retained. Shared dialog cleanup and cancelled history
navigation, denied-state wording and row-menu keyboard focus were corrected after
live browser checks. [Fixes and validation](../audits/visual-consistency-2026-11-07.md)
record local evidence separately from pending owner visual acceptance and release.

Import recovery clarification, 6 November 2026: existing family G controls now
explain payment conflicts, separate saving from progression, collapse completed
seating work and retain recovery location on refresh. The same 40-row local
register was checked; hashes confirmed the 23 saved students, their allocations,
10 payments and all original draft facts were unchanged. [Evidence and checks](import-decision-correction.md)
remain separate from pending owner acceptance and release.

Import decision follow-up, 5 November 2026: readiness, saved-draft outcomes,
payment choices and explicit configuration corrections extend the existing
family G panels and dialogs. [Walkthrough and validation](import-decision-correction.md)
separate local evidence from owner approval and release. No unrelated family is
redesigned.

Complete owner setup and shared import, 5 November 2026: the family reuses shared
forms, panels, dialogs, localization and the visual seat picker. Basic, Standard
and Pro enter the same import shell; surrounding non-import navigation remains
plan-specific. Earlier useful setup review and assignment summaries return
alongside immutable plans and recovery. [Local evidence](owner-setup-import.md)
tracks implementation checks separately from owner visual approval and release;
neither approval nor release is claimed.

Guided import completion, 3 November 2026: family G reuses AppPanel, AppButton,
Dialog, shared form/status tokens and the compact allocation picker. New marked
sessions use student task cards, focused corrections, one plan-based fee review
and actual saved outcomes. RowsStep, PreviewStep and ResultStep remain owners of
the compatibility wizard. Recorded-only payment fields and validated equivalent
shift preparation are preserved. Current-month fee policy is an explicitly
requested product change, separate from presentation migration. See the
[implementation record](import-guidance.md) and
[full-workspace visual review](import-workspace-review.md). Local implementation,
owner visual acceptance and Production release are tracked separately; local
tests do not confer owner approval or release.


Guided onboarding, 2 November 2026: family G now uses business/location language,
one editable session with explicit fees, optional combined access, real trial
tier selection and a review/import finish. Existing AppButton, Dialog,
SeatNumberingBuilder, entry/form tokens, locale boundary and account-scoped
recovery owners remain. Basic renders only the existing authorized import
screens inside its own shell; unrelated premium screens stay gated. Local
checks, screenshots and limitations belong in the
[onboarding implementation record](onboarding-experience.md). The requested
product-policy change is implemented locally; visual owner acceptance and a
production release remain separate and are not inferred from tests.

Homepage pricing follow-up, 31 October 2026: the local Home page reuses the
existing public `LandingPricing` summary cards, catalogue and `PlanCTA` owners.
The actual pricing section now owns `/#pricing`; the footer keeps its normal
Pricing link. The shared grid now fits available width for narrow/zoomed layouts.
Hindi/Hinglish capability-label gaps and stale translated plan-ID
test expectations are corrected. Local evidence is tracked in the
[three-plan audit follow-up](../audits/three-plan-system-audit-2026-10-31.md).
The user requested these local changes; separate final visual approval and
production release are not recorded by passing tests or refreshed snapshots.

Audit follow-up, 25–26 October 2026: local seat/admission recovery, membership
management/history and owner billing-history browsing reuse the existing shared
Dialog, compact actions, panels and locale boundary. The selected desktop/mobile
layout remains; terminal term changes return keyboard focus to History when
their invoking action disappears. Native geometry is checked against the exact
merged-main layout, with owner review and release still recorded separately.
[Closeout evidence](../audits/audit-closeout-2026-10-25.md)
tracks implementation, final browser checks and migration handoff separately
from owner review and release. No new owner approval or release is recorded.

Owner correction, 23 October 2026: this local UI pass removes retired AI Messages,
organization switching/additional-organization shortcuts, duplicate sidebar
account links and old account access-link cards. Read-only System Info remains.
Account has a direct workspace return on both screen sizes and no redundant
outer sidebar. Mobile carries the desktop menu styling and branding. It keeps branch switching,
puts the owner organization return in a final Workspace section, anchors sidebar
artwork at the bottom, and updates cold/auth-readiness loading and cookie consent
to the shared presentation. Owner visual acceptance and release remain pending;
verification belongs to the [restoration review](navigation-restoration-review.md).

Brand correction, 24 October 2026: the branch wordmark now reads Lab Lords,
matching the landing pages and organization logo without the obsolete `.in`
suffix. The shared branch menu applies this on desktop and mobile; selected
styling stays intact. Verification is recorded in the restoration review.

The selected dashboard remains the visual baseline. On 2026-09-27 the owner
approved the refined Students comparison as the pattern for Staff and Tasks.
Families A–H subsequently apply the shared presentation owners to the remaining
authenticated application pages. This is a local implementation ledger, not
additional owner presentation approval or production release. Each family needs
scoped workflow, authorization, three-language, keyboard, narrow-screen and
affected-consumer checks; the public theme and request identities stay intact.

`b` denotes the real branch ID and `o` the organization ID. Grouped paths share
one review boundary. Lettered families identify this rollout, not new product or
architectural approval.

## Presentation approval and release ledger

The 2026-10-22 dedicated Billing page extends family E. Local billing workflow,
three-language and narrow-screen evidence is recorded in the
[billing verification report](../audits/billing-recovery-2026-10-22.md).
Owner presentation review and production release remain separate and pending.
The final local Billing pass distinguishes the billed plan from complimentary
feature access, exposes confirmed cancellation for eligible authenticated trial
mandates without changing trial dates, and localizes the shared summary and
payment-method panels. The saved browser report records 33 passing cases across
desktop, 390px and 320px widths, including English, Hindi and Hinglish coverage.

These columns describe this local migration revision, not historical production
availability of each feature. Test success is not owner approval or deployment.

| Family | Local verification evidence | Owner presentation approval | Production release |
| --- | --- | --- | --- |
| Basic workspace | [Organization-connected preview](organization-branch-preview-review.md): organization → branch → student/seat/fee → central mock Billing; sample state only | Narrowed Basic design approved 2026-10-28; organization journey awaits review | Not integrated, merged or deployed |
| Students | `36d0d0d` implementation; `b102af3` [local evidence](student-card-refinement.md) | **Approved 2026-09-27** in this chat: refined comparison retained as the next batch's visual pattern | Local migration not released; no release operation authorized |
| Staff | `82bf318` implementation and [local connected evidence](batch-two-review.md): 15 fixture browser checks, two actual-route checks and scoped service/permission tests passed | Reused approved Students hierarchy; completed Staff presentation review pending | Local migration not released |
| Tasks | `ea1c578` implementation and [local fixture/build evidence](batch-two-review.md): 20 browser checks, 26 scoped contracts/service/route tests and offline production build passed. The earlier connected target was blocked by Windows port reservation; current connected evidence is tracked in the handoff below. | Reused approved Students hierarchy; completed Tasks presentation review pending | Local migration not released |
| A · Work queues | `f7f70d1` local implementation; [fixture packet](application-rollout-evidence/work-queues) covers follow-ups, renewals and overdue queues. | Pending family review | Not released by this rollout |
| B · Payments | `b12befc` local implementation; [fixture packet](application-rollout-evidence/payments) covers desktop/mobile list and result layouts. | Pending family review | Not released by this rollout |
| C · Seats/Shifts | `e38a090` local implementation; [fixture packet](application-rollout-evidence/seats-shifts) covers seats, allocations and shifts. | Pending family review | Not released by this rollout |
| D · Attendance | `c4a3e00` local implementation; [fixture packet](application-rollout-evidence/attendance) covers attendance list and card layouts. | Pending family review | Not released by this rollout |
| E · Settings | `21e1834` local implementation; [fixture packet](application-rollout-evidence/settings) samples dashboard setup and membership settings. Scoped verification remains distinct from release checks. | Pending family review; Students approval does not transfer | Not released by this rollout |
| F · Reporting | `c39b252` local implementation; [fixture packet](application-rollout-evidence/reporting) covers branch reports, analytics, AI reports and organization analytics. | Pending family review | Not released by this rollout |
| G · Guided | `6dd008c` local implementation; [fixture packet](application-rollout-evidence/guided), 15/15 scoped browser checks across desktop/390/320. | Pending family review | Not released by this rollout |
| H · Workspace | `8b69d4a` local implementation; [fixture packet](application-rollout-evidence/workspace), 8/8 applicable scoped browser checks with four viewport-independent skips. `/app` remains its existing redirect. | Pending family review | Not released by this rollout |
| Bounded closeout | `15094ff` fixes selected cold boundaries, authenticated botanical marks and opened account appearance; [one compact review packet](application-closeout-review.md) maps route inventory, family evidence, exceptions and current checks. | **Pending owner review**; Students approval remains separate | Not released |
| Connected handoff | `0cd0bcc` corrects scoped Clerk contrast and adds guarded connected checks on a new independently identified disposable loopback fixture; 23/23 full actual-route/database cases pass, followed by 4/4 focused recovery cases including the migrated correction dialog. | **Pending owner review**; no new presentation approval inferred from tests | Not released |
| Feature restoration and owner corrections · 2026-10-22–24 | [Restoration review](navigation-restoration-review.md) maps the 20 discoverability/wiring findings and owner corrections to current controls, desktop/mobile evidence and final verification. Retired AI Messages redirects to Follow-ups; the one-organization menu, direct Account return and Lab Lords branding preserve the selected design. | Implementation requested by owner; review windows open; completed presentation acceptance remains separate | No release operation performed |

Fixture packets record local presentation only; no connected/database or
deployment claim follows from screenshots. The exact scoped checks below are
separate from owner review and production release.

| Route / family | Pattern / batch | Bespoke work retained | Risk | Required checks | Status | Commit |
| --- | --- | --- | --- | --- | --- | --- |
| `/branch/b` | Selected dashboard | Chart, seating matrix, artwork, five priorities/six figures | High source/access | Pixel/crops, source freshness, notifications, sparse history, finance/access | Preserved | `95a589a` |
| `/branch/b/students` | Record list/detail / 1 | Admission, status resolution, consent, fee/attendance overlays | High mutation/recovery | Scalar merge, filter context, readonly/staff, nested dialogs, fees, three languages | Refined; locally verified; presentation approved in ledger | `6e423ae`, `36d0d0d`, `b102af3`; [review](student-card-refinement.md) |
| `/branch/b/staff` | Record list/detail / 2 | Invites, permission overrides, role controls | High authorization | Invite/permission/server scope, disabled actions, confirmation focus | Migrated and locally connected-verified; owner presentation review pending | `82bf318`; [review](batch-two-review.md) |
| `/branch/b/tasks` | Record list/detail / 2 | Assignment, task state, evidence/activity tab | Medium | Reload persistence, assignee scope, source-state boundaries | Migrated; prior fixture port block superseded by current connected handoff below; owner presentation review pending | `ea1c578`; [review](batch-two-review.md) |
| `/branch/b/follow-ups`, `/branch/b/renewals`, `/branch/b/overdue` | Work queue / A | Due cohorts, promises, completion, reminders and uncertainty | High finance/provider | Partial/waived/legacy balances, contact consent, no automatic provider action | Local presentation migrated; review pending | `f7f70d1` |
| `/branch/b/payments` | Record list/detail with financial evidence / B | Canonical collection, immutable receipts, void/correction recovery | High accounting | Same-request retry, partial/waiver arithmetic, owner-only correction, document language | Local presentation migrated; review pending | `b12befc` |
| `/branch/b/seats`, `/branch/b/allocations`, `/branch/b/shifts` | Specialized operations / C | Seat map, multi-shift capacity, overlap, allocation and fee links | High domain | Scope/capacity/overlap, deep links, loaded vs exact counts, touch/keyboard | Local presentation migrated; review pending | `e38a090` |
| `/branch/b/attendance` | Specialized operations / D | Calendar, QR camera, session/visit commands | High command recovery | Confirmed evidence, stable retry, camera cleanup, document navigation | Local presentation migrated; review pending | `c4a3e00` |
| `/account` | Grouped personal settings / E | Profile, interface/document language, preferences | Medium identity | Cross-account preference events, draft retention, language purposes | Local presentation migrated; review pending | `21e1834` |
| `/branch/b/settings`, `/branch/b/dashboard-settings` | Grouped operational settings / E | Branch configuration, advisory utilization, expectations, independent terms | High scope/billing | Writable access, terms vs dues, configuration permissions, field errors | Local presentation migrated; review pending | `21e1834` |
| `/org/o/settings`, `/org/o/billing/processing/changeId` | Grouped billing/settings plus pending-state workflow / E | Provider-authoritative plan changes, checkout and durable processing | Highest provider/access | Provider mode, callbacks, idempotency/order/replay, pending recovery | Local presentation migrated; review pending | `21e1834` |
| `/branch/b/reports`, `/branch/b/analytics`, `/branch/b/ai/reports`, `/org/o/analytics` | Reporting / F | Authorized cohorts, CSV/PDF filters, AI advisory output | High privacy/meaning | Row limits/scope, formula escaping where supported, document language, financial denominators | Local presentation migrated; review pending | `c39b252` |
| `/onboarding`, `/invite/token`, `/branch/b/onboarding/import`, `/branch/b/onboarding/import/sessionId` | Guided workflow / G | Identity linking, invitations, staged imports and durable recovery | High tenant/AI/data | Token ownership, staged validation, import resumability, no automatic AI authorization | Local presentation migrated; review pending | `6dd008c` |
| `/org`, `/org/o`, `/app` | Workspace selection/overview / H | Organization/branch discovery, owner/staff routing; `/app` remains a routing redirect | High access | No foreign enumeration, correct landing routes, account identity switching | Local presentation migrated; review pending | `8b69d4a` |
| `/sign-in/…`, `/sign-up/…` | Authentication entry / separate review | Clerk-hosted flow | High provider | Redirect/context, provider-owned languages, no auth bypass | Unchanged | — |
| `/branch/b/ai/messages` | Retired page / owner correction 2026-10-23 | Legacy bookmark redirects to the same branch's Follow-ups; stored data and APIs remain intact | Navigation | No sidebar, search or dashboard entry; no automatic provider action | Current UI removal implemented; owner review pending | [Restoration evidence](navigation-restoration-review.md) |
| Public `/`, `/features`, `/pricing`, `/faq`, other marketing/policy routes and `/hi` / `/hinglish` equivalents | Public system | Approved copy, URL language, public fonts/layout | Independent | Public localization and route/theme smoke checks | Excluded; unchanged | — |

Operational maps and guided workflows retain their own interaction patterns while
reusing existing controls and semantic tokens. Review their distinct workflows
and family checks before owner presentation acceptance or release.

## Local validation for this rollout

The scoped browser command was `pnpm exec node node_modules/@playwright/test/cli.js test tests/application-design-pilot/<file> --config tests/shared-system/playwright.config.ts --project=desktop-1440 --project=mobile-390`, with `--project=mobile-320` added for Guided and Workspace. Results: `settings-family.spec.ts` 4/4, `work-queues-family.spec.ts` 2/2, `seats-shifts-family.spec.ts` 2/2, `payments-family.spec.ts` 2/2, `attendance-family.spec.ts` 2/2, `reporting-family.spec.ts` 2/2, `guided-family.spec.ts` 15/15, and `workspace-entry-family.spec.ts` 8/8 applicable with four intentional desktop-only-case skips. The first six families also passed their relevant scoped unit/service checks during each commit, as recorded in the local handoff; the final combined safe unit suite checks shared integration alongside those runs.

Final combined checks: `pnpm exec node node_modules/vitest/vitest.mjs run --config tests/shared-system/vitest.config.ts --testTimeout=20000` passed 20 files and 121 tests; sidebar assertions were updated in `0973c71` after Payments became selected. `pnpm exec node node_modules/@playwright/test/cli.js test tests/application-design-pilot/reference-regression.spec.ts --config tests/shared-system/playwright.config.ts --project=desktop-1440 --project=mobile-390` passed 14/14 dashboard regression checks. `pnpm exec node tests/shared-system/check-presentation.mjs 3d58864` passed. `pnpm exec node test-results/batch-two-offline-build.mjs` passed the production compile and verified two import-workflow manifests against an unreachable local database URL with external providers held.

At the initial rollout snapshot, the guarded connected fixture was **blocked** because Windows reserved its configured loopback port 55447. The exact target was checked once; no alternate database, migration, seed, or shared/production access was attempted in that run. The subsequent, separately authorized fixture repair and connected checks are recorded in the current handoff below. The public site and legacy AI Messages surface remain excluded and unchanged.

## Bounded closeout — 2026-09-28

The 28 September `app/**/page.tsx` inventory had 29 application paths: the 28
selected routes grouped above and the excluded legacy AI Messages route.
Sign-in/sign-up and public/localized routes are outside that inventory. The
branch theme gate already matched every selected branch route, including the
nested import session and AI report. The entry, account and organization shells
opt in explicitly. The actual shared loading and root-error boundaries were the
missing cold-state theme consumers; `15094ff` added a route-exact selector for
those states without activating sign-in/up, public or AI Messages routes. It
also aligned selected organization/account marks and the opened account menu
with the approved theme while retaining the dashboard avatar and public skin.
Dialogs, drawers and menus keep their existing portal/focus owners. The live
Clerk popover/profile was not rendered by the isolated no-Clerk fixture, so its
new token skin was a provider visual review item at that checkpoint.

The [closeout packet](application-closeout-review.md) maps each family's
workflow, language, keyboard, narrow-screen, access and affected-consumer
evidence to its required checks; it distinguishes old valid evidence, current
fixture/unit results and connected checks then still blocked. In particular, Family
E now has six new cases mounting the actual account, branch settings,
organization settings and nested billing-processing components. Ten seat
pagination and two organization-access unit cases fill previously unmapped
safe checks. Historical screenshot packets were not regenerated. Onboarding's
selected botanical mark correction is `d2bf1a2`; this closeout adds its cold
boundary treatment.

Final changed-tree commands and results: `node node_modules/vitest/vitest.mjs
run --config tests/shared-system/vitest.config.ts --testTimeout=20000` passed 25
files/142 tests; the analogous `tests/reference-dashboard/vitest.config.ts`
command passed 28 files/169 tests. The affected desktop/390px browser command
for `route-boundaries.spec.ts`, `workspace-entry-family.spec.ts` and
`reference-regression.spec.ts` passed 24 with two intentional mobile skips; a
separate 320px workspace-entry case passed. Six new real-component Settings
desktop/mobile cases passed. The presentation guard passed; full ESLint had
zero errors and two pre-existing generated/coverage warnings; the offline
production build passed TypeScript, 74 static pages and both import-workflow
manifests with providers held and an unreachable local DB address. Exact
commands appear in the packet.

**Connected verification was BLOCKED at this bounded closeout.** The then-current Windows TCP exclusion
`55371–55470` contains the guarded fixture's port `55447`. The separate
[fixture-port repair proposal](local-fixture-port-repair-proposal.md) requires a
new disposable loopback container and independent identity proof before the
existing connected runner may be used. No fallback target, schema operation,
production/shared access or provider action occurred. Local verification is
not owner presentation approval or a production release. The following current
handoff supersedes only that local fixture blockage; it does not revise the
bounded closeout's historical evidence or approval status.

## Current guarded connected handoff — 2026-09-28

The Windows port reservation was resolved under the owner's narrow local
test-environment authorization. A **new disposable** `postgres:16-alpine`
container (`lab-lords-dashboard-test-20260928`, ID prefix `14c435177e23`) is
bound only to `127.0.0.1:59117`, a port independently checked as available and
outside the then-applicable IPv4/IPv6 exclusions. Independent Docker and host
PostgreSQL checks established its exact container/image/binding and database
identity (`lab_lords_dashboard_closeout_browser_test`), an initially empty
public schema, then 53 checked-in migrations and the transactional synthetic
dashboard fixture. The fixture's prospective-event marker and financial
baseline were checked before application tests: 8 students, 16 seats, 5 monthly
fees, 19 live receipts, ₹4,300 billed, ₹1,900 collected and ₹2,400 pending.
The original port-55447 fixture remains untouched. The ignored runtime metadata
points only to the verified new target; the existing `start-local.mjs` target
guard remains fail-closed. No saved application environment, application schema,
provider configuration or production/shared target changed.

The prepared actual-route suite ran first against the current built application
with normal Clerk development authentication and held business providers. Its
first run exposed three stale test expectations, not a demonstrated application
regression: PostgreSQL's raw timestamp display timezone, a desktop row selector
also matching a hidden mobile card, and the already-approved `/account` theme
activation. The subsequent prepared run reached 15/16 and revealed one further
duplicate desktop/mobile note selector. These test assertions were corrected;
the final expanded guarded run passed **23/23** on the final built tree.

Focused actual-route/database checks passed 3/3 for seat/allocation
conflicts, attendance check-in/out/void idempotency and durable audit, and a
₹500 follow-up remaining balance. After the full run, one focused case opened
the migrated collection correction dialog, voided only its new synthetic
receipt and restored the balance; the expanded recovery file passed 4/4.
A separate focused set passed 3/3 for account
language persistence, workspace navigation and branch isolation, settings
read-only behavior, authorized branch CSV with staff denial, and onboarding
validation without an unintended write. The real Clerk-rendered account menu
and profile were inspected on desktop/mobile; one selected-theme contrast defect
was corrected in scoped CSS, and the targeted provider visual check passed 1/1.
The mobile compact-header correction also passed in the final 23-case run.
These are connected application checks; prior
isolated screenshot fixtures remain presentation evidence only.

The final guarded commands `node tests/dashboard-connected/start-local.mjs
build` and `node tests/dashboard-connected/start-local.mjs test` passed (74
static pages/two workflow manifests; 23/23 real-route cases). The later
`node tests/dashboard-connected/start-local.mjs test rollout-recovery.spec.ts`
passed 4/4, with no application-code change after the full run. Both affected safe
Vitest suites passed 142/142 and 169/169; the changed-file presentation guard
passed; `pnpm lint` had zero errors and two pre-existing generated/coverage
warnings. Post-test financial totals stayed ₹4,300 billed, ₹1,900 collected,
₹0 waived and ₹2,400 pending with 19 live receipts totaling ₹1,900. Deliberate
test-created immutable history is counted in the [compact closeout
packet](application-closeout-review.md). The focused verification and theme
fix is local commit `0cd0bcc`; the initial evidence/documentation commit is
`f709292`. The final correction-check commit is at `HEAD` in the handoff log.
Live camera
hardware and held external payment, messaging, AI and import providers remain
outside this isolated verification. Current connected evidence does not confer
owner presentation approval or production release; the refined Students card
approval above remains the only new owner presentation approval in this ledger.

### Billing catalogue v2 — 2026-10-23

Dedicated Billing, onboarding and public plan cards use three explicit tiers with existing shared controls/design tokens. Existing core Basic screens remain; no minimalist redesign is claimed. Local verification is recorded in the three-plan audit; owner review, merge and production release remain separate and pending.

## Billing PR integration — 28 October 2026

PR #284 combines the restored organization navigation and branch billing controls
with its dedicated Billing page. Complete invoice/subscription history now opens
from Billing and retains three-plan names. Desktop/mobile fixture verification is
recorded in [the integration report](../audits/billing-pr-main-sync-2026-10-28.md).
This is local merge verification; owner visual approval and release remain
separate. The unfinished Basic prototype stays outside this PR update.

### Organization-connected Basic preview — 2026-10-28

The owner approved the narrowed Basic design and requested the shared
organization journey. The preview now scopes records and effective access by
synthetic branch, provides consistent switching and central mock Billing,
and preserves the Basic/full-workspace presentation boundary. Local browser
and unit evidence, screenshots and precise implementation limits are in the
[review report](organization-branch-preview-review.md). Real subscriptions remain
organization-wide; [separate implementation is required](../billing/branch-plan-compatibility.md).
No owner approval of this new extension or production release is inferred.

### Basic workspace — narrowed prototype, 2026-10-28

The latest owner direction limits Basic to Overview, Students, Seats and Fees.
tests/application-design-pilot/basic-prototype owns dedicated screens/forms and
scoped bp styles, without mounting the full workspace components. Native dialogs
and the hero palette are a prototype-specific exception to shared presentation
owners, not a new production UI framework. Owner review must precede domain
integration. See [current evidence](basic-prototype-review.md).

### Earlier Basic workspace direction — superseded, 2026-10-28

The explicit hero-matching request adds a Basic-only presentation boundary over
families A–H's existing shared controls and workflows. `styles/basic-workspace.css`
scopes the hero palette, typography and geometry to the simple workspace,
including portals. Its literal palette values and static Billing illustrations
are deliberate copies of the selected public reference, not a shared palette
replacement. The full workspace/public hero keep their original owners. See the
review packet for reference comparisons, test evidence and remaining limits;
local verification does not confer owner approval or production release.

### Basic preview / main reconciliation — 2026-10-29

The isolated Basic worktree now includes merged PR #284 and the prior restored
navigation/audit changes. Basic keeps its approved design; Account's separate
layout and return behavior follow main. Standard/Pro use the merged components,
with their restored dashboard cards supplied by synthetic branch records.
Local evidence: 63 unit/component checks, 22 full journey checks and 2 added
card checks passed on desktop/mobile; production build passed. See the
[review report](organization-branch-preview-review.md) for static checks and
remaining limits. This is not production integration or new owner approval.

### Approved Basic connected integration — 2026-10-29

Design approval: the owner approved the independent cream/forest Basic direction
and requested real integration. Local implementation: independent Basic screens,
forms and scoped portals now use authenticated services and persistent records;
shared organization/Account/Billing and the Standard/Pro interface remain.
The preview's default is one organization plan; future mixed branches are separate.

Verification and fresh connected screenshots are recorded in the
[Basic integration review](basic-integration-review.md). Historical October 28
screenshots are reference material only. Final owner visual review, PR submission,
merge and deployment are separate; none is implied by local test results.

### Basic PR #287 review follow-up — 2026-10-29

The approved Basic design is retained. Lifecycle and uncertain-admission review
use scoped shared dialogs; receipt dates share the PDF's India-calendar owner.
Fresh status/receipt evidence and final validation are tracked in the
[review-fix report](basic-pr-287-review-fixes.md). This is implementation verification,
not final owner approval, merge or release.

### Unified Account navigation - local, 2026-11-06

Families E/H and Basic share a fixed bottom Account entry, collapsible frame and mobile Drawer. Account integrates profile/security, personal preferences and owner-only organization billing with branch context. Organization/branch settings retain their configuration scope. See [implementation and validation evidence](unified-account-review.md). Local verification does not imply final owner visual review, merge, deployment or production provider verification.

The 7 November Account follow-up retains selected billing organization/branch through operations and workspace returns, with ordinary and historical-owner regression cases. Browser verification also corrected Preferences bottom clearance while the save bar is visible, on desktop and mobile. Details and remaining release boundaries are in the [Account review](unified-account-review.md).

Additional entry-origin checks on 7 November preserve Organization Settings returns from branch billing and valid legacy branch return hints without `branchId`; explicit selector changes still reset old context. The shared owned-directory resolver and three browser cases are recorded in the same Account review.

### Continued record and workflow completion — local, 2026-11-12

Owner scope: finish the 10 November design across Basic records, seat tiles,
guided and legacy import interiors, financial records, Billing, Analytics and
secondary operations/setup. Shared sidebar/daily navigation and feature rules
remain. Implementation and local evidence are tracked in the
[completion record](design-completion-2026-11-12.md) and
[full audit report](../audits/design-completion-2026-11-12.md). Local checks pass: 279 browser cases, 791 safe unit tests, 66 import/calendar checks, 176 capture comparisons, lint, TypeScript and isolated build. All families remain pending
final owner visual acceptance; no commit, merge or deployment is implied.

### Final four-area refinement — local, 2026-11-12

Owner scope: finish the four remaining presentation gaps, preserving the completed
navigation and feature workflows. This is a focused UI pass, with no new audit,
CI, test suite, deployment preparation or unrelated refactoring.

- **Import:** `GuidedImportWorkspace.tsx` and `GuidedSetupReview.tsx` start once in
  unresolved records, retain deliberate editor-return filters/selections, keep
  source order accessible, compact ready records into tablet columns and bring
  matching decisions ahead of collapsed inventory. Status icons and text identify
  attention versus readiness. The first unresolved action appears at about
  y=496px at both 390px and 320px, inside the initial viewport.
- **Analytics:** `app/branch/[branchId]/analytics/page.tsx` and
  `components/snapshot/{KpiRow,MainChart,SideStats}.tsx` compose compact metrics,
  a responsive trend and adjacent branch summary. Phone period/metric selectors
  reuse AppSelect. Calculations, aggregation, source values and fetching remain.
- **Dates:** `lib/feeReceiptDates.ts`, `lib/feeReceiptPdf.ts`,
  `components/dashboard-features/ReportsContent.tsx`, the branch Payments page,
  `components/payments/{CollectFeeDialog,CollectionHistory,FeeReceipt,PaymentAuditLog}.tsx`
  and `components/basic/{BasicFees,BasicWorkspace}.tsx` share named-month financial
  display dates. Calendar strings keep their calendar day; timestamps keep their
  intended timezone and omit displayed seconds. Stored precision, CSV content,
  payment amounts and unrelated Basic date preferences are unchanged.
- **Wording:** the branch Overdue and Settings pages,
  `components/billing/{BillingPaymentMethodsOverview,OrganizationBillingContent}.tsx`,
  `components/whatsapp/ApprovedPaymentReminderReview.tsx` and
  `lib/i18n/operations.ts` use plain English, Hindi and Hinglish. Displayed-row
  scope, consent/budget limits, queued-versus-sent meaning, current subscription
  ownership, available payment methods and test-payment notices remain explicit.

Shared style edits are limited to the Import/Analytics owners and financial date
cells in `styles/shared-ui.css`. The design-system, current-state and public-claims
notes are updated; Home, Features, Pricing and FAQ need no feature-claim changes.
No schema, migration, dependency, saved environment or service/API changes are
required. Permissions, tenancy, seat-conflict decisions, correction/payment/final
review/recovery commands and provider behavior are intentionally unchanged.

Local verification (commands from the repository root):

- `pnpm exec tsx test-results/final-ui-2026-11-12/check-ui.ts` — passed at
  1440, 834, 390 and 320px, including English/Hindi/Hinglish Import, Analytics
  and Overdue. Initial unresolved action, All students/source order, editor
  return, collapsed inventory, dates and horizontal overflow checked.
- `pnpm exec tsx test-results/final-ui-2026-11-12/check-financial.ts` — passed at
  all four widths: financial Analytics selections, branch summary, Basic/full
  receipts across a browser timezone boundary, reminder preview/queue and
  provider-managed method eligibility. Values and requests are synthetic.
- `pnpm exec tsx test-results/final-ui-2026-11-12/check-language.ts` — passed:
  Hindi/Hinglish Billing, receipts and reminder review at 390 and 320px.
- `pnpm exec playwright test --config tests/visual-consistency/completion.config.ts completion-import.spec.ts completion-receipts.spec.ts completion-financial.spec.ts`
  — 27 passed; one mobile Billing assertion read menu options before rendering.
  The existing assertion now waits for the first option. Recheck:
  `pnpm exec playwright test --config tests/visual-consistency/completion.config.ts completion-financial.spec.ts --project=mobile-390 --grep 'billing purpose'`
  — 1 passed. All 28 distinct existing cases pass across these runs. Existing
  receipt-date and Import action-label expectations were updated, without adding
  a test suite or changing feature contracts.
- `pnpm exec vitest run --config tests/visual-consistency/completion-units.config.ts tests/unit/lib/feeReceiptDates.test.ts tests/unit/lib/localization.test.ts`
  — 2 files / 11 checks passed. The existing calendar test covers four browser
  timezones, named-month output, minute precision and date-only day preservation;
  localization checks retain all named parameters and immutable receipt facts.
- `pnpm exec tsc --noEmit --incremental false` — passed. The final build also
  completed TypeScript validation after the final responsive-selector changes.
- `pnpm lint` — passed, zero errors; two existing unused-disable warnings in
  generated `app/.well-known/workflow/v1/flow/route.js` and
  `coverage/block-navigation.js` remain.
- `pnpm exec node tests/visual-consistency/build-local.mjs` — passed `pnpm build`
  and the two-import-workflow manifest check. The wrapper verified a newly created
  disposable local database, disabled provider operations and removed that
  container afterward. It did not use a shared database or alter saved settings.
- `git diff --check` — passed.

Local visual evidence is in `test-results/final-ui-2026-11-12/views`. These checks
use real components with isolated local fixtures; they do not verify live auth,
provider payments or message delivery. Owner visual acceptance remains pending;
no commit, branch change, push, release or deployment was performed.

Gallery refresh requested after completion: the existing review now leads with
48 matched final-refinement comparisons and 92 verification views, while keeping
535 earlier views under a separate filter. Before captures were rendered from the
saved pre-refinement source using the same fixtures and fixed browser clock.
All 140 latest views passed at desktop/mobile viewer widths, along with image
hashes, report/filters, historical links and offline opening. The full report and
ZIP were refreshed together. Evidence: `test-results/final-ui-2026-11-12/` and
`test-results/design-completion-2026-11-12/review/evidence/final-refinement/`.

### Final responsive closeout — local, 2026-11-12

The owner accepted the overall direction and requested only two remaining fixes.
`ReportsContent.tsx` uses one filter column below 380px, retaining two columns at
390px and the existing wider grid. `AppShell.tsx` reserves the Account identity
width and lets its return action shrink/wrap separately. Date values, report
content/CSV, return destinations and access are unchanged; no schema, environment,
service or test-suite changes are required. No public-copy change is needed.

Existing-preview checks passed at 320, 390, 834 and 1440px, including all three
Account languages and the shared Account home/preferences/profile header. The
320px date inputs remain 16px text in 262px controls; the Hinglish return action
retains a distinct 44px target with an 8px gap from the Account title. Screenshots:
`test-results/responsive-closeout-2026-11-12/reports-filters-320.png` and
`test-results/responsive-closeout-2026-11-12/account-header-hinglish-320.png`.
`pnpm exec eslint components/dashboard-features/ReportsContent.tsx components/layout/AppShell.tsx`
passed; `pnpm exec node tests/visual-consistency/build-local.mjs` passed the isolated
build, TypeScript and Workflow manifest check; `git diff --check` passed. This
closes local UI refinement; it does not change release status.

The subsequent gallery refresh opens on 13 responsive-closeout views: 3 matched
before/after comparisons and 10 width/language checks. All 675 earlier views stay
available as historical evidence. The gallery's 39 viewport checks, all 844
referenced image hashes, offline use and actual ZIP download passed.

### Overall verification and focused commits — local, 2026-11-12

After UI closeout, the owner requested overall tests and smaller commits before
PR publication. The [PR verification record](ui-refinement-pr-readiness-2026-11-12.md)
records that separate pass. It includes the two maintained responsive regression
checks, separation of Playwright specs from root Vitest discovery, and corrections
to assertions for the accepted receipt and checkout/reminder wording. Domain
writers and provider contracts are unchanged. The accepted design direction,
local verification, PR publication and release remain distinct decisions.

### Import workflow regression corrections — local, 2026-11-13

The owner retained visual approval and identified two introduced workflow
regressions in PR #294. `GuidedImportWorkspace.tsx` marks the review button as
replaced only for setup sessions, and the scoped mobile CSS hides only that
marked button. Older supported guided imports retain their final-review action.
Permitted review, section and saved-progress transitions close the editor after
the existing dirty/busy guard passes, leaving review failures visible in the
page alert and allowing refresh/retry.

Mounted before/after checks exercise both guided versions, failed requests and
revision conflicts, unsaved edits, section changes and recovery. See the dated
follow-up in the [PR verification record](ui-refinement-pr-readiness-2026-11-12.md).
The accepted layout, server authorization, revision fences and explicit import
confirmation remain intact. No schema, migration, dependency, saved environment
or public marketing-copy change is needed.

### Student enrollment actions — local, 2026-11-23

Basic student details and the full Students roster require a rejoining date
and preview the first monthly fee date in the existing dialog family. Both
provide an on-demand enrollment history with the original joining date,
recorded departures and the current period. The departure dialogs explain
when to record an absence in Attendance and how already-due fees are handled.
The full roster lists the type, due date and remaining amount of each fee
reviewed for settlement. Changing another fee or receiving a partial payment
requires staff to review the refreshed list and choose a resolution again.
Background refreshes preserve the figures in an open confirmation. The
Overdue queue uses the organization's grace setting for ages and its 30-day
filter in each layout.
The student route, roster interaction and calendar regressions passed all 47
tests with `pnpm exec vitest run --config vitest.unit.safe.config.ts tests/unit/utils/studentRejoiningDate.test.ts tests/unit/api/branch-students.route.test.ts tests/unit/pages/student-deactivation.test.tsx`.
Owner visual review and production release are separate.

### Branch settings during a plan change — local, 2026-11-25

On a WhatsApp settings deep link, a Pro-to-Standard change keeps the branch
name edit available to save and shows the plan restriction in the WhatsApp
section. A Pro-to-Basic change waits for the existing draft confirmation or a
pending save. The [navigation browser scenarios](../../tests/navigation-restoration/navigation.spec.ts)
passed at 1440 px and 390 px using synthetic access and settings responses.
The pending-save scenario recorded one branch update across both plan changes.
Home, Features, Pricing and FAQ need no wording changes because the plan
entitlements and availability claims still apply. Owner review and release
remain pending.

## Enquiry callbacks

The Basic and full sidebars open the same branch enquiry screen. The due list leads with the prospect and the next call. Recording an enquiry, logging a callback and reviewing admission use labelled forms with localized feedback. Source-level coverage is separate from owner approval and release evidence. Check a narrow screen, the three interface languages and an actor with read-only branch access before public rollout.

## Students — QR application review

Both Students surfaces expose the same application desk. Staff can see pending applications, explicitly choose fees and seating, and finish seating after a conflict. The public form allows English, Hindi and Hinglish. Local implementation is separate from browser, owner and rollout evidence. A pilot should cover a shared family phone, a narrow mobile viewport and an occupied seat during final assignment.

## Shift waiting lists — local implementation, 30 November 2026

Added a branch desk page using the shared workspace shell, form controls and button styles. Local checks are separate from owner visual acceptance and production release.

## Combined desk review, 12 December 2026

The queue retains a seat action on each active row after another applicant is seated. Waiting and expired rows show the offer step before the map opens. The Students table and mobile cards share one Actions menu with Allocate Seat first, followed by Lockers for eligible staff. The isolated visual pilot substitutes an unavailable response for the Next seat repair action so the browser never imports server authentication or database code.

Students groups callbacks and the configurable QR application desk. The shared record list, button, dialog and toast components handle callbacks and expenses. The shift waiting list opens the allocation picker from an offer. Repair and reopen actions live on the seat itself. The earlier repair desk remains reachable by direct link. The locker picker shows student, seat and shift before the handover. Attendance separates staff card scans, personal account invitations and the rotating reception display.

The combined and standalone implementations are staged for local review. Owner review, a physical scan with a second device and production release remain pending.

## Waiting-list and QR application retries · 14 December 2026

Local checks on the combined worktree use synthetic applicants. The second operator sees **Refresh** when another operator confirms a different seat. The QR form keeps the original details readable after a lost response. **Retry same application** sends the unchanged request. A rejected form remains editable, and a stale form revision offers a reload.

- `pnpm exec playwright test --config=tests/visual-consistency/playwright.config.ts --workers=2 --reporter=list --output=test-results/pr-review/retries waiting-list-retry.spec.ts join-retry.spec.ts` passed 16 checks across 320, 390, 834 and 1440px. The two-tab dialog test uses a synthetic action result. The QR test checks English, Hindi and Hinglish.
- `pnpm test:unit tests/unit/services/admission-intake.test.ts tests/unit/pages/waiting-list-actions.test.tsx tests/unit/lib/localization.test.ts tests/unit/lib/application-design-pilot.test.ts` passed 58 tests. `node tests/shared-system/check-presentation.mjs 04088c8e` passed.
- `pnpm exec vitest run tests/integration/services/shift-waitlist.test.ts tests/integration/services/admission-intake.test.ts tests/integration/services/library-features-combined.test.ts tests/unit/services/admission-intake.test.ts tests/unit/pages/waiting-list-actions.test.tsx` passed 30 tests on disposable PostgreSQL. The service checks cover competing confirmations, moving a student away and back, concurrent submissions and unchanged retries. The two unit files overlap with the isolated unit run.
- `pnpm lint`, `node scripts/verify-offline-build.mjs` and `git diff --check` passed. Home, Features, Pricing and FAQ need no copy changes because these fixes only affect recovery during existing workflows. Owner review and deployment remain pending.
