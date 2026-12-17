import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const guard = readFileSync(new URL("../../scripts/three-plan-inactive-tests.sql", import.meta.url), "utf8");

// Use only the rehearsal's seeded, disposable pre-cutover database.
export async function checkInactiveTestPreferences(db) {
  const clear = { unverified_inactive_test: false, live_or_unclassified_billing: false };
  const check = async (label, blocker) => {
    const expected = blocker ? { ...clear, [blocker]: true } : clear;
    assert.deepEqual((await db.query(guard)).rows, [expected], label);
  };
  const trial = "unverified_inactive_test";
  const provider = "live_or_unclassified_billing";
  await db.query("BEGIN");
  try {
    await check("ended trial and terminal Test subscription");
    await db.query(`INSERT INTO "OrganizationBillingChange"
      (id,"organizationId","branchId",sequence,"idempotencyKey",type,status,"operationStatus","updatedAt")
      VALUES ('local','org','branch',2,'local-closure','BRANCH_REMOVAL','APPLIED','APPLIED',now())`);
    await check("local branch change without provider evidence");
    for (const [label, sql, blocker] of [
      ["other obsolete choice", `UPDATE "Organization" SET "selectedPostTrialPlan"='AGENT_CONTROL' WHERE id='org'`],
      ["another tenant's Test history", `UPDATE "Organization" SET "selectedPostTrialPlan"='CUSTOM' WHERE id='inactive'`, trial],
      ["active trial", `UPDATE "OwnerTrialGrant" SET status='ACTIVE',"trialEndsAt"=now()+interval '1 day'`, trial],
      ["contradictory trial status", `UPDATE "OwnerTrialGrant" SET "trialEndsAt"=now()+interval '1 day'`, trial],
      ["missing trial end", `UPDATE "OwnerTrialGrant" SET "trialEndsAt"=NULL`, trial],
      ["claimable owner trial", `UPDATE "OwnerTrialGrant" SET status='AVAILABLE',"organizationId"=NULL`, trial],
      ["wrong trial owner", `UPDATE "OwnerTrialGrant" SET "ownerId"='retired'`, trial],
      ["unrelated trial", `UPDATE "OwnerTrialGrant" SET "ownerId"='retired',"organizationId"='inactive',
        status='ACTIVE',"trialEndsAt"=now()+interval '1 day'`],
      ["Live intent", `UPDATE "OrganizationBillingChange" SET "authorizedProviderMode"='LIVE' WHERE id='change'`, provider],
      ["unknown provider mode", `UPDATE "OrganizationBillingChange" SET "providerPaymentId"='unclassified' WHERE id='local'`, provider],
      ["unknown invoice mode", `UPDATE "OrganizationSubscriptionInvoice"
        SET "commercialEvidenceVersion"=NULL,"evidenceConfirmedAt"=NULL,"providerMode"=NULL`, provider],
      ["contradictory catalogue mode", `UPDATE "SaasRazorpayPlan" SET "catalogKey"=replace("catalogKey",'TEST','LIVE')`, provider],
      ["unlinked webhook", `UPDATE "RazorpayWebhookEvent" SET "organizationSubscriptionId"=NULL`, provider],
      ["wrong provider webhook", `UPDATE "RazorpayWebhookEvent" SET "razorpaySubscriptionId"='other'`, provider],
      ["unlinked history", `UPDATE "OrganizationSubscriptionHistory" SET "organizationSubscriptionId"=NULL`, provider],
      ["unclassified audit", `UPDATE "OrganizationBillingChangeAudit" SET "providerSubscriptionId"='unknown'`, provider],
    ]) {
      await db.query("SAVEPOINT preference_case");
      assert.equal((await db.query(sql)).rowCount, 1, label);
      await check(label, blocker);
      await db.query("ROLLBACK TO SAVEPOINT preference_case");
      await db.query("RELEASE SAVEPOINT preference_case");
    }
  } finally {
    await db.query("ROLLBACK");
  }
}
