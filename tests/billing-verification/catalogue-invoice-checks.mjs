import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const obligations = readFileSync(new URL("../../scripts/three-plan-obligations.sql", import.meta.url), "utf8");

// Run only against the rehearsal's disposable, seeded pre-catalogue database.
export async function checkCatalogueInvoices(db) {
  const blocked = async () => (await db.query(obligations)).rows[0].invoice_or_coverage;
  const update = async fields => {
    const result = await db.query(`UPDATE "OrganizationSubscriptionInvoice" SET ${fields} WHERE id='invoice'`);
    assert.equal(result.rowCount, 1);
  };

  await db.query("BEGIN");
  try {
    assert.equal(await blocked(), false, "complete versioned receipt");
    await update('"paymentAmountSubunits"=NULL');
    assert.equal(await blocked(), true, "incomplete versioned payment");

    // Legacy receipts can lack the later capture columns and are outside the
    // versioned evidence constraint. Each scenario starts from one settled row.
    await update(`"commercialEvidenceVersion"=NULL, "evidenceConfirmedAt"=NULL, "commercialIntentChangeId"=NULL,
      "paymentCurrency"=NULL, "paymentStatus"=NULL, "paymentCaptured"=NULL`);
    assert.equal(await blocked(), false, "fully paid legacy receipt");
    const unpaid = `status='expired', "amountPaidSubunits"=0, "paidAt"=NULL, "razorpayPaymentId"=NULL,
      "periodStart"=NULL, "periodEnd"=NULL`;
    for (const [fields, expected] of [
      ['"periodStart"=NULL', true],
      ['"periodEnd"=NULL', true],
      ['"periodStart"="periodEnd"', true],
      ['"periodStart"="periodEnd"+interval \'1 day\'', true],
      ['"periodEnd"=now()+interval \'1 day\'', true],
      ['"paidAt"=NULL', true],
      ['"razorpayPaymentId"=NULL', true],
      ['"amountSubunits"=0, "amountPaidSubunits"=0', true],
      ['"amountPaidSubunits"="amountSubunits"-1', true],
      ['"amountPaidSubunits"="amountSubunits"+1', true],
      ['"paymentAmountSubunits"="amountSubunits"-1, "paymentCurrency"=currency, "paymentStatus"=\'captured\', "paymentCaptured"=true', true],
      [`status='cancelled'`, true],
      [unpaid, false],
      [`${unpaid}, "paymentCaptured"=true`, true],
    ]) {
      await db.query("SAVEPOINT invoice_case");
      await update(fields);
      assert.equal(await blocked(), expected, fields);
      await db.query("ROLLBACK TO SAVEPOINT invoice_case");
      await db.query("RELEASE SAVEPOINT invoice_case");
    }
  } finally {
    await db.query("ROLLBACK");
  }
}
