import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { TestProject } from "vitest/node";
import { configureTestDatabase } from "../../setup/testDatabaseEnvironment";
import { assertResetSuiteTarget } from "../../setup/testDatabaseSafety";
import { setup } from "../../setup/global";

const pg = vi.hoisted(() => ({ connect: vi.fn(), query: vi.fn(), end: vi.fn(), on: vi.fn() }));
vi.mock("pg", () => ({ Client: class { constructor() { return pg; } } }));
const url = "postgresql://localhost/disposable_test";
const confirmed = { TEST_DATABASE_URL: url, TEST_DATABASE_RESET_CONFIRM: "disposable_test" };
let root: string;
beforeEach(() => {
  root = mkdtempSync(path.join(tmpdir(), "lab-lords-test-env-"));
  vi.clearAllMocks();
  pg.end.mockResolvedValue(undefined);
});
afterEach(() => {
  rmSync(root, { recursive: true, force: true });
  vi.unstubAllEnvs();
});

describe("test target selection", () => {
  it("ignores an ambient DATABASE_URL when the checkout file is missing or incomplete", () => {
    const env = { DATABASE_URL: url };
    expect(() => configureTestDatabase(env, root)).toThrow(/checkout-local/);
    writeFileSync(path.join(root, ".env.test"), "FIXTURE_ONLY=yes\n");
    expect(() => configureTestDatabase(env, root)).toThrow(/must provide DATABASE_URL/);
    expect(env).toEqual({ DATABASE_URL: url });
  });

  it("applies other checkout settings only after validating the actual file target", () => {
    const env = { DATABASE_URL: "ignored", FIXTURE_ONLY: "before", ACCELERATE_URL: "ignored" };
    writeFileSync(path.join(root, ".env.test"), `DATABASE_URL=${url}\nFIXTURE_ONLY=after\nRETAINED_IMPORT_RESET_DATABASE=ignored\n`);
    expect(configureTestDatabase(env, root).databaseName).toBe("disposable_test");
    expect(env).toMatchObject({ DATABASE_URL: url, DIRECT_URL: url, ACCELERATE_URL: "", FIXTURE_ONLY: "after" });
    expect(env).not.toHaveProperty("RETAINED_IMPORT_RESET_DATABASE");
  });

  it("preserves explicit target precedence and exact confirmation", () => {
    writeFileSync(path.join(root, ".env.test"), "DATABASE_URL=wrong\nFIXTURE_ONLY=ignored\n");
    const env = { ...confirmed, DATABASE_URL: "ignored" };
    expect(configureTestDatabase(env, root).databaseName).toBe("disposable_test");
    expect(env.DATABASE_URL).toBe(url);
    expect(env).not.toHaveProperty("FIXTURE_ONLY");
    expect(() => configureTestDatabase({ ...confirmed, TEST_DATABASE_RESET_CONFIRM: "other_test" }, root)).toThrow(/exactly match/);
  });

  it.each([{ NODE_ENV: "production" }, { VERCEL_ENV: "preview" }, { VERCEL_ENV: "production" }])(
    "rejects a restricted parent context even when the file overrides it", env => {
      writeFileSync(path.join(root, ".env.test"), `DATABASE_URL=${url}\nNODE_ENV=test\nVERCEL_ENV=development\n`);
      expect(() => configureTestDatabase({ ...env }, root)).toThrow(/Preview or Production/);
    }
  );
  it("rejects a restricted context or conflicting explicit target inside the file", () => {
    writeFileSync(path.join(root, ".env.test"), `DATABASE_URL=${url}\nVERCEL_ENV=preview\n`);
    expect(() => configureTestDatabase({}, root)).toThrow(/Preview or Production/);
    writeFileSync(path.join(root, ".env.test"), `DATABASE_URL=${url}\nTEST_DATABASE_URL=other\n`);
    expect(() => configureTestDatabase({}, root)).toThrow(/disagree/);
  });
});

describe("test suite reservations", () => {
  const unit = "tests/unit/example.test.ts";
  const integration = "tests/integration/example.test.ts";
  const retained = "tests/import-browser/flow.test.ts";
  function project(files: string[]) {
    return {
      config: { root },
      vitest: { state: { getPaths: () => files.map(file => path.join(root, file)) }, cancelCurrentRun: vi.fn() },
      onTestsRerun: vi.fn(),
    };
  }
  beforeEach(() => {
    for (const [key, value] of Object.entries({
      ...confirmed, DATABASE_URL: undefined, DIRECT_URL: undefined, ACCELERATE_URL: undefined,
      NODE_ENV: "test", VERCEL_ENV: undefined, RAZORPAY_MODE: undefined, RAZORPAY_KEY_ID: undefined,
      RAZORPAY_KEY_SECRET: undefined,
    })) vi.stubEnv(key, value);
  });

  it("leaves a unit-only run disconnected and reserves once before a database-backed rerun", async () => {
    const harness = project([unit]);
    pg.query.mockResolvedValue({ rows: [{ name: "disposable_test", reserved: true }] });
    const teardown = await setup(harness as unknown as TestProject);
    expect(pg.connect).not.toHaveBeenCalled();
    const [rerun] = harness.onTestsRerun.mock.calls[0];
    const specs = [{ moduleId: path.join(root, integration) }];
    await rerun(specs);
    await rerun(specs);
    expect(pg.query).toHaveBeenCalledOnce();
    expect(pg.query.mock.calls[0][0]).toContain("pg_try_advisory_lock");
    await teardown();
    expect(pg.end).toHaveBeenCalledOnce();
  });

  it.each([{ name: "disposable_test", reserved: false }, { name: "wrong_test", reserved: true }])(
    "stops before running suites on a busy or mismatched database", async row => {
      pg.query.mockResolvedValue({ rows: [row] });
      await expect(setup(project([unit, integration]) as unknown as TestProject)).rejects.toThrow(/identity mismatch or another test process/);
      expect(pg.end).toHaveBeenCalledOnce();
    }
  );
  it("allows the correction fixture only for the explicitly verified retained import suite", () => {
    const db = "lab_lords_correction_browser_test";
    const env = { TEST_DATABASE_URL: `postgresql://localhost/${db}`, TEST_DATABASE_RESET_CONFIRM: db, RETAINED_IMPORT_RESET_DATABASE: db };
    expect(() => assertResetSuiteTarget(db, [retained], env)).not.toThrow();
    expect(() => assertResetSuiteTarget(db, [retained, integration], env)).toThrow(/Browser fixtures/);
    expect(() => assertResetSuiteTarget(db, [retained], { ...env, RETAINED_IMPORT_RESET_DATABASE: "" })).toThrow(/Browser fixtures/);
    expect(() => assertResetSuiteTarget("lab_lords_owner_setup_browser_test", [retained], env)).toThrow(/Browser fixtures/);
  });
});
