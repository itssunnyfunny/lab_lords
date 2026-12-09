import { parse } from "dotenv";
import { readFileSync } from "node:fs";
import path from "node:path";
import { assertDisposableTestDatabaseTarget, assertLocalTestContext } from "./testDatabaseSafety";

export function configureTestDatabase(env: Record<string, string | undefined>, root: string) {
  assertLocalTestContext(env);
  const explicit = env.TEST_DATABASE_URL;
  let file: Record<string, string> = {};
  if (!explicit) {
    try {
      file = parse(readFileSync(path.join(root, ".env.test")));
    } catch {
      throw new Error("Supply a confirmed TEST_DATABASE_URL or a readable checkout-local .env.test containing DATABASE_URL.");
    }
    if (!file.DATABASE_URL) {
      throw new Error("The checkout's .env.test must provide DATABASE_URL for database tests.");
    }
    assertLocalTestContext(file);
    if (file.TEST_DATABASE_URL && file.TEST_DATABASE_URL !== file.DATABASE_URL) {
      throw new Error("The two database targets in .env.test disagree.");
    }
  }
  const connectionString = explicit || file.DATABASE_URL;
  const target = assertDisposableTestDatabaseTarget(connectionString, { ...env, ...file });
  Object.assign(env, file, { DATABASE_URL: connectionString, DIRECT_URL: connectionString, ACCELERATE_URL: "" });
  if (!explicit) delete env.RETAINED_IMPORT_RESET_DATABASE;
  return target;
}
