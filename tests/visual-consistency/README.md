# Local visual consistency verification

## Live core operations review

Both previews use the same local fixture data. The sibling `core-operations-main`
checkout supplies the reference source. It was synchronized to main at `231017a8`
on 10 December 2026. Compare the reference SHA with main again after main advances.
To select a different reference checkout,
run `pnpm preview:operations <reference-worktree>` with its directory path.

The working preview serves the redesign's fonts from `public/fonts/application/`.
The historical main preview uses compiled fonts from the primary checkout's
`.next/static` directory by default. To use another captured build of the
reference fonts, set `PILOT_FONT_STATIC_ROOT` to its `.next/static` directory.

On a memory-constrained Windows machine, start one version at a time from the
redesign worktree. The optional launcher limit covers the whole process tree.

```powershell
& .\scripts\worktree-run.ps1 -ExpectedBranch codex/core-operations-design -MaxMemoryMiB 2048 pnpm preview:operations --only working
```

Stop the working preview before using `--only main` for the reference. Add
`--verify` to either single-version command to run the browser route check
and close both the browser and server when it finishes. `pnpm preview:operations`
without `--only` runs two servers for simultaneous review. Use the **Sample pages**
link in the preview header to find workspace, account and public pages.
Authentication and provider journeys use local fixtures. External payments,
message delivery, AI-provider calls and production permissions require separate
connected verification. Changes made to sample records are local to the preview.

To verify the workspace design interactions on a fresh sample workspace, run
`pnpm preview:operations --only working --verify-design` through the shared
Windows launcher. The check uses one browser, tests desktop and mobile widths,
simulates failed reads locally, and closes its server when finished. The sample
Attendance and Tasks lists have two records per page. Recent imports includes
ten entries so both pagination and older history can be reviewed.

For another comparison running at the same time, set `OPERATIONS_REVIEW_PORT`
and `OPERATIONS_REFERENCE_PORT` to two distinct free ports in its terminal.
Use the URLs printed by the launcher for that pair.

Open the [working dashboard](http://127.0.0.1:4201/branch/pilot?mode=after&lang=en)
and the [main dashboard](http://127.0.0.1:4202/branch/pilot?mode=after&lang=en).
Switch versions on the same route to compare changes. Edits appear in the working
preview as you save. The URL carries the page and query parameters across versions.
After switching, reopen any dialogs and reapply filters or scroll positions held
only in the page. Unsaved drafts do not transfer between versions.

Use the sidebar to review Students, Seats, Payments or Renewals. For the simpler
four-area workspace, open the [Basic overview](http://127.0.0.1:4201/branch/pilot?mode=after&lang=en&plan=BASIC&legacy=1).
Both versions use temporary local sample data. To request an adjustment in chat,
name the screen, the control you used, and what you want to see. Check that
interaction in the preview after each edit. Run the broader release checks once
the design is approved for production preparation.

## Visual consistency verification

This harness renders the real application components with synthetic identity and
in-memory API fixtures. It uses Chrome on loopback port 4193, the Preferences language
controls, real workspace switcher and the application's self-hosted fonts. It excludes
the obsolete organization prototype CSS, history guard and transport.

Run from the repository root using pnpm. The browser tests start/reuse the local
server automatically. The standalone sweep/comparison need that server running.
To run another checkout concurrently, set `$env:VISUAL_AUDIT_PORT = '4293'`
(or another free port) in both its server and test terminals. The suites and
captures verify the checkout and fixture before using the server.
The default repository Vitest setup must not be used here: it can truncate a DB.

```powershell
$env:VISUAL_AUDIT_RUN_ROOT = Join-Path $PWD 'test-results/visual-remote-sync-2026-11-07'
pnpm exec node tests/visual-consistency/server.mjs
pnpm exec node node_modules/@playwright/test/cli.js test --config tests/visual-consistency/playwright.config.ts
$env:PLAYWRIGHT_REVIEW_EVIDENCE_DIR = Join-Path $env:VISUAL_AUDIT_RUN_ROOT 'shared-evidence'
pnpm exec node node_modules/@playwright/test/cli.js test --config tests/visual-consistency/shared-regression.config.ts
pnpm exec node --import tsx tests/visual-consistency/sweep.mjs
pnpm exec node tests/visual-consistency/desktop-comparison.mjs
pnpm exec node node_modules/vitest/vitest.mjs run --config tests/account-navigation/vitest.config.ts --maxWorkers 1 --testTimeout 15000
pnpm lint
pnpm exec node tests/visual-consistency/build-local.mjs
git diff --check
```

Run the browser suites and unit/build checks sequentially on constrained machines.
The safe Vitest config prevents unmocked DB/network operations. Set `VISUAL_AUDIT_RUN_ROOT` to a fresh directory for each complete rerun; focused,
shared, sweep and desktop evidence use separate children. Omit it only to use the
original dated locations. Each browser suite replaces its own report directory; preserve a completed JSON report before doing
filtered reruns. Set the review evidence directory as above so shared tests never
write over historical approval screenshots. The route sweep resumes completed
captures; `AUDIT_ROUTES` (comma-separated route names) explicitly recaptures a
subset and `AUDIT_WIDTHS` selects widths. The sweep writes `summary.json` and fails for capture/runtime errors, failed API responses, horizontal page overflow or detected contrast violations. WhatsApp uses an explicit provider-disabled synthetic state; enabled messaging workflows are outside this presentation sweep.

The guarded build helper requires Docker, an already installed
`postgres:16-alpine` image, and existing development Clerk configuration. It
creates a unique empty, loopback-only disposable DB, verifies its exact identity,
and invokes the existing read-only/provider-disabled `pnpm build` wrapper. Only
that helper's own container is removed afterward. No schema/seed installation or
saved environment change is needed.

The desktop comparison renders the same dashboard at 1440px with and without the
appended mobile and intermediate-width CSS rules. Images are decoded and two
consecutive captures must settle before comparison. Software rendering avoids
decorative-image GPU raster differences; no pixels are masked. The check also
asserts all three responsive rules are inactive at 1440px. It records the git baseline
and exact pixel deltas;
a one-value channel tolerance allows raster rounding. It does not compare against
or replace the historically approved desktop golden image.

See the [dated audit report](../../docs/audits/visual-consistency-2026-11-07.md)
for findings, observed results, evidence paths and verification limits.

The intermediate-width dashboard regression checks five widths in all three
languages, including title/action placement, wrapping and page overflow. The
mobile header cases cover dashboard, Students, import and organization pages in
all three languages at 320px and 390px.

The Account cases cover all three workspace plans, return context, independent
sidebar collapse state, Preferences persistence/language, mobile save-bar clearance,
shared confirmations, Back/Forward cancellation and failed/pending saves. Shared
family tests simulate a preference save/notification from elsewhere to verify
reactive localization without restoring removed dialog language controls; the
Account cases separately operate the actual Preferences controls.

See the [remote-sync rerun](../../docs/audits/visual-consistency-remote-sync-2026-11-07.md)
for fresh results against main 50f2fa9.

## Shared sidebar regression

`sidebar.spec.ts` checks the original Standard/Pro presentation across nine
workspace/Account surfaces at all four viewports. It verifies filled active rows,
plain inactive rows, common branding/width, one menu scroll region, fixed footer
actions, 44px mobile targets, translated labels on short screens and independent
collapse preferences with keyboard navigation. Sidebar accessibility scans cover
all nine surfaces. Geometry checks remove only the harness's 21px synthetic
banner so 100dvh shells have the real application's viewport; application content
and navigation remain untouched. The separate before/after captures retain the
banner. Use a fresh `VISUAL_AUDIT_RUN_ROOT` to preserve older evidence.

## PR verification

The [12 November PR verification record](../../docs/redesign/ui-refinement-pr-readiness-2026-11-12.md)
keeps the full unit/integration and coverage results separate from this synthetic
browser harness. Root Vitest excludes this directory because its specs use
Playwright. Run the visual config, the page-family config and the onboarding
config separately; use fresh evidence directories for retries. The report case
checks full-width date controls at 320px and retained CSV filter values, while
the Account case checks translated header geometry and return targets at all
four viewports.

Database-backed `pnpm test` and `pnpm test:coverage` require an independently
verified disposable local target and the existing `tests/setup/testDatabaseSafety.ts`
guards. A test-like database name alone is not sufficient proof. The safe unit
allowlists above are useful focused checks, not substitutes for the full suite.
