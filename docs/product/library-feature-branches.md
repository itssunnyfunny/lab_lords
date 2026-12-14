# Seven library features ready for local review

The combined changes are on `codex/library-features-integration`. The original review used seven separate worktrees based on `77630b99`. Their names below are for local reference. The localhost links, fictional account shortcuts and ignored preview scripts in the historical checks only work on the original review machine. They are excluded from the application build.

| Finding | Where to review | What to try at the desk |
| --- | --- | --- |
| 1. Enquiry callbacks | `f01` · `codex/enquiry-callbacks` | Open Students → Enquiry callbacks. Record a name, number and callback date before someone joins. Log the outcome, schedule another call, close the enquiry or review admission. |
| 2. QR admissions | `f02` · `codex/qr-admissions` | In Students → QR applications, set each field to required, optional or staff-only. Preview, save and share the branch link. Staff complete the application and confirm fees and seating. |
| 4. Shift waiting list | `f04` · `codex/shift-waitlist` | From Seats or Shifts, add a prospect or find an existing student. Offer a place and use Confirm a seat to open the allocation map for the chosen shift. Assign a seat and check History. |
| 6. Seat repairs | `f06` · `codex/seat-repairs` | Open Seats and choose Mark under repair on a free seat. Record the reason and check availability in other shifts. Reopen the seat on the same tile. |
| 7. Locker rentals | `f07` · `codex/locker-rentals` | Start from a student or Seats & shifts → Lockers. Search by name or seat, review the optional charge and confirm key handover. Check rental history and record a return. |
| 10. Student QR attendance | `f10` · `codex/student-qr-attendance` | At a writable Standard or Pro branch, verify the student in person and issue an invitation. Have the student link their own signed-in account and scan the rotating QR at reception to check in and out. |
| 14. Branch expenses | `f14` · `codex/branch-expenses` | Enter a dated expense, compare recorded expenses with fee money received for the month, and download the CSV. Reverse a mistaken expense and inspect the resulting totals. |

All worktree names in the table are relative to `.agent/worktrees/`. Findings 1 and 2 share the same student creation transaction. Findings 4 and 6 use the same seat allocation rules. In the combined worktree, the schema, relationship inventory, menus and language registrations incorporate all seven changes.

## Pilot and release

Apply the selected database migrations and regenerate the matching Prisma client before using those features in a deployed environment. The QR admission desk starts with the public link disabled. Its retention job must be configured with the existing cron authorization. Reception QR attendance uses the existing Clerk setup, one active display per branch, and a separate phone for the student. Locker fees are charged when the desk records them. The branch expense report measures recorded cash activity.

The [production runbook](../production-runbook.md) includes migration names, rollback instructions and the checks for each pilot. The [public claims register](public-claims.md) records the wording approved for Home, Features, Pricing and FAQ. For cross-feature regression coverage, see the [reception workflows](../../tests/integration/services/library-features-combined.test.ts). Use only a verified disposable database when running the integration suite.

## Review on 12 December 2026

In the paired, local-only walkthrough, choose a task and select **Show me**. The guide highlights the next control. Only the reviewer confirms a change. The original and combined sample databases are separate. Both contain fictional data. The sample attendance shortcut opens the same confirmation as scanning a QR. Normal deployments still require authentication, and the public application form requires a published link.

The new form settings add an eighth migration. Existing links default to a required name and phone and an optional preferred shift. Owners may delegate fields to the desk, provided the student supplies a name or a mobile number. Staff must complete both before approving admission.

The combined worktree was checked with the registered Windows worktree launcher. Database checks used a fresh disposable local PostgreSQL database, separate from both fictional walkthroughs.

| Local check | Outcome |
| --- | --- |
| `pnpm exec prisma validate`, `pnpm exec prisma generate`, `pnpm exec prisma migrate deploy` | Passed, including the configurable application fields migration |
| `pnpm exec vitest run --maxWorkers 1` with the 12 service test files below | 101 tests passed |
| `pnpm exec vitest run --config vitest.unit.safe.config.ts --maxWorkers 1` with the 18 staged files under `tests/unit` | 134 tests passed |
| `pnpm exec tsc --noEmit --pretty false` | Passed |
| `pnpm lint` | Passed with one unused lint directive in a generated workflow route |
| `pnpm exec eslint app/branch/[branchId]/seats/page.tsx app/branch/[branchId]/lockers/page.tsx components/operations/SeatRepairButton.tsx components/allocations/SeatPicker.tsx` | Passed after the seat legend and locker label changes |
| `node scripts/verify-offline-build.mjs` | Passed with webpack, 82 pages generated and both import workflows verified |
| `git diff --cached --check` | Passed for the combined checkout and the seven individual feature checkouts |

The service files are `tests/integration/services/<name>.test.ts` for `admission-intake`, `attendance`, `branch-expenses`, `enquiry`, `library-features-combined`, `locker-rentals`, `seat-repair`, `shift-waitlist`, `student-self-attendance`, `seatAllocation`, `seat` and `shift`. The combined checkout was built and tested. The individual indexes remain available for separate review.

The local comparison uses the ignored `.agent/local-seven-preview/comparison` helpers in this checkout. With the dedicated fictional database running and both snapshots built, the command `pwsh -NoProfile -File .agent/local-seven-preview/comparison/tour-start.ps1` launches both versions under the registered worktree runner. The runner waits while other worktrees are building or testing. Use [the guide](http://localhost:3015/__review) on this computer. The controls for the sample account exist only in the isolated demo build.

Headless Chrome ran `node tour-check.cjs flows`, `node tour-check.cjs debug` and `node tour-check.cjs mobile` inside the paired launcher. The mobile walkthrough, alternate actions, in-app navigation, application preview, locker and repair forms, seat selection, expense export and invitation flow passed. One fictional student linked an account and confirmed arrival and departure through the reception link. The temporary link was then removed. A physical camera scan is still a separate pilot check.

The dashboard comparison initially hit a refresh timeout. The walkthrough now starts the second dashboard slightly later. The final `node tour-check.cjs recheck` Chrome run passed at 1440 px across all eight destinations in the original, updated and paired views. The four final browser runs recorded no HTTP errors or non-demo requests.

## Consecutive seat assignments and student actions, 12 December 2026

Previously, only applicants with a current offer had a seat button. After the desk seated the only person with an offer, the remaining queue looked blocked. Staff with allocation access can now choose **Confirm a seat** on each open entry in a writable branch. The dialog saves or renews the offer if needed, checks admission and opens the seat map for that shift. A seat conflict leaves the offer open for another choice.

In Students, **Allocate Seat** appears first in the actions menu, followed by **Lockers** when available. **Change Seat** is available for an active student with an active allocation. The existing permission and branch checks still apply.

The Windows worktree runner used an isolated test database for integration checks. Browser assignment checks used a disposable copy of the fictional preview. The test supplied matching student registrations for two applicants. It verified that the first Morning seat was unavailable to the second student, that two and then one seat buttons remained, and that all three allocations and History entries survived a reload. The two Afternoon examples in the reviewer's preview were left unassigned.

| Local check | Outcome |
| --- | --- |
| `pnpm exec vitest run --config vitest.unit.safe.config.ts --maxWorkers 1` with the 19 test paths returned by `git diff --cached --name-only -- tests/unit` | 137 tests passed |
| `pnpm exec vitest run --maxWorkers 1 tests/integration/services/shift-waitlist.test.ts tests/integration/services/library-features-combined.test.ts tests/integration/services/locker-rentals.test.ts tests/integration/services/branch-expenses.test.ts` | 12 tests passed |
| `pnpm exec eslint app/branch/[branchId]/desk/waiting-list/page.tsx app/branch/[branchId]/students/page.tsx components/operations/WaitingListDialog.tsx lib/i18n/shiftWaitlist.ts services/shiftWaitlist.service.ts tests/application-design-pilot/student-card.spec.ts tests/integration/services/shift-waitlist.test.ts tests/unit/pages/waiting-list-actions.test.tsx` | Passed |
| `pnpm exec eslint app/branch/[branchId]/students/page.tsx tests/application-design-pilot/vite.config.ts tests/application-design-pilot/seat-repair-action.ts` | Passed |
| `node scripts/verify-offline-build.mjs` and `node .agent/local-seven-preview/comparison/tour-build.cjs after` | Production build passed with type checking, 82 pages and both import workflows. The isolated demo build passed with 80 pages. |
| `pnpm exec playwright test student-card.spec.ts --config=tests/visual-consistency/families.config.ts --grep "student actions put seat\|restricted, readonly"` | Three passed. The mobile-only restricted card check was skipped on desktop. |
| `node tour-check.cjs followup` in the local preview launcher | Morning U-03, Morning U-05 and Evening U-01 assigned consecutively. Allocate Seat, Lockers and Change Seat opened for the selected student at 1440 and 390 px. |
| `node tour-check.cjs examples` in the local preview launcher | Both Afternoon offers opened a seat map with 13 free seats each. No seats were taken. |
| `node tour-check.cjs mobile` in the local preview launcher | The first check expected a specific pending callback that was no longer on screen. The guide and check now use the available callback or open a new enquiry when none are due. All seven features passed on rerun at 390 px with no HTTP errors or requests outside the demo. |
| `git diff --cached --check` | Passed in the combined worktree and in f04, f06 and f07. |

The preview launcher and its synthetic sign-in stay local. This follow-up needs no new migration, environment change or public copy update. The pilot release requirements above still apply.

## Student attendance and monthly bills, 12 December 2026

Use [Attendance](http://localhost:3017/branch/branch_uptown/attendance?search=Kavita%20Singh) with Kavita Singh, who starts without an open visit. **Show me** opens the filtered student picker. Confirm the private invitation as the demo student and return to the desk. Open the shared reception display and use **Open as demo student** twice, first to arrive and later to leave. Staff can check **Open visits**, **Daily attendance** and **History & QR**. The sample shortcut exists only in the local demo.

In [Branch expenses](http://localhost:3017/branch/branch_uptown/desk/expenses), **Monthly bills** offers last month's paid entries. **Review bill** lets staff correct the amount, date and note before recording. Nothing is charged or counted until the payment is recorded. Reversals are retained. A corrected payment after reversal uses **Add expense**. Similar manual entries are flagged for review. This change has no additional migration, environment or release requirements.

The registered Windows runner checked the combined worktree. The integration run created a new loopback test database with a verified identity, separate from both fictional previews.

| Local check | Outcome |
| --- | --- |
| `pnpm exec eslint components/attendance/AttendanceContent.tsx components/attendance/MemberAttendancePage.tsx components/attendance/ReceptionTools.tsx components/attendance/StudentLinkDialog.tsx lib/i18n/attendance.ts lib/i18n/attendanceWorkflow.ts tests/browser/attendance.spec.ts tests/unit/pages/member-attendance.test.tsx app/branch/[branchId]/desk/expenses/page.tsx lib/i18n/expenseFlow.ts services/branchExpense.service.ts tests/integration/services/branch-expenses.test.ts tests/unit/lib/expense-navigation.test.ts tests/unit/pages/branch-expenses.test.tsx tests/unit/services/branch-expense.test.ts` | Passed |
| `pnpm exec vitest run --config vitest.unit.safe.config.ts --maxWorkers 1` with the 20 paths returned by `git diff --cached --name-only -- tests/unit` | 145 tests passed |
| `pnpm exec vitest run --maxWorkers 1 tests/integration/services/attendance.test.ts tests/integration/services/student-self-attendance.test.ts tests/integration/services/library-features-combined.test.ts tests/integration/services/branch-expenses.test.ts` | 23 tests passed, including concurrent recording of a prior bill by two managers |
| `node scripts/verify-offline-build.mjs` and `node .agent/local-seven-preview/comparison/tour-build.cjs after` | Production compilation, TypeScript, all 82 generated pages and both import workflows passed. The local sample build generated 80 pages. Next.js warned about multiple workspace lockfiles. |
| `node tour-check.cjs debug` in the local preview launcher | Chrome decoded the private and shared QR images, checked their destinations, linked a fictional member, checked in, verified Open visits, checked out and confirmed the source in History. In the isolated copy, adjusting ₹899 to ₹975 increased the total once by ₹975. Reloading kept that bill marked as recorded. The guide and original comparison opened for both features. |
| `node tour-check.cjs mobile` in the local preview launcher | All seven guided examples passed at 390 px with the saved Hindi interface, including the alternative actions for attendance history and a one-time expense. No HTTP errors or requests outside the demo were observed. |
| `git diff --cached --check` | Passed in the combined, QR attendance and branch expense worktrees. |

Only the two November bills were added to the updated localhost demo. December totals stayed unchanged. The real phone camera and signed-in browser suite were outside this local fake-data check.

## Earlier local verification

The combined schema passed `pnpm exec prisma validate` and `pnpm exec prisma generate`. The complete migration history, including the seven new migrations, applied to fresh PostgreSQL 16 with `pnpm exec prisma migrate deploy`. All database checks used disposable loopback databases with exact identity verification before reset.

| Check | Result |
| --- | --- |
| `pnpm exec tsc --noEmit --pretty false` | Passed |
| `node scripts/verify-offline-build.mjs` with webpack and synthetic test authentication | Production compilation passed, all 82 static pages generated and both import workflows verified. The default Turbopack attempt was stopped after progress stalled. |
| `pnpm lint` | Passed with one unused lint directive warning in the generated workflow route |
| `pnpm exec vitest run --config vitest.unit.safe.config.ts` with the 13 changed unit test files | 75 passed. The final expense and admission validation rerun passed all 17 tests in its three suites. |
| `pnpm exec vitest run` with the seven feature suites, the relationship catalog, the two-feature reception scenarios, attendance and fee collection | 51 passed |
| Fresh database rerun of the nine feature, catalog and combined suites after the enquiry-link change | 19 passed, including concurrency, authorization and duplicate fees |
| `pnpm exec vitest run` with `seat`, `seatAllocation`, `shift`, `shift-hardening` and `multiShift` integration suites | 90 passed |
| `pnpm exec playwright test student-card.spec.ts --config=tests/visual-consistency/families.config.ts --project=desktop-1440 --grep="QR seating refresh"` in f02 | 1 passed in local Chrome with synthetic authentication and API responses |

The database runs overlap. The browser test covers staff recovering from a seat conflict. The physical reception QR and student phone pilot is a separate release check.

## Signed-in walkthrough on 1 December 2026

The browser checks used a private copy of the Uptown demo database and separate Clerk development sessions for staff and student. Chrome ran at desktop and phone widths. The local demo kept its original students, financial records and seat assignments.

| Feature | What the browser and database checks covered |
| --- | --- |
| Enquiry callbacks | Created a callback, changed its date, reviewed its history, converted it from two open tabs and closed a separate enquiry. A repeated conversion produced one admission and one fee. |
| QR admissions | Decoded the displayed poster and opened its form in a fresh phone-sized browser. Submitted it twice, reviewed the pending application, matched an existing student with a differently formatted phone number and approved an admission. Two students competing for a seat produced one winner. The other student kept their admission and original fee and could choose another seat. |
| Shift waiting list | Queued two applicants, recorded a reason for skipping the first, offered a seat and confirmed the assignment. The seated applicant appeared in history after reload. |
| Seat repairs | Blocked a seat, confirmed both the picker and the waiting list enforced the repair, reopened it and allocated it. An occupied seat remained protected. |
| Lockers | Issued a paid rental, collected the charge, checked the numbered receipt, returned the locker and reissued it free. The free rental created no extra fee. |
| Student QR attendance | Decoded the staff invitation and reception QR images in separate authenticated browser sessions. Checked in and out, reloaded the student screen, verified both staff audit events and confirmed a used invitation failed after access removal. Tested recovery after a temporary connection failure. |
| Branch expenses | Added an expense, filtered the month, checked collection sources and the CSV, reversed the entry and reloaded. The totals returned to their previous values and the reversal remained in the audit record. |

The four branch desks share the workspace navigation and one main content landmark. Desktop and phone-width checks covered the branch overview, all four desks, Lockers, Attendance and Students. The local walkthrough uses decoded QR pixels. A physical camera and a production deployment remain separate release checks.

Chrome also confirmed that changing branches from an edited desk form prompts once. Cancel kept the draft. A successful save, returning the fields to their initial values, or editing a month filter allowed the switch immediately. The tab title and screen-reader announcement matched each of the four desk destinations and Lockers. The available branch-switch fixture used the Full workspace.

| Validation on the combined worktree | Result |
| --- | --- |
| `pnpm exec vitest run --config vitest.unit.safe.config.ts` with the staged unit test paths and `tests/unit/lib/workspace-navigation-guard.test.ts` | 124 passed across 17 files |
| `node .agent/local-seven-preview/qa/operations-integration.cjs` (local harness for the seven feature suites, combined reception, relationship catalog, attendance, fee collection, seats, allocations and shifts) | 143 passed across 16 files. The runner verified the fresh database identity and applied all seven migrations before testing. |
| `pnpm lint` | Exit 0. One unused-disable warning in the generated workflow route. |
| `pnpm build` through `scripts/verify-offline-build.mjs` | TypeScript passed, 82 pages generated and the manifest included both import workflows. |
| `git diff --cached --check` | Passed in the combined worktree and all seven individual feature worktrees. |
