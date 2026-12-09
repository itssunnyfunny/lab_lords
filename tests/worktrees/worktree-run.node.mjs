import assert from "node:assert/strict";
import { spawn, spawnSync } from "node:child_process";
import { once } from "node:events";
import { copyFile, mkdtemp, mkdir, readFile, rm, symlink, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { setTimeout as delay } from "node:timers/promises";
import { fileURLToPath } from "node:url";
import test from "node:test";

const launcher = fileURLToPath(new URL("../../scripts/worktree-run.ps1", import.meta.url));
const shell = process.env.WORKTREE_TEST_POWERSHELL || "powershell.exe";

function git(cwd, ...args) {
  const result = spawnSync("git", args, { cwd, encoding: "utf8", windowsHide: true });
  assert.equal(result.status, 0, result.stderr);
  return result.stdout.trim();
}

async function waitFor(predicate) {
  const deadline = Date.now() + 25_000;
  do {
    if (await predicate()) return;
    await delay(100);
  } while (Date.now() < deadline);
  assert.fail("Timed out waiting for the fixture");
}

test("Windows worktree job launcher", { skip: process.platform !== "win32", timeout: 125_000 }, async (t) => {
  const temp = await mkdtemp(path.join(tmpdir(), "lab-worktree-run-"));
  const first = path.join(temp, "first checkout");
  const secondPath = path.join(temp, "second checkout");
  const shimDir = path.join(temp, "tools");
  const fixture = path.join(temp, "fixture.cjs");
  const children = new Set();
  t.after(async () => {
    for (const child of children) child.kill();
    await rm(temp, { recursive: true, force: true, maxRetries: 8, retryDelay: 150 });
  });
  await mkdir(first);
  git(first, "init", "-b", "one");
  const scriptDir = path.join(first, "scripts");
  const fixtureLauncher = path.join(scriptDir, "worktree-run.ps1");
  await mkdir(scriptDir);
  await copyFile(launcher, fixtureLauncher);
  git(first, "-c", "user.email=test@example.invalid", "-c", "user.name=Fixture", "-c", "commit.gpgSign=false", "commit", "--allow-empty", "-m", "fixture");
  git(first, "worktree", "add", "-qb", "two", secondPath);
  const second = path.normalize(git(secondPath, "rev-parse", "--show-toplevel"));
  await writeFile(fixture, [
    'const fs = require("node:fs");',
    'const { spawn } = require("node:child_process");',
    'const [mode, file, ...args] = process.argv.slice(2);',
    'if (mode === "record") {',
    '  if (process.env.LAB_LORDS_WORKTREE_RUN !== "1") process.exit(20);',
    '  fs.writeFileSync(file, JSON.stringify({cwd:process.cwd(), args}));',
    '} else if (mode === "hold") {',
    '  const child = spawn(process.execPath, ["-e", "setInterval(() => {}, 2000)"], {stdio:"ignore"});',
    '  fs.writeFileSync(file, JSON.stringify([process.pid, child.pid]));',
    '  setInterval(() => {}, 2000);',
    '} else if (mode === "stdio") {',
    '  const timer = setTimeout(() => process.exit(72), 6000);',
    '  let input = "";',
    '  process.stdin.setEncoding("utf8").on("data", (chunk) => { input += chunk; });',
    '  process.stdin.on("end", () => {',
    '    clearTimeout(timer);',
    '    console.log("stdout-%s", input);',
    '    console.error("stderr-%s", input);',
    '    const child = spawn(process.execPath, ["-e", "setInterval(() => {}, 2000)"], {stdio:"inherit", detached:true, windowsHide:true});',
    '    child.unref();',
    '    fs.writeFileSync(file, JSON.stringify(child.pid));',
    '    process.exitCode = 26;',
    '  });',
    '}',
  ].join("\n"));

  function run(...args) {
    const child = spawn(shell, ["-NoProfile", "-NonInteractive", "-ExecutionPolicy", "Bypass", "-File", fixtureLauncher, ...args], {
      cwd: first,
      env: { ...process.env, PATH: shimDir + path.delimiter + process.env.PATH },
      windowsHide: true,
    });
    children.add(child);
    let output = "";
    child.stdout.on("data", (chunk) => { output += chunk; });
    child.stderr.on("data", (chunk) => { output += chunk; });
    const done = once(child, "close").then(([code]) => {
      children.delete(child);
      return { code, output };
    });
    return { child, done, output: () => output };
  }
  async function read(file) {
    return JSON.parse(await readFile(file, "utf8"));
  }
  const record = path.join(temp, "record.json");
  await t.test("runs in requested checkout and preserves argv and child exit code", async () => {
    const args = ["a b", "", 'quo"te', "trail\\", "a&b|c <d>", "%PATH%", "-ExpectedBranch"];
    const result = await run("-Worktree", second, "-ExpectedBranch", "two", "node", fixture, "record", record, ...args).done;
    assert.equal(result.code, 0, result.output);
    assert.deepEqual(await read(record), { cwd: second, args });
    const exit = await run("-ExpectedBranch", "one", "node", "-e", "process.exit(37)").done;
    assert.equal(exit.code, 37, exit.output);
  });

  await t.test("forwards redirected stdio and reaps a background child holding the pipes after normal exit", async () => {
    const pidFile = path.join(temp, "stdio-child");
    const proc = run("-ExpectedBranch", "one", "node", fixture, "stdio", pidFile);
    proc.child.stdin.end("sample-input");
    const result = await proc.done;
    assert.equal(result.code, 26, result.output);
    assert.match(result.output, /stdout-sample-input/);
    assert.match(result.output, /stderr-sample-input/);
    const pid = await read(pidFile);
    await waitFor(() => {
      try { process.kill(pid, 0); return false; } catch (error) { return error.code === "ESRCH"; }
    });
  });

  await t.test("rejects branch mismatch and accepts exact detached HEAD only", async () => {
    const mismatch = await run("-ExpectedBranch", "two", "node", "--version").done;
    assert.notEqual(mismatch.code, 0);
    assert.match(mismatch.output, /Expected branch/);
    const nested = await run("-Worktree", scriptDir, "-ExpectedBranch", "one", "node", "--version").done;
    assert.match(nested.output, /must name the checkout root/);
    const unrelated = path.join(temp, "unrelated");
    await mkdir(unrelated);
    git(unrelated, "init", "-b", "one");
    const foreign = await run("-Worktree", unrelated, "-ExpectedBranch", "one", "node", "--version").done;
    assert.match(foreign.output, /repository containing this launcher/);
    const commit = git(first, "rev-parse", "HEAD");
    const attached = await run("-ExpectedCommit", commit, "node", "--version").done;
    assert.notEqual(attached.code, 0);
    git(second, "switch", "--detach", "--quiet");
    try {
      const result = await run("-Worktree", second, "-ExpectedCommit", commit, "node", "--version").done;
      assert.equal(result.code, 0, result.output);
    } finally { git(second, "switch", "--quiet", "two"); }
  });

  await t.test("pnpm checks dependencies and preserves arguments through an npm shim", async (t) => {
    await mkdir(shimDir);
    const cliDir = path.join(shimDir, "node_modules", "pnpm", "bin");
    await mkdir(cliDir, { recursive: true });
    await writeFile(path.join(shimDir, "pnpm.cmd"), '@node "%~dp0\\node_modules\\pnpm\\bin\\pnpm.cjs" %*\r\n');
    await writeFile(path.join(cliDir, "pnpm.cjs"), await readFile(fixture));
    const local = path.join(second, "node_modules");
    const shared = path.join(temp, "shared");
    await mkdir(path.join(shared, ".bin"), { recursive: true });
    async function invoke() {
      return run("-Worktree", second, "-ExpectedBranch", "two", "pnpm.cmd", "record", record, "foo&bar", "").done;
    }
    assert.notEqual((await invoke()).code, 0);
    await t.test("rejects a shared dependency junction", async (t) => {
      try {
        await symlink(shared, local, "junction");
      } catch (error) {
        if (error.code !== "EPERM") throw error;
        t.skip("Host denied creation of the temporary junction");
        return;
      }
      try {
        assert.notEqual((await invoke()).code, 0);
      } finally { await rm(local); }
    });
    await mkdir(path.join(local, ".bin"), { recursive: true });
    const result = await invoke();
    assert.equal(result.code, 0, result.output);
    assert.deepEqual(await read(record), { cwd: second, args: ["foo&bar", ""] });
  });

  await t.test("serializes sibling checkouts, rechecks a queued branch, and kills orphan descendants", async () => {
    const pidFile = path.join(temp, "pids");
    const owner = run("-ExpectedBranch", "one", "node", fixture, "hold", pidFile);
    await waitFor(() => read(pidFile).then(() => true, () => false));
    const pids = await read(pidFile);
    const contender = run("-Worktree", second, "-ExpectedBranch", "two", "node", "-e", "process.exit(31)");
    await waitFor(() => contender.output().includes("Waiting for the local validation slot"));
    await delay(400);
    assert.equal(contender.child.exitCode, null);
    git(second, "switch", "--detach", "--quiet");
    owner.child.kill();
    await owner.done;
    const queued = await contender.done;
    assert.notEqual(queued.code, 31, queued.output);
    assert.match(queued.output, /Expected branch/);
    await waitFor(() => pids.every((pid) => {
      try { process.kill(pid, 0); return false; } catch (error) { return error.code === "ESRCH"; }
    }));
    const next = await run("-ExpectedBranch", "one", "node", "-e", "process.exit(31)").done;
    assert.equal(next.code, 31, next.output);
  });
});
