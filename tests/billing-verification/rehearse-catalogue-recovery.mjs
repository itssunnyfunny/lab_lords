// Run from the checkout root through the shared Windows launcher. Requires the
// local postgres:16-alpine image. No caller-supplied database or provider.
import assert from "node:assert/strict";
import { execFileSync, spawnSync } from "node:child_process";
import { randomBytes } from "node:crypto";
import { copyFileSync, cpSync, mkdirSync, mkdtempSync, readdirSync, realpathSync, rmSync, writeFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { setTimeout as delay } from "node:timers/promises";
import { Client } from "pg";
import { checkCatalogueInvoices } from "./catalogue-invoice-checks.mjs";
import { checkInactiveTestPreferences } from "./catalogue-inactive-checks.mjs";

const root = fileURLToPath(new URL("../../", import.meta.url));
const catalogue = "20261023090000_three_plan_catalogue";
const suffix = randomBytes(10).toString("hex");
const database = "lab_lords_catalogue_" + suffix + "_test";
const name = "lab-lords-catalogue-" + suffix;
const password = randomBytes(32).toString("hex");
const image = "postgres:16-alpine";
const opts = { encoding: "utf8", windowsHide: true, stdio: ["ignore", "pipe", "pipe"], timeout: 120_000 };
const clean = Object.fromEntries(Object.entries(process.env).filter(([key]) =>
  /^(SystemRoot|ComSpec|Path|PATHEXT|WINDIR|USERPROFILE|HOME|APPDATA|LOCALAPPDATA|ProgramFiles|ProgramData|NUMBER_OF_PROCESSORS|PROCESSOR_ARCHITECTURE)$/i.test(key)));
let stage = "checking local Docker context";
let container, db, temporary, docker;
let interrupted = false;
for (const signal of ["SIGINT", "SIGTERM"]) process.on(signal, () => { interrupted = true; });

async function disposableDatabase() {
  assert.equal(resolve(root), process.cwd());
  assert.equal(process.argv.length, 2);
  assert(!/^(preview|production)$/i.test(process.env.VERCEL_ENV || "") && process.env.NODE_ENV !== "production");
  const endpoint = process.env.DOCKER_HOST || execFileSync("docker",
    ["context", "inspect", "--format", "{{.Endpoints.docker.Host}}"], opts).trim();
  assert(/^(?:npipe:\/{4}\.\/pipe\/docker[\w.-]+|unix:\/{3}[^\r\n]+)$/i.test(endpoint.replaceAll("\\", "/")));
  docker = (...args) => execFileSync("docker", ["--host", endpoint, ...args], {
    ...opts, env: { ...clean, POSTGRES_DB: database, POSTGRES_PASSWORD: password },
  }).trim();
  const expectedImage = docker("image", "inspect", image, "--format", "{{.Id}}");
  stage = "starting one disposable PostgreSQL instance";
  container = docker("run", "--detach", "--rm", "--pull", "never", "--name", name,
    "--publish", "127.0.0.1:0:5432", "--env", "POSTGRES_PASSWORD", "--env", "POSTGRES_DB",
    "--tmpfs", "/var/lib/postgresql/data:rw,size=512m", image, "-c", "fsync=off");
  assert(/^[a-f0-9]{64}$/.test(container));
  const inspect = format => docker("inspect", container, "--format", format);
  assert.equal(inspect("{{.Id}} {{.Name}} {{.Image}} {{.State.Running}}"), [container, "/" + name, expectedImage, "true"].join(" "));
  const ports = JSON.parse(inspect("{{json .NetworkSettings.Ports}}"));
  assert.deepEqual(Object.keys(ports), ["5432/tcp"]);
  const bindings = ports["5432/tcp"];
  assert(bindings.length === 1 && bindings[0].HostIp === "127.0.0.1");
  const port = Number(bindings[0].HostPort);
  assert(Number.isInteger(port) && port > 1024 && port < 65536);
  const url = `postgresql://postgres:${password}@127.0.0.1:${port}/${database}`;
  stage = "verifying the fresh database identity";
  for (let attempt = 0; attempt < 60 && !interrupted; attempt++) {
    const client = new Client({ connectionString: url, connectionTimeoutMillis: 1500 });
    try { await client.connect(); } catch { await client.end().catch(() => {}); await delay(500); continue; }
    db = client;
    const { rows } = await db.query(`SELECT current_database() AS name,
      (SELECT count(*)::int FROM information_schema.tables WHERE table_schema='public') AS tables`);
    assert.deepEqual(rows, [{ name: database, tables: 0 }]);
    return url;
  }
  throw new Error(stage);
}

// One owner and branch with a consumed trial. The old PRO price, provider
// identities, invoice, action and original payment terms must remain auditable.
const fixture = `
  BEGIN;
  INSERT INTO "User" (id,email) VALUES ('owner','catalogue@example.test');
  INSERT INTO "Organization" (id,name,"ownerId","selectedPostTrialPlan","billingMutationSequence")
    VALUES ('org','Synthetic library','owner','CUSTOM',1);
  INSERT INTO "Branch" (id,name,"organizationId") VALUES ('branch','Synthetic branch','org');
  INSERT INTO "User" (id,email) VALUES ('retired','retired@example.test');
  INSERT INTO "Organization" (id,name,"ownerId","selectedPostTrialPlan")
    VALUES ('inactive','Old test account','retired','PRO');
  INSERT INTO "Branch" (id,name,"organizationId") VALUES ('oldbranch','Retained','inactive');
  INSERT INTO "OwnerTrialGrant" (id,"ownerId","organizationId",source,status,"trialStartedAt","trialEndsAt","consumedAt")
    VALUES ('trial','owner','org','ONBOARDING','EXPIRED','2024-01-01','2024-01-31','2024-01-31');
  INSERT INTO "SaasRazorpayPlan" (id,"providerMode","catalogKey",plan,amount,"amountSubunits","razorpayPlanId","updatedAt")
    VALUES ('plan','TEST','razorpay-plan:v1:TEST:PRO:INR:49900:monthly:1','PRO',499,49900,'plan_synthetic',now());
  INSERT INTO "RazorpayPlanProvisioning" (id,"catalogKey","providerMode",plan,amount,"amountSubunits",currency,period,
    "interval",status,"razorpayPlanId","updatedAt")
    SELECT 'provision',"catalogKey","providerMode",plan,amount,"amountSubunits",currency,period,"interval",'READY',
      "razorpayPlanId",now() FROM "SaasRazorpayPlan";
  INSERT INTO "BillingOffer" (id,"providerMode",name,plan,"razorpayOfferId","discountType","discountValue","durationType","updatedAt")
    VALUES ('offer','TEST','Synthetic offer','PRO','offer_synthetic','FLAT',100,'SINGLE_USE',now());
  INSERT INTO "OrganizationOfferGrant" (id,"organizationId","billingOfferId",status,"updatedAt")
    VALUES ('grant','org','offer','EXPIRED',now());
  INSERT INTO "OrganizationSubscription" (id,"organizationId","providerMode",plan,amount,"amountSubunits","totalCount",
    "razorpayPlanId","razorpaySubscriptionId",status,"currentStart","currentEnd","paidThrough","endedAt","updatedAt")
    VALUES ('sub','org','TEST','PRO',499,49900,12,'plan_synthetic','sub_synthetic','EXPIRED',
      '2024-02-01','2024-03-01','2024-03-01','2024-03-01',now());
  INSERT INTO "OrganizationBillingChange" (id,"organizationId","organizationSubscriptionId",sequence,"idempotencyKey",type,
    status,"operationStatus","toPlan","toQuantity","appliedAt","updatedAt","commercialIntentVersion",
    "commercialIntentCapturedAt","authorizedProviderMode","authorizedSourceRazorpaySubscriptionId",
    "authorizedRazorpaySubscriptionId","authorizedRazorpayPlanId","authorizedPlan","authorizedQuantity",
    "authorizedUnitAmountSubunits","authorizedGrossAmountSubunits","authorizedExpectedAmountSubunits",
    "authorizedCurrency","authorizedPeriod","authorizedInterval")
    VALUES ('change','org','sub',1,'synthetic-intent','SUBSCRIPTION_AUTHORIZATION','APPLIED','APPLIED','PRO',1,
      '2024-02-01',now(),1,'2024-02-01','TEST','sub_synthetic','sub_synthetic','plan_synthetic','PRO',1,
      49900,49900,49900,'INR','monthly',1);
  INSERT INTO "OrganizationBillingChangeAudit" (id,"organizationId","changeId","dedupeKey","attemptCount",outcome)
    VALUES ('audit','org','change','synthetic-audit',1,'PROVIDER_STATE_ADOPTED');
  INSERT INTO "OrganizationSubscriptionInvoice" (id,"organizationId","organizationSubscriptionId","razorpayInvoiceId",
    "razorpayPaymentId",status,"amountSubunits","amountPaidSubunits","commercialEvidenceVersion","commercialIntentChangeId",
    "providerMode","razorpaySubscriptionId","razorpayPlanId","providerQuantity","paymentAmountSubunits","paymentCurrency",
    "paymentStatus","paymentCaptured","evidenceConfirmedAt","periodStart","periodEnd","paidAt","updatedAt")
    VALUES ('invoice','org','sub','inv_synthetic','pay_synthetic','paid',49900,49900,1,'change',
      'TEST','sub_synthetic','plan_synthetic',1,49900,'INR','captured',TRUE,'2024-02-01','2024-02-01','2024-03-01','2024-02-01',now());
  UPDATE "OrganizationSubscription" SET "currentOrganizationId"='org', "confirmedCommercialIntentChangeId"='change', "lastConfirmedInvoiceId"='inv_synthetic',
    "lastConfirmedPaymentId"='pay_synthetic',"lastPaymentConfirmedAt"='2024-02-01' WHERE id='sub';
  INSERT INTO "OrganizationSubscriptionHistory" (id,"organizationId","organizationSubscriptionId","razorpaySubscriptionId",
    plan,"toStatus",source,"amountSubunits","unitAmountSubunits","totalAmountSubunits",currency,"paidThrough")
    VALUES ('history','org','sub','sub_synthetic','PRO','EXPIRED','SYSTEM',49900,49900,49900,'INR','2024-03-01');
  INSERT INTO "BillingProviderAction" (id,"organizationId","changeId","actionKey","providerMode",purpose,
    "requestHash",request,status,"dispatchToken","respondedAt",response)
    VALUES ('action','org','change','change:CREATE','TEST','CREATE',repeat('a',64),
      '{"plan":"PRO","quantity":1}','CONFIRMED','synthetic-dispatch','2024-02-01','{"id":"sub_synthetic"}');
  INSERT INTO "RazorpayWebhookEvent" (id,"eventId",event,"organizationId","organizationSubscriptionId","razorpaySubscriptionId","payloadHash","processedAt")
    VALUES ('event','evt_synthetic','subscription.expired','org','sub','sub_synthetic',repeat('b',64),'2024-03-01');
  COMMIT;`;

const tables = ["Organization", "OwnerTrialGrant", "SaasRazorpayPlan", "RazorpayPlanProvisioning", "BillingOffer",
  "OrganizationOfferGrant", "OrganizationSubscription", "OrganizationBillingChange", "OrganizationBillingChangeAudit",
  "OrganizationSubscriptionInvoice", "OrganizationSubscriptionHistory", "BillingProviderAction", "RazorpayWebhookEvent"];
const query = async (sql, params) => (await db.query(sql, params)).rows;
const history = () => query('SELECT to_jsonb(m) AS migration FROM "_prisma_migrations" m ORDER BY id');
const applied = async () => (await query(`SELECT migration_name FROM "_prisma_migrations"
  WHERE finished_at IS NOT NULL AND rolled_back_at IS NULL ORDER BY migration_name COLLATE "C"`)).map(r => r.migration_name);

async function snapshot() {
  const rows = [];
  for (const table of tables) {
    const fields = table === "Organization" ? 'id,"ownerId","selectedPostTrialPlan"' : "*";
    const result = await query(`SELECT '${table}' AS table_name, id AS row_id, to_jsonb(t) AS original
      FROM (SELECT ${fields} FROM "${table}") t ORDER BY id`);
    assert.equal(result.length, table === "Organization" ? 2 : 1);
    rows.push(...result);
  }
  return rows;
}

async function verifyEvidence(before) {
  stage = "checking private evidence against all original rows";
  const archive = await query("SELECT table_name,row_id,original FROM billing_catalogue_v1.evidence");
  assert.equal(archive.length, before.length);
  const live = await snapshot();
  for (const row of before) {
    const match = other => other.table_name === row.table_name && other.row_id === row.row_id;
    stage = "checking archived " + row.table_name;
    assert.deepEqual(archive.find(match), row);
    stage = "checking retained " + row.table_name;
    const current = live.find(match).original;
    for (const [field, value] of Object.entries(row.original)) {
      const plan = ["plan", "fromPlan", "toPlan", "authorizedPlan", "selectedPostTrialPlan"].includes(field);
      const retired = field === "active" && ["SaasRazorpayPlan", "BillingOffer"].includes(row.table_name);
      const clear = field === "currentOrganizationId" || (field === "selectedPostTrialPlan" && value === "CUSTOM");
      assert.deepEqual(current[field], clear ? null : retired ? false : plan && value === "PRO" ? "STANDARD" : value);
    }
    assert.equal(current.agreementBranchId ?? null, null);
  }
}

async function rehearse(url) {
  stage = "preparing a private copy of workflow 26's migration set";
  const source = resolve("prisma/migrations");
  const migrations = readdirSync(source, { withFileTypes: true }).filter(d => d.isDirectory()).map(d => d.name).sort();
  // Main had already received both October 24 migrations before the October 23 cutover landed.
  const prior = migrations.filter(m => m < "202611" && m !== catalogue);
  assert.equal(prior.length, 56);
  assert(prior.includes("20261024133000_membership_cancellation") && migrations.includes(catalogue));
  mkdirSync("test-results", { recursive: true });
  temporary = mkdtempSync(resolve("test-results/catalogue-"));
  const copies = join(temporary, "migrations");
  mkdirSync(copies);
  const copy = name => {
    mkdirSync(join(copies, name));
    copyFileSync(join(source, name, "migration.sql"), join(copies, name, "migration.sql"));
  };
  prior.forEach(copy);
  copyFileSync(join(source, "migration_lock.toml"), join(copies, "migration_lock.toml"));
  copyFileSync("prisma/schema.prisma", join(temporary, "schema.prisma"));
  const config = join(temporary, "prisma.config.mjs");
  writeFileSync(config, `export default { schema:"schema.prisma", migrations:{path:"migrations"},
    datasource:{url:process.env.DIRECT_URL} };`);
  const env = { ...clean, TEMP: temporary, TMP: temporary, TMPDIR: temporary, NODE_ENV: "test",
    DOTENV_CONFIG_PATH: join(temporary, ".env"), CHECKPOINT_DISABLE: "1", NO_COLOR: "1", DIRECT_URL: url };
  function run(args, expected = 0, extra = {}, cwd = root) {
    assert(!interrupted);
    const child = spawnSync(process.execPath, args, { ...opts, cwd, env: { ...env, ...extra } });
    if (child.error || child.status !== expected) {
      const reason = child.stderr?.match(/SQLSTATE [A-Z0-9]{5}|\bP\d{4}\b|[A-Za-z ]{1,40}(?:mismatch|failed|needs review|not match|count|not allowed|changed|history)\b|Reconcile before recovery: [a-z_, ]+/i);
      if (reason) stage += " (" + reason[0] + ")";
      throw new Error(stage);
    }
    return child.stdout + "\n" + child.stderr;
  }
  const deploy = expected => run(["node_modules/prisma/build/index.js", "migrate", "deploy", "--config", config], expected);
  const rolledBack = name => run(["node_modules/prisma/build/index.js", "migrate", "resolve", "--rolled-back", name, "--config", config]);
  const inspect = expected => run(["scripts/recover-three-plan.mjs", "inspect"], expected);
  const recover = (approval, expected) => run(["scripts/recover-three-plan.mjs", "recover"], expected, { CATALOGUE_APPROVAL: approval, VERIFIED: "true" });
  const checkDeploy = (approval, expected) => run(["scripts/recover-three-plan.mjs", "before-deploy"], expected,
    approval ? { CATALOGUE_APPROVAL: approval, VERIFIED: "true" } : {});
  stage = "checking an ordinary new deployment";
  checkDeploy();
  assert.match(checkDeploy("a".repeat(64), 1), /matching recovery archive/);
  stage = "deploying the previous migration set";
  deploy();
  assert.deepEqual(await applied(), prior);
  stage = "seeding isolated historical billing evidence";
  await db.query(fixture);
  stage = "checking unclassified and active test accounts";
  await checkInactiveTestPreferences(db);
  stage = "checking incomplete and contradictory invoice evidence";
  await checkCatalogueInvoices(db);
  const before = await snapshot();
  const trial = await query('SELECT to_jsonb(t) AS original FROM "OwnerTrialGrant" t');
  copy(catalogue);
  const downstream = migrations.filter(m => !prior.includes(m) && m !== catalogue);

  stage = "reproducing the guarded failure and Prisma P3009";
  assert(deploy(1).includes(catalogue));
  assert(deploy(1).includes("P3009"));
  const unfinished = () => query(`SELECT migration_name FROM "_prisma_migrations"
    WHERE finished_at IS NULL AND rolled_back_at IS NULL`);
  assert.deepEqual(await unfinished(), [{ migration_name: catalogue }]);
  assert.deepEqual(await snapshot(), before);
  const failed = await history();
  stage = "requiring explicit test-only approval for an obsolete preference";
  assert.match(inspect(1), /Unsupported legacy plan in Organization/);
  env.RETIRE_INACTIVE_TEST_SELECTIONS = "true";
  stage = "inspecting the failed catalogue";
  const fingerprint = inspect().match(/^Recovery fingerprint: ([0-9a-f]{64})\s*$/m)?.[1];
  assert(fingerprint);
  stage = "rejecting a supplied fingerprint on a database without a recovery archive";
  assert.match(checkDeploy(fingerprint, 1), /matching recovery archive/);
  stage = "binding an approval to one database even when the other is a copy";
  // Both names are generated locally in this rehearsal's private container.
  // A clone shares the billing identity, failed migration ID and all row data.
  const cloneName = database + "_copy";
  await db.query(`CREATE DATABASE "${cloneName}" TEMPLATE "${database}"`);
  const cloneUrl = new URL(url);
  cloneUrl.pathname = "/" + cloneName;
  const onClone = (command, approval, expected = 0) => run(["scripts/recover-three-plan.mjs", command], expected,
    { DIRECT_URL: cloneUrl.href, CATALOGUE_APPROVAL: approval ?? "", VERIFIED: "true" });
  assert.match(onClone("before-deploy", fingerprint, 1), /matching recovery archive/);
  const other = onClone("inspect").match(/^Recovery fingerprint: ([0-9a-f]{64})\s*$/m)?.[1];
  assert(other && other !== fingerprint);
  assert.match(onClone("recover", fingerprint, 1), /stale approval/);
  stage = "checking uninterrupted Prisma resolution on the copy";
  onClone("recover", other);
  onClone("before-deploy", fingerprint, 1);
  onClone("before-deploy", other);
  stage = "rejecting an approval without independent operator confirmation";
  assert.match(run(["scripts/recover-three-plan.mjs", "recover"], 1, { CATALOGUE_APPROVAL: fingerprint }), /Confirm operator verification/);
  for (const [blocker, introduce, restore] of [
    ["active subscription", `UPDATE "OrganizationSubscription" SET status='ACTIVE'`,
      `UPDATE "OrganizationSubscription" SET status='EXPIRED'`],
    ["future coverage", `UPDATE "OrganizationSubscription" SET "paidThrough"=now()+interval '1 day'`,
      `UPDATE "OrganizationSubscription" SET "paidThrough"='2024-03-01'`],
    ["unknown provider outcome", `UPDATE "BillingProviderAction" SET status='UNKNOWN'`,
      `UPDATE "BillingProviderAction" SET status='CONFIRMED'`],
    ["active trial", `UPDATE "OwnerTrialGrant" SET "trialEndsAt"=now()+interval '1 day'`,
      `UPDATE "OwnerTrialGrant" SET "trialEndsAt"='2024-01-31'`],
    ["unclassified processed webhook", `UPDATE "RazorpayWebhookEvent" SET "razorpaySubscriptionId"=NULL`,
      `UPDATE "RazorpayWebhookEvent" SET "razorpaySubscriptionId"='sub_synthetic'`],
    ["live evidence", `UPDATE "BillingOffer" SET "providerMode"='LIVE'`,
      `UPDATE "BillingOffer" SET "providerMode"='TEST'`],
    ["unprocessed webhook", `UPDATE "RazorpayWebhookEvent" SET "processedAt"=NULL`,
      `UPDATE "RazorpayWebhookEvent" SET "processedAt"='2024-03-01'`],
  ]) {
    stage = "checking refusal with " + blocker;
    await db.query(introduce);
    const blocked = await snapshot();
    inspect(1);
    recover(fingerprint, 1);
    assert.deepEqual(await history(), failed);
    assert.deepEqual(await snapshot(), blocked);
    await db.query(restore);
  }
  stage = "rejecting stale approvals even when the new evidence is otherwise eligible";
  await db.query(`UPDATE "OwnerTrialGrant" SET "grantedAt"="grantedAt"+interval '1 day'`);
  assert.match(recover(fingerprint, 1), /stale approval/);
  await db.query(`UPDATE "OwnerTrialGrant" SET "grantedAt"="grantedAt"-interval '1 day'`);
  await db.query(`UPDATE "BillingOffer" SET priority=priority+1`);
  assert.match(recover(fingerprint, 1), /stale approval/);
  await db.query(`UPDATE "BillingOffer" SET priority=priority-1`);
  stage = "rejecting the wrong fingerprint";
  recover((fingerprint[0] === "0" ? "1" : "0") + fingerprint.slice(1), 1);
  assert.deepEqual(await history(), failed);
  assert.deepEqual(await snapshot(), before);
  assert.equal((await query("SELECT to_regnamespace('billing_catalogue_v1') AS archive"))[0].archive, null);

  stage = "rolling back an unexpected failure during projection";
  await db.query(`ALTER TABLE "BillingOffer" ADD CONSTRAINT block_retirement CHECK (active)`);
  assert.match(recover(fingerprint, 1), /SQLSTATE 23514/);
  assert.deepEqual(await history(), failed);
  assert.deepEqual(await snapshot(), before);
  assert.equal((await query("SELECT to_regnamespace('billing_catalogue_v1') AS archive"))[0].archive, null);
  await db.query(`ALTER TABLE "BillingOffer" DROP CONSTRAINT block_retirement`);

  stage = "simulating a lost Prisma process after the archive transaction committed";
  // This private copy deliberately has no Prisma executable. No production bypass switch.
  cpSync(copies, join(temporary, "prisma/migrations"), { recursive: true });
  mkdirSync(join(temporary, "scripts"));
  for (const file of ["recover-three-plan.mjs", "three-plan-obligations.sql", "three-plan-inactive-tests.sql"]) {
    copyFileSync(join("scripts", file), join(temporary, "scripts", file));
  }
  assert.match(run(["scripts/recover-three-plan.mjs", "recover"], 1,
    { CATALOGUE_APPROVAL: fingerprint, VERIFIED: "true" }, temporary), /Data committed/);
  assert.deepEqual(await history(), failed);
  await verifyEvidence(before);
  assert.match(checkDeploy(fingerprint, 1), /incomplete/);
  assert(inspect().includes(fingerprint));
  stage = "resuming after Prisma retired the failure but before it recorded success";
  rolledBack(catalogue);
  assert.deepEqual(await unfinished(), []);
  assert.deepEqual(await applied(), prior);
  assert.match(checkDeploy(fingerprint, 1), /incomplete/);
  assert(inspect().includes(fingerprint));
  recover("0".repeat(64), 1);
  await verifyEvidence(before);
  recover(fingerprint);
  assert.deepEqual(await unfinished(), []);
  assert.deepEqual(await applied(), [...prior, catalogue].sort());
  await verifyEvidence(before);
  stage = "checking archive immutability and preventing a second recovery";
  await assert.rejects(db.query("UPDATE billing_catalogue_v1.evidence SET original='{}'"), /immutable/);
  await assert.rejects(db.query("TRUNCATE billing_catalogue_v1.evidence"), /immutable/);
  const resolved = await history();
  recover(fingerprint, 1);
  assert.deepEqual(await history(), resolved);
  stage = "checking for intervening writes before initializing branches";
  checkDeploy(null, 1);
  await db.query(`UPDATE "BillingOffer" SET priority=priority+1`);
  assert.match(checkDeploy(fingerprint, 1), /Evidence mismatch/);
  await db.query(`UPDATE "BillingOffer" SET priority=priority-1`);
  assert.match(checkDeploy(fingerprint), /Recovered catalogue verified/);
  stage = "pausing after the trial, enrollment and branch agreement schema migrations";
  downstream.slice(0, 3).forEach(copy);
  deploy();
  checkDeploy(fingerprint);
  await db.query(`INSERT INTO "BranchBillingAgreement" ("branchId","organizationId","selectedPlan") VALUES ('branch','org','BASIC')`);
  assert.match(checkDeploy(fingerprint, 1), /Unexpected agreements/);
  await db.query(`DELETE FROM "BranchBillingAgreement" WHERE "branchId"='branch'`);
  await db.query(`UPDATE "OwnerTrialGrant" SET "trialPlan"='BASIC'`);
  assert.match(checkDeploy(fingerprint, 1), /Evidence mismatch in OwnerTrialGrant/);
  await db.query(`UPDATE "OwnerTrialGrant" SET "trialPlan"='STANDARD'`);
  stage = "interrupting the transactional coverage migration before branch initialization";
  const coverage = "20261125000200_preserve_aggregate_coverage";
  assert.equal(downstream[3], coverage);
  copy(coverage);
  await db.query(`CREATE FUNCTION interrupt_coverage() RETURNS event_trigger LANGUAGE plpgsql AS $$
    BEGIN RAISE EXCEPTION 'synthetic transaction interruption'; END $$;
    CREATE EVENT TRIGGER interrupt_coverage ON ddl_command_end WHEN TAG IN ('ALTER TABLE')
    EXECUTE FUNCTION interrupt_coverage();`);
  assert(deploy(1).includes(coverage));
  assert.deepEqual(await unfinished(), [{ migration_name: coverage }]);
  assert.match(checkDeploy(fingerprint, 1), /incomplete/);
  await db.query("DROP EVENT TRIGGER interrupt_coverage; DROP FUNCTION interrupt_coverage()");
  stage = "proving rollback before retiring only the failed downstream receipt";
  assert.deepEqual(await query(`SELECT 1 FROM information_schema.columns WHERE table_schema='public'
    AND table_name='BranchBillingAgreement' AND column_name IN ('legacyCoverageSubscriptionId','legacyCoverageEndsAt')`), []);
  assert.deepEqual(await query(`SELECT 1 FROM pg_constraint
      WHERE conrelid='"BranchBillingAgreement"'::regclass AND conname LIKE 'BranchBillingAgreement_legacy%'
    UNION ALL SELECT 1 FROM pg_trigger WHERE tgrelid='"BranchBillingAgreement"'::regclass
      AND tgname='billing_carried_coverage'
    UNION ALL SELECT 1 WHERE to_regprocedure('public.billing_check_carried_coverage()') IS NOT NULL
    UNION ALL SELECT 1 FROM "BranchBillingAgreement"`), []);
  await verifyEvidence(before);
  rolledBack(coverage);
  checkDeploy(fingerprint);
  deploy();
  checkDeploy(fingerprint);
  stage = "deploying later migrations and checking idempotency";
  downstream.slice(4).forEach(copy);
  deploy();
  assert.deepEqual(await applied(), migrations);
  const completed = await history();
  checkDeploy();
  checkDeploy(fingerprint);
  checkDeploy("0".repeat(64), 1);
  deploy();
  assert.deepEqual(await history(), completed);
  assert.deepEqual(await unfinished(), []);
  await verifyEvidence(before);
  stage = "checking trial, owner and branch after deployment";
  assert.deepEqual(await query(`SELECT to_jsonb(t)-'trialPlan' AS original FROM "OwnerTrialGrant" t
    WHERE "trialPlan"='STANDARD'`), trial);
  assert.deepEqual(await query(`SELECT a."selectedPlan" FROM "BranchBillingAgreement" a
    JOIN "Organization" o ON a."organizationId"=o.id JOIN "User" u ON o."ownerId"=u.id
    JOIN "Branch" b ON b."organizationId"=o.id AND b.id=a."branchId"
    WHERE u.id='owner' AND o.id='org' AND b.id='branch' AND o."billingModelVersion"='BRANCH_V3'`),
  [{ selectedPlan: "BASIC" }]);
  assert.deepEqual(await query(`SELECT "selectedPlan" FROM "BranchBillingAgreement" WHERE "branchId"='oldbranch'`),
    [{ selectedPlan: "STANDARD" }]);
  console.log(`Passed Prisma P3009 recovery with ${before.length} archived rows, inactive trial and preference, rollback and safety checks, ${migrations.length - prior.length - 1} subsequent migrations and a repeat deploy.`);
}

try {
  await rehearse(await disposableDatabase());
} catch (error) {
  // Never emit process output, connection settings or row contents on failure.
  const code = /^[A-Z0-9]{5}$/.test(error?.code) ? " (" + error.code + ")" : "";
  const location = error?.stack?.match(/(?:rehearse-catalogue-recovery|catalogue-inactive-checks|catalogue-invoice-checks)\.mjs:\d+:\d+/g)?.slice(0, 2).join(", ");
  console.error("Rehearsal failed while " + stage + code + (location ? " at " + location : ""));
  process.exitCode = 1;
} finally {
  await db?.end().catch(() => {});
  if (container && /^[a-f0-9]{64}$/.test(container)) {
    try {
      assert.equal(docker("inspect", container, "--format", "{{.Id}} {{.Name}}"), container + " /" + name);
      docker("stop", container);
    } catch {
      console.error("Could not confirm removal of this rehearsal's container " + name);
      process.exitCode = 1;
    }
  }
  if (temporary) {
    assert.equal(dirname(realpathSync(temporary)), realpathSync("test-results"));
    assert.equal(realpathSync(temporary), temporary);
    rmSync(temporary, { recursive: true });
  }
}
