import { spawnSync } from "node:child_process";
import { existsSync, lstatSync, mkdirSync, mkdtempSync, readFileSync, readlinkSync, realpathSync, renameSync, statSync } from "node:fs";
import { delimiter, dirname, isAbsolute, join, relative, resolve, sep } from "node:path";
import { fileURLToPath } from "node:url";
import { parseArgs } from "node:util";

// The native Windows API resolves 8.3 aliases as well as directory junctions.
const physicalPath = realpathSync.native;
const helperRoot = physicalPath(fileURLToPath(new URL("../", import.meta.url)));
const usage = "node scripts/worktree-setup.mjs doctor|prepare [--expect BRANCH_OR_COMMIT] [--checkout PATH] [--online] [--replace-link]";
const tools = ["next", "prisma", "vitest"];
const generated = "app/generated/prisma/client.ts";

// Child tools can print registry URLs and environment details. Only return a short error code.
function execute(file, args, cwd, env) {
    return spawnSync(file, args, { cwd, env, encoding: "utf8", windowsHide: true, maxBuffer: 16 * 1024 * 1024 });
}

function git(cwd, ...args) {
    const result = execute("git", args, cwd);
    if (result.status !== 0) throw new Error("Git could not inspect this checkout.");
    return result.stdout.trimEnd();
}

function inside(root, path) {
    const fromRoot = relative(root, path);
    return !isAbsolute(fromRoot) && fromRoot !== ".." && !fromRoot.startsWith(`..${sep}`);
}

function registeredRoots() {
    const entries = git(helperRoot, "worktree", "list", "--porcelain", "-z").split("\0");
    return entries.filter(entry => entry.startsWith("worktree ")).map(entry => entry.slice(9));
}

function identify(command, checkout, expected, roots) {
    const cwd = physicalPath(resolve(checkout || "."));
    const root = physicalPath(git(cwd, "rev-parse", "--show-toplevel"));
    if (checkout && relative(root, cwd)) throw new Error("--checkout must name the worktree root.");
    if (!roots.some(path => existsSync(path) && !relative(physicalPath(path), root))) {
        throw new Error("Select a registered worktree of the helper's repository.");
    }
    if (command === "prepare" && relative(helperRoot, root) && !(checkout && expected)) {
        throw new Error("The helper and shell target different worktrees. Select --checkout and --expect explicitly.");
    }
    if (command === "prepare" && checkout && !expected) throw new Error("Explicit --checkout requires --expect for prepare.");
    const branch = git(root, "branch", "--show-current");
    const commit = git(root, "rev-parse", "HEAD");
    if (expected && expected !== branch) {
        const revision = /^[0-9a-f]{7,64}$/i.test(expected) && execute("git", ["rev-parse", "--verify", "--end-of-options", `${expected}^{commit}`], root);
        if (!revision || revision.status !== 0 || revision.stdout.trim() !== commit) throw new Error("The checkout does not match --expect. Run git worktree list.");
    }
    const tracking = branch && git(root, "for-each-ref", "--format=%(upstream:short)%00%(upstream)%00%(upstream:remoteref)", `refs/heads/${branch}`);
    const [short, ref, remoteBranch] = tracking.split("\0");
    let upstream = short || "(none)";
    if (ref && execute("git", ["show-ref", "--verify", "--quiet", ref], root).status === 1) upstream += " [gone locally]";
    if (remoteBranch && remoteBranch !== `refs/heads/${branch}`) upstream += " [tracks a different branch]";
    return { root, branch, commit, upstream };
}

export function pnpmLauncher() {
    const locations = (process.env.PATH || "").split(delimiter).filter(Boolean);
    if (process.platform !== "win32") {
        for (const command of ["pnpm", "corepack"]) {
            const dir = locations.find(location => existsSync(join(location, command)));
            if (dir) return [join(dir, command), command === "corepack" ? ["pnpm"] : []];
        }
        return null;
    }
    if (process.env.APPDATA) locations.push(join(process.env.APPDATA, "npm"));
    for (const dir of locations) {
        const cli = join(dir, "node_modules", "pnpm", "bin", "pnpm.cjs");
        if (existsSync(cli)) return [process.execPath, [cli]];
        if (existsSync(join(dir, "pnpm.exe"))) return [join(dir, "pnpm.exe"), []];
    }
    for (const dir of locations) {
        const shim = join(dir, "node_modules", "corepack", "dist", "pnpm.js");
        if (existsSync(shim)) return [process.execPath, [shim]];
        if (existsSync(join(dir, "corepack.exe"))) return [join(dir, "corepack.exe"), ["pnpm"]];
    }
    return null;
}

function runPnpm(cli, cwd, args, online = false) {
    const env = { ...process.env, COREPACK_ENABLE_AUTO_PIN: "0" };
    if (!online) env.COREPACK_ENABLE_NETWORK = "0";
    return execute(cli[0], [...cli[1], ...args], cwd, env);
}

export function readStoreDir(text) {
    if (text.trimStart().startsWith("{")) return JSON.parse(text).storeDir;
    const value = text.match(/^storeDir:[ \t]*(.+)$/m)?.[1].trim();
    if (value?.startsWith('"')) return JSON.parse(value);
    if (value?.startsWith("'") && value.endsWith("'")) return value.slice(1, -1).replaceAll("''", "'");
    return value;
}

function recordedStore(root) {
    try {
        const file = join(root, "node_modules/.modules.yaml");
        const dir = readStoreDir(readFileSync(file, "utf8"));
        return dir && isAbsolute(dir) ? dir : null;
    } catch {
        return null;
    }
}

function selectStore(root, roots, cli, online) {
    if (!cli) return null;
    const configured = runPnpm(cli, root, ["store", "path"], online);
    if (configured.status !== 0) return null;
    const defaultDir = configured.stdout.trim();
    const candidates = new Set([recordedStore(root), defaultDir, ...roots.map(recordedStore)]);
    for (const dir of candidates) {
        if (!dir || !isAbsolute(dir) || !/^v\d+$/.test(dir.split(/[\\/]/).at(-1))) continue;
        if (!existsSync(join(dir, "files")) || statSync(root).dev !== statSync(dir).dev) continue;
        const parent = dirname(dir);
        const check = runPnpm(cli, root, ["--store-dir", parent, "store", "path"]);
        if (check.status === 0 && !relative(dir, check.stdout.trim())) return { parent, populated: true };
    }
    return { parent: null, populated: false };
}

function entry(path) {
    return lstatSync(path, { throwIfNoEntry: false });
}

function linkedPaths(root) {
    // A symlink to a local .pnpm package is normal. A shared top-level tree or
    // a redirected writable package/build directory is unsafe to bootstrap.
    return ["node_modules", "node_modules/.pnpm", "node_modules/.bin", ...tools.map(tool => `node_modules/${tool}`),
        "app", "app/generated", "app/generated/prisma", generated].filter(name => {
        const path = join(root, name);
        const stat = entry(path);
        if (!stat) return false;
        if (name === "node_modules" && stat.isSymbolicLink()) return true;
        try { return !inside(root, physicalPath(path)); } catch { return true; }
    });
}

function localTools(root) {
    const suffix = process.platform === "win32" ? ".cmd" : "";
    return tools.filter(tool => !existsSync(join(root, `node_modules/.bin/${tool}${suffix}`)));
}

export function replaceDependencyLink(root, roots, install) {
    const modules = join(root, "node_modules");
    if (!entry(modules)?.isSymbolicLink() || !isAbsolute(readlinkSync(modules))) {
        throw new Error("--replace-link needs an existing absolute node_modules directory link.");
    }
    const original = physicalPath(modules);
    const known = roots.some(other => {
        const candidate = join(other, "node_modules");
        return entry(candidate)?.isDirectory() && relative(physicalPath(root), physicalPath(other)) && !relative(physicalPath(candidate), original);
    });
    if (!known) throw new Error("The dependency link must target a private node_modules in another registered worktree.");
    const dir = join(root, ".agent/worktree-setup");
    // Both backup and any interrupted installation stay beneath this checkout.
    for (const candidate of [join(root, ".agent"), dir]) {
        if (entry(candidate) && !entry(candidate).isDirectory()) throw new Error("The backup directory must be private to this checkout.");
    }
    if (execute("git", ["check-ignore", "-q", "--", ".agent/worktree-setup/"], root).status !== 0) {
        throw new Error("This checkout does not ignore the dependency backup directory.");
    }
    mkdirSync(dir, { recursive: true });
    const backup = mkdtempSync(join(dir, "repair-"));
    const saved = join(backup, "node_modules.original-link");
    renameSync(modules, saved);
    try {
        if (relative(original, physicalPath(saved))) throw new Error("The saved dependency link changed during setup.");
        install();
    } catch (error) {
        try {
            if (entry(modules)) renameSync(modules, join(backup, "node_modules.incomplete"));
            renameSync(saved, modules);
        } catch {
            throw new Error(`Automatic link restoration failed. Stop work in this checkout and inspect ${backup}.`);
        }
        console.error(`Original link restored. Any partial install was preserved in ${backup}.`);
        throw error;
    }
    console.log(`Previous dependency link preserved in ${backup}.`);
}

function checkRequirements(root, cli, store, online) {
    if (!["package.json", "pnpm-lock.yaml", "pnpm-workspace.yaml", "prisma/schema.prisma"].every(name => existsSync(join(root, name)))) {
        throw new Error("This checkout is missing the Lab Lords package, lockfile, workspace or Prisma schema.");
    }
    if (!cli || !store) throw new Error("Install or enable pnpm for this shell, then rerun doctor.");
    if (!store.populated && !online) throw new Error("Could not verify a compatible same-volume store. Check its permissions. Use --online if a new cache is needed.");
}

function prepare(root, cli, store, online) {
    const args = ["install", "--frozen-lockfile", "--prod=false"];
    if (!online) args.push("--offline");
    if (store.parent) args.push("--store-dir", store.parent);
    const result = runPnpm(cli, root, args, online);
    if (result.status !== 0) {
        const log = `${result.stdout || ""}\n${result.stderr || ""}`;
        const code = log.match(/\b(?:EACCES|EPERM|ENOSPC)\b/)?.[0] || log.match(/\bERR_PNPM_[A-Z_]+\b/)?.[0] || result.error?.code || `exit ${result.status}`;
        let hint = "Check the frozen lockfile and local package install.";
        if (/EPERM|EACCES/.test(code)) hint = "Check sandbox access to the checkout and selected store.";
        else if (code === "ENOSPC") hint = "Check free space on the checkout and store volumes.";
        else if (!online && /OFFLINE|NO_INTEGRITY|MISSING_PACKAGE/.test(code)) hint = "The cache lacks package data. Rerun with --online if registry access is appropriate.";
        throw new Error(`Frozen pnpm install failed (${code}). ${hint}`);
    }
    if (linkedPaths(root).length || localTools(root).length) throw new Error("The install did not produce private Next, Prisma and Vitest executables.");
    // A generated file can survive a branch/schema change or a skipped postinstall.
    const generation = runPnpm(cli, root, ["exec", "prisma", "generate"]);
    if (generation.status !== 0 || !existsSync(join(root, generated))) throw new Error("Local Prisma client generation failed.");
    console.log("Private dependencies and generated Prisma client are ready.");
}

function main() {
    const { positionals, values } = parseArgs({ allowPositionals: true, options: {
        expect: { type: "string" }, checkout: { type: "string" }, online: { type: "boolean" }, "replace-link": { type: "boolean" },
    } });
    const [command] = positionals;
    if (positionals.length !== 1 || !["doctor", "prepare"].includes(command) || ((values.online || values["replace-link"]) && command !== "prepare")) throw new Error(usage);
    if (values["replace-link"] && !values.expect) throw new Error("--replace-link requires --expect and an idle target checkout.");
    const roots = registeredRoots();
    const { root, branch, commit, upstream } = identify(command, values.checkout, values.expect, roots);
    const cli = pnpmLauncher();
    const store = selectStore(root, roots, cli, values.online);
    const linked = linkedPaths(root);
    console.log(`Checkout: ${root}\nBranch: ${branch || "(detached)"} @ ${commit.slice(0, 12)}\nUpstream: ${upstream || "(none)"}`);
    if (command === "doctor") {
        const missing = localTools(root);
        const inputs = [".env", ".env.local", ".env.test", ".env.production", ".env.production.local"].filter(name => existsSync(join(root, name)));
        console.log(`Selected checkout matches helper: ${relative(helperRoot, root) ? "no" : "yes"}`);
        console.log(`Dependency directory: ${linked.includes("node_modules") ? "linked" : existsSync(join(root, "node_modules")) ? "local" : "missing"}`);
        if (linked.length) console.log(`Linked paths to review before setup: ${linked.join(", ")}`);
        console.log(`Missing local tool shims: ${missing.join(", ") || "none"}\nGenerated Prisma client: ${existsSync(join(root, generated)) ? "present" : "missing"}`);
        console.log(`pnpm store: ${store?.populated ? "existing, same volume" : store ? "no compatible same-volume store verified" : "pnpm unavailable"}`);
        console.log(`Environment files present (names only): ${inputs.join(", ") || "none"}`);
        return;
    }
    function install() {
        const unsafe = linkedPaths(root);
        if (unsafe.length) throw new Error(`Setup refused because these paths are linked: ${unsafe.join(", ")}. Use private directories. For a shared node_modules link, stop this checkout's tools and use prepare --expect BRANCH --replace-link.`);
        checkRequirements(root, cli, store, values.online);
        prepare(root, cli, store, values.online);
    }
    if (values["replace-link"]) {
        checkRequirements(root, cli, store, values.online);
        replaceDependencyLink(root, roots, install);
    } else install();
}

if (process.argv[1] && !relative(physicalPath(process.argv[1]), physicalPath(fileURLToPath(import.meta.url)))) {
    try { main(); } catch (error) {
        // Filesystem errors may contain private paths; report the code only.
        console.error(error.code ? `Worktree setup failed (${error.code}).` : error.message);
        process.exitCode = 1;
    }
}
