export type DisposableTestDatabaseTarget = {
  databaseName: string;
  hostname: string;
  port: string;
  sanitizedIdentity: string;
};

const LOOPBACK_HOSTS = new Set(["localhost", "127.0.0.1", "::1", "[::1]"]);

export function assertLocalTestContext(env: Readonly<Record<string, string | undefined>>) {
  const deployment = env.VERCEL_ENV?.trim().toLowerCase();
  if (env.NODE_ENV?.trim().toLowerCase() === "production" || deployment === "preview" || deployment === "production") {
    throw new Error("Refusing database test work in Preview or Production context.");
  }
}

export function assertResetSuiteTarget(
  databaseName: string,
  selected: string[],
  env: Readonly<Record<string, string | undefined>>
) {
  if (!databaseName.toLowerCase().includes("browser_test")) return;
  if (
    databaseName === "lab_lords_correction_browser_test" &&
    env.RETAINED_IMPORT_RESET_DATABASE === databaseName &&
    env.TEST_DATABASE_URL && env.TEST_DATABASE_RESET_CONFIRM === databaseName &&
    selected.length === 1 && selected[0] === "tests/import-browser/flow.test.ts"
  ) return;
  throw new Error("Browser fixtures are reserved for their verified browser harness. Use a separate disposable database for integration resets.");
}

export function assertDisposableTestDatabaseTarget(
  connectionString: string | undefined,
  env: Readonly<Record<string, string | undefined>> = process.env
): DisposableTestDatabaseTarget {
  if (!connectionString) {
    throw new Error("Refusing database test work without DATABASE_URL.");
  }

  let parsed: URL;
  try {
    parsed = new URL(connectionString);
  } catch {
    throw new Error("Refusing database test work: DATABASE_URL is invalid.");
  }

  const databaseName = decodeURIComponent(parsed.pathname.replace(/^\//, ""));
  const hostname = parsed.hostname.toLowerCase();
  const isPostgres = ["postgres:", "postgresql:"].includes(parsed.protocol);

  if (!isPostgres) {
    throw new Error("Refusing database test work: PostgreSQL is required.");
  }
  if (!LOOPBACK_HOSTS.has(hostname)) {
    throw new Error("Refusing database test work: host must be loopback/local.");
  }
  // pg gives host/port query options precedence over the URL authority and
  // falls back to PGPORT for an omitted port. Verify the effective endpoint.
  const port = parsed.port || "5432";
  if (
    parsed.searchParams.getAll("host").some(value => value && value.toLowerCase() !== hostname) ||
    parsed.searchParams.getAll("port").some(value => value && value !== port) ||
    (!parsed.port && env.PGPORT && env.PGPORT !== port)
  ) {
    throw new Error("Refusing database test work: specify the exact host and port in the URL authority.");
  }
  if (!databaseName || !databaseName.toLowerCase().includes("test")) {
    throw new Error(
      "Refusing database test work: database name must explicitly contain 'test'."
    );
  }
  assertLocalTestContext(env);

  if (
    env.TEST_DATABASE_URL &&
    env.TEST_DATABASE_RESET_CONFIRM !== databaseName
  ) {
    throw new Error(
      "Refusing database test work: TEST_DATABASE_RESET_CONFIRM must exactly match the explicit test database name."
    );
  }

  return {
    databaseName,
    hostname,
    port,
    sanitizedIdentity: `${hostname}:${port}/${databaseName}`,
  };
}
