# Working in parallel on Lab Lords

Use one worktree per editing chat. On this Windows machine, run one install, dev server, build or test suite at a time through the shared launcher. Editing, reading and `git diff --check` need no dependency install. On 9 December 2026 the machine had 16 logical CPUs and 15.4 GiB usable RAM, with 5.2 GiB available at inspection.

## Start in the right checkout

Run `git worktree list` and choose the folder that owns the assigned branch. Give every command and edit that explicit working directory. Attaching a worktree to a chat can leave the shell in the original project. New Codex worktrees can start at a detached commit. [Codex worktree guide](https://learn.chatgpt.com/docs/environments/git-worktrees)

From the intended checkout, initialize these variables in the current PowerShell session. Set `$expected` to the assignment from the chat. Comparing to an independently supplied branch catches a shell that started in marketing when the assignment was redesign.

```powershell
$expected = 'codex/core-operations-design'
$checkout = git rev-parse --show-toplevel
$toolRoot = $checkout
if (!(Test-Path -LiteralPath (Join-Path $toolRoot 'scripts/worktree-run.ps1'))) {
    $toolRoot = git config --local --get lablords.worktreeTools
    if (!$toolRoot) { throw 'Open a checkout that contains the worktree tools.' }
}
$setup = Join-Path $toolRoot 'scripts/worktree-setup.mjs'
$runner = Join-Path $toolRoot 'scripts/worktree-run.ps1'
node $setup doctor --checkout $checkout --expect $expected
if ($LASTEXITCODE -ne 0) { throw 'The assigned worktree could not be verified.' }
```

The doctor needs Node and Git. It reports the selected checkout and branch, tracking problems, missing local tools and generated Prisma client, linked directories, package-store availability and environment file presence. A source-only checkout passes the identity check even before installing. For a detached assignment, give the doctor its exact commit and use `-ExpectedCommit <full-SHA>` instead of `-ExpectedBranch` on the runner.

Older branches in this clone can use the helpers from the locally registered tools checkout. If that checkout moves, run `git config --local lablords.worktreeTools (git rev-parse --show-toplevel)` **from the new checkout containing both helpers**. Other clones can run their own tracked helpers. If the sandbox denies a worktree operation, open the intended checkout as the workspace or request access for that operation. Git registration, shell working directory and filesystem permission are separate.

## Prepare only the checkout that needs to run code

```powershell
& $runner -Worktree $checkout -ExpectedBranch $expected node $setup prepare --checkout $checkout --expect $expected
```

Preparation selects an existing compatible pnpm store on the same disk, runs a frozen offline install, refreshes Prisma from the branch schema and checks the local executables. The redesign checkout was prepared this way using the populated store already on C:. For a confirmed cache miss, repeat with `--online` and approved registry access. For a filesystem denial, request access to the specific checkout/store operation. [Setup helper](../scripts/worktree-setup.mjs)

For a checkout whose top-level `node_modules` is a junction, stop the tools using that checkout first. When it needs execution, add `--replace-link` to the same prepare command. The helper recognizes a link to another registered checkout, preserves the original entry in the checkout's ignored `.agent/worktree-setup/` directory, and creates a private installation. If installation fails it restores the original link and retains any partial install for inspection. After an abrupt interruption, inspect the named backup before trying again. Other worktrees can keep using the original target.

Seven independent installations initially shared the sampled React, Next.js and TypeScript files through NTFS hard links. After preparing redesign and its reference checkout, file identities confirmed that both new installs also shared those three files with marketing. Mutable outputs have a separate cost. Marketing's `.next` contained 11.1 GiB of logical data and its test results contained 1.23 GiB, while import-assistance's `.next` contained about 237 MiB. Build on demand and retain review evidence and fonts that a preview still uses. [pnpm storage behavior](https://pnpm.io/10.x/faq#does-pnpm-work-across-multiple-drives-or-filesystems)

When disk space runs low, start with the checkout that produced the large build. Stop its server and check whether a paired preview still reads fonts from its `.next` output. Once its consumers are finished, that checkout's `.next` can be rebuilt. Keep any needed screenshots or test reports before clearing their output. When retiring a worktree, review its `git status --short --branch` and ignored local files first. Git can remove ignored environment files and review artifacts along with a clean worktree. Leave shared store maintenance to a time when all installs are idle.

## Run expensive work through the shared slot

```powershell
& $runner -Worktree $checkout -ExpectedBranch $expected pnpm test:unit tests/unit/lib/localization.test.ts
```

The launcher waits for the current job, rechecks the branch, runs the command in the selected worktree and returns its exit code. Wrapped Next.js builds use two static-generation workers. The application config pins bundling and file tracing to its own checkout even when a parent contains another lockfile. The Windows OS holds an exclusive file handle under the primary checkout's ignored `.agent` directory. The lock file can remain on disk while idle. A Windows job object owns the child process tree so cancellation releases resources. Sandboxes need access to the shared marker. Direct commands run outside this coordination. [Launcher](../scripts/worktree-run.ps1) · [Next.js config](../next.config.ts)

If a new clone's sandbox can read the primary checkout but cannot create its first marker, run the launcher once from the primary checkout with its expected branch and `node --version`. A denial after initialization calls for access to that marker or the target worktree. For PowerShell pipelines that capture command output, invoke the launcher as a child process with `pwsh -File` so native output goes through the pipeline.

| Task | How to run it |
| --- | --- |
| Editing, Git and Markdown | Work directly in the assigned folder. Start no services. |
| Unit tests | Use the DB-free `pnpm test:unit <file>` through the launcher. It uses one worker. On an older branch that has the safe config but lacks the package script, use `pnpm exec vitest run --config vitest.unit.safe.config.ts --maxWorkers 1 <file>` through the same launcher. [Unit config](../vitest.unit.safe.config.ts) |
| Worktree-tool regressions | Run `pnpm test:worktrees` to exercise setup, shared execution and fixture ownership with temporary repositories and loopback servers. The Windows process checks run on Windows. |
| Full tests, coverage or lint | Give the command the shared slot. Verify a dedicated disposable database before using the default test or coverage command. |
| Production compile | Run `node scripts/verify-offline-build.mjs` through the launcher. It supplies synthetic Clerk settings, points the build at an unreachable database and disables provider writes. [Offline build](../scripts/verify-offline-build.mjs) |
| Dev server or browser suite | Run the server or the suite's own launcher in the slot and stop it when review finishes. A browser suite that starts its own server holds one slot for both. If an interactive server already holds the slot, finish that session before starting a queued suite. |
| Published changes | CI runs lint, default tests, build and coverage on PRs targeting `main` and pushes to `main`, using its own disposable PostgreSQL service. Browser and Workflow-specific checks have separate commands. [CI workflow](../.github/workflows/ci.yml) |

Run tests where the edits exist. A separate prepared checkout can validate an exact committed revision after its frozen dependencies and generated client are brought up to date. It cannot validate pending edits in another folder.

Check the test command's exit code as well as its counts. During verification, a JSON-only report showed all 3,508 reported tests passing even though the command exited with code 1. A single-worker rerun included the previously absent 27-test file and finished with 3,535 passes and exit code 0. To retain both console diagnostics and a report, create the checkout's ignored `test-results` directory if needed, then pass `--reporter=default --reporter=json --outputFile.json=test-results/full-suite.json` to `pnpm test` through the launcher.

## Keep database runs separate from browser fixtures

The default Vitest setup accepts a confirmed `TEST_DATABASE_URL` or a `DATABASE_URL` defined in the selected checkout's `.env.test`. A missing file or missing target fails before tests start. Keep development credentials and signed-in browser sessions private. Supply them only to the processes that need them.

A database-backed Vitest selection takes a PostgreSQL advisory lock in the verified target database for its run. A second guarded run on that database stops before it can reset tables. Independent disposable targets can be used by other machines. Preserve the separate browser fixture and the existing verified correction-fixture procedure. Older branches with earlier test code still need the shared Windows launcher and independent target verification. [Test setup](../tests/setup/global.ts) · [Database safety checks](../tests/setup/testDatabaseSafety.ts) · [Connected dashboard setup](../tests/dashboard-connected/README.md) · [Production runbook](production-runbook.md)

## Match each preview to its checkout

| Runner | Default loopback port | Override for this shell |
| --- | --- | --- |
| Root Playwright suite | 3000 | `PLAYWRIGHT_APP_PORT` |
| Design pilot | 4187 | `PILOT_PORT` |
| Visual consistency | 4193 | `VISUAL_AUDIT_PORT` |
| Paired operations preview (where the redesign preview is present) | 4201 working, 4202 reference | `OPERATIONS_REVIEW_PORT` and `OPERATIONS_REFERENCE_PORT` |

The pilot and visual fixtures identify both their checkout and fixture. Tests and standalone captures verify that identity before accepting a listening server. If a different or older server already owns the port, pick a free override and restart the fixture and its client with the same setting. The local redesign checkout also has a paired review that runs code from two checkouts. Prepare its reference when using the pair, and choose distinct ports. Use matching compiled font CSS and media through `PILOT_FONT_STATIC_ROOT` when needed. [Pilot](../tests/application-design-pilot/README.md) · [Visual fixtures](../tests/visual-consistency/README.md)

For the root suite, choose a free `PLAYWRIGHT_APP_PORT` and run `pnpm test:browser` through the launcher with `PLAYWRIGHT_BASE_URL` unset. Playwright starts its own app on localhost in the same slot and fails if something else owns the address. An explicit `PLAYWRIGHT_BASE_URL` selects a separately managed, independently verified test app. Signed-in cases require the correct fixture and development session, and some explicitly require the `localhost` hostname. Inspect skipped cases as well as passes. [Browser configuration](../playwright.config.ts)

### Public pages without a Clerk instance

Build in the assigned checkout immediately before the public tests. Run
both commands through the Windows launcher with the same checkout and
branch so the server serves the current offline build.

```powershell
& $runner -Worktree $checkout -ExpectedBranch $expected node scripts/verify-offline-build.mjs
if ($LASTEXITCODE) { throw 'Offline build failed' }
& $runner -Worktree $checkout -ExpectedBranch $expected pnpm exec playwright test --config playwright.public-offline.config.ts
```

The [offline configuration](../playwright.public-offline.config.ts) starts
its own Next server on `localhost:4473` with the build's provider and
database isolation. It selects public billing, site and localization tests.
The [browser fixture](../tests/browser/helpers/public-test.ts) requests
allowlisted public documents as anonymous reads to avoid the development
handshake on the placeholder domain. It supplies a signed-out client and
blocks external browser requests. The app still renders the pages and
metadata. The fixture grants no session or protected access. Use the
normal configuration with development credentials for Clerk redirects
and forms. Keep snapshot updates off when verifying existing baselines.

## Git tracking and local rollout

A local feature branch can work without an upstream. Check `git branch -vv` before a pull or push. To compare committed history, `git rev-list --left-right --count main...HEAD` reports commits unique to local main and to this checkout, respectively. Use `git status --short --branch` to see pending work. When publication is authorized, set the intended feature remote explicitly.

The initial audit found 20 registered checkouts, 12 with pending changes, ten dependency junctions and three incomplete or missing installs. There were no unresolved index conflicts. The redesign install was repaired on demand. After checking the live remote branches, the five missing upstreams and marketing's tracking of `origin/main` were cleared locally. No replacement remote branch was created. The shared helper registration lets current checkouts use the launcher before these tracked changes reach their own branch.
