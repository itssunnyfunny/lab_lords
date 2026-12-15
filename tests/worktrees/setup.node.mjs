import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { chmodSync, cpSync, existsSync, lstatSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, realpathSync, rmSync, symlinkSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { delimiter, dirname, join } from "node:path";
import { test } from "node:test";
import { readStoreDir, replaceDependencyLink } from "../../scripts/worktree-setup.mjs";

function run(file, args, cwd, env) {
    return spawnSync(file, args, { cwd, env, encoding: "utf8", windowsHide: true });
}

function fixture(t) {
    const temp = mkdtempSync(join(tmpdir(), "lab-lords-worktree-"));
    t.after(() => rmSync(temp, { recursive: true, force: true }));
    const main = join(temp, "primary");
    const other = join(temp, "secondary");
    mkdirSync(main);
    function git(...args) {
        const out = run("git", args, main);
        assert.equal(out.status, 0, out.stderr);
    }
    git("init", "--quiet", "-b", "primary");
    writeFileSync(join(main, ".gitignore"), "/node_modules\n/.agent/\n");
    git("add", ".gitignore");
    git("-c", "user.name=fixture", "-c", "user.email=fixture@localhost",
        "-c", "commit.gpgsign=false", "commit", "--quiet", "-m", "fixture");
    git("worktree", "add", "--quiet", "-b", "secondary", other);
    const tools = join(main, "scripts");
    mkdirSync(tools);
    const helper = join(tools, "worktree-setup.mjs");
    cpSync(new URL("../../scripts/worktree-setup.mjs", import.meta.url), helper);
    return { main, other, temp, helper, invoke: (cwd, ...args) => run(process.execPath, [helper, ...args], cwd) };
}

test("reads pnpm JSON and YAML metadata without a package dependency", () => {
    assert.equal(readStoreDir('{"storeDir":"C:/cache/v10"}'), "C:/cache/v10");
    assert.equal(readStoreDir("packageManager: pnpm@9\nstoreDir: '/tmp/a''b/v3'\n"), "/tmp/a'b/v3");
    assert.equal(readStoreDir('storeDir: "/tmp/store/v10"\n'), "/tmp/store/v10");
    assert.equal(readStoreDir("storeDir: C:/cache/v10\n"), "C:/cache/v10");
    assert.equal(readStoreDir("nodeLinker: isolated\n"), undefined);
});

test("guards routing and supports doctor without an install", t => {
    const { main, other, invoke } = fixture(t);
    const check = invoke(main, "doctor", "--expect", "primary");
    assert.equal(check.status, 0, check.stderr);
    assert.match(check.stdout, /Missing local tool shims: next, prisma, vitest/);
    assert.match(check.stdout, /Generated Prisma client: missing/);
    const sibling = invoke(other, "prepare");
    assert.equal(sibling.status, 1);
    assert.match(sibling.stderr, /different worktrees/);
    const wrong = invoke(other, "prepare", "--checkout", other, "--expect", "primary");
    assert.equal(wrong.status, 1);
    assert.match(wrong.stderr, /does not match/);
    assert.equal(invoke(main, "prepare", "--checkout", other).status, 1);
    assert.equal(invoke(main, "doctor", "--checkout", other, "--expect", "secondary").status, 0);
    assert.equal(existsSync(join(other, "node_modules")), false);
    for (const args of [["remote", "add", "origin", other], ["config", "branch.primary.remote", "origin"],
        ["config", "branch.primary.merge", "refs/heads/upstream-topic"]]) {
        assert.equal(run("git", args, main).status, 0);
    }
    const tracking = invoke(main, "doctor", "--expect", "primary");
    assert.equal(tracking.status, 0, tracking.stderr);
    assert.match(tracking.stdout, /Upstream: origin\/upstream-topic \[gone locally\] \[tracks a different branch\]/);
});

test("prepare passes frozen offline arguments and uses a sibling store with a fake pnpm", t => {
    const { main, other, temp, helper } = fixture(t);
    const bin = join(temp, "tool path");
    const pkg = process.platform === "win32" ? join(bin, "node_modules/pnpm/bin/pnpm.cjs") : join(bin, "pnpm");
    mkdirSync(dirname(pkg), { recursive: true });
    writeFileSync(pkg, `#!/usr/bin/env node
const fs = require("node:fs"), path = require("node:path"), args = process.argv.slice(2);
if (args.includes("store") && args.includes("path")) {
    console.log(path.join(args[0] === "--store-dir" ? args[1] : process.cwd(), "v10"));
} else if (args[0] === "install") {
    if (fs.existsSync("simulate-denied")) { console.error("ERR_PNPM_UNKNOWN EACCES"); process.exit(1); }
    fs.writeFileSync("observed.json", JSON.stringify(args));
    fs.mkdirSync("node_modules/.bin", {recursive:true});
    for (const name of ["prisma","vitest","next"]) fs.writeFileSync("node_modules/.bin/" + name + (process.platform === "win32" ? ".cmd" : ""), "");
} else if (args.join(" ") === "exec prisma generate") {
    fs.mkdirSync("app/generated/prisma", {recursive:true});
    fs.writeFileSync("app/generated/prisma/client.ts", "");
} else { process.exitCode = 1; }
`);
    chmodSync(pkg, 0o755);
    const store = join(temp, "store with spaces");
    mkdirSync(join(store, "v10/files"), { recursive: true });
    mkdirSync(join(other, "node_modules"));
    writeFileSync(join(other, "node_modules/.modules.yaml"), JSON.stringify({ storeDir: join(store, "v10") }));
    for (const file of ["package.json", "pnpm-lock.yaml", "pnpm-workspace.yaml", "prisma/schema.prisma"]) {
        mkdirSync(dirname(join(main, file)), { recursive: true });
        writeFileSync(join(main, file), "");
    }
    mkdirSync(join(main, "app/generated/prisma"), { recursive: true });
    writeFileSync(join(main, "app/generated/prisma/client.ts"), "previous schema");
    const env = { ...process.env };
    const pathKey = Object.keys(env).find(key => key.toUpperCase() === "PATH");
    env[pathKey] = bin + delimiter + env[pathKey];
    const result = run(process.execPath, [helper, "prepare", "--expect", "primary"], main, env);
    assert.equal(result.status, 0, result.stderr);
    const args = JSON.parse(readFileSync(join(main, "observed.json"), "utf8"));
    assert.deepEqual(args.slice(0, 5), ["install", "--frozen-lockfile", "--prod=false", "--offline", "--store-dir"]);
    assert.equal(realpathSync.native(args[5]), realpathSync.native(store));
    assert.equal(readFileSync(join(main, "app/generated/prisma/client.ts"), "utf8"), "");
    writeFileSync(join(main, "simulate-denied"), "");
    const denied = run(process.execPath, [helper, "prepare", "--expect", "primary"], main, env);
    assert.equal(denied.status, 1);
    assert.match(denied.stderr, /EACCES.*access/);
    assert.doesNotMatch(denied.stderr, /--online/);
});

test("offline wrapper invokes a fixture launcher with its provider and database guards", t => {
    const { main, temp } = fixture(t);
    const wrapper = join(main, "scripts/verify-offline-build.mjs");
    cpSync(new URL("../../scripts/verify-offline-build.mjs", import.meta.url), wrapper);
    const dotenv = join(main, "node_modules/dotenv");
    mkdirSync(dotenv, { recursive: true });
    writeFileSync(join(dotenv, "package.json"), JSON.stringify({ type: "module", exports: "./index.js" }));
    // The fixture file below contains simple name=value lines.
    writeFileSync(join(dotenv, "index.js"), `export function parse(file) {
        return Object.fromEntries(file.toString().trim().split("\\n").map(line => line.split("=")));
    }`);
    const bin = join(temp, "offline cli");
    const cli = process.platform === "win32" ? join(bin, "node_modules/corepack/dist/pnpm.js") : join(bin, "corepack");
    mkdirSync(dirname(cli), { recursive: true });
    writeFileSync(cli, `#!${process.execPath}
const env = process.env, args = process.argv.slice(2);
const hasFixtureFile = require("node:fs").existsSync(".env.production.local");
const expected = env.EXPECT_PUBLIC_SERVER ? "start --hostname localhost --port 4473" : "build";
const valid = args.slice(-expected.split(" ").length).join(" ") === expected
    && env.DATABASE_URL === env.DIRECT_URL && new URL(env.DATABASE_URL).port === "1"
    && env.RAZORPAY_BILLING_WRITES_ENABLED === "false" && env.WHATSAPP_INTEGRATION_ENABLED === "false"
    && env.COREPACK_ENABLE_NETWORK === "0" && env.COREPACK_ENABLE_AUTO_PIN === "0"
    && env.NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY === "pk_test_" + Buffer.from("offline-build.invalid$").toString("base64")
    && env.CLERK_SECRET_KEY === "sk_test_offline_build_placeholder"
    && !env.CLERK_JWT_KEY && (!hasFixtureFile || (
        env.NEXT_PUBLIC_CLERK_DOMAIN === "" && env.RAZORPAY_KEY_SECRET === ""
    ));
console.log(valid ? "fixture guard check passed" : "fixture guard check failed");
process.exitCode = valid ? 0 : 1;
`);
    chmodSync(cli, 0o755);
    // Only the fake package manager is reachable.
    const env = { PATH: bin, SYSTEMROOT: process.env.SYSTEMROOT || "" };
    const res = run(process.execPath, [wrapper], main, env);
    assert.equal(res.status, 0, res.stderr);
    assert.match(res.stdout, /fixture guard check passed/);
    writeFileSync(join(main, ".env.production.local"), [
        "NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY=fixture_file_public",
        "CLERK_SECRET_KEY=fixture_file_secret",
        "NEXT_PUBLIC_CLERK_DOMAIN=fixture.invalid",
        "RAZORPAY_KEY_SECRET=fixture_payment_secret",
    ].join("\n"));
    const overridden = run(process.execPath, [wrapper], main, {
        ...env, CLERK_SECRET_KEY: "fixture_process_secret", CLERK_JWT_KEY: "fixture_process_jwt",
    });
    assert.equal(overridden.status, 0, overridden.stderr);
    assert.match(overridden.stdout, /fixture guard check passed/);
    const server = run(process.execPath, [wrapper, "--serve-public"], main, {
        ...env, EXPECT_PUBLIC_SERVER: "1", CLERK_JWT_KEY: "fixture_process_jwt",
    });
    assert.equal(server.status, 0, server.stderr);
    assert.match(server.stdout, /fixture guard check passed/);
});

function linkedFixture(t) {
    const { main, other, ...rest } = fixture(t);
    const target = join(other, "node_modules");
    mkdirSync(target);
    writeFileSync(join(target, "untouched"), "keep");
    const link = join(main, "node_modules");
    symlinkSync(target, link, process.platform === "win32" ? "junction" : "dir");
    return { ...rest, main, other, target, link };
}

test("refuses implicit junction conversion", t => {
    const { main, target, link, invoke } = linkedFixture(t);
    const res = invoke(main, "prepare", "--expect", "primary");
    assert.equal(res.status, 1);
    assert.match(res.stderr, /paths are linked/);
    assert.equal(realpathSync(link), realpathSync(target));
});

test("explicit conversion preserves the original directory link", t => {
    const { main, other, target, link } = linkedFixture(t);
    replaceDependencyLink(main, [main, other], () => { mkdirSync(link); });
    assert.equal(lstatSync(link).isSymbolicLink(), false);
    const dir = join(main, ".agent/worktree-setup");
    const [backup] = readdirSync(dir);
    assert.equal(realpathSync(join(dir, backup, "node_modules.original-link")), realpathSync(target));
    assert.equal(readFileSync(join(target, "untouched"), "utf8"), "keep");
});

test("a failed install restores the original link and keeps partial files", t => {
    const { main, other, target, link } = linkedFixture(t);
    assert.throws(() => replaceDependencyLink(main, [main, other], () => {
        mkdirSync(link);
        writeFileSync(join(link, "partial"), "partial");
        throw new Error("interrupted install");
    }), /interrupted install/);
    assert.equal(realpathSync(link), realpathSync(target));
    const dir = join(main, ".agent/worktree-setup");
    const [backup] = readdirSync(dir);
    assert.equal(readFileSync(join(dir, backup, "node_modules.incomplete/partial"), "utf8"), "partial");
    assert.equal(readFileSync(join(target, "untouched"), "utf8"), "keep");
});
