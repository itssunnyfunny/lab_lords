// One-time recovery for the failed October catalogue on the pre-branch schema.
// Never print row data, connection strings, CLI diagnostics or provider payloads.
import { spawnSync } from "node:child_process";
import { createHash } from "node:crypto";
import { readFileSync, readdirSync } from "node:fs";
import { Client } from "pg";

const migration = "20261023090000_three_plan_catalogue";
const checksum = "88e67826c3841690a8a901f24383bf1f9c21dba845a0c842c02d913e130b5510";
const digest = value => createHash("sha256").update(value).digest("hex");
const read = path => readFileSync(path, "utf8").replace(/\r\n/g, "\n");
const sql = name => read(`prisma/migrations/${name}/migration.sql`);
const obligations = read("scripts/three-plan-obligations.sql");
const inactiveTests = read("scripts/three-plan-inactive-tests.sql");
const recoveryVersion = digest(read("scripts/recover-three-plan.mjs") + obligations + inactiveTests);
const mode = process.argv[2];
const apply = mode === "recover";
const retiredTests = process.env.RETIRE_INACTIVE_TEST_SELECTIONS === "true";

class Stop extends Error {}
function check(condition, reason) {
  if (!condition) throw new Stop(reason);
}

function validChecksum(name, recorded) {
  const source = sql(name);
  return [digest(source), digest(source.replace(/\n/g, "\r\n"))].includes(recorded);
}

async function receipt(db) {
  const { rows } = await db.query("SELECT approval, failed_id FROM billing_catalogue_v1.receipt");
  check(rows.length === 1 && rows[0].failed_id && rows[0].approval, "Missing or ambiguous archive receipt.");
  return rows[0];
}

// Exact set on the last successful release. The two October 24 migrations
// shipped before the October 23 catalogue was merged.
async function history(db, archived) {
  const expected = readdirSync("prisma/migrations").filter(name =>
    /^\d{14}_/.test(name) && name < "202611" && name !== migration);
  // Prisma retires the failure and records success in separate steps. During
  // that gap accept only the exact zero-step failure named by the archive.
  const failedId = archived ? (await receipt(db)).failed_id : null;
  const { rows } = await db.query(`SELECT migration_name, checksum, id, finished_at, applied_steps_count
    FROM "_prisma_migrations" WHERE rolled_back_at IS NULL OR id=$1`, [failedId]);
  const failed = rows.filter(row => !row.finished_at);
  check(failed.length === 1 && failed[0].migration_name === migration && failed[0].applied_steps_count === 0
    && (!archived || failed[0].id === failedId),
    "Expected only the failed October catalogue. Verify migration history.");
  check(expected.length === 56 && rows.length === expected.length + 1, "Unexpected migration count.");
  for (const name of [...expected, migration]) {
    const matches = rows.filter(row => row.migration_name === name);
    check(matches.length === 1 && validChecksum(name, matches[0].checksum), "Migration lineage or checksum mismatch.");
  }
  check(digest(sql(migration)) === checksum, "The reviewed catalogue SQL has changed.");
  return failed[0].id;
}

// This list also defines the ONLY columns whose public projection can differ.
const ledger = {
  Organization: ["selectedPostTrialPlan"],
  OwnerTrialGrant: [],
  SaasRazorpayPlan: ["plan"],
  RazorpayPlanProvisioning: ["plan"],
  BillingOffer: ["plan"],
  OrganizationOfferGrant: [],
  OrganizationSubscription: ["plan"],
  OrganizationBillingChange: ["fromPlan", "toPlan", "authorizedPlan"],
  OrganizationBillingChangeAudit: [],
  OrganizationSubscriptionHistory: ["plan"],
  OrganizationSubscriptionInvoice: [],
  BillingProviderAction: [],
  RazorpayWebhookEvent: [],
};
const tables = Object.keys(ledger);
const relation = table => `public."${table}"`;
const image = table => table === "Organization"
  ? `jsonb_build_object('id', t.id, 'ownerId', t."ownerId", 'selectedPostTrialPlan', t."selectedPostTrialPlan")`
  : "to_jsonb(t)";
const liveRows = table => `SELECT t.id AS row_id, ${image(table)} AS original FROM ${relation(table)} t`;
const savedRows = table => `SELECT row_id, original FROM billing_catalogue_v1.evidence WHERE table_name = '${table}'`;

async function fingerprint(db, failedId, saved) {
  const { rows: [identity] } = await db.query(`SELECT identity, current_database() AS name FROM "BillingDatabaseIdentity" WHERE id=1`);
  check(identity?.identity, "Missing database identity.");
  const hashes = [];
  for (const table of tables) {
    const source = saved ? savedRows(table) : liveRows(table);
    const { rows: [result] } = await db.query(`SELECT count(*) AS n,
      encode(sha256(convert_to(coalesce(string_agg(encode(sha256(convert_to(original::text,'UTF8')),'hex'),
        '' ORDER BY row_id COLLATE "C"), ''), 'UTF8')), 'hex') AS hash FROM (${source}) s`);
    hashes.push([table, result.n, result.hash]);
  }
  const target = new URL(process.env.DIRECT_URL);
  const endpoint = [target.hostname, target.port || "5432", target.pathname];
  return digest(JSON.stringify([endpoint, identity, failedId, checksum, recoveryVersion, retiredTests, hashes]));
}

async function checkObligations(db, query = obligations) {
  const { rows: [flags] } = await db.query(query);
  const blocked = Object.keys(flags).filter(key => flags[key]);
  check(!blocked.length, `Reconcile before recovery: ${blocked.join(", ")}.`);
}

async function preflight(db) {
  for (const [table, columns] of Object.entries(ledger)) {
    if (!columns.length) continue;
    const unsupported = columns.map(name => `"${name}"::text NOT IN ('BASIC','PRO')`).join(" OR ");
    const { rowCount } = await db.query(`SELECT 1 FROM ${relation(table)} WHERE ${unsupported} LIMIT 1`);
    if (!rowCount) continue;
    check(table === "Organization" && retiredTests,
      `Unsupported legacy plan in ${table}. Review owner choices and retained history.`);
    await checkObligations(db, inactiveTests);
  }
}

async function saveEvidence(db, approval, failedId) {
  await db.query(`
    CREATE SCHEMA billing_catalogue_v1;
    REVOKE ALL ON SCHEMA billing_catalogue_v1 FROM PUBLIC;
    CREATE TABLE billing_catalogue_v1.evidence (
      table_name text NOT NULL, row_id text NOT NULL, original jsonb NOT NULL,
      PRIMARY KEY (table_name, row_id)
    );
    CREATE TABLE billing_catalogue_v1.receipt (
      approval text PRIMARY KEY, failed_id text NOT NULL, archived_at timestamptz NOT NULL DEFAULT CURRENT_TIMESTAMP
    );
    REVOKE ALL ON ALL TABLES IN SCHEMA billing_catalogue_v1 FROM PUBLIC;
  `);
  const granted = await db.query(`SELECT 1 FROM pg_class c,
    LATERAL aclexplode(c.relacl) a WHERE c.relnamespace = 'billing_catalogue_v1'::regnamespace
      AND c.relkind='r' AND a.grantee <> c.relowner LIMIT 1`);
  check(!granted.rowCount, "Archive tables must be private to the migration owner.");
  for (const table of tables) {
    await db.query(`INSERT INTO billing_catalogue_v1.evidence
      SELECT '${table}', s.* FROM (${liveRows(table)}) s`);
  }
  await db.query(`INSERT INTO billing_catalogue_v1.receipt (approval, failed_id) VALUES ($1,$2)`, [approval, failedId]);
  await db.query(`
    CREATE FUNCTION billing_catalogue_v1.reject_write() RETURNS trigger LANGUAGE plpgsql AS $$
    BEGIN RAISE EXCEPTION 'Legacy billing archive is immutable'; END $$;
    CREATE TRIGGER immutable BEFORE INSERT OR UPDATE OR DELETE OR TRUNCATE
      ON billing_catalogue_v1.evidence FOR EACH STATEMENT EXECUTE FUNCTION billing_catalogue_v1.reject_write();
    CREATE TRIGGER immutable BEFORE INSERT OR UPDATE OR DELETE OR TRUNCATE
      ON billing_catalogue_v1.receipt FOR EACH STATEMENT EXECUTE FUNCTION billing_catalogue_v1.reject_write();
  `);
}

// The same destination type and nine column casts as the original migration.
// No old provider identity is eligible for a new purchase. The original facts
// (including old PRO, amounts, frozen requests and provider hashes) stay archived.
async function project(db) {
  if (retiredTests) await db.query(`UPDATE "Organization" SET "selectedPostTrialPlan"=NULL
    WHERE "selectedPostTrialPlan"::text IN ('CUSTOM','AGENT_CONTROL')`);
  await db.query(`
    UPDATE "SaasRazorpayPlan" SET active=false WHERE active;
    UPDATE "BillingOffer" SET active=false WHERE active;
    UPDATE "OrganizationSubscription" SET "currentOrganizationId"=NULL, "pendingReplacementOrganizationId"=NULL
      WHERE "providerMode"='TEST' AND ("currentOrganizationId" IS NOT NULL OR "pendingReplacementOrganizationId" IS NOT NULL);
    CREATE TYPE "SaasPlan_new" AS ENUM ('BASIC','STANDARD','PRO');
  `);
  for (const [table, columns] of Object.entries(ledger)) {
    if (!columns.length) continue;
    // Change all three BillingChange columns together to preserve their check constraint.
    const casts = columns.map(column => `ALTER COLUMN "${column}" TYPE "SaasPlan_new" USING
      (CASE "${column}"::text WHEN 'PRO' THEN 'STANDARD' ELSE "${column}"::text END)::"SaasPlan_new"`);
    await db.query(`ALTER TABLE ${relation(table)} ${casts.join(", ")}`);
  }
  await db.query(`ALTER TYPE "SaasPlan" RENAME TO "SaasPlan_legacy";
    ALTER TYPE "SaasPlan_new" RENAME TO "SaasPlan"; DROP TYPE "SaasPlan_legacy";`);
}

// Only these additive changes can precede branch initialization. Prisma may
// have committed a prefix of them before the deploy job was interrupted.
const trialPlan = "20261102120000_explicit_owner_trial_plan";
const agreements = "20261125000100_branch_billing_agreements";
const beforeInitialization = [trialPlan, "20261123120000_student_enrollment_history",
  agreements, "20261125000200_preserve_aggregate_coverage"];
const aggregateTables = new Set(["OrganizationSubscription", "OrganizationBillingChange",
  "OrganizationBillingChangeAudit", "OrganizationSubscriptionInvoice", "OrganizationSubscriptionHistory",
  "RazorpayWebhookEvent", "BillingProviderAction"]);

function projectedImage(table, applied) {
  let expected = "original";
  for (const column of ledger[table]) {
    const value = `original->>'${column}'`;
    expected += ` || jsonb_build_object('${column}', CASE ${value} WHEN 'PRO' THEN 'STANDARD'
      WHEN 'CUSTOM' THEN NULL WHEN 'AGENT_CONTROL' THEN NULL ELSE ${value} END)`;
  }
  if (table === "BillingOffer" || table === "SaasRazorpayPlan") expected += ` || '{"active":false}'::jsonb`;
  if (table === "OrganizationSubscription") {
    expected += ` || '{"currentOrganizationId":null,"pendingReplacementOrganizationId":null}'::jsonb`;
  }
  if (applied.has(trialPlan) && table === "OwnerTrialGrant") expected += ` || '{"trialPlan":"STANDARD"}'::jsonb`;
  if (applied.has(agreements) && aggregateTables.has(table)) {
    expected += ` || '{"agreementBranchId":null}'::jsonb`;
    if (table === "OrganizationSubscription") {
      expected += ` || '{"currentAgreementBranchId":null,"pendingAgreementBranchId":null}'::jsonb`;
    }
  }
  return expected;
}

async function verifyArchive(db, failedId, approval) {
  const saved = await receipt(db);
  check(saved.failed_id === failedId && saved.approval === approval && approval === await fingerprint(db, failedId, true),
    "Archive or approval does not match the original snapshot.");
}

async function verifyProjection(db, failedId, approval, applied = new Set()) {
  await verifyArchive(db, failedId, approval);
  for (const table of tables) {
    const { rowCount } = await db.query(`SELECT 1 FROM (${liveRows(table)}) current_rows
      FULL JOIN (SELECT row_id, ${projectedImage(table, applied)} AS expected FROM (${savedRows(table)}) archive_rows) saved
        USING (row_id) WHERE current_rows.original IS DISTINCT FROM saved.expected LIMIT 1`);
    check(!rowCount, `Evidence mismatch in ${table}.`);
  }
  const { rows: columns } = await db.query(`SELECT table_name AS name,column_name AS field FROM information_schema.columns
    WHERE table_schema='public' AND udt_schema='public' AND udt_name='SaasPlan'`);
  const expected = Object.entries(ledger).flatMap(([name, fields]) => fields.map(field => name+"."+field));
  if (applied.has(trialPlan)) expected.push("OwnerTrialGrant.trialPlan");
  if (applied.has(agreements)) {
    expected.push("BranchBillingAgreement.selectedPlan");
    const result = await db.query('SELECT 1 FROM "BranchBillingAgreement" LIMIT 1');
    check(!result.rowCount, "Unexpected agreements before branch initialization.");
  }
  check(columns.length === expected.length && columns.every(c => expected.includes(c.name+"."+c.field)),
    "Unexpected catalogue column set.");
}

async function state(db) {
  const { rows: [result] } = await db.query(`SELECT
    (SELECT string_agg(enumlabel,',' ORDER BY enumlabel) FROM pg_enum WHERE enumtypid='"SaasPlan"'::regtype) AS labels,
    to_regnamespace('billing_catalogue_v1') IS NOT NULL AS archived,
    to_regtype('"SaasPlan_legacy"') IS NOT NULL OR to_regtype('"SaasPlan_new"') IS NOT NULL AS partial`);
  check(!result.partial, "Partial type migration. Inspect the schema privately.");
  if (result.archived && result.labels === "BASIC,PRO,STANDARD") return "archived";
  check(!result.archived && result.labels === "AGENT_CONTROL,BASIC,CUSTOM,PRO", "Unexpected source schema or archive.");
  return "legacy";
}

async function begin(db, write) {
  await db.query(write ? "BEGIN" : "BEGIN ISOLATION LEVEL REPEATABLE READ READ ONLY");
  if (write) {
    await db.query(`LOCK TABLE ${tables.map(relation).join(", ")}, "BillingDatabaseIdentity" IN SHARE ROW EXCLUSIVE MODE`);
  }
}

// The ordinary deploy can run long after recovery. Refuse to initialize
// agreements from an altered ledger or an unverified migration sequence.
async function beforeDeploy(db) {
  await begin(db, false);
  const { rows: [dbState] } = await db.query(`SELECT to_regnamespace('billing_catalogue_v1') AS archive`);
  const approval = process.env.CATALOGUE_APPROVAL;
  if (!dbState.archive) {
    check(!approval, "A supplied fingerprint requires a matching recovery archive.");
    return;
  }
  const { rows: completed } = await db.query(`SELECT migration_name FROM "_prisma_migrations"
    WHERE finished_at IS NOT NULL AND rolled_back_at IS NULL AND migration_name=$1`,
    ["20261125000300_default_branch_billing"]);
  if (completed.length && !approval) return;
  check(process.env.VERIFIED === "true", "Keep writers held and confirm the operator checks before branch initialization.");
  const saved = await receipt(db);
  check(saved.approval === approval, "Supply the reviewed recovery fingerprint for this database.");
  const { rows: [proof] } = await db.query(`SELECT
    EXISTS (SELECT FROM "_prisma_migrations" WHERE migration_name=$1 AND id=$2
      AND rolled_back_at IS NOT NULL AND finished_at IS NULL AND applied_steps_count=0 AND checksum=ANY($3)) AS retired,
    EXISTS (SELECT FROM "_prisma_migrations" WHERE migration_name=$1
      AND finished_at IS NOT NULL AND rolled_back_at IS NULL AND checksum=ANY($3)) AS resolved,
    EXISTS (SELECT FROM "_prisma_migrations" WHERE finished_at IS NULL AND rolled_back_at IS NULL) AS failed`,
    [migration, saved.failed_id, [checksum, digest(sql(migration).replace(/\n/g, "\r\n"))]]);
  check(proof.retired && proof.resolved && !proof.failed && await state(db) === "archived",
    "Catalogue recovery is incomplete. Verify migration history.");
  // A supplied fingerprint always binds the endpoint, even after the application
  // has resumed and the live ledger can legitimately differ from the archive.
  if (completed.length) return verifyArchive(db, saved.failed_id, approval);
  const { rows: later } = await db.query(`SELECT migration_name, checksum FROM "_prisma_migrations"
    WHERE rolled_back_at IS NULL AND migration_name >= '202611' ORDER BY migration_name COLLATE "C"`);
  check(later.every((row, i) => row.migration_name === beforeInitialization[i]
    && validChecksum(row.migration_name, row.checksum)), "Unexpected downstream migration history.");
  await checkObligations(db);
  await verifyProjection(db, saved.failed_id, approval, new Set(later.map(row => row.migration_name)));
  console.log("Recovered catalogue verified before branch migration.");
}

async function recover(db, connectionString) {
  check(process.argv.length === 3 && (mode === "inspect" || apply || mode === "before-deploy"), "Unknown recovery command.");
  if (apply) check(process.env.VERIFIED === "true", "Confirm operator verification before recovery.");
  await db.connect();
  await db.query(`SET search_path=public,pg_temp; SET TIME ZONE 'UTC';
    SET lock_timeout='4s'; SET statement_timeout='90s'; SET idle_in_transaction_session_timeout='120s';
    SET row_security=off;`);
  if (mode === "before-deploy") return beforeDeploy(db);
  const { rows: [lock] } = await db.query("SELECT pg_try_advisory_lock(hashtext($1)) AS acquired", [migration]);
  check(lock.acquired, "A recovery is already in progress.");
  await begin(db, apply);
  if (apply) await db.query('LOCK TABLE "_prisma_migrations" IN SHARE ROW EXCLUSIVE MODE');
  const resume = (await state(db)) === "archived";
  const failedId = await history(db, resume);
  await checkObligations(db);
  if (!resume) await preflight(db);
  const approval = await fingerprint(db, failedId, resume);
  if (resume) await verifyProjection(db, failedId, approval);
  if (!apply) {
    await db.query("ROLLBACK");
    console.log(resume ? "Verified archived cutover awaiting Prisma reconciliation." : "Legacy data checks passed.");
    console.log("Recovery fingerprint: " + approval);
    return;
  }
  check(process.env.CATALOGUE_APPROVAL === approval, "Missing or stale approval. Repeat inspection.");
  if (!resume) {
    await saveEvidence(db, approval, failedId);
    await project(db);
    check((await state(db)) === "archived", "Unexpected destination schema.");
    await verifyProjection(db, failedId, approval);
  }
  await db.query("COMMIT");

  // Prisma must use its own connection. Recheck committed rows under writer
  // locks. A crash in this gap is resumable only with the exact archive.
  await begin(db, true);
  await db.query("LOCK TABLE billing_catalogue_v1.evidence, billing_catalogue_v1.receipt IN SHARE MODE");
  check((await state(db)) === "archived" && await history(db, true) === failedId, "Committed state changed.");
  await checkObligations(db);
  await verifyProjection(db, failedId, approval);
  const result = spawnSync(process.execPath, [
    "node_modules/prisma/build/index.js", "migrate", "resolve", "--applied", migration,
  ], {
    env: { ...process.env, DIRECT_URL: connectionString, DATABASE_URL: connectionString },
    windowsHide: true, stdio: "ignore", timeout: 60000,
  });
  check(result.status === 0, "Data committed. Prisma reconciliation needs review. Inspect again before retrying.");
  const { rows } = await db.query(`SELECT migration_name, finished_at, checksum FROM "_prisma_migrations"
    WHERE rolled_back_at IS NULL AND (finished_at IS NULL OR migration_name=$1)`, [migration]);
  check(rows.length === 1 && rows[0].finished_at && validChecksum(migration, rows[0].checksum),
    "Verify the migration receipt privately before continuing.");
  await db.query("COMMIT");
  console.log("Catalogue recovered. Review pending migrations before running the normal deployment.");
}

let db;
try {
  const connectionString = process.env.DIRECT_URL;
  const url = new URL(connectionString);
  check(["postgres:", "postgresql:"].includes(url.protocol) && url.hostname && url.pathname.length > 1
    && [...url.searchParams.keys()].every(key => ["schema", "sslmode", "connect_timeout", "channel_binding"].includes(key))
    && url.searchParams.getAll("schema").every(value => value === "public"), "Expected a direct public-schema PostgreSQL URL.");
  db = new Client({ connectionString, connectionTimeoutMillis: 10000 });
  db.on("error", () => { process.exitCode = 1; });
  await recover(db, connectionString);
} catch (error) {
  // pg and Prisma errors can contain connection details or customer data.
  const code = /^[0-9A-Z]{5}$/.test(error?.code) ? ` (SQLSTATE ${error.code})` : "";
  console.error(error instanceof Stop ? error.message : `Catalogue check failed${code}. Review database logs privately.`);
  process.exitCode = 1;
} finally {
  // Closing a session rolls back any incomplete transaction and releases locks.
  await db?.end().catch(() => {});
}
