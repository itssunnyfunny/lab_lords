import { describe, expect, it, vi } from "vitest";
import {
  getBillingProcessingCopy,
  isBillingOperationTerminal,
  preferProviderConfirmedOperation,
  reconcileWithCooldown,
  type ProcessingReconcileGate,
} from "@/components/billing/BillingProcessingContent";
import type { BillingOperationDto } from "@/lib/api/billing";

function operation(
  operationStatus: BillingOperationDto["operationStatus"]
): BillingOperationDto {
  return {
    id: "change_123",
    organizationId: "org_123",
    type: "SUBSCRIPTION_AUTHORIZATION",
    queueStatus: operationStatus === "APPLIED" ? "APPLIED" : "AWAITING_PAYMENT",
    operationStatus,
    returnPath: "/org/org_123/settings#billing",
    confirmationDeadlineAt: null,
    failureCategory: null,
    failureCode: null,
    providerPaymentId: null,
    message: null,
    effectiveAt: null,
    createdAt: "2026-08-07T10:00:00.000Z",
    updatedAt: "2026-08-07T10:00:00.000Z",
  };
}

function gate(): ProcessingReconcileGate {
  return { key: "", nextAllowedAt: 0, inFlight: null };
}

describe("billing processing reconciliation", () => {
  it("explains why old Pro checkout links cannot be retried without hiding confirmed results", () => {
    expect(getBillingProcessingCopy({ ...operation("CHECKOUT_OPEN"), checkoutUnavailable: true }, false).body)
      .toContain("once your previous billing request is resolved");
    for (const candidateCancellation of ["CHECK", "RETRY"] as const) {
      expect(getBillingProcessingCopy({ ...operation("FAILED"), checkoutUnavailable: true, candidateCancellation }, false).body)
        .toContain("replacement mandate");
    }
    for (const state of ["ABANDONED", "DECLINED", "FAILED"] as const) {
      expect(getBillingProcessingCopy({ ...operation(state), checkoutUnavailable: true }, false).body).toBe("Pro is coming soon. Choose Basic or Standard.");
    }
    expect(getBillingProcessingCopy({ ...operation("APPLIED"), checkoutUnavailable: true }, false).title).toBe("Billing update confirmed");
  });

  it("offers an overdue recovery only when the server still allows payment on that mandate", () => {
    const pending = { ...operation("AWAITING_PROVIDER_CONFIRMATION"), confirmationDeadlineAt: "2026-08-07T10:15:00Z" };
    expect(getBillingProcessingCopy(pending, true).title).toBe("Confirmation is taking longer than usual");
    expect(getBillingProcessingCopy({ ...pending, canResumePaymentRecovery: true }, true).title).toBe("Payment recovery");
    expect(getBillingProcessingCopy({ ...pending, canResumePaymentRecovery: true }, true, true).body).toContain("Try again shortly");
    expect(getBillingProcessingCopy({ ...operation("FAILED"), canResumePaymentRecovery: false }, true).title).toBe("Payment recovery ended");
    expect(getBillingProcessingCopy({ ...operation("APPLIED"), canResumePaymentRecovery: false }, true, true).title).toBe("Billing update confirmed");
  });
  it.each(["SCHEDULED", "FAILED"] as const)("treats a held %s source cancellation as recoverable and orders later evidence", status => {
    const prior = operation("SCHEDULED");
    const held = { ...operation(status), failureCategory: "MANUAL_REVIEW_REQUIRED",
      failureCode: "SOURCE_CANCELLATION_OUTCOME_UNKNOWN", updatedAt: "2026-08-07T11:00:00.000Z" };
    const resolved = { ...prior, updatedAt: "2026-08-07T12:00:00.000Z" };
    expect(getBillingProcessingCopy(held, false).title).toBe("Checking the previous subscription");
    expect(preferProviderConfirmedOperation(prior, held)).toBe(held);
    expect(preferProviderConfirmedOperation(held, prior)).toBe(held);
    expect(preferProviderConfirmedOperation(held, resolved)).toBe(resolved);
    expect(preferProviderConfirmedOperation(resolved, held)).toBe(resolved);
  });
  it("keeps a payment review actionable until the original receipt gains confirmed evidence", () => {
    const stale = operation("AWAITING_PROVIDER_CONFIRMATION");
    const held = { ...operation("FAILED"), canResumePaymentRecovery: false, requiresPaymentRecoveryReview: true as const,
      failureCategory: "MANUAL_REVIEW_REQUIRED", updatedAt: "2026-08-07T11:00:00.000Z" };
    const resolved = { ...operation("APPLIED"), updatedAt: "2026-08-07T12:00:00.000Z" };
    expect(getBillingProcessingCopy(held, true, true).title).toBe("Payment confirmation requires review");
    expect(preferProviderConfirmedOperation(held, stale)).toBe(held);
    expect(preferProviderConfirmedOperation(held, resolved)).toBe(resolved);
    expect(preferProviderConfirmedOperation(resolved, held)).toBe(resolved);
  });
  it("keeps provider-confirmed success when a stale failure arrives later", () => {
    const applied = operation("APPLIED");
    const failed = operation("FAILED");

    expect(preferProviderConfirmedOperation(failed, applied)).toBe(applied);
    expect(preferProviderConfirmedOperation(applied, failed)).toBe(applied);
  });

  it("treats all success and failure outcomes as terminal", () => {
    expect(["APPLIED", "SCHEDULED", "ABANDONED", "DECLINED", "FAILED"]
      .every(status => isBillingOperationTerminal(status as BillingOperationDto["operationStatus"])))
      .toBe(true);
    expect(isBillingOperationTerminal("VERIFYING")).toBe(false);
    expect(isBillingOperationTerminal("AWAITING_PROVIDER_CONFIRMATION")).toBe(false);
  });

  it("does not let a stale verifying response replace a terminal decline", () => {
    const declined = operation("DECLINED");
    const verifying = operation("VERIFYING");

    expect(preferProviderConfirmedOperation(declined, verifying)).toBe(declined);
    expect(preferProviderConfirmedOperation(declined, operation("APPLIED")).operationStatus).toBe("APPLIED");
  });

  it("accepts a reopened owner retry without weakening stale-poll or confirmed-success protection", () => {
    const declined = operation("DECLINED");
    const reopened = operation("CHECKOUT_OPEN");
    expect(preferProviderConfirmedOperation(declined, reopened)).toBe(declined);
    expect(preferProviderConfirmedOperation(declined, reopened, true)).toBe(reopened);
    expect(preferProviderConfirmedOperation(declined, { ...reopened, id: "other-change" }, true)).toBe(declined);
    const applied = operation("APPLIED");
    expect(preferProviderConfirmedOperation(applied, reopened, true)).toBe(applied);
    expect(preferProviderConfirmedOperation(declined, operation("VERIFYING"), true)).toBe(declined);
  });

  it("offers a declined customer another recurring payment method", () => {
    const copy = getBillingProcessingCopy(operation("DECLINED"), false);

    expect(copy.body).toContain("supported recurring payment method");
    expect(copy.body.toLowerCase()).not.toContain("card");
  });

  it("limits reconciliation to one request per ten-second window", async () => {
    const reconcile = vi.fn().mockResolvedValue(undefined);
    const state = gate();

    await reconcileWithCooldown(state, "org_123:change_123", reconcile, 1_000);
    await reconcileWithCooldown(state, "org_123:change_123", reconcile, 5_000);
    await reconcileWithCooldown(state, "org_123:change_123", reconcile, 11_000);

    expect(reconcile).toHaveBeenCalledTimes(2);
  });

  it("shares an in-flight reconciliation instead of starting a duplicate", async () => {
    let complete: (() => void) | undefined;
    const reconcile = vi.fn(() => new Promise<void>(resolve => { complete = resolve; }));
    const state = gate();

    const first = reconcileWithCooldown(state, "org_123:change_123", reconcile, 1_000);
    const duplicate = reconcileWithCooldown(state, "org_123:change_123", reconcile, 1_000);
    await Promise.resolve();

    expect(reconcile).toHaveBeenCalledOnce();
    complete?.();
    await Promise.all([first, duplicate]);
  });
});
