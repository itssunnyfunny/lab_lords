# Operating a branch on a phone

Local design and review plan, 12 December 2026. Branch staff should be able to
look up one student, find a free seat or check a balance with one hand while
talking to someone at the desk.

## What changes on a phone

| Task | What got in the way | New path |
| --- | --- | --- |
| Start work | The branch name appeared twice. Totals pushed urgent work down. | Check the organization and branch at the top. Add a student, record a payment or tap anywhere on a priority row. Totals and charts follow. |
| Change pages | Two menus opened the same drawer. Finding a follow-up required expanding a group. | Use Overview, Students, Seats and Fees at the bottom. More opens direct links grouped by task. Account stays at the bottom of the drawer. |
| Find a student | Import and a closed shift filter competed with search. | Search by name or phone, then narrow by status or shift. Clear the query without resetting the shift. Tap a name to open it. Tools holds Import and the existing permitted bulk actions. |
| Find a seat | Refresh occupied its own row and empty seats used as much space as occupied seats. | Choose a shift and tap Available. Inspect a seat or use its separate Assign button. Combined shifts still show blocked seats and explain conflicts. |
| Check a fee | The last status could require sideways scrolling. The outstanding amount looked like secondary text. | Choose the month, switch between Due, Paid and Waived, then check the labeled amount and breakdown beside the collection action. |
| Assign on Basic | On a long seat map the student picker could be several screens away. | Start with Student or select a seat and use the shortcut to reach Student. A first unseated student keeps the seat on all widths. Changing student, allocation or shift clears the choice. Selecting the same seat again clears the draft. Search and availability filters never submit a change. |
| Basic students and fees | Similar records can be hard to distinguish on a phone. | Use names, phone numbers, status and balances. Keep the search and status when returning from a profile. Keep fee periods and locker labels with their amounts. When a cashier changes selected dues, preserve a typed amount and show any shortfall or overpayment before submission. |
| Basic setup | Staff can edit several sections before saving one. | Preview the first and last seat number. Save library details, seat ranges and shifts independently. Collapsing a shift keeps its unsaved values. |

Basic keeps its own four areas, menu and forms. Staff see destinations allowed
by their existing access. A locked feature keeps its plan indicator. Organization,
Account and tablet navigation retain their existing entry points.

## Interaction rules

- Reserve the center for a single scrolling page. Keep the active destination
  visible, make the bottom safe area usable and avoid covering the last record.
- Size common tap targets to at least 44 by 44 CSS pixels. Give phone text fields
  16px text. Use labels as well as color for selection, due amounts and seat state.
- Keep the native branch selector. Let long names wrap. Keep branch search near
  the top while the on-screen keyboard is open. Never put a search into the URL.
- Use the existing guarded links and dialog owners. A tap on a name, seat,
  balance or filter must never submit a payment or assignment. Preserve focus
  return and unsaved changes. Keep the labeled seat matrix independently scrollable.

## Review across screen sizes

Check a narrow phone, a regular phone, a tablet and a desktop. Exercise both
card and table views where offered. At larger text sizes, keep an amount with
its label and allow contact details to wrap. Give important actions separate
targets even when longer wording requires another row.

| Screen | What to verify |
| --- | --- |
| Students and staff | Read name, contact, status and context in sequence. Try long Hindi names. Restricted roles should see no fee amounts. |
| Fees, renewals and overdue | Compare partial, settled, waived and expected amounts. Expand the breakdown with Enter. A zero balance on Basic has no payment action. |
| Seats, allocations and shifts | Compare seat occupancy and selection. Check separate shift intervals on bundles and the date on ended assignments. Open Change and End independently. |
| Dropdowns | Type the start of a label, use arrows or search within a long list. Escape closes the list alone. Try the last option when little space remains below the field. |
| Dates | Enter a day directly or use the calendar icon or Alt + Down. Move with arrows, change months with Page Up or Page Down and select with Enter. Try leap day, a month-only filter and cancelling inside an unsaved form. |
| Memberships | Edit the start in correction mode, then switch to an early end. Only the saved start and a date earlier than the recorded end may bound that change. |

## Inside the workflows

The follow-up audit expanded from the landing screens to the controls behind
them. The table groups signed-in routes by the work a person is trying to do.
An action remains subject to the same role, plan and branch restrictions.

| Area | What to try on a phone | What should stay clear |
| --- | --- | --- |
| Seats, Allocations, Add student | Choose a student, choose a shift and search for a label on a map with more than 15 seats. Turn on Available only. | Filtering never assigns a seat. A label remains visible for the selected seat even when a filter hides its tile. The filter applies to the current map. The first selected shift still determines availability for independent shifts. |
| Correct a seat | Change the student before confirming. Also try Change and End on an existing allocation. | Switching students clears student-specific choices and the optional fee link. A seat or shift fixed by the entry point remains fixed. A partially successful save still offers only the existing fee retry. |
| Seat numbering and shifts | Switch between one seat and a numbered set. Add a shift, review reserved time and choose components for a combined shift. | Selecting two independent shifts does not highlight the corresponding saved combination. Review and confirmation remain distinct. |
| Student admission and editing | Submit an incomplete form. Try a name, phone and fee, then open the student record. | The first invalid field receives focus. Existing admission, enrollment history, deactivation and recovery rules stay in place. |
| Fees and receipts | Open a student's fees, enter a partial amount, check its distribution and review the receipt. | Totals lead the phone drawer. Receipt history remains available. The payment preview precedes optional notes. The receipt wraps long identities. |
| Attendance | Check the day and shift, open manual entry and inspect the history. | Date controls stay readable. Marking still requires confirmation. Camera permissions and live QR scanning need a device check. |
| Tasks, activity and follow-ups | Filter tasks, open an editor and return. Change a follow-up outcome. | Current status, date, assignee and record actions stay together. Closing a dialog returns to its trigger. |
| Renewals and overdue | Switch between outstanding and upcoming periods. Select and deselect overdue records. | Estimates remain distinct from recorded debt. Selecting rows reveals reminder tools without sending a message. |
| Reports, Analytics and AI reports | Preview a large export. Change the chart metric and expand the data and findings. | A wide report keeps row and column headings in the preview. CSV values, document language, data scope and advisory status stay unchanged. |
| Staff | Open a member, inspect the selected role summary, adjust a permission and cancel. | The role summary can be expanded. Effective access stays beside each setting and Save remains reachable. Invites and existing-account actions stay separate. |
| Settings, Dashboard setup and Preferences | Jump between sections, edit a field and scroll to the end. Review the shift table and open the seat map. | The section picker stays within reach on tall phones. Save stays above the daily bar. Short screens allow scrolling the full form. |
| Workspace and organization | Select an organization, open a branch and review totals. Repeat with missing analytics. | Branch links work even when analytics fail. Missing figures have separate labels and never imply zero. |
| Account and Billing | Review the selected branch, subscription and invoices. | Organization totals, branch commitments, plan status and provider confirmation have separate meanings. Profile/security controls, provider checkout and payment processing keep their existing owners. |
| Onboarding and import | Review setup progress. Choose a file or paste rows. Correct a date, change timings and return to the draft. | Source values and draft actions remain available. No automatic import, seat deferral, trial or payment decision is introduced. |
| Basic | Check a student, payment, setup fees and long seat map. | Basic retains its own setup, profile, seat and fee screens and four daily destinations. |

The existing entry router, invitation acceptance, embedded identity forms and
provider processing screens were reviewed as separate boundaries. No new
shortcuts bypass those decisions. Full-workspace student detail returns to
the roster. Fees and Setup reuse Payments and Settings. Old AI Messages links
lead to Follow-ups. Account and legacy billing links retain their redirects.

## Check the actions behind the menus

Start from a record and keep going past the first dialog. With synthetic data,
check each decision below at 320 and 390px. Include cancellation, a failed read
or write, and return focus. A screenshot of the list cannot verify these steps.

| Start here | Decisions to inspect | What should be clear |
| --- | --- | --- |
| Shifts → Delete | Empty, last active, failed impact check, active assignments and bundle removal | Last active is blocked. A failed check offers Retry and Cancel. The active shift starts without a selected action. Removing a bundle keeps its allocations. |
| Delete → Move All | No destination, one eligible shift, rejected move | The destination must be selected explicitly. A failed save keeps the chosen shift visible. |
| Delete → Assign Per Student | Two students competing for one place, no eligible shift, long list | Each affected row identifies the student and seat. Invalid choices block submission. Back keeps draft choices within this review. |
| Delete → End All or Rename | Review the affected names, go Back, try invalid times and an empty name | Ending assignments needs an explicit confirmation. Editing has a separate save button and retains assignments. |
| Seats → Blocked | Expand the allocations across shifts and open the matching record | The drawer retains the selected shift filter. A blocked tile has no direct release. Tab stays in the drawer while the disclosure is closed. |
| Seats → Release | Single assignment, entire bundle, rejected release and cancel | The confirmation identifies the student, seat and extent of the release. Errors stay with the action. |
| Payments → Waive or Correct / void | Partial fee and two receipts for the same amount | Waive displays the remaining balance from the selected row. A void identifies the receipt, amount, time and method, requires a reason and explains the financial effect. |
| Students → Deactivate | A restricted staff account, unpaid cycles, cancellation | The student and outstanding total come first. Keep as Due remains selected. The user only sees permitted resolutions. |

The repeatable coverage lives in `tests/visual-consistency/mobile-shift-removal.spec.ts`,
`mobile-seat-actions.spec.ts` and `mobile-corrections.spec.ts`. They use local
fixtures. The [migration ledger](page-family-migration.md) records the exact
launcher and checks. For new menu actions, include their expanded, blocked and
recovery states in the same review where applicable.

## Owner review before release

Use sample records on a small Android phone and an iPhone. Repeat in the
languages used at the branch, including with larger system text.

1. Ask someone to find an overdue student and read back the balance. Check
   whether they can distinguish a partial collection from a paid fee.
2. Ask them to find an available seat on a morning shift. Try a long map and a
   student with an existing assignment. Check whether the selected shift, seat
   and name are clear before they confirm.
3. Ask them to reach Attendance, return to Students, clear search and change
   branches with a draft open. Check whether they can cancel without losing work.
4. Repeat with a staff account that cannot view fees. Check the daily bar, More,
   search and record details. A denied amount must never appear as zero.

Record the first wrong tap, any sideways scrolling, and points where help was
needed. Compare the same tasks with the previous version before deciding on
further changes to forms, setup or reports. Browser fixture results alone cannot
establish one-handed comfort or physical keyboard behavior.

See the [migration ledger](page-family-migration.md) for local verification and release status.
