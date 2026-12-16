#!/usr/bin/env node
// Read only. Never import application modules or print source or fixture data.
import { execFileSync } from "node:child_process";
import { existsSync, readFileSync } from "node:fs";
import { relative, resolve, sep } from "node:path";

const usage = "Run from a Lab Lords checkout: node review.mjs [--base <commit> | <file> ...]";
const git = (...args) => execFileSync("git", args, { encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] });
const list = (...args) => git(...args).split("\0").filter(Boolean);

// A path can match multiple workflows, particularly shared styles and controls.
const areas = [
    [/basic|dashboard(?!-features)|applicationdesignpilot/i,
        "Basic, draft recovery and dashboard navigation", "visual-consistency basic-forms basic-fees"],
    [/admission|\/join\/|intake|enquir|callback/i,
        "Admissions and callbacks", "join-retry desk-controls record-filters"],
    [/waiting-?list|waitlist|seat-?repair|desk-capacity/i,
        "Waiting list and repairs", "waiting-list-retry desk-controls mobile-seat-actions"],
    [/locker|expense|deskform|deskaction|desk-records/i,
        "Lockers and branch expenses", "desk-controls date-fields mobile-workspace"],
    [/student-?attendance|member-?attendance|studentlinkdialog|reception|desk-attendance/i,
        "Member access and reception", "completion-attendance mobile-operations"],
    [/navigation|sidebar|layout|appshell|mobilenav|topsearch|workspace.?switch|basic|drawer/i,
        "Navigation", "sidebar refinement branch-search revisit-navigation mobile-workspace"],
    [/student|roster|fee|payment|overdue|renewal|record|basic/i,
        "Students and fees", "record-filters card-details completion-records completion-financial mobile-student-forms mobile-corrections"],
    [/seat|shift|allocat|capacity/i,
        "Seats and shifts", "capacity-records mobile-allocations mobile-seat-actions mobile-shift-removal"],
    [/staff|invit|import|onboarding|settings|admin|organization|\/org\//i,
        "Administration", "secondary-actions mobile-administration"],
    [/import|onboarding/i, "Import correction and history", "completion-import completion-legacy"],
    [/billing|report/i, "Amounts and exports", "completion-financial"],
    [/report|task|activity|analytics|attendance|operations|follow.?up|renewal|overdue/i,
        "Operations", "operations-filters mobile-operations completion-attendance"],
    [/select|choice|combobox|listbox|filter|picker|form/i, "Choices", "choice-controls"],
    [/date|calendar|month|form|report|attendance|payment|renewal|membership|follow.?up/i, "Dates", "date-fields"],
    [/datefield|studentrejoining|branchworkspaceshell|appselect|intakeformsettings|admissiondesk|collectionhistory|seatpicker|basicworkspace|basicdrafts|basicstudentstatus|basicseats/i,
        "Drafts and filters during an access change", "date-fields choice-controls visual-consistency"],
    [/branchworkspaceshell|workspacenavigationguard|appselect|datefield|basicworkspace|staff|shifts|addseat|seatnumbering|renewals|basicsetup/i,
        "Choice-only drafts and independent saves", "draft-choices"],
    [/branchworkspaceshell|workspacenavigationguard|appselect|datefield|allocateseat|studentlink|attendancescanner|collectfee|paymentcollection|locker|languagecontrols|whatsappconsent/i,
        "Temporary searches, receipts and consent", "draft-filters"],
    [/seatpicker|shiftfeeselection|allocateseatdialog|updateallocationdialog|addstudentdialog|branchworkspaceshell/i,
        "Seat changes and monthly fee sources", "seat-drafts"],
    [/branchworkspaceshell|workspacenavigationguard|dashboardsettings|dashboard-features\/shared|appselect|datefield/i,
        "Dashboard settings", "dashboard-drafts"],
    [/branchworkspaceshell|workspacenavigationguard|deskformdraft|waitingapplicant|callbackplan/i,
        "Shared editor boundaries", "waiting-list-retry desk-controls whatsapp-controls"],
    [/dashboard(?!-features)|\/branch\/[^/]+\/page\./i, "Dashboard", "dashboard-responsive mobile-workspace"],
    [/account|preferences/i, "Account", "account sidebar"],
    [/whatsapp/i, "WhatsApp", "whatsapp-controls draft-choices"],
    [/receipt/i, "Receipts", "completion-receipts"],
    [/dialog|modal|confirm|drawer|button|shared-ui|globals|theme|tokens|foundation|fonts|i18n|mobile-forms|datatable|apppanel/i,
        "Shared surfaces", "choice-controls date-fields card-details sidebar mobile-shift-removal mobile-administration"],
];

// Some workflows also have independent coverage in the shared-system fixture.
const families = [
    [/admission|students\/page|student-?(?:card|mark|recordcard)/i, "student-card"],
    [/staff|invit/i, "staff-family"],
    [/student|roster|dialog|datefield|appselect|shared-ui|tokens|globals/i, "shared-system"],
    [/seat|shift|allocat|capacity/i, "seats-shifts-family"],
    [/payment|fee|billing|receipt|student-?mark|collectionhistory/i, "payments-family"],
    [/follow.?up|renewal|overdue/i, "work-queues-family"],
    [/attendance|studentlinkdialog|reception/i, "attendance-family"],
    [/report|analytics/i, "reporting-family"],
    [/task|activity/i, "tasks-family"],
    [/import|onboarding/i, "import-source"],
    [/dashboard(?!-features)|applicationdesignpilot/i, "reference-regression"],
    [/boundary|loading|not-found|error\.|layout|appshell/i, "route-boundaries"],
    [/applicationdesignpilot|application-pilot|branchworkspaceshell/i, "pilot"],
    [/import|onboarding/i, "guided-family"],
    [/settings|preferences/i, "settings-family"],
    [/navigation|sidebar|layout|workspace|account|basic/i, "workspace-entry-family"],
];

function review(args) {
    if (args.includes("--help")) return console.log(usage);
    const root = git("rev-parse", "--show-toplevel").trim();
    const has = file => existsSync(resolve(root, file));
    if (!has("docs/ai/application-design-system.md") ||
        JSON.parse(readFileSync(resolve(root, "package.json"), "utf8")).name !== "lab_lords") {
        throw new Error();
    }
    const compare = args[0] === "--base";
    if (compare ? args.length !== 2 : args.some(arg => arg.startsWith("-"))) throw new Error();
    const base = git("rev-parse", "--verify", "--end-of-options", (compare ? args[1] : "HEAD") + "^{commit}").trim();
    const files = !compare && args.length
        ? args.map(file => relative(root, resolve(file)).split(sep).join("/"))
        : [...list("diff", "--name-only", "-z", base, "--"), ...list("ls-files", "--others", "--exclude-standard", "-z")];
    const ui = files.filter(path => /^(app|components|styles|lib|hooks|features|src)\//.test(path)
        && !path.startsWith("app/api/") && /\.(?:[jt]sx?|css|scss|json)$/i.test(path));
    if (!ui.length) return console.log("No application source paths detected. Pass planned file paths to check a feature.");
    const specs = new Set();
    const found = new Set();
    const unmatched = ui.filter(path => {
        let matched = false;
        for (const [pattern, name, tests] of areas) {
            if (!pattern.test(path)) continue;
            matched = true;
            found.add(name);
            for (const test of tests.split(" ")) specs.add(test);
        }
        return !matched;
    });
    console.log("Application files reviewed by path", ui.length);
    console.log("Check", [...found].join(", ") || "the new workflow");
    if (unmatched.length) {
        console.log("Trace callers and add fixture coverage for unmapped paths");
        for (const file of unmatched) console.log(JSON.stringify(file));
    }
    console.log("Follow entry → selection → confirmation → retry or cancel → focus after success.");
    console.log("Check long translations, permission states, empty results and keyboard use.");
    const config = "tests/visual-consistency/playwright.config.ts";
    const available = [...specs].filter(name => has("tests/visual-consistency/" + name + ".spec.ts"));
    const missing = available.length < specs.size || !has(config);
    if (missing) console.log("Some suggested checks are absent in this checkout. Inspect local equivalents.");
    console.log("Suggested commands only. Verify the assignment and set $runner, $checkout and $expected per docs/worktrees.md.");
    const target = git("branch", "--show-current").trim() ? "-ExpectedBranch" : "-ExpectedCommit";
    const runner = "& $runner -Worktree $checkout " + target + " $expected ";
    if (has("tests/shared-system/check-presentation.mjs")) {
        console.log("Inspect untracked additions manually. The palette guard checks tracked changes only.");
        console.log("node tests/shared-system/check-presentation.mjs " + base);
    }
    if (ui.some(path => /billing|branchcapabilities|createbranchdialog|onboardingwizard|i18n\/onboarding/i.test(path))) {
        for (const [directory, spec] of [["billing-verification", "billing.spec.ts"], ["onboarding-browser", "onboarding.spec.ts"]]) {
            const fixture = "tests/" + directory + "/playwright.config.ts";
            if (has(fixture) && has("tests/" + directory + "/" + spec)) console.log(runner + "pnpm exec playwright test --config " + fixture + " " + spec);
        }
    }
    const shared = "tests/shared-system/playwright.config.ts";
    if (has(shared) || has(config)) {
        console.log("Keep captures separate from previous runs and owner review evidence.");
        console.log("$reviewRoot = Join-Path $PWD ('test-results/ui-' + (Get-Date -Format 'yyyyMMdd-HHmmss'))");
        console.log("$env:PLAYWRIGHT_REVIEW_EVIDENCE_DIR = Join-Path $reviewRoot 'evidence'");
    }
    if (has(shared)) {
        const allowed = readFileSync(resolve(root, shared), "utf8");
        const alternatives = families
            .filter(([pattern]) => ui.some(file => pattern.test(file)))
            .map(([, name]) => name + ".spec.ts")
            .filter(file => allowed.includes(file) && has("tests/application-design-pilot/" + file));
        if (alternatives.length) {
            console.log("Available shared fixture checks for these workflows");
            console.log(runner + "pnpm exec playwright test --config " + shared + " --output (Join-Path $reviewRoot 'shared')",
                ...alternatives, "--project mobile-320 --project mobile-390 --project tablet-834 --project desktop-1440 --workers=2");
        }
    }
    if (!has(config)) return;
    for (const phone of [true, false]) {
        const group = available.filter(name => (name.startsWith("mobile-") || name === "revisit-navigation") === phone);
        if (!group.length) continue;
        console.log("$env:VISUAL_AUDIT_RUN_ROOT = Join-Path $reviewRoot '" + (phone ? "phone" : "responsive") + "'");
        console.log(runner + "pnpm exec playwright test --config " + config,
            ...group.map(name => name + ".spec.ts"), "--project mobile-320 --project mobile-390",
            phone ? "--workers=2" : "--project tablet-834 --project desktop-1440 --workers=2");
    }
}

try {
    review(process.argv.slice(2));
} catch {
    console.error("Check the repository, arguments and base revision.", usage);
    process.exitCode = 1;
}
