---
name: lab-lords-ui
description: Design, implement or review signed-in Lab Lords (lab_lords) UI changes across phone, tablet and desktop. Use for new pages, shared controls, cards, tables, navigation, dialogs, filters, translations and hard-to-reach workflow states in Basic, Standard or Pro. Also use when a feature or merged change adds an action or state to existing screens. Excludes unrelated sites and marketing-only work.
---

# Lab Lords UI

Start in the assigned checkout. Read its AGENTS.md, docs/worktrees.md and
docs/ai/application-design-system.md. Prefer the checkout's version of this
skill when it differs from an installed copy. Confirm the worktree and run
the documented doctor against the assigned branch or full detached commit.
Follow the checkout's security, domain and validation guidance.

## Map the journey before editing

1. Find the entry point, shared component, stylesheet, translation keys,
   callers and tests. Check which plans actually use the same implementation.
   Trace the next action through its dialog, failure, retry and return path.
2. From the checkout root run the read-only helper below. For an installed
   copy, substitute the actual path to the script beside this SKILL.md.
   Supply planned paths before editing or omit them for the current diff
   including untracked files. Use `--base <commit>` to include merged changes.

```powershell
node .agents/skills/lab-lords-ui/scripts/review.mjs 'app/branch/[branchId]/staff/page.tsx'
node .agents/skills/lab-lords-ui/scripts/review.mjs
```

3. Use the output to choose relevant checks. It suggests existing coverage
   by filename and cannot certify a design. Trace shared callers and add a
   focused fixture when the proposed checks miss the actual interaction.
   State existing behavior, boundaries to preserve and the test plan.

## Design for the next decision

- Start a card with the person, seat or file. Lead with the fact that changes
  the decision, such as amount outstanding or the assigned shift. Label dates,
  amounts and counts precisely. Keep unknown, zero and unavailable distinct.
  Preserve grid and table choices. Keep row selection separate from commands.
- Use the app's body face for controls and records, tabular numbers for money,
  and shared theme tokens. Check long Hindi and English labels, multi-shift
  names, large amounts and filenames. Show essential facts without clipping.
- Keep one obvious next action. Put short related actions together only where
  their labels fit. Give irreversible actions room for a clear verb and target.
  Prefer 44px touch targets and 16px editable text on phones. Keep enough of
  the record visible to understand what an action will affect.
- Prefer AppSelect for choices, including its search for more than ten options.
  Preserve the native workspace switcher. Use DateField for civil days and
  months where available. Retain date bounds, the authoritative calendar day,
  YYYY-MM-DD or YYYY-MM payloads and existing time zone rules. Preserve native
  time controls. Support typing, keyboard selection, clearing and cancellation.
- Test a branch switch and a plan change with a real edit, including a choice
  made without typing. Open and close a second editor, save an unrelated
  card, then cancel the transition. Check that the original value survives.
  Repeat with only a search, sample, reverted or saved value. These should
  leave no warning. Check both workspace directions for shared dialogs.
  Revoked access must still remove restricted records immediately.
- Follow browser Back through Cancel, Back and Continue. Verify the destination,
  then use Forward and check a fresh edit. Reselect the current record and undo
  a seat choice while another field is edited. After a successful write, fail
  the next read. Check the displayed values and that Retry only reads.
- For optional fees, compare the visible amount or price link with the request.
  Try zero and blank, change one shift to multiple independent shifts, turn
  seating off and back on, then retry after only part of the save succeeds.
- For desk actions reuse DeskField inside DeskAction. Preserve native form
  names, initial values, required checks and draft protection. Verify that
  reverting a choice clears the warning and retry sends the intended payload.
  Keep filter forms separate from mutations.
- Use the existing Dialog, Drawer and ConfirmDialog owners. Keep errors beside
  the action, preserve drafts after failure and prevent duplicate submissions.
  Restore focus to the trigger or a stable heading after removal. On expansion,
  bring users to the first newly revealed record. Check nested dialogs, Escape,
  scroll, safe areas and short screens. Keep Basic's separate shell intact.
- Preserve permissions, tenant scope, plan gates, consent and service contracts.
  Never infer a new capability from a visual change. Use the existing formatters
  and translation owners. Reuse available equivalents on older checkouts.

## Prove the change

Walk a normal path and its least obvious branch with synthetic data. Examples
include reassigning an occupied seat, removing a shift with affected students,
resetting a filtered month, correcting an import and retrying a failed revocation.
Check pending, empty, denied and stale states where they apply. Verify cancel
sends no mutation and successful retry performs only the intended action.
For new desk workflows try a taken seat during QR admission, a second offer
in the same shift, a blocked repair, a changed callback, a returned locker,
a reversed expense or a failed member unlink as applicable. Check the result
in the list or history. Use the interactive-implementation skill alongside
this one when the project calls for a hands-on comparison.

Inspect a narrow phone and a larger width. For shared changes cover 320, 390,
834 and 1440px, touch and keyboard, English, Hindi and Hinglish, relevant plans and themes.
Check the open picker, confirmation and result as well as the landing screen.
Check text wrapping, horizontal overflow, focus and reachable actions visually.
Use docs/redesign/mobile-workspace.md when present for the full review.

Run selected isolated checks serially through the documented launcher on
Windows. Use the scoped synthetic fixture, never a shared or live database.
Run the presentation guard, relevant unit checks, lint and build per AGENTS.md.
Review untracked components and styles separately. The presentation guard
uses git diff and skips new untracked files. Inspect them directly without
staging them for the check. Record commands, results, limitations and evidence
in docs/redesign/page-family-migration.md.
Check docs/product/public-claims.md for any affected public wording. Keep local
verification, owner acceptance and deployment distinct. When shared behavior
changes, update the design guide and the helper's test map together.

## Present the review

Lead with the Lab Lords screenshot gallery unless the user asks for another
format. Use a simple screen selector, previous and next buttons, width
controls, and a full-size link. Offer side-by-side comparisons where the
same scenario was captured on both versions. Keep navigation instant and
free of reset prompts. Include open controls, confirmations, failures and
second attempts alongside the main screens.

Use fresh local captures with synthetic data. Save the gallery and evidence
in a separate ignored directory under `test-results`. Verify the images and
navigation at phone and desktop widths. Keep any interactive comparison
available separately. Report failed or skipped checks and distinguish
browser coverage from physical device testing.
