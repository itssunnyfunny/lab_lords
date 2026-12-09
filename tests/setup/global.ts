import path from "node:path";
import { Client } from "pg";
import type { TestProject } from "vitest/node";
import { configureTestDatabase } from "./testDatabaseEnvironment";
import { assertResetSuiteTarget } from "./testDatabaseSafety";

export async function setup(project: TestProject) {
  const root = project.config.root;
  const target = configureTestDatabase(process.env, root);
  const connectionString = process.env.DATABASE_URL;
  let lease: Client | undefined;
  let lostLease = false;

  async function reserveFor(files: string[]) {
    const selected = files.map(file => path.relative(root, file).split(path.sep).join("/"));
    if (selected.every(file => file.startsWith("tests/unit/"))) return;
    assertResetSuiteTarget(target.databaseName, selected, process.env);
    if (lostLease) throw new Error("The database test reservation was lost. Restart this run.");
    if (lease) return;

    const client = new Client({ connectionString, connectionTimeoutMillis: 5000 });
    client.on("error", () => {
      lostLease = true;
      process.exitCode = 1;
      console.error("The database test reservation was lost. Stopping the run.");
      void project.vitest.cancelCurrentRun("test-failure");
    });
    let reservation: { name: string; reserved: boolean } | undefined;
    try {
      await client.connect();
      // Session locks are database-scoped and released by PostgreSQL on disconnect.
      const result = await client.query<{ name: string; reserved: boolean }>(
        "SELECT current_database() AS name, pg_try_advisory_lock(hashtextextended('lab-lords:vitest-reset', 0)) AS reserved"
      );
      reservation = result.rows[0];
    } catch {
      await client.end().catch(() => {});
      throw new Error("Could not reserve the verified disposable PostgreSQL database. Check that its local server is available.");
    }
    if (reservation?.name !== target.databaseName || !reservation.reserved) {
      await client.end();
      throw new Error("Database identity mismatch or another test process already owns this database.");
    }
    lease = client;
  }

  await reserveFor(project.vitest.state.getPaths());
  project.onTestsRerun(specs => reserveFor(specs.map(spec => spec.moduleId)));
  // Tests may replace these synthetic Test Mode keys for their own fake provider.
  process.env.RAZORPAY_MODE ??= "TEST";
  process.env.RAZORPAY_KEY_ID ??= "rzp_test_vitest";
  process.env.RAZORPAY_KEY_SECRET ??= "vitest-secret";
  return async () => { await lease?.end(); };
}
