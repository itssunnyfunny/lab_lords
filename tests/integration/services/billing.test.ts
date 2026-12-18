import { afterAll, afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { withOwnerBillingScope } from "@/services/billingAgreementScope.service";
import { BillingService } from "@/services/billing.service";
import { BillingDeadlineService } from "@/services/billingDeadline.service";
import { BillingReconciliationService } from "@/services/billingReconciliation.service";
import { EntitlementService } from "@/services/entitlement.service";
import { BranchService } from "@/services/branch.service";
import { BillingManualReviewRequiredError } from "@/lib/billingErrors";
import { getBillingPlan } from "@/lib/billingPlans";
import { OrganizationAccessNotFoundError } from "@/lib/organizationErrors";
import {
  hmacSha256Hex,
  RazorpayApiError,
  setRazorpayClientForTests,
  sha256Hex,
  type RazorpayApiClient,
  type RazorpayPlanCatalogApiClient,
} from "@/lib/razorpay";
import { createBranch, createOrg, createSaasSubscription, createUser } from "@/tests/factories";
import { disconnectDatabase, resetDatabase, testPrisma } from "@/tests/setup/db";

// Reproduce an already-issued intent with the fake provider. Restore the
// shipping catalogue before checking callbacks, settlement and recovery.
async function issueBeforeProHold<T>(issue: () => Promise<T>) {
  const pro = getBillingPlan("PRO")!;
  const previous = { active: pro.active, comingSoon: pro.comingSoon };
  try {
    Object.assign(pro, { active: true, comingSoon: false });
    return await issue();
  } finally {
    Object.assign(pro, previous);
  }
}

function createFakeRazorpayClient() {
  const client: RazorpayPlanCatalogApiClient = {
    createOrder: vi.fn(async () => {
      throw new Error("Orders are not used by SaaS billing tests");
    }),
    fetchPayment: vi.fn(async (paymentId: string) => ({
      id: paymentId,
      entity: "payment" as const,
      amount: 9900,
      currency: "INR",
      status: "captured",
      order_id: null,
      subscription_id: "sub_basic",
      method: "card",
      captured: true,
    })),
    fetchOrderPayments: vi.fn(async () => ({ entity: "collection" as const, count: 0, items: [] })),
    capturePayment: vi.fn(async (paymentId: string) => ({
      id: paymentId,
      entity: "payment" as const,
      amount: 9900,
      currency: "INR",
      status: "captured",
      order_id: null,
      captured: true,
    })),
    createPlan: vi.fn(async input => ({
      id: `plan_${input.notes.plan.toLowerCase()}`,
      entity: "plan" as const,
      interval: input.interval,
      period: input.period,
      item: {
        amount: input.item.amount,
        currency: input.item.currency,
        name: input.item.name,
        description: input.item.description,
      },
    })),
    fetchPlan: vi.fn(async planId => {
      const plan = planId.includes("pro") ? "PRO" : planId.includes("standard") ? "STANDARD" : "BASIC";
      return {
        id: planId,
        entity: "plan" as const,
        interval: 1,
        period: "monthly",
        item: {
          amount: plan === "PRO" ? 49900 : plan === "STANDARD" ? 29900 : 9900,
          currency: "INR",
          name: `Lab Lords ${plan}`,
        },
      };
    }),
    listPlans: vi.fn(async () => ({
      entity: "collection" as const,
      count: 0,
      items: [],
    })),
    createSubscription: vi.fn(async input => ({
      id: `sub_${input.notes.plan.toLowerCase()}`,
      entity: "subscription" as const,
      plan_id: input.plan_id,
      customer_id: "cust_test",
      status: "created",
      total_count: input.total_count,
      quantity: input.quantity,
      paid_count: 0,
      remaining_count: input.total_count,
      start_at: input.start_at ?? null,
      expire_by: input.expire_by ?? null,
      offer_id: input.offer_id ?? null,
      current_start: null,
      current_end: null,
      charge_at: null,
      ended_at: null,
      notes: input.notes,
    })),
    fetchSubscription: vi.fn(async (subscriptionId: string) => ({
      id: subscriptionId,
      entity: "subscription" as const,
      plan_id: "plan_basic",
      customer_id: "cust_test",
      status: "active",
      total_count: 120,
      quantity: 1,
      paid_count: 1,
      remaining_count: 119,
      current_start: 1767225600,
      current_end: 1769904000,
      charge_at: 1769904000,
      ended_at: null,
      offer_id: null,
    })),
    listSubscriptions: vi.fn(async () => ({
      entity: "collection" as const,
      count: 0,
      items: [],
    })),
    updateSubscription: vi.fn(async (subscriptionId, input) => ({
      id: subscriptionId,
      entity: "subscription" as const,
      plan_id: input.plan_id ?? "plan_basic",
      status: "active",
      total_count: 120,
      quantity: input.quantity ?? 1,
      current_start: 1767225600,
      current_end: 1769904000,
      charge_at: 1769904000,
      start_at: input.start_at ?? null,
    })),
    cancelScheduledChanges: vi.fn(async subscriptionId => ({
      id: subscriptionId,
      entity: "subscription" as const,
      plan_id: "plan_basic",
      status: "active",
      total_count: 120,
      quantity: 1,
      has_scheduled_changes: false,
    })),
    fetchSubscriptionInvoices: vi.fn(async () => ({
      entity: "collection" as const,
      count: 0,
      items: [],
    })),
    cancelSubscription: vi.fn(async (subscriptionId, input) => ({
      id: subscriptionId,
      entity: "subscription" as const,
      plan_id: "plan_basic",
      customer_id: "cust_test",
      status: input.cancel_at_cycle_end ? "active" : "cancelled",
      quantity: 1,
      total_count: 120,
      current_end: input.cancel_at_cycle_end ? 1769904000 : null,
      ended_at: input.cancel_at_cycle_end ? null : 1767225600,
      has_scheduled_changes: input.cancel_at_cycle_end,
      change_scheduled_at: input.cancel_at_cycle_end ? 1769904000 : null,
    })),
  };

  return client;
}

function providerSubscriptionForCreate(
  input: Parameters<RazorpayApiClient["createSubscription"]>[0],
  id: string,
  overrides: Partial<Awaited<ReturnType<RazorpayApiClient["createSubscription"]>>> = {}
) {
  return {
    id,
    entity: "subscription" as const,
    plan_id: input.plan_id,
    customer_id: "cust_test",
    status: "created",
    total_count: input.total_count,
    quantity: input.quantity,
    paid_count: 0,
    remaining_count: input.total_count,
    start_at: input.start_at ?? null,
    expire_by: input.expire_by ?? null,
    offer_id: input.offer_id ?? null,
    notes: input.notes,
    ...overrides,
  };
}

function exactBasicAuthorizationIntent(capturedAt = new Date()) {
  return {
    commercialIntentVersion: 1,
    commercialIntentCapturedAt: capturedAt,
    authorizedProviderMode: "TEST" as const,
    authorizedSourceRazorpaySubscriptionId: "sub_basic",
    authorizedRazorpaySubscriptionId: "sub_basic",
    authorizedSourceRazorpayPlanId: "plan_basic",
    authorizedRazorpayPlanId: "plan_basic",
    authorizedPlan: "BASIC" as const,
    authorizedQuantity: 1,
    authorizedRazorpayOfferId: null,
    authorizedUnitAmountSubunits: 9900,
    authorizedGrossAmountSubunits: 9900,
    authorizedExpectedAmountSubunits: 9900,
    authorizedOfferValidThroughPaidCount: null,
    authorizedCurrency: "INR",
    authorizedPeriod: "monthly",
    authorizedInterval: 1,
  };
}

function deferred() {
  let resolve!: () => void;
  const promise = new Promise<void>(settle => {
    resolve = settle;
  });
  return { promise, resolve };
}

function subscriptionActivatedWebhookBody() {
  return JSON.stringify({
    event: "subscription.activated",
    payload: {
      subscription: {
        entity: {
          id: "sub_basic",
          entity: "subscription",
          plan_id: "plan_basic",
          status: "active",
          total_count: 120,
          quantity: 1,
        },
      },
    },
  });
}

describe("BillingService SaaS subscriptions", () => {
  afterAll(async () => {
    await disconnectDatabase();
  });

  beforeEach(async () => {
    await resetDatabase();
    vi.stubEnv("RAZORPAY_KEY_ID", "rzp_test_key");
    vi.stubEnv("RAZORPAY_KEY_SECRET", "secret");
    vi.stubEnv("RAZORPAY_WEBHOOK_SECRET", "webhook_secret");
  });

  afterEach(() => {
    setRazorpayClientForTests(null);
    vi.unstubAllEnvs();
  });

  it("rejects foreign and nonexistent organizations before billing or provider access", async () => {
    const fakeRazorpay = createFakeRazorpayClient();
    setRazorpayClientForTests(fakeRazorpay);
    const owner = await createUser();
    const stranger = await createUser();
    const org = await createOrg({ billingModelVersion: "LEGACY", ownerId: owner.id });
    const missingOrganizationId = "org_missing";

    const attempts = await Promise.all([
      BillingService.listPlansForOrganization(stranger.id, org.id).catch(error => error),
      BillingService.listPlansForOrganization(stranger.id, missingOrganizationId).catch(error => error),
      BillingService.createSubscriptionCheckout(stranger.id, org.id, { plan: "BASIC" })
        .catch(error => error),
      BillingService.createSubscriptionCheckout(stranger.id, missingOrganizationId, { plan: "BASIC" })
        .catch(error => error),
      BillingService.getBillingOperation(stranger.id, org.id, "change_unknown")
        .catch(error => error),
      BillingService.getBillingOperation(stranger.id, missingOrganizationId, "change_unknown")
        .catch(error => error),
    ]);

    expect(attempts.every(error => error instanceof OrganizationAccessNotFoundError)).toBe(true);
    expect(attempts.map(error => ({
      name: error.name,
      code: error.code,
      message: error.message,
    }))).toEqual(Array.from({ length: attempts.length }, () => ({
      name: "OrganizationAccessNotFoundError",
      code: "ORGANIZATION_NOT_FOUND",
      message: "Organization not found",
    })));
    expect(fakeRazorpay.createPlan).not.toHaveBeenCalled();
    expect(fakeRazorpay.createSubscription).not.toHaveBeenCalled();
    expect(fakeRazorpay.listSubscriptions).not.toHaveBeenCalled();
    expect(fakeRazorpay.fetchSubscription).not.toHaveBeenCalled();
  });

  it.each(["LEGACY", "WORKSPACE_V2"] as const)("requires an agreement on every owner billing command for retained %s organizations", async model => {
    const provider = createFakeRazorpayClient();
    setRazorpayClientForTests(provider);
    const owner = await createUser();
    // This deliberately bypasses the opt-in factory for historical regressions.
    const organization = await testPrisma.organization.create({ data: { ownerId: owner.id, name: "Retained workspace", billingModelVersion: model } });
    const attempts = [
      BillingService.listPlansForOrganization(owner.id, organization.id),
      BillingService.createSubscriptionCheckout(owner.id, organization.id, { plan: "BASIC" }),
      BillingService.changeWorkspacePlan(owner.id, organization.id, "PRO", "plan"),
      BillingService.requestCancellation(owner.id, organization.id),
      BillingService.undoWorkspaceChange(owner.id, organization.id, "change"),
      BillingService.retryBillingOperation(owner.id, organization.id, "change"),
      BillingService.getRecoveryCheckout(owner.id, organization.id),
      BillingService.createPaymentMethodReplacement(owner.id, organization.id, "replace"),
    ];
    await Promise.all(attempts.map(attempt => expect(attempt).rejects.toThrow("Select a branch")));
    expect(await testPrisma.organizationBillingChange.count({ where: { organizationId: organization.id } })).toBe(0);
    expect(provider.fetchSubscription).not.toHaveBeenCalled();
    expect(provider.createSubscription).not.toHaveBeenCalled();
  });

  it.each(["halted", "paused"] as const)("bills Basic, Standard and Pro branches independently and recovers a %s renewal on its own mandate", async status => {
    const owner = await createUser();
    const org = await createOrg({ ownerId: owner.id, billingModelVersion: "BRANCH_V3" });
    const provider = createFakeRazorpayClient();
    setRazorpayClientForTests(provider);
    const now = Math.floor(Date.now() / 1000);
    const cases = [
      { plan: "BASIC", amount: 9900 }, { plan: "STANDARD", amount: 29900 }, { plan: "PRO", amount: 49900 },
    ] as const;
    const period = 30 * 86400;
    async function confirmCharge(
      subscription: Awaited<ReturnType<typeof provider.createSubscription>>,
      amount: number, paymentId: string, invoiceId: string, paidCount: number, periodStart: number, branchId: string,
      beforeWebhook?: () => Promise<void>,
    ) {
      vi.mocked(provider.fetchSubscription).mockResolvedValue({ ...subscription, status: "active", payment_method: "card",
        current_start: periodStart, current_end: periodStart + period, paid_count: paidCount });
      vi.mocked(provider.fetchPayment).mockResolvedValue({ entity: "payment", id: paymentId, captured: true,
        status: "captured", amount, currency: "INR", invoice_id: invoiceId, subscription_id: subscription.id, method: "card", order_id: null });
      vi.mocked(provider.fetchSubscriptionInvoices).mockResolvedValue({ entity: "collection", count: 1, items: [{
        entity: "invoice", id: invoiceId, status: "paid", currency: "INR", amount, amount_paid: amount, amount_due: 0,
        payment_id: paymentId, subscription_id: subscription.id, billing_start: periodStart, billing_end: periodStart + period,
        paid_at: Math.floor(Date.now() / 1000),
      }] });
      const raw = JSON.stringify({ event: "subscription.charged", payload: {
        subscription: { entity: { id: subscription.id } }, payment: { entity: { id: paymentId, subscription_id: subscription.id } },
      } });
      const signature = hmacSha256Hex(raw, "webhook_secret");
      const receipt = () => BillingService.handleRazorpayWebhook(raw, signature, `evt_${invoiceId}`);
      await beforeWebhook?.();
      expect(await receipt()).toMatchObject({ ok: true, agreementBranchId: branchId });
      expect(await receipt()).toMatchObject({ duplicate: true, agreementBranchId: branchId });
    }
    const branches: string[] = [];
    for (const { plan, amount } of cases) {
      const branch = await createBranch({ organizationId: org.id, billingStatus: "PENDING_ACTIVATION", selectedPlan: plan });
      branches.push(branch.id);

      const run = <T>(work: () => Promise<T>) => withOwnerBillingScope(owner.id, org.id, branch.id, work);
      const start = () => BillingService.createSubscriptionCheckout(owner.id, org.id, { plan });
      const checkout = plan === "PRO" ? await issueBeforeProHold(() => run(start)) : await run(start);
      expect(checkout.summary.quantity).toBe(1);
      expect(checkout.processingUrl).toContain(`branchId=${branch.id}`);
      if (plan === "PRO") {
        await expect(run(start)).rejects.toThrow("Pro is coming soon");
        const existing = await run(() => BillingService.getBillingOperation(owner.id, org.id, checkout.changeId));
        expect(existing.operation.checkoutUnavailable).toBe(true);
        expect(existing).not.toHaveProperty("checkout");
      } else {
        expect((await run(start)).changeId).toBe(checkout.changeId);
      }
      expect((await EntitlementService.getBranchProfile(branch.id)).canWrite).toBe(false);
      const created = await vi.mocked(provider.createSubscription).mock.results.at(-1)!.value;
      await confirmCharge(created, amount, `pay_${plan}`, `inv_${plan}`, 1, now, branch.id);
      expect(await EntitlementService.getBranchProfile(branch.id)).toMatchObject({ effectivePlan: plan, canWrite: true });
    }
    expect(provider.createSubscription).toHaveBeenCalledTimes(3);
    const pro = await vi.mocked(provider.createSubscription).mock.results[2].value;
    const priorInvoice = (await provider.fetchSubscriptionInvoices(pro.id)).items[0];
    const priorPayment = await provider.fetchPayment(priorInvoice.payment_id!);
    const priorSubscription = await provider.fetchSubscription(pro.id);
    const oldCharge = JSON.stringify({ event: "subscription.charged", payload: {
      subscription: { entity: { id: pro.id } }, payment: { entity: { id: priorPayment.id, subscription_id: pro.id } },
    } });
    const replayPriorCharge = (id: string) => BillingService.handleRazorpayWebhook(oldCharge, hmacSha256Hex(oldCharge, "webhook_secret"), id);
    vi.mocked(provider.fetchSubscription).mockResolvedValue({ ...pro, status });
    vi.mocked(provider.fetchSubscriptionInvoices).mockResolvedValue({ entity: "collection", count: 0, items: [] });
    await withOwnerBillingScope(owner.id, org.id, branches[2], () =>
      BillingReconciliationService.reconcileProviderSubscription(pro.id));
    expect(await EntitlementService.getBranchProfile(branches[2])).toMatchObject({ canWrite: status === "paused" });
    expect(await EntitlementService.getBranchProfile(branches[0])).toMatchObject({ effectivePlan: "BASIC", canWrite: true });
    expect(await EntitlementService.getBranchProfile(branches[1])).toMatchObject({ effectivePlan: "STANDARD", canWrite: true });
    await expect(withOwnerBillingScope(owner.id, org.id, branches[0], () =>
      BillingReconciliationService.reconcileProviderSubscription(pro.id))).rejects.toThrow("Subscription not found");
    await expect(BillingService.createSubscriptionCheckout(owner.id, org.id, { plan: "BASIC" })).rejects.toThrow("Select a branch");
    vi.useFakeTimers({ toFake: ["Date"] });
    try {
      vi.setSystemTime(new Date((now + period + 30) * 1000));
      const recover = () => withOwnerBillingScope(owner.id, org.id, branches[2], () =>
        BillingService.getRecoveryCheckout(owner.id, org.id, undefined, "recover-pro"));
      const recovery = await recover();
      expect(recovery).toMatchObject({ subscriptionId: pro.id, subscription_card_change: true });
      if (!("changeId" in recovery)) throw new Error("Expected the original mandate's recovery Checkout");
      expect(await recover()).toMatchObject({ changeId: recovery.changeId });
      expect(await EntitlementService.getBranchProfile(branches[2])).toMatchObject({ canWrite: false });
      vi.mocked(provider.fetchSubscription).mockResolvedValue(priorSubscription);
      vi.mocked(provider.fetchSubscriptionInvoices).mockResolvedValue({ entity: "collection", count: 1, items: [priorInvoice] });
      vi.mocked(provider.fetchPayment).mockResolvedValue(priorPayment);
      await replayPriorCharge("evt_previous_while_recovering");
      expect(await testPrisma.organizationBillingChange.findUniqueOrThrow({ where: { id: recovery.changeId } }))
        .toMatchObject({ status: "AWAITING_PAYMENT", resolvedAt: null, failureCategory: null });
      vi.mocked(provider.fetchSubscription).mockResolvedValue({ ...pro, status: "authenticated", payment_method: "card" });
      vi.mocked(provider.fetchSubscriptionInvoices).mockResolvedValue({ entity: "collection", count: 0, items: [] });
      vi.mocked(provider.fetchPayment).mockResolvedValue({ entity: "payment", id: "pay_pro_method", captured: false,
        status: "authorized", amount: 500, currency: "INR", subscription_id: pro.id, method: "card", order_id: null });
      const authorization = JSON.stringify({ event: "subscription.authenticated", payload: {
        subscription: { entity: { id: pro.id } }, payment: { entity: { id: "pay_pro_method", subscription_id: pro.id } },
      } });
      await BillingService.handleRazorpayWebhook(authorization, hmacSha256Hex(authorization, "webhook_secret"), "evt_pro_method");
      expect(await testPrisma.organizationBillingChange.findUniqueOrThrow({ where: { id: recovery.changeId } }))
        .toMatchObject({ status: "AWAITING_PAYMENT", operationStatus: "AWAITING_PROVIDER_CONFIRMATION", resolvedAt: null });
      expect(await EntitlementService.getBranchProfile(branches[2])).toMatchObject({ canWrite: false });
      vi.setSystemTime(new Date(Date.now() + 16 * 60_000));
      await confirmCharge(pro, 49900, "pay_pro_renewed", "inv_pro_renewed", 2, now + period, branches[2], async () => {
        const result = await withOwnerBillingScope(owner.id, org.id, branches[2], async () =>
          status === "halted"
            ? BillingService.retryBillingOperation(owner.id, org.id, recovery.changeId)
            : BillingService.reconcileMutation(owner.id, org.id, recovery.changeId));
        expect(result).toMatchObject({ operation: { id: recovery.changeId, operationStatus: "APPLIED" } });
        expect(result).not.toHaveProperty("subscriptionId");
        expect(result).not.toHaveProperty("checkout");
      });
      const renewedInvoice = (await provider.fetchSubscriptionInvoices(pro.id)).items[0];
      const renewedPayment = await provider.fetchPayment(renewedInvoice.payment_id!);
      vi.mocked(provider.fetchSubscriptionInvoices).mockResolvedValue({ entity: "collection", count: 2, items: [renewedInvoice, priorInvoice] });
      vi.mocked(provider.fetchPayment).mockImplementation(async id => id === priorPayment.id ? priorPayment : renewedPayment);
      await replayPriorCharge("evt_previous_after_new_period");
      // A delayed negative receipt must resolve the latest provider state.
      const late = JSON.stringify({ event: "subscription.halted", payload: { subscription: { entity: { id: pro.id } } } });
      await BillingService.handleRazorpayWebhook(late, hmacSha256Hex(late, "webhook_secret"), "evt_late_halted_pro");
      expect(await EntitlementService.getBranchProfile(branches[2])).toMatchObject({ effectivePlan: "PRO", canWrite: true });
      expect(await testPrisma.organizationBillingChange.findUniqueOrThrow({ where: { id: recovery.changeId } }))
        .toMatchObject({ status: "APPLIED", agreementBranchId: branches[2], providerPaymentId: "pay_pro_renewed" });
      expect(await testPrisma.organizationSubscription.findUniqueOrThrow({ where: { razorpaySubscriptionId: pro.id } }))
        .toMatchObject({ currentAgreementBranchId: branches[2], quantity: 1, paidThrough: new Date((now + period * 2) * 1000) });
      for (let i = 0; i < branches.length; i++) {
        expect(await testPrisma.organizationSubscriptionInvoice.count({ where: { agreementBranchId: branches[i] } })).toBe(i === 2 ? 2 : 1);
      }
      expect(provider.createSubscription).toHaveBeenCalledTimes(3);
    } finally {
      vi.useRealTimers();
    }
  });

  describe("overdue independent branch payment recovery", () => {
    const originalUrl = "https://rzp.io/i/first-recovery";
    const freshUrl = "https://rzp.io/i/resumed-recovery";

    afterEach(() => vi.useRealTimers());

    async function startRecovery(status: "HALTED" | "PENDING" | "PAUSED", method: "CARD" | "UPI") {
      vi.useFakeTimers({ toFake: ["Date"] });
      const owner = await createUser();
      const org = await createOrg({ ownerId: owner.id, billingModelVersion: "BRANCH_V3" });
      const branch = await createBranch({ organizationId: org.id });
      const sibling = await createBranch({ organizationId: org.id, selectedPlan: "PRO" });
      const subscription = await createSaasSubscription({
        organizationId: org.id, agreementBranchId: branch.id, plan: "BASIC", status,
      });
      await testPrisma.organizationSubscription.update({
        where: { id: subscription.id }, data: { providerPaymentMethod: method },
      });
      const paidSibling = await createSaasSubscription({
        organizationId: org.id, agreementBranchId: sibling.id, plan: "PRO",
      });
      await testPrisma.organizationSubscription.update({
        where: { id: paidSibling.id }, data: { lastReconciledAt: new Date() },
      });
      const provider = createFakeRazorpayClient();
      setRazorpayClientForTests(provider);
      const gateway = {
        entity: "subscription" as const, id: subscription.razorpaySubscriptionId, plan_id: subscription.razorpayPlanId,
        status: status.toLowerCase(), quantity: 1, total_count: 120, paid_count: 0,
        payment_method: method.toLowerCase(), short_url: originalUrl,
        notes: { branch_agreement_id: branch.id },
      };
      vi.mocked(provider.fetchSubscription).mockResolvedValue(gateway);
      const scope = <T>(work: () => Promise<T>) => withOwnerBillingScope(owner.id, org.id, branch.id, work);
      const checkout = await scope(() => BillingService.getRecoveryCheckout(owner.id, org.id, undefined, "recover"));
      expect(checkout).toMatchObject({ subscriptionId: gateway.id, hostedRecoveryUrl: originalUrl });
      if (!("changeId" in checkout)) throw new Error("Expected hosted recovery on the original mandate");

      // No close event or provider callback. Both the processing page and the deadline worker see an overdue receipt.
      vi.setSystemTime(new Date(Date.now() + 16 * 60_000));
      const operation = () => scope(() => BillingService.getBillingOperation(owner.id, org.id, checkout.changeId));
      await operation();
      expect((await BillingDeadlineService.run()).errors).toEqual([]);
      const resume = () => scope(() => BillingService.retryBillingOperation(owner.id, org.id, checkout.changeId));
      return { owner, org, branch, sibling, subscription, provider, gateway, changeId: checkout.changeId, operation, resume };
    }

    it.each([
      { status: "HALTED", method: "UPI", hosted: true },
      { status: "PENDING", method: "CARD", hosted: true },
      { status: "PAUSED", method: "CARD", hosted: false },
    ] as const)("resumes the same $status mandate after its local deadline", async ({ status, method, hosted }) => {
      const { owner, org, branch, sibling, subscription, provider, gateway, changeId, operation, resume } = await startRecovery(status, method);
      const overview = await BillingService.listPlansForOrganization(owner.id, org.id, branch.id);
      expect(overview.experience).toMatchObject({ paymentAction: "RESUME_PAYMENT_RECOVERY", activeOperation: { id: changeId } });
      expect(await operation()).toMatchObject({ operation: { id: changeId, canResumePaymentRecovery: true } });
      expect(await EntitlementService.getBranchProfile(branch.id)).toMatchObject({ canWrite: false });
      expect(await EntitlementService.getBranchProfile(sibling.id)).toMatchObject({ canWrite: true, effectivePlan: "PRO" });
      vi.mocked(provider.fetchSubscription).mockClear().mockResolvedValue({
        ...gateway, short_url: hosted ? freshUrl : "https://example.test/untrusted",
      });
      const foreignOwner = await createUser();
      const foreignOrg = await createOrg({ ownerId: foreignOwner.id });
      const foreignBranch = await createBranch({ organizationId: foreignOrg.id });
      await expect(withOwnerBillingScope(owner.id, org.id, sibling.id, () =>
        BillingService.retryBillingOperation(owner.id, org.id, changeId))).rejects.toThrow("not found");
      await expect(withOwnerBillingScope(foreignOwner.id, foreignOrg.id, foreignBranch.id, () =>
        BillingService.retryBillingOperation(foreignOwner.id, foreignOrg.id, changeId))).rejects.toThrow("not found");
      expect(provider.fetchSubscription).not.toHaveBeenCalled();

      for (let attempt = 0; attempt < 2; attempt++) {
        const resumed = await resume();
        expect(resumed).toMatchObject({ purpose: "RECOVERY", changeId, subscriptionId: gateway.id });
        if (hosted) {
          expect(resumed).toMatchObject({ hostedRecoveryUrl: freshUrl });
          expect(resumed).not.toHaveProperty("subscription_card_change");
        } else {
          expect(resumed).toMatchObject({ subscription_card_change: true });
          expect(resumed).not.toHaveProperty("hostedRecoveryUrl");
        }
        expect(provider.fetchSubscription).toHaveBeenCalledWith(gateway.id);
        vi.mocked(provider.fetchSubscription).mockClear();
      }
      expect(await testPrisma.organizationBillingChange.findMany({ where: { agreementBranchId: branch.id } }))
        .toMatchObject([{ id: changeId, organizationSubscriptionId: subscription.id, operationStatus: "CHECKOUT_OPEN", resolvedAt: null }]);
      expect(await testPrisma.organizationSubscriptionInvoice.count({ where: { agreementBranchId: branch.id } })).toBe(0);
      expect(await EntitlementService.getBranchProfile(branch.id)).toMatchObject({ canWrite: false });
      expect(await EntitlementService.getBranchProfile(sibling.id)).toMatchObject({ canWrite: true, effectivePlan: "PRO" });
      expect(provider.createSubscription).not.toHaveBeenCalled();
      expect(provider.cancelSubscription).not.toHaveBeenCalled();
    });

    it("holds a non-card recovery without a trusted hosted URL and resolves an ended mandate on the same receipt", async () => {
      const { branch, provider, gateway, changeId, resume } = await startRecovery("HALTED", "UPI");
      vi.mocked(provider.fetchSubscription).mockResolvedValue({ ...gateway, short_url: "https://example.test/recovery" });
      const pending = await resume();
      expect(pending).toMatchObject({ operation: { id: changeId, operationStatus: "AWAITING_PROVIDER_CONFIRMATION" } });
      expect(pending).not.toHaveProperty("checkout");
      expect(pending).not.toHaveProperty("subscriptionId");
      vi.mocked(provider.fetchSubscription).mockResolvedValue({ ...gateway, status: "cancelled" });
      const terminal = await resume();
      expect(terminal).toMatchObject({ operation: { id: changeId, operationStatus: "FAILED" } });
      expect(terminal).not.toHaveProperty("checkout");
      expect(terminal).not.toHaveProperty("subscriptionId");
      expect(await EntitlementService.getBranchProfile(branch.id)).toMatchObject({ canWrite: false });
      expect(provider.createSubscription).not.toHaveBeenCalled();
      expect(provider.cancelSubscription).not.toHaveBeenCalled();
    });

    it("checks a quarantined branch recovery on the original receipt and adopts later exact settlement", async () => {
      const { owner, org, branch, sibling, subscription, provider, gateway, changeId, operation, resume } =
        await startRecovery("HALTED", "CARD");
      const checkStatus = () => withOwnerBillingScope(owner.id, org.id, branch.id, () =>
        BillingService.reconcileMutation(owner.id, org.id, changeId));
      const receipt = () => testPrisma.organizationBillingChange.findUniqueOrThrow({ where: { id: changeId } });
      const siblingMandate = () => testPrisma.organizationSubscription.findUniqueOrThrow({
        where: { currentAgreementBranchId: sibling.id },
      });
      const originalSibling = await siblingMandate();
      const held = {
        id: changeId, organizationSubscriptionId: subscription.id, agreementBranchId: branch.id,
        operationStatus: "FAILED", failureCategory: "MANUAL_REVIEW_REQUIRED", resolvedAt: null,
      };

      vi.mocked(provider.fetchSubscription).mockResolvedValue({ ...gateway, plan_id: "plan_other" });
      await expect(resume()).rejects.toBeInstanceOf(BillingManualReviewRequiredError);
      expect(await receipt()).toMatchObject(held);
      expect((await operation()).operation).toMatchObject({
        id: changeId, canResumePaymentRecovery: false, requiresPaymentRecoveryReview: true,
      });
      const overview = await BillingService.listPlansForOrganization(owner.id, org.id, branch.id);
      expect(overview.experience).toMatchObject({ paymentAction: "CHECK_PAYMENT_STATUS", activeOperation: { id: changeId } });

      // Correcting the plan alone still leaves the renewal unpaid.
      vi.mocked(provider.fetchSubscription).mockResolvedValue(gateway);
      await expect(checkStatus()).rejects.toBeInstanceOf(BillingManualReviewRequiredError);
      expect(await receipt()).toMatchObject(held);
      expect(await EntitlementService.getBranchProfile(branch.id)).toMatchObject({ canWrite: false });
      expect(await testPrisma.organizationSubscriptionInvoice.count({ where: { agreementBranchId: branch.id } })).toBe(0);
      expect(await siblingMandate()).toEqual(originalSibling);
      expect(await EntitlementService.getBranchProfile(sibling.id)).toMatchObject({ effectivePlan: "PRO", canWrite: true });

      const start = Math.floor(Date.now() / 1000);
      const end = start + 30 * 86400;
      const invoice = {
        entity: "invoice" as const, id: "inv_recovery_review", status: "paid", currency: "INR",
        amount: 9900, amount_paid: 9900, amount_due: 0, subscription_id: gateway.id,
        payment_id: "pay_recovery_review", billing_start: start, billing_end: end, paid_at: start,
      };
      vi.mocked(provider.fetchSubscription).mockResolvedValue({
        ...gateway, status: "active", current_start: start, current_end: end, paid_count: 1,
      });
      vi.mocked(provider.fetchSubscriptionInvoices).mockResolvedValue({ entity: "collection", count: 1, items: [invoice] });
      vi.mocked(provider.fetchPayment).mockResolvedValue({
        entity: "payment", id: invoice.payment_id, status: "captured", captured: true, method: "card",
        currency: invoice.currency, amount: invoice.amount, subscription_id: gateway.id, invoice_id: invoice.id, order_id: null,
      });
      const checked = await checkStatus();
      expect(checked.operation).toMatchObject({ id: changeId, operationStatus: "APPLIED" });
      expect(checked).not.toHaveProperty("checkout");
      expect(await receipt()).toMatchObject({ organizationSubscriptionId: subscription.id, providerPaymentId: invoice.payment_id });
      expect(await testPrisma.organizationSubscriptionInvoice.findMany({ where: { agreementBranchId: branch.id } }))
        .toMatchObject([{ organizationSubscriptionId: subscription.id, commercialIntentChangeId: changeId,
          razorpayInvoiceId: invoice.id, razorpayPaymentId: invoice.payment_id, paymentCaptured: true }]);
      expect(await testPrisma.organizationSubscription.findUniqueOrThrow({ where: { id: subscription.id } })).toMatchObject({
        razorpaySubscriptionId: gateway.id, paidThrough: new Date(end * 1000), confirmedCommercialIntentChangeId: changeId,
      });
      expect(await EntitlementService.getBranchProfile(branch.id)).toMatchObject({ effectivePlan: "BASIC", canWrite: true });
      expect(await siblingMandate()).toEqual(originalSibling);
      expect(await EntitlementService.getBranchProfile(sibling.id)).toMatchObject({ effectivePlan: "PRO", canWrite: true });
      expect(provider.createSubscription).not.toHaveBeenCalled();
      expect(provider.cancelSubscription).not.toHaveBeenCalled();
    });
  });

  it("creates a Razorpay subscription checkout for the Basic SaaS plan", async () => {
    const fakeRazorpay = createFakeRazorpayClient();
    setRazorpayClientForTests(fakeRazorpay);
    const user = await createUser();
    const org = await createOrg({ billingModelVersion: "LEGACY", ownerId: user.id, name: "Owner Lab" });
    await testPrisma.organization.update({
      where: { id: org.id },
      data: { contactPhone: "09876 543210" },
    });

    const checkout = await BillingService.createSubscriptionCheckout(user.id, org.id, { plan: "BASIC" });

    expect(checkout.keyId).toBe("rzp_test_key");
    expect(checkout.subscriptionId).toBe("sub_basic");
    expect(checkout.amount).toBe(9900);
    expect(checkout).toMatchObject({
      purpose: "INITIAL",
      testMode: true,
      description: "Basic: 1 branch x Rs.99 = Rs.99/month",
      prefill: { contact: "+919876543210" },
      config: {
        display: {
          sequence: ["block.cards"],
          preferences: { show_default_blocks: false },
        },
      },
      summary: {
        plan: "BASIC",
        unitAmount: 99,
        quantity: 1,
        estimatedMonthlyTotal: 99,
        planFeeDueToday: 99,
        trialEndsAt: null,
        firstChargeAt: null,
      },
    });
    expect(fakeRazorpay.createPlan).toHaveBeenCalledWith(expect.objectContaining({
      item: expect.objectContaining({ amount: 9900, currency: "INR" }),
      notes: expect.objectContaining({ plan: "BASIC", billing_type: "saas_plan" }),
    }));
    expect(fakeRazorpay.createSubscription).toHaveBeenCalledWith(expect.objectContaining({
      plan_id: "plan_basic",
      customer_notify: true,
      notes: expect.objectContaining({ organization_id: org.id, billing_type: "saas_subscription" }),
    }));

    const stored = await testPrisma.organizationSubscription.findUnique({
      where: { currentOrganizationId: org.id },
    });
    expect(stored).toMatchObject({
      plan: "BASIC",
      amount: 99,
      amountSubunits: 9900,
      razorpayPlanId: "plan_basic",
      razorpaySubscriptionId: "sub_basic",
      status: "CREATED",
    });
    await expect(testPrisma.organizationSubscriptionHistory.findMany({
      where: { organizationId: org.id },
    })).resolves.toMatchObject([{ source: "CHECKOUT", fromStatus: null, toStatus: "CREATED" }]);
    await expect(testPrisma.organization.findUnique({
      where: { id: org.id },
      select: { selectedPostTrialPlan: true },
    })).resolves.toEqual({ selectedPostTrialPlan: "BASIC" });
  });

  it.each([["BASIC", 9900], ["STANDARD", 29900]] as const)("checks out %s at its exact unit price times two active branches", async (plan, amount) => {
    const provider = createFakeRazorpayClient();
    setRazorpayClientForTests(provider);
    const owner = await createUser();
    const org = await createOrg({ ownerId: owner.id, billingModelVersion: "WORKSPACE_V2" });
    await createBranch({ organizationId: org.id });
    await createBranch({ organizationId: org.id });
    const checkout = await BillingService.createSubscriptionCheckout(owner.id, org.id, { plan });
    expect(checkout).toMatchObject({ plan: { id: plan }, amount, summary: { quantity: 2, unitAmount: amount / 100, estimatedMonthlyTotal: amount * 2 / 100, planFeeDueToday: amount * 2 / 100 } });
    expect(provider.createPlan).toHaveBeenCalledWith(expect.objectContaining({ period: "monthly", interval: 1, item: expect.objectContaining({ amount, currency: "INR" }) }));
    expect(provider.createSubscription).toHaveBeenCalledWith(expect.objectContaining({ quantity: 2, plan_id: `plan_${plan.toLowerCase()}` }));
    await BillingService.createSubscriptionCheckout(owner.id, org.id, { plan });
    expect(provider.createSubscription).toHaveBeenCalledTimes(1);
    await expect(testPrisma.organizationSubscription.findUniqueOrThrow({ where: { currentOrganizationId: org.id } })).resolves.toMatchObject({ paidThrough: null });
  });

  it("rejects removed catalogue identities before provider work", async () => {
    const fakeRazorpay = createFakeRazorpayClient();
    setRazorpayClientForTests(fakeRazorpay);
    const user = await createUser();
    const org = await createOrg({ billingModelVersion: "LEGACY", ownerId: user.id });

    await expect(
      BillingService.createSubscriptionCheckout(user.id, org.id, { plan: "AGENT_CONTROL" })
    ).rejects.toThrow("Unknown subscription plan");
    await expect(
      BillingService.createSubscriptionCheckout(user.id, org.id, { plan: "CUSTOM" })
    ).rejects.toThrow("Unknown subscription plan");
    expect(fakeRazorpay.createPlan).not.toHaveBeenCalled();
  });

  it("publishes all three monthly plans", async () => {
    const user = await createUser();
    const org = await createOrg({ billingModelVersion: "LEGACY", ownerId: user.id });

    const overview = await BillingService.listPlansForOrganization(user.id, org.id);

    expect(overview.plans.map(plan => ({ id: plan.id, name: plan.shortName, amount: plan.amount }))).toEqual([
      { id: "BASIC", name: "Basic", amount: 99 },
      { id: "STANDARD", name: "Standard", amount: 299 },
      { id: "PRO", name: "Pro", amount: 499 },
    ]);
    expect(overview.entitlements).toMatchObject({
      plan: null,
      effectivePlan: "BASIC",
      fallbackAccess: true,
    });
  });

  it("publishes the server-controlled Checkout method availability", async () => {
    const user = await createUser();
    const org = await createOrg({ billingModelVersion: "LEGACY", ownerId: user.id });

    vi.stubEnv("RAZORPAY_MULTI_METHOD_SUBSCRIPTIONS_ENABLED", "false");
    await expect(BillingService.listPlansForOrganization(user.id, org.id))
      .resolves.toMatchObject({
        multiMethodSubscriptionsEnabled: false,
        checkoutMethodAvailability: {
          mode: "CARD_ONLY",
          potentialMethods: ["CARD"],
          providerControlsVisibility: false,
        },
      });

    vi.stubEnv("RAZORPAY_MULTI_METHOD_SUBSCRIPTIONS_ENABLED", "true");
    await expect(BillingService.listPlansForOrganization(user.id, org.id))
      .resolves.toMatchObject({
        multiMethodSubscriptionsEnabled: true,
        checkoutMethodAvailability: {
          mode: "PROVIDER_MANAGED",
          potentialMethods: ["CARD", "UPI", "EMANDATE"],
          providerControlsVisibility: true,
        },
      });
  });

  it("ignores a held post-trial preference when no provider subscription exists", async () => {
    const user = await createUser();
    const org = await createOrg({
      ownerId: user.id,
      billingModelVersion: "WORKSPACE_V2",
      selectedPostTrialPlan: "PRO",
    });

    const overview = await BillingService.listPlansForOrganization(user.id, org.id);

    expect(overview.experience).toMatchObject({
      effectivePlan: "NONE",
      selectedPostTrialPlan: null,
      paymentAction: "CHOOSE_PLAN",
      projectedUnitAmount: 0,
    });
    expect(overview.entitlements.effectivePlan).toBe("BASIC");
  });

  it("does not invent a post-trial plan or charge date for an unconfigured workspace", async () => {
    const user = await createUser();
    const org = await createOrg({
      ownerId: user.id,
      billingModelVersion: "WORKSPACE_V2",
      selectedPostTrialPlan: null,
    });

    const overview = await BillingService.listPlansForOrganization(user.id, org.id);

    expect(overview.experience).toMatchObject({
      selectedPostTrialPlan: null,
      projectedUnitAmount: 0,
      projectedMonthlyTotal: 0,
      planFeeDueToday: 0,
      nextChargeAt: null,
      paymentAction: "CHOOSE_PLAN",
      authorizationStatus: "NOT_AUTHORIZED",
      customerMessage: "Choose a plan and authorize a supported recurring payment method for this workspace.",
    });
    expect(overview.experience.customerMessage).not.toContain("trial");
    expect(overview).not.toHaveProperty("projection");
    expect(overview.razorpayTestMode).toBe(true);
  });

  it("asks the owner to authorize the selected plan while Standard trial access continues", async () => {
    const fakeRazorpay = createFakeRazorpayClient();
    setRazorpayClientForTests(fakeRazorpay);
    const user = await createUser();
    const org = await createOrg({
      ownerId: user.id,
      billingModelVersion: "WORKSPACE_V2",
      selectedPostTrialPlan: "BASIC",
    });
    const now = new Date();
    await testPrisma.ownerTrialGrant.create({
      data: {
        ownerId: user.id,
        organizationId: org.id,
        source: "ONBOARDING",
        status: "ACTIVE",
        claimedAt: now,
        trialStartedAt: now,
        trialEndsAt: new Date(now.getTime() + 30 * 24 * 60 * 60 * 1000),
        consumedAt: now,
      },
    });
    await createBranch({ organizationId: org.id });

    const overview = await BillingService.listPlansForOrganization(user.id, org.id);

    expect(overview.experience).toMatchObject({
      effectivePlan: "STANDARD_TRIAL",
      selectedPostTrialPlan: "BASIC",
      paymentAction: "AUTHORIZE_CARD",
      planFeeDueToday: 0,
      authorizationStatus: "NOT_AUTHORIZED",
      nextChargeAt: null,
    });
    expect(overview.entitlements.effectivePlan).toBe("STANDARD");
    const checkout = await BillingService.createSubscriptionCheckout(user.id, org.id, { plan: "BASIC" });
    expect(checkout.summary).toMatchObject({
      planFeeDueToday: 0,
      trialEndsAt: expect.any(String),
      firstChargeAt: null,
    });
    expect(checkout.description).toMatch(/^Basic: 1 branch x Rs\.99 = Rs\.99\/month; starts /);
    expect(fakeRazorpay.createSubscription).toHaveBeenCalledWith(expect.objectContaining({
      start_at: expect.any(Number),
    }));
  });

  async function trialBranches() {
    const provider = createFakeRazorpayClient();
    setRazorpayClientForTests(provider);
    const owner = await createUser();
    const org = await createOrg({ ownerId: owner.id });
    const now = new Date();
    const trialEndsAt = new Date(now.getTime() + 30 * 86400000);
    await testPrisma.ownerTrialGrant.create({ data: {
      ownerId: owner.id, organizationId: org.id, source: "ONBOARDING", status: "ACTIVE",
      claimedAt: now, trialStartedAt: now, trialEndsAt, consumedAt: now,
    } });
    const retained = await createBranch({ organizationId: org.id });
    const departing = await createBranch({ organizationId: org.id });
    const start = () => withOwnerBillingScope(owner.id, org.id, retained.id,
      () => BillingService.createSubscriptionCheckout(owner.id, org.id, { plan: "BASIC" }));
    return { owner, org, retained, departing, provider, trialEndsAt, start };
  }

  it("can undo one trial removal while another branch reconciles a response-lost checkout", async () => {
    const { owner, org, retained, departing, provider, trialEndsAt, start } = await trialBranches();
    const { change } = await BranchService.scheduleBillingRemoval(owner.id, departing.id, "trial-remove-before-checkout");
    vi.mocked(provider.createSubscription).mockImplementationOnce(async input => {
      const accepted = providerSubscriptionForCreate(input, "sub_retained_trial_branch");
      vi.mocked(provider.listSubscriptions!).mockResolvedValueOnce({ entity: "collection", count: 1, items: [accepted] });
      throw new RazorpayApiError("provider response was lost", { kind: "NETWORK" });
    });
    await expect(start()).rejects.toBeInstanceOf(BillingManualReviewRequiredError);
    await expect(BranchService.undoBillingRemoval(owner.id, departing.id, change.id)).resolves.toEqual({ undone: true });
    const checkout = await start();
    expect(checkout.summary).toMatchObject({ quantity: 1, estimatedMonthlyTotal: 99, planFeeDueToday: 0 });
    expect(provider.createSubscription).toHaveBeenCalledWith(expect.objectContaining({
      quantity: 1, start_at: Math.ceil(trialEndsAt.getTime() / 1000),
    }));
    expect((await start()).subscriptionId).toBe(checkout.subscriptionId);
    expect(provider.createSubscription).toHaveBeenCalledTimes(1);
    await expect(testPrisma.organizationSubscription.findUniqueOrThrow({ where: { currentAgreementBranchId: retained.id } }))
      .resolves.toMatchObject({ quantity: 1 });
    expect(await testPrisma.organizationSubscription.count({ where: { organizationId: org.id, agreementBranchId: departing.id } })).toBe(0);
  });

  it("archives a trial branch independently of a sibling's open paid authorization", async () => {
    const { owner, retained, departing, provider, trialEndsAt, start } = await trialBranches();
    const checkout = await start();
    await BranchService.scheduleBillingRemoval(owner.id, departing.id, "remove-during-sibling-checkout");
    await expect(BranchService.archiveDueBillingRemovals(new Date(trialEndsAt.getTime() + 1))).resolves.toEqual({ archived: 1 });
    expect((await testPrisma.branch.findUniqueOrThrow({ where: { id: departing.id } })).billingStatus).toBe("ARCHIVED");
    expect(await testPrisma.organizationSubscription.findUniqueOrThrow({ where: { currentAgreementBranchId: retained.id } }))
      .toMatchObject({ razorpaySubscriptionId: checkout.subscriptionId, quantity: 1, status: "CREATED" });
    expect(provider.cancelSubscription).not.toHaveBeenCalled();
  });

  it("keeps reopened trial branches on their original trial until its original boundary", async () => {
    const { owner, org, departing, provider, trialEndsAt, start } = await trialBranches();
    await start();
    const removal = await BranchService.scheduleBillingRemoval(owner.id, departing.id, "undo-trial-removal");
    await expect(BranchService.undoBillingRemoval(owner.id, departing.id, removal.change.id)).resolves.toEqual({ undone: true });
    await BranchService.scheduleBillingRemoval(owner.id, departing.id, "fresh-trial-removal");
    await BranchService.archiveDueBillingRemovals(new Date(trialEndsAt.getTime() + 1));
    const archived = await testPrisma.branch.findUniqueOrThrow({ where: { id: departing.id } });
    expect(archived.billingStatus).toBe("ARCHIVED");
    await testPrisma.ownerTrialGrant.update({where:{ownerId:owner.id},data:{status:"EXPIRED"}});
    await BranchService.reactivateArchivedBranch(owner.id, departing.id, "reopen-after-expiry");
    expect((await testPrisma.branch.findUniqueOrThrow({ where: { id: departing.id } })).billingStatus).toBe("PENDING_ACTIVATION");
    expect(await testPrisma.ownerTrialGrant.findUniqueOrThrow({ where: { ownerId: owner.id } })).toMatchObject({ organizationId: org.id, trialEndsAt });
    expect(provider.createSubscription).toHaveBeenCalledTimes(1);
  });

  it("scopes an active owner trial to its bound organization", async () => {
    const owner = await createUser();
    const trialOrganization = await createOrg({
      ownerId: owner.id,
      billingModelVersion: "WORKSPACE_V2",
      selectedPostTrialPlan: "PRO",
    });
    const otherOrganization = await createOrg({
      ownerId: owner.id,
      billingModelVersion: "WORKSPACE_V2",
      selectedPostTrialPlan: "BASIC",
    });
    const now = new Date();
    await testPrisma.ownerTrialGrant.create({
      data: {
        ownerId: owner.id,
        organizationId: trialOrganization.id,
        source: "ONBOARDING",
        status: "ACTIVE",
        claimedAt: now,
        trialStartedAt: now,
        trialEndsAt: new Date(now.getTime() + 30 * 24 * 60 * 60 * 1000),
        consumedAt: now,
      },
    });
    const bound = await BillingService.listPlansForOrganization(owner.id, trialOrganization.id);
    const unbound = await BillingService.listPlansForOrganization(owner.id, otherOrganization.id);

    expect(bound.experience.effectivePlan).toBe("STANDARD_TRIAL");
    expect(bound.trial).toMatchObject({ organizationId: trialOrganization.id, status: "ACTIVE" });
    expect(unbound.experience).toMatchObject({ effectivePlan: "NONE", trialEndsAt: null });
    expect(unbound.trial).toBeNull();
    expect(unbound.ownerTrialEligibility).toEqual({
      status: "ACTIVE",
      claimable: false,
      boundOrganizationId: trialOrganization.id,
    });
  });

  it("replaces a stale Razorpay price mapping without changing existing subscriptions", async () => {
    const fakeRazorpay = createFakeRazorpayClient();
    vi.mocked(fakeRazorpay.createPlan).mockImplementationOnce(async input => ({
      id: "plan_basic_299",
      entity: "plan" as const,
      interval: input.interval,
      period: input.period,
      item: { ...input.item },
    }));
    setRazorpayClientForTests(fakeRazorpay);
    const legacyOwner = await createUser({ email: "legacy-owner@example.com" });
    const legacyOrg = await createOrg({ billingModelVersion: "LEGACY", ownerId: legacyOwner.id, name: "Legacy Lab" });
    await testPrisma.saasRazorpayPlan.create({
      data: {
        providerMode: "TEST",
        catalogKey: "razorpay-plan:v2:TEST:BASIC:INR:39900:monthly:1",
        plan: "BASIC",
        amount: 399,
        amountSubunits: 39900,
        currency: "INR",
        period: "monthly",
        interval: 1,
        razorpayPlanId: "plan_basic_399",
      },
    });
    await testPrisma.organizationSubscription.create({
      data: {
        organizationId: legacyOrg.id,
        currentOrganizationId: legacyOrg.id,
        providerMode: "TEST",
        plan: "BASIC",
        amount: 399,
        amountSubunits: 39900,
        currency: "INR",
        period: "monthly",
        interval: 1,
        totalCount: 120,
        razorpayPlanId: "plan_basic_399",
        razorpaySubscriptionId: "sub_legacy_basic",
        status: "ACTIVE",
      },
    });
    const newOwner = await createUser({ email: "new-owner@example.com" });
    const newOrg = await createOrg({ billingModelVersion: "LEGACY", ownerId: newOwner.id, name: "New Lab" });

    const checkout = await BillingService.createSubscriptionCheckout(newOwner.id, newOrg.id, { plan: "BASIC" });

    expect(checkout.amount).toBe(9900);
    await expect(testPrisma.saasRazorpayPlan.findFirst({ where: { plan: "BASIC", active: true } })).resolves.toMatchObject({
      amount: 99,
      amountSubunits: 9900,
      razorpayPlanId: "plan_basic_299",
    });
    await expect(testPrisma.organizationSubscription.findUnique({
      where: { currentOrganizationId: legacyOrg.id },
    })).resolves.toMatchObject({
      amount: 399,
      amountSubunits: 39900,
      razorpayPlanId: "plan_basic_399",
    });
  });

  it("serializes concurrent checkout requests for the same organization", async () => {
    const fakeRazorpay = createFakeRazorpayClient();
    setRazorpayClientForTests(fakeRazorpay);
    const user = await createUser();
    const org = await createOrg({ billingModelVersion: "LEGACY", ownerId: user.id });

    const [first, second] = await Promise.all([
      BillingService.createSubscriptionCheckout(user.id, org.id, { plan: "BASIC" }),
      BillingService.createSubscriptionCheckout(user.id, org.id, { plan: "BASIC" }),
    ]);

    expect(first.subscriptionId).toBe("sub_basic");
    expect(second.subscriptionId).toBe("sub_basic");
    expect(second.changeId).toBe(first.changeId);
    expect(fakeRazorpay.createSubscription).toHaveBeenCalledTimes(1);
    await expect(testPrisma.organizationSubscription.count({
      where: { organizationId: org.id },
    })).resolves.toBe(1);
    await expect(testPrisma.organizationBillingChange.count({
      where: {
        organizationId: org.id,
        type: "SUBSCRIPTION_AUTHORIZATION",
        operationStatus: { in: ["CHECKOUT_OPEN", "VERIFYING", "AWAITING_PROVIDER_CONFIRMATION"] },
      },
    })).resolves.toBe(1);
  });

  it("adds an independently billed sibling while initial provider creation is in flight", async () => {
    const fakeRazorpay = createFakeRazorpayClient();
    const providerEntered = deferred();
    const releaseProvider = deferred();
    vi.mocked(fakeRazorpay.createSubscription).mockImplementationOnce(async input => {
      providerEntered.resolve();
      await releaseProvider.promise;
      return providerSubscriptionForCreate(input, "sub_quantity_fenced");
    });
    setRazorpayClientForTests(fakeRazorpay);
    const user = await createUser();
    const org = await createOrg({
      ownerId: user.id,
      billingModelVersion: "BRANCH_V3",
    });
    const branch = await createBranch({ organizationId: org.id });
    const now = new Date();
    await testPrisma.ownerTrialGrant.create({
      data: {
        ownerId: user.id,
        organizationId: org.id,
        source: "ONBOARDING",
        status: "ACTIVE",
        claimedAt: now,
        trialStartedAt: now,
        trialEndsAt: new Date(now.getTime() + 30 * 24 * 60 * 60 * 1000),
        consumedAt: now,
      },
    });

    const checkoutPromise = withOwnerBillingScope(user.id, org.id, branch.id, () => BillingService.createSubscriptionCheckout(
      user.id,
      org.id,
      { plan: "BASIC" }
    ));
    await providerEntered.promise;
    try {
      await expect(BranchService.createBranchForOrg({
        organizationId: org.id,
        userId: user.id,
        name: "Racing Branch",
        contactPhone: "9876543210",
        idempotencyKey: "racing-branch", futurePlan: "STANDARD",
      })).resolves.toMatchObject({ billingStatus: "ACTIVE" });
    } finally {
      releaseProvider.resolve();
    }

    await expect(checkoutPromise).resolves.toMatchObject({
      subscriptionId: "sub_quantity_fenced",
      summary: { quantity: 1 },
    });
    await expect(testPrisma.branch.count({ where: { organizationId: org.id } }))
      .resolves.toBe(2);
    expect(fakeRazorpay.createSubscription).toHaveBeenCalledTimes(1);
  });

  it("recovers only resolved browser intents belonging to the selected branch within the refresh limit", async () => {
    const owner = await createUser();
    const outsider = await createUser();
    const organization = await createOrg({ ownerId: owner.id, billingModelVersion: "BRANCH_V3" });
    const foreign = await createOrg({ ownerId: outsider.id, billingModelVersion: "BRANCH_V3" });
    const branch = await createBranch({ organizationId: organization.id });
    const sibling = await createBranch({ organizationId: organization.id });
    const other = await createBranch({ organizationId: foreign.id });
    const keys = Array.from({ length: 6 }, () => crypto.randomUUID());
    const applied = { type: "PLAN_UPGRADE", status: "APPLIED", operationStatus: "APPLIED", resolvedAt: new Date() } as const;
    await testPrisma.organizationBillingChange.createMany({ data: [
      { ...applied, organizationId: organization.id, agreementBranchId: branch.id, sequence: 1, idempotencyKey: keys[0] },
      { ...applied, organizationId: organization.id, agreementBranchId: sibling.id, sequence: 1, idempotencyKey: keys[1] },
      { ...applied, organizationId: foreign.id, agreementBranchId: other.id, sequence: 1, idempotencyKey: keys[2] },
      { ...applied, organizationId: organization.id, agreementBranchId: branch.id, sequence: 2, idempotencyKey: keys[3],
        status: "FAILED", operationStatus: "FAILED", failureCategory: "MANUAL_REVIEW_REQUIRED", resolvedAt: null },
      { ...applied, organizationId: organization.id, agreementBranchId: branch.id, sequence: 4, idempotencyKey: keys[4],
        status: "SCHEDULED", operationStatus: "SCHEDULED", resolvedAt: null },
      { ...applied, organizationId: organization.id, agreementBranchId: branch.id, sequence: 3, idempotencyKey: keys[5] },
    ] });
    const overview = await BillingService.listPlansForOrganization(owner.id, organization.id, branch.id, keys);
    expect(overview.resolvedIntentKeys).toEqual([keys[0]]);
    const siblingOverview = await BillingService.listPlansForOrganization(owner.id, organization.id, sibling.id, keys);
    expect(siblingOverview.resolvedIntentKeys).toEqual([keys[1]]);
    await expect(BillingService.listPlansForOrganization(outsider.id, organization.id, branch.id, keys))
      .rejects.toBeInstanceOf(OrganizationAccessNotFoundError);
  });

  it("binds the owner trial and rereads the branch before admitting its first charge", async () => {
    const provider = createFakeRazorpayClient();
    setRazorpayClientForTests(provider);
    const owner = await createUser();
    const other = await createUser();
    const organization = await createOrg({ ownerId: owner.id, billingModelVersion: "BRANCH_V3" });
    const otherWorkspace = await createOrg({ billingModelVersion: "LEGACY", ownerId: owner.id });
    const branch = await createBranch({ organizationId: organization.id });
    const ends = new Date(Date.now() + 5 * 86400000);
    const terms = { status: "ACTIVE", source: "ONBOARDING", trialPlan: "PRO", trialEndsAt: ends } as const;
    await testPrisma.ownerTrialGrant.create({ data: { ...terms, ownerId: other.id, organizationId: organization.id } });
    await testPrisma.ownerTrialGrant.create({ data: { ...terms, ownerId: owner.id, organizationId: otherWorkspace.id } });
    const overview = await BillingService.listPlansForOrganization(owner.id, organization.id, branch.id);
    expect(overview.trial).toBeNull();
    expect(overview.ownerTrialEligibility).toBeNull();
    expect(overview.experience).toMatchObject({ trialPlan: null, trialEndsAt: null, billingAccessSource: "NONE" });
    // Release a legitimately scoped trial during catalogue preparation, before the checkout lease is acquired.
    const originalCreatePlan = vi.mocked(provider.createPlan).getMockImplementation()!;
    vi.mocked(provider.createPlan).mockImplementationOnce(async input => {
      await testPrisma.$transaction([
        testPrisma.ownerTrialGrant.update({ where: { ownerId: other.id }, data: { organizationId: null } }),
        testPrisma.ownerTrialGrant.update({ where: { ownerId: owner.id }, data: { organizationId: organization.id } }),
      ]);
      return originalCreatePlan(input);
    });
    const start = () => withOwnerBillingScope(owner.id, organization.id, branch.id, () =>
      BillingService.createSubscriptionCheckout(owner.id, organization.id, { plan: "BASIC" }));
    const result = await start();
    const expectedStart = Math.ceil(ends.getTime() / 1000);
    expect(result.summary.firstChargeAt).toBe(new Date(expectedStart * 1000).toISOString());
    expect(vi.mocked(provider.createSubscription).mock.calls[0][0].start_at).toBe(expectedStart);
    await testPrisma.branch.update({ where: { id: branch.id }, data: { billingStatus: "ARCHIVED" } });
    await expect(start()).rejects.toThrow("Restore the branch");
    expect(provider.createSubscription).toHaveBeenCalledTimes(1);
  });

  describe("provider-side cancellation of a paid branch", () => {
    async function paidBranch(plan: "BASIC" | "STANDARD" = "STANDARD") {
      const provider = createFakeRazorpayClient();
      setRazorpayClientForTests(provider);
      const owner = await createUser();
      const org = await createOrg({ ownerId: owner.id, billingModelVersion: "BRANCH_V3" });
      const branch = await createBranch({ organizationId: org.id, billingStatus: "PENDING_ACTIVATION", selectedPlan: plan });
      const run = <T>(work: () => Promise<T>) => withOwnerBillingScope(owner.id, org.id, branch.id, work);
      const checkout = await run(() => BillingService.createSubscriptionCheckout(owner.id, org.id, { plan }));
      const amount = plan === "BASIC" ? 9900 : 29900;
      const created = await vi.mocked(provider.createSubscription).mock.results[0].value;
      const start = Math.floor(Date.now() / 1000);
      const end = start + 30 * 86400;
      const active = { ...created, status: "active", payment_method: "card", paid_count: 1, current_start: start, current_end: end };
      const invoice = {
        entity: "invoice" as const, id: "inv_current", payment_id: "pay_current", subscription_id: created.id,
        status: "paid", amount, amount_paid: amount, amount_due: 0, currency: "INR",
        billing_start: start, billing_end: end, paid_at: start,
      };
      const payment = {
        entity: "payment" as const, id: invoice.payment_id, invoice_id: invoice.id, amount: invoice.amount,
        status: "captured", captured: true, currency: "INR", method: "card", order_id: null,
      };
      vi.mocked(provider.fetchSubscription).mockResolvedValue(active);
      vi.mocked(provider.fetchSubscriptionInvoices).mockResolvedValue({ entity: "collection", count: 1, items: [invoice] });
      vi.mocked(provider.fetchPayment).mockResolvedValue(payment);
      await expect(run(() => BillingService.verifySubscriptionSuccess(owner.id, org.id, {
        changeId: checkout.changeId, razorpay_subscription_id: created.id, razorpay_payment_id: payment.id,
        razorpay_signature: hmacSha256Hex(`${payment.id}|${created.id}`, "secret"),
      }))).resolves.toMatchObject({ verified: true, operation: { operationStatus: "APPLIED" } });

      const where = { organizationId: org.id, agreementBranchId: branch.id };
      const ledger = async () => ({
        invoices: await testPrisma.organizationSubscriptionInvoice.findMany({ where }),
        history: await testPrisma.organizationSubscriptionHistory.findMany({ where, orderBy: { id: "asc" } }),
      });
      const original = await ledger();
      const subscription = () => testPrisma.organizationSubscription.findUniqueOrThrow({ where: { currentAgreementBranchId: branch.id } });
      const before = await subscription();
      const cancelled = { ...active, status: "cancelled" };
      vi.mocked(provider.fetchSubscription).mockResolvedValue(cancelled);
      const reconcile = () => run(() => BillingReconciliationService.reconcileProviderSubscription(created.id));
      const webhook = (eventId: string, withPayment = false) => {
        const raw = JSON.stringify(withPayment
          ? { event: "invoice.paid", payload: { invoice: { entity: invoice } } }
          : { event: "subscription.cancelled", payload: { subscription: { entity: { id: created.id } } } });
        return BillingService.handleRazorpayWebhook(raw, hmacSha256Hex(raw, "webhook_secret"), eventId);
      };
      const openRecovery = async () => {
        await testPrisma.organizationSubscription.update({ where: { id: before.id }, data: { status: "PENDING" } });
        vi.mocked(provider.fetchSubscription).mockResolvedValueOnce({ ...active, status: "pending" });
        const recovery = await run(() => BillingService.getRecoveryCheckout(owner.id, org.id, undefined, "recover"));
        if (!("changeId" in recovery)) throw new Error("Expected recovery on the current mandate");
        return testPrisma.organizationBillingChange.findUniqueOrThrow({ where: { id: recovery.changeId } });
      };
      return { provider, branch, where, before, original, ledger, subscription, reconcile, webhook, cancelled, invoice, payment, openRecovery };
    }

    it("acknowledges only the original paid period without renewing access or rewriting history", async () => {
      const { provider, branch, where, before, original, ledger, subscription, reconcile, webhook } = await paidBranch();
      expect(original.invoices).toHaveLength(1);
      expect(original.history).toContainEqual(expect.objectContaining({ event: "provider_paid_period_confirmed" }));
      expect(before.paidThrough!.getTime()).toBeGreaterThan(Date.now());
      await expect(webhook("evt_cancelled")).resolves.toMatchObject({ ok: true, agreementBranchId: branch.id });
      await expect(webhook("evt_cancelled")).resolves.toMatchObject({ duplicate: true });
      await expect(webhook("evt_late_invoice", true)).resolves.toMatchObject({ ok: true });
      await expect(reconcile()).resolves.toMatchObject({
        confirmedPaidPeriod: false, evidenceKind: "PENDING", payment: null, subscription: { status: "CANCELLED" },
      });
      expect(await subscription()).toMatchObject({
        status: "CANCELLED", paidThrough: before.paidThrough, lastPaymentConfirmedAt: before.lastPaymentConfirmedAt,
        lastConfirmedInvoiceId: before.lastConfirmedInvoiceId, lastConfirmedPaymentId: before.lastConfirmedPaymentId,
        confirmedCommercialIntentChangeId: before.confirmedCommercialIntentChangeId,
      });
      expect(await ledger()).toEqual(original);
      expect(await testPrisma.organizationBillingChange.findMany({ where })).toMatchObject([
        { id: before.confirmedCommercialIntentChangeId, status: "APPLIED", operationStatus: "APPLIED" },
      ]);
      expect(provider.cancelSubscription).not.toHaveBeenCalled();
      expect(provider.updateSubscription).not.toHaveBeenCalled();
      expect(await EntitlementService.getBranchProfile(branch.id)).toMatchObject({ canWrite: true, effectivePlan: "STANDARD" });
      vi.useFakeTimers({ toFake: ["Date"] });
      try {
        vi.setSystemTime(before.paidThrough!);
        expect(await EntitlementService.getBranchProfile(branch.id)).toMatchObject({ canWrite: false });
      } finally {
        vi.useRealTimers();
      }
    });

    it.each([
      { first: "invoice.paid", recovery: false },
      { first: "subscription.cancelled", recovery: false },
      { first: "invoice.paid", recovery: true },
      { first: "subscription.cancelled", recovery: true },
    ])("keeps one review for a missing invoice link with $first first and recovery=$recovery", async ({ first, recovery }) => {
      const {
        provider, branch, where, before, original, ledger, subscription, webhook, invoice, payment, openRecovery,
      } = await paidBranch();
      const pending = recovery ? await openRecovery() : null;
      vi.mocked(provider.fetchPayment).mockResolvedValue({
        ...payment, invoice_id: null, subscription_id: invoice.subscription_id,
      });

      const reviewIds = new Set<string>();
      async function deliver(eventId: string, invoiceEvent: boolean) {
        const error = await webhook(eventId, invoiceEvent).catch((reason: unknown) => reason);
        if (!(error instanceof BillingManualReviewRequiredError)) throw new Error("Expected a retryable manual review");
        reviewIds.add(error.changeId);
        expect(await testPrisma.razorpayWebhookEvent.findUniqueOrThrow({ where: { eventId } }))
          .toMatchObject({ processedAt: null, processingError: expect.any(String) });
      }

      const second = first === "invoice.paid" ? "subscription.cancelled" : "invoice.paid";
      for (const [index, event] of [first, second, first, second].entries()) {
        await deliver(`evt_missing_link_${index}`, event === "invoice.paid");
      }
      expect(await EntitlementService.getBranchProfile(branch.id)).toMatchObject({ canWrite: true });
      vi.useFakeTimers({ toFake: ["Date"] });
      try {
        vi.setSystemTime(new Date(before.paidThrough!.getTime() + 1000));
        await deliver("evt_late_missing_link", true);
        expect(await EntitlementService.getBranchProfile(branch.id)).toMatchObject({ canWrite: false });
      } finally {
        vi.useRealTimers();
      }

      const reviews = await testPrisma.organizationBillingChange.findMany({
        where: { ...where, failureCategory: "MANUAL_REVIEW_REQUIRED" },
      });
      expect(reviews).toHaveLength(1);
      expect(reviewIds).toEqual(new Set([reviews[0].id]));
      expect(reviews[0]).toMatchObject({
        type: "COMMERCIAL_RECONCILIATION", failureCode: "INVOICE_PAYMENT_MISMATCH",
        idempotencyKey: `commercial-reconciliation:${before.organizationId}:${before.id}:${before.confirmedCommercialIntentChangeId}`,
      });
      if (pending) {
        expect(await testPrisma.organizationBillingChange.findUniqueOrThrow({ where: { id: pending.id } })).toEqual(pending);
      }
      expect(await subscription()).toMatchObject({ status: "CANCELLED", paidThrough: before.paidThrough });
      const after = await ledger();
      expect(after.invoices).toEqual(original.invoices);
      expect(after.history).toEqual(expect.arrayContaining(original.history));
    });

    it("checks for ambiguous paid invoices even when the cancelled mandate omits its period", async () => {
      const { provider, cancelled, invoice, reconcile, original, ledger, where } = await paidBranch("BASIC");
      vi.mocked(provider.fetchSubscription).mockResolvedValue({ ...cancelled, current_start: null, current_end: null });
      await expect(reconcile()).resolves.toMatchObject({ confirmedPaidPeriod: false, subscription: { status: "CANCELLED" } });
      expect(await ledger()).toEqual(original);
      vi.mocked(provider.fetchSubscriptionInvoices).mockResolvedValue({ entity: "collection", count: 2, items: [
        invoice, { ...invoice, id: "inv_second", payment_id: "pay_second" },
      ] });
      await expect(reconcile()).rejects.toBeInstanceOf(BillingManualReviewRequiredError);
      expect(await testPrisma.organizationBillingChange.findFirstOrThrow({
        where: { ...where, type: "COMMERCIAL_RECONCILIATION" },
      })).toMatchObject({ failureCode: "AMBIGUOUS_PROVIDER_EVIDENCE" });
      expect((await ledger()).invoices).toEqual(original.invoices);
    });

    it.each(["amount", "partial refund", "missing invoice link", "paid timestamp", "different period", "untrusted receipt"] as const)(
      "requires review without altering the original paid ledger for %s", async scenario => {
        const { provider, where, before, original, ledger, subscription, webhook, invoice, payment } = await paidBranch();
        if (scenario === "amount") vi.mocked(provider.fetchPayment).mockResolvedValue({ ...payment, amount: 29800 });
        if (scenario === "partial refund") vi.mocked(provider.fetchPayment).mockResolvedValue({
          ...payment, amount_refunded: 100, refund_status: "partial",
        });
        if (scenario === "missing invoice link") vi.mocked(provider.fetchPayment).mockResolvedValue({
          ...payment, invoice_id: null, subscription_id: invoice.subscription_id,
        });
        if (scenario === "paid timestamp") invoice.paid_at += 1;
        if (scenario === "different period") invoice.billing_end += 86400;
        if (scenario === "untrusted receipt") await testPrisma.organizationSubscription.update({
          where: { id: before.id }, data: { lastConfirmedPaymentId: null },
        });
        await expect(webhook("evt_conflict", scenario === "missing invoice link")).rejects.toBeInstanceOf(BillingManualReviewRequiredError);
        expect(await testPrisma.organizationBillingChange.findFirstOrThrow({
          where: { ...where, type: "COMMERCIAL_RECONCILIATION" },
        })).toMatchObject({ failureCategory: "MANUAL_REVIEW_REQUIRED" });
        expect(await subscription()).toMatchObject({ status: "CANCELLED", paidThrough: before.paidThrough });
        // A genuine mismatch appends a review audit. The paid rows must remain intact.
        const after = await ledger();
        expect(after.invoices).toEqual(original.invoices);
        expect(after.history).toEqual(expect.arrayContaining(original.history));
      }
    );
  });

  async function retiredAggregateSettlement() {
    const provider = createFakeRazorpayClient();
    setRazorpayClientForTests(provider);
    const owner = await createUser();
    const organization = await createOrg({ ownerId: owner.id, billingModelVersion: "WORKSPACE_V2" });
    const branch = await createBranch({ organizationId: organization.id });
    // Store the original payment at Razorpay's second precision, then retire the
    // aggregate after its paid period, as in closed-history catalogue recovery.
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(new Date("2024-02-01T00:00:00Z"));
    const source = await createSaasSubscription({ organizationId: organization.id, plan: "PRO" })
      .finally(() => vi.useRealTimers());
    // The catalogue recovery projects old PRO as STANDARD without repricing its invoice.
    await testPrisma.organizationBillingChange.update({
      where: { id: source.confirmedCommercialIntentChangeId! },
      data: { fromPlan: "STANDARD", toPlan: "STANDARD", authorizedPlan: "STANDARD" },
    });
    const retired = await testPrisma.organizationSubscription.update({
      where: { id: source.id }, data: { plan: "STANDARD", status: "EXPIRED", currentOrganizationId: null },
    });
    const original = await testPrisma.organizationSubscriptionInvoice.findUniqueOrThrow({
      where: { razorpayInvoiceId: source.lastConfirmedInvoiceId! },
    });
    expect(original.amountPaidSubunits).toBe(49900);
    await testPrisma.organization.update({ where: { id: organization.id }, data: { billingModelVersion: "BRANCH_V3" } });
    const agreement = await testPrisma.branchBillingAgreement.create({ data: {
      branchId: branch.id, organizationId: organization.id, selectedPlan: "STANDARD",
    } });
    const invoice = {
      entity: "invoice" as const, id: original.razorpayInvoiceId, status: "paid", currency: original.currency,
      amount: original.amountSubunits, amount_paid: original.amountPaidSubunits, amount_due: 0,
      payment_id: original.razorpayPaymentId!, subscription_id: source.razorpaySubscriptionId,
      billing_start: original.periodStart!.getTime() / 1000, billing_end: original.periodEnd!.getTime() / 1000,
      paid_at: original.paidAt!.getTime() / 1000,
    };
    vi.mocked(provider.fetchSubscription).mockResolvedValue({ id: source.razorpaySubscriptionId, entity: "subscription",
      plan_id: source.razorpayPlanId, status: "expired", total_count: 120, quantity: 1 });
    const payment = { id: invoice.payment_id, entity: "payment" as const, amount: invoice.amount,
      currency: invoice.currency, status: "captured", captured: true, method: "card", order_id: null };
    vi.mocked(provider.fetchPayment).mockResolvedValue({ ...payment, invoice_id: invoice.id });
    vi.mocked(provider.fetchSubscriptionInvoices).mockResolvedValue({ entity: "collection", count: 1, items: [invoice] });
    const raw = JSON.stringify({ event: "invoice.paid", payload: { invoice: { entity: invoice } } });
    const replay = (id: string) => BillingService.handleRazorpayWebhook(raw, hmacSha256Hex(raw, "webhook_secret"), id);
    return { provider, source, original, organization, branch, agreement, retired, invoice, payment, replay };
  }

  it.each([
    ["missing invoice ID", {}],
    ["null invoice ID and changed amount", { invoice_id: null, amount: 49800 }],
    ["missing invoice ID and partial refund", { amount_refunded: 100, refund_status: "partial" }],
  ] as const)("requires review for a retired aggregate payment with %s", async (_scenario, changes) => {
    const { provider, source, payment, replay, retired, original, branch, agreement } = await retiredAggregateSettlement();
    vi.mocked(provider.fetchPayment).mockResolvedValue({
      ...payment, subscription_id: source.razorpaySubscriptionId, ...changes,
    });

    await expect(replay("evt_unlinked")).rejects.toBeInstanceOf(BillingManualReviewRequiredError);
    expect(await testPrisma.organizationBillingChange.findFirstOrThrow({
      where: { type: "COMMERCIAL_RECONCILIATION", organizationSubscriptionId: source.id },
    })).toMatchObject({ agreementBranchId: null, failureCategory: "MANUAL_REVIEW_REQUIRED",
      failureCode: "INVOICE_PAYMENT_MISMATCH" });
    expect(await testPrisma.razorpayWebhookEvent.findUniqueOrThrow({ where: { eventId: "evt_unlinked" } }))
      .toMatchObject({ processedAt: null, processingError: expect.any(String) });
    expect(await testPrisma.organizationSubscription.findUniqueOrThrow({ where: { id: source.id } })).toEqual(retired);
    expect(await testPrisma.organizationSubscriptionInvoice.findMany({ where: { organizationSubscriptionId: source.id } })).toEqual([original]);
    expect(await testPrisma.branchBillingAgreement.findUniqueOrThrow({ where: { branchId: branch.id } })).toEqual(agreement);
  });

  it("accepts a retired aggregate authorization when the paid invoice names a different payment", async () => {
    const { provider, source, retired, branch } = await retiredAggregateSettlement();
    const authorization = { id: "pay_authorization", entity: "payment" as const, subscription_id: source.razorpaySubscriptionId,
      status: "authorized", captured: false, amount: 500, currency: "INR", method: "card", order_id: null };
    vi.mocked(provider.fetchPayment).mockResolvedValue(authorization);
    const raw = JSON.stringify({ event: "subscription.authenticated", payload: { payment: { entity: authorization } } });
    await expect(BillingService.handleRazorpayWebhook(raw, hmacSha256Hex(raw, "webhook_secret"), "evt_authorization"))
      .resolves.toMatchObject({ ok: true, agreementBranchId: null });
    expect(provider.fetchPayment).toHaveBeenCalledWith(authorization.id);
    expect(await testPrisma.organizationBillingChange.count({ where: { type: "COMMERCIAL_RECONCILIATION" } })).toBe(0);
    expect(await testPrisma.organizationSubscription.findUniqueOrThrow({ where: { id: source.id } })).toEqual(retired);
    expect((await EntitlementService.getBranchProfile(branch.id)).canWrite).toBe(false);
  });

  it("acknowledges only exact replays of a retired aggregate settlement under new event IDs", async () => {
    const { provider, source, original, organization, branch, agreement, retired, invoice, replay } = await retiredAggregateSettlement();
    for (const eventId of ["evt_old", "evt_redelivered"]) {
      await expect(replay(eventId)).resolves.toMatchObject({ ok: true, agreementBranchId: null });
      expect(await testPrisma.razorpayWebhookEvent.findUniqueOrThrow({ where: { eventId } }))
        .toMatchObject({ processedAt: expect.any(Date), processingError: null });
    }
    expect(provider.fetchPayment).toHaveBeenCalledTimes(2);
    expect(await testPrisma.organizationBillingChange.count({ where: { type: "COMMERCIAL_RECONCILIATION" } })).toBe(0);

    // Same identifiers with a changed settlement are not a replay.
    vi.mocked(provider.fetchSubscriptionInvoices).mockResolvedValue({ entity: "collection", count: 1,
      items: [{ ...invoice, paid_at: invoice.paid_at + 1 }] });
    await expect(replay("evt_changed")).rejects.toBeInstanceOf(BillingManualReviewRequiredError);
    expect(await testPrisma.organizationSubscription.findUniqueOrThrow({ where: { id: source.id } })).toEqual(retired);
    expect(await testPrisma.organizationSubscriptionInvoice.findMany({ where: { organizationId: organization.id } })).toEqual([original]);
    expect(await testPrisma.branchBillingAgreement.findUniqueOrThrow({ where: { branchId: branch.id } })).toEqual(agreement);
    expect((await EntitlementService.getBranchProfile(branch.id)).canWrite).toBe(false);
    expect(provider.createSubscription).not.toHaveBeenCalled();
    expect(provider.cancelSubscription).not.toHaveBeenCalled();
  });

  it("quarantines a late renewable aggregate receipt after branch conversion", async () => {
    const provider = createFakeRazorpayClient();
    setRazorpayClientForTests(provider);
    const owner = await createUser();
    const organization = await createOrg({ ownerId: owner.id, billingModelVersion: "WORKSPACE_V2" });
    const branch = await createBranch({ organizationId: organization.id });
    const source = await createSaasSubscription({ organizationId: organization.id, plan: "STANDARD" });
    await testPrisma.organizationSubscription.update({ where: { id: source.id }, data: { status: "CANCELLED" } });
    await testPrisma.organization.update({ where: { id: organization.id }, data: { billingModelVersion: "BRANCH_V3" } });
    await testPrisma.branchBillingAgreement.create({ data: { branchId: branch.id, organizationId: organization.id, selectedPlan: "PRO",
      legacyCoverageSubscriptionId: source.id, legacyCoverageEndsAt: source.paidThrough } });
    vi.mocked(provider.fetchSubscription).mockResolvedValue({ id: source.razorpaySubscriptionId, entity: "subscription",
      plan_id: source.razorpayPlanId, status: "active", total_count: 120, quantity: 1 });
    const raw = JSON.stringify({ event: "subscription.activated", payload: { subscription: { entity: { id: source.razorpaySubscriptionId } } } });
    await expect(BillingService.handleRazorpayWebhook(raw, hmacSha256Hex(raw, "webhook_secret"), "evt_retired_aggregate"))
      .rejects.toBeInstanceOf(BillingManualReviewRequiredError);
    expect(await testPrisma.organizationSubscription.findUniqueOrThrow({ where: { id: source.id } })).toMatchObject({ status: "CANCELLED", paidThrough: source.paidThrough });
    expect(await testPrisma.organizationBillingChange.findFirstOrThrow({ where: { type: "COMMERCIAL_RECONCILIATION" } }))
      .toMatchObject({ agreementBranchId: null, failureCode: "RETIRED_AGGREGATE_STATE_MISMATCH" });
    expect(await EntitlementService.getBranchProfile(branch.id)).toMatchObject({ effectivePlan: "STANDARD", canWrite: true });
    expect(provider.createSubscription).not.toHaveBeenCalled();
    expect(provider.cancelSubscription).not.toHaveBeenCalled();
  });

  it("reconciles the original unpaid branch authorization after browser checkout expiry", async () => {
    const provider = createFakeRazorpayClient();
    setRazorpayClientForTests(provider);
    const owner = await createUser();
    const organization = await createOrg({ ownerId: owner.id, billingModelVersion: "BRANCH_V3" });
    const branch = await createBranch({ organizationId: organization.id, billingStatus: "PENDING_ACTIVATION" });
    const run = <T>(work: () => Promise<T>) => withOwnerBillingScope(owner.id, organization.id, branch.id, work);
    const first = await run(() => BillingService.createSubscriptionCheckout(owner.id, organization.id, { plan: "BASIC" }));
    await testPrisma.organizationBillingChange.update({ where: { id: first.changeId }, data: { confirmationDeadlineAt: new Date(Date.now() - 1000) } });
    const operation = await run(() => BillingService.getBillingOperation(owner.id, organization.id, first.changeId));
    expect(operation.checkout).toBeUndefined();
    expect(operation.operation).toMatchObject({ id: first.changeId, operationStatus: "AWAITING_PROVIDER_CONFIRMATION" });
    await expect(run(() => BillingService.createSubscriptionCheckout(owner.id, organization.id, { plan: "BASIC" })))
      .rejects.toMatchObject({ existingChangeId: first.changeId });
    expect((await testPrisma.organizationBillingChange.findUniqueOrThrow({ where: { id: first.changeId } })).resolvedAt).toBeNull();
    const created = await vi.mocked(provider.createSubscription).mock.results[0].value;
    vi.mocked(provider.fetchSubscription).mockResolvedValue({ ...created, status: "expired" });
    vi.mocked(provider.fetchSubscriptionInvoices).mockResolvedValue({ entity: "collection", items: [], count: 0 });
    const result = await run(() => BillingReconciliationService.reconcileProviderSubscription(created.id));
    expect(result.subscription).toMatchObject({ status: "EXPIRED", paidThrough: null });
    expect(result.commercialIntentChangeId).toBe(first.changeId);
    expect((await EntitlementService.getBranchProfile(branch.id)).canWrite).toBe(false);
    expect(provider.createSubscription).toHaveBeenCalledTimes(1);
    const retry = await run(() => BillingService.retryBillingOperation(owner.id, organization.id, first.changeId));
    expect(retry).toMatchObject({ operation: { id: first.changeId, operationStatus: "FAILED" } });
    expect(retry).not.toHaveProperty("checkout");
    vi.mocked(provider.createSubscription).mockImplementationOnce(async request => providerSubscriptionForCreate(request, "sub_basic_after_expiry"));
    const next = await run(() => BillingService.createSubscriptionCheckout(owner.id, organization.id, { plan: "BASIC" }));
    expect(next).toMatchObject({ subscriptionId: "sub_basic_after_expiry", summary: { quantity: 1 } });
    expect(next.changeId).not.toBe(first.changeId);
    expect(await testPrisma.organizationSubscription.findUniqueOrThrow({ where: { razorpaySubscriptionId: created.id } }))
      .toMatchObject({ status: "EXPIRED", currentAgreementBranchId: null, agreementBranchId: branch.id });
    expect(await EntitlementService.getBranchProfile(branch.id)).toMatchObject({ canWrite: false });
    expect(provider.createSubscription).toHaveBeenCalledTimes(2);
    expect(provider.cancelSubscription).not.toHaveBeenCalled();
  });

  it("isolates a lost provider response and recovers only its original branch operation", async () => {
    const provider = createFakeRazorpayClient();
    const accepted: ReturnType<typeof providerSubscriptionForCreate>[] = [];
    vi.mocked(provider.createSubscription).mockImplementationOnce(async request => {
      accepted.push(providerSubscriptionForCreate(request, "sub_lost_basic"));
      throw new RazorpayApiError("response lost", { kind: "NETWORK" });
    });
    setRazorpayClientForTests(provider);
    const owner = await createUser();
    const organization = await createOrg({ ownerId: owner.id, billingModelVersion: "BRANCH_V3" });
    const [basic, standard] = await Promise.all((["BASIC", "STANDARD"] as const).map(async plan => {
      const branch = await createBranch({ organizationId: organization.id, billingStatus: "PENDING_ACTIVATION", selectedPlan: plan });

      return branch;
    }));
    const run = <T>(branchId: string, work: () => Promise<T>) => withOwnerBillingScope(owner.id, organization.id, branchId, work);
    const checkout = (branchId: string, plan: "BASIC" | "STANDARD") => run(branchId, () => BillingService.createSubscriptionCheckout(owner.id, organization.id, { plan }));
    await expect(checkout(basic.id, "BASIC")).rejects.toBeInstanceOf(BillingManualReviewRequiredError);
    const change = await testPrisma.organizationBillingChange.findFirstOrThrow({ where: { organizationId: organization.id, agreementBranchId: basic.id } });
    const recover = (branchId: string) => run(branchId, () => BillingService.retryBillingOperation(owner.id, organization.id, change.id));
    await expect(recover(standard.id)).rejects.toThrow("not found");
    expect((await checkout(standard.id, "STANDARD")).summary.quantity).toBe(1);
    const candidate = accepted[0];
    expect(candidate.notes?.branch_agreement_id).toBe(basic.id);
    vi.mocked(provider.listSubscriptions!).mockResolvedValueOnce({ entity: "collection", count: 1,
      items: [{ ...candidate, notes: { ...candidate.notes, branch_agreement_id: standard.id } }] });
    await expect(recover(basic.id)).rejects.toBeInstanceOf(BillingManualReviewRequiredError);
    vi.mocked(provider.listSubscriptions!).mockResolvedValueOnce({ entity: "collection", count: 1, items: accepted });
    await expect(recover(basic.id)).resolves.toMatchObject({ resolutionOutcome: "PROVIDER_STATE_ADOPTED", checkout: { subscriptionId: candidate.id } });
    expect(provider.createSubscription).toHaveBeenCalledTimes(2);
    expect(provider.cancelSubscription).not.toHaveBeenCalled();
    expect(await testPrisma.organizationSubscription.count({ where: { organizationId: organization.id } })).toBe(2);
    expect((await EntitlementService.getBranchProfile(basic.id)).canWrite).toBe(false);
  });

  it("adopts an accepted create after a lost response without issuing a second provider mutation", async () => {
    const fakeRazorpay = createFakeRazorpayClient();
    let accepted: ReturnType<typeof providerSubscriptionForCreate> | null = null;
    let submittedNotes: Record<string, string> | null = null;
    vi.mocked(fakeRazorpay.createSubscription).mockImplementationOnce(async input => {
      accepted = providerSubscriptionForCreate(input, "sub_lost_response");
      submittedNotes = input.notes;
      throw new RazorpayApiError("provider response was lost", { kind: "NETWORK" });
    });
    setRazorpayClientForTests(fakeRazorpay);
    const user = await createUser();
    const org = await createOrg({
      ownerId: user.id,
      billingModelVersion: "WORKSPACE_V2",
    });
    await createBranch({ organizationId: org.id });

    await expect(BillingService.createSubscriptionCheckout(user.id, org.id, { plan: "BASIC" }))
      .rejects.toBeInstanceOf(BillingManualReviewRequiredError);

    const change = await testPrisma.organizationBillingChange.findFirstOrThrow({
      where: { organizationId: org.id, provisioningIntentVersion: 1 },
    });
    expect(change).toMatchObject({
      organizationId: org.id,
      organizationSubscriptionId: null,
      operationStatus: "FAILED",
      failureCategory: "MANUAL_REVIEW_REQUIRED",
      failureCode: "SUBSCRIPTION_CREATE_OUTCOME_UNKNOWN",
      authorizedProviderMode: "TEST",
      authorizedBillingModelVersion: "WORKSPACE_V2",
      authorizedPlan: "BASIC",
      authorizedQuantity: 1,
      authorizedRazorpaySubscriptionId: null,
      attemptCount: 1,
      resolvedAt: null,
    });
    expect(change.providerMutationAdmittedAt).toBeInstanceOf(Date);
    expect(change.authorizedProviderExpireAt).toBeInstanceOf(Date);
    expect(submittedNotes).toMatchObject({
      app: "lab_lords",
      billing_type: "saas_subscription",
      organization_id: org.id,
      provider_mode: "TEST",
      billing_change_id: change.id,
      billing_model_version: "WORKSPACE_V2",
      plan: "BASIC",
      provider_plan_id: "plan_basic",
      quantity: "1",
      offer_id: "none",
      start_at: "immediate",
      total_count: "120",
    });
    expect(fakeRazorpay.createSubscription).toHaveBeenCalledTimes(1);
    expect(fakeRazorpay.cancelSubscription).not.toHaveBeenCalled();
    await expect(testPrisma.organizationSubscription.findUnique({
      where: { currentOrganizationId: org.id },
    })).resolves.toBeNull();

    if (!accepted) throw new Error("Accepted provider subscription was not captured");
    const acceptedProvider = accepted as ReturnType<typeof providerSubscriptionForCreate>;
    vi.mocked(fakeRazorpay.listSubscriptions!).mockResolvedValueOnce({
      entity: "collection",
      count: 1,
      items: [acceptedProvider],
    });

    await expect(BillingService.retryBillingOperation(user.id, org.id, change.id))
      .resolves.toMatchObject({
        resolutionOutcome: "PROVIDER_STATE_ADOPTED",
        checkout: { subscriptionId: "sub_lost_response" },
      });
    expect(fakeRazorpay.createSubscription).toHaveBeenCalledTimes(1);
    expect(fakeRazorpay.cancelSubscription).not.toHaveBeenCalled();
    await expect(testPrisma.organizationSubscription.findUniqueOrThrow({
      where: { currentOrganizationId: org.id },
    })).resolves.toMatchObject({
      organizationId: org.id,
      providerMode: "TEST",
      razorpaySubscriptionId: "sub_lost_response",
      status: "CREATED",
      paidThrough: null,
    });
    await expect(testPrisma.organizationBillingChangeAudit.findMany({
      where: { changeId: change.id },
      orderBy: { createdAt: "asc" },
    })).resolves.toMatchObject([
      { outcome: "PROVISIONING_INTENT_CREATED", attemptCount: 0 },
      { outcome: "PROVIDER_MUTATION_ADMITTED", attemptCount: 1 },
      { outcome: "MANUAL_REVIEW_REQUIRED", failureCode: "SUBSCRIPTION_CREATE_OUTCOME_UNKNOWN" },
      { outcome: "PROVIDER_STATE_ADOPTED", providerSubscriptionId: "sub_lost_response" },
    ]);
  });

  it("does not adopt a recovered provider subscription after local billing state advances", async () => {
    const fakeRazorpay = createFakeRazorpayClient();
    let accepted: ReturnType<typeof providerSubscriptionForCreate> | null = null;
    vi.mocked(fakeRazorpay.createSubscription).mockImplementationOnce(async input => {
      accepted = providerSubscriptionForCreate(input, "sub_stale_local_state");
      throw new RazorpayApiError("provider response was lost", { kind: "NETWORK" });
    });
    setRazorpayClientForTests(fakeRazorpay);
    const user = await createUser();
    const org = await createOrg({
      ownerId: user.id,
      billingModelVersion: "WORKSPACE_V2",
    });
    await createBranch({ organizationId: org.id });

    await expect(BillingService.createSubscriptionCheckout(user.id, org.id, { plan: "BASIC" }))
      .rejects.toBeInstanceOf(BillingManualReviewRequiredError);
    const change = await testPrisma.organizationBillingChange.findFirstOrThrow({
      where: { organizationId: org.id, provisioningIntentVersion: 1 },
    });
    if (!accepted) throw new Error("Accepted provider subscription was not captured");
    vi.mocked(fakeRazorpay.listSubscriptions!).mockResolvedValueOnce({
      entity: "collection",
      count: 1,
      items: [accepted as ReturnType<typeof providerSubscriptionForCreate>],
    });
    await testPrisma.organization.update({
      where: { id: org.id },
      data: { billingMutationSequence: { increment: 1 } },
    });

    await expect(BillingService.retryBillingOperation(user.id, org.id, change.id))
      .rejects.toBeInstanceOf(BillingManualReviewRequiredError);

    expect(fakeRazorpay.createSubscription).toHaveBeenCalledTimes(1);
    expect(fakeRazorpay.cancelSubscription).not.toHaveBeenCalled();
    await expect(testPrisma.organizationSubscription.findUnique({
      where: { currentOrganizationId: org.id },
    })).resolves.toBeNull();
    await expect(testPrisma.organizationBillingChange.findUniqueOrThrow({
      where: { id: change.id },
    })).resolves.toMatchObject({
      failureCategory: "MANUAL_REVIEW_REQUIRED",
      failureCode: "SUBSCRIPTION_CREATE_LOCAL_FINALIZATION_FAILED",
      resolvedAt: null,
    });
  });

  it("audits a runtime-mode mismatch without reading or mutating provider state", async () => {
    const fakeRazorpay = createFakeRazorpayClient();
    vi.mocked(fakeRazorpay.createSubscription).mockImplementationOnce(async input => {
      void providerSubscriptionForCreate(input, "sub_mode_mismatch");
      throw new RazorpayApiError("provider response was lost", { kind: "NETWORK" });
    });
    setRazorpayClientForTests(fakeRazorpay);
    const user = await createUser();
    const org = await createOrg({ billingModelVersion: "LEGACY", ownerId: user.id });

    await expect(BillingService.createSubscriptionCheckout(user.id, org.id, { plan: "BASIC" }))
      .rejects.toBeInstanceOf(BillingManualReviewRequiredError);
    const change = await testPrisma.organizationBillingChange.findFirstOrThrow({
      where: { organizationId: org.id, provisioningIntentVersion: 1 },
    });

    vi.stubEnv("RAZORPAY_MODE", "LIVE");
    vi.stubEnv("RAZORPAY_KEY_ID", "rzp_live_key");
    // Model a legitimate Live runtime encountering a stored Test intent. Local
    // Live configuration is rejected earlier, before operation reconciliation.
    // The adapter remains injected and the database remains the disposable test DB.
    vi.stubEnv("VERCEL_ENV", "production");
    await expect(BillingService.getBillingOperation(user.id, org.id, change.id))
      .resolves.toMatchObject({
        operation: { id: change.id },
        resolutionHistory: expect.arrayContaining([
          expect.objectContaining({ outcome: "MANUAL_REVIEW_REQUIRED" }),
        ]),
      });
    await expect(BillingService.retryBillingOperation(user.id, org.id, change.id))
      .rejects.toBeInstanceOf(BillingManualReviewRequiredError);

    expect(fakeRazorpay.listSubscriptions).not.toHaveBeenCalled();
    expect(fakeRazorpay.fetchSubscription).not.toHaveBeenCalled();
    expect(fakeRazorpay.createSubscription).toHaveBeenCalledTimes(1);
    await expect(testPrisma.organizationBillingChange.findUniqueOrThrow({
      where: { id: change.id },
    })).resolves.toMatchObject({
      failureCategory: "MANUAL_REVIEW_REQUIRED",
      failureCode: "SUBSCRIPTION_CREATE_MODE_MISMATCH",
      resolvedAt: null,
    });
    await expect(testPrisma.organizationBillingChangeAudit.findMany({
      where: { changeId: change.id },
    })).resolves.toEqual(expect.arrayContaining([
      expect.objectContaining({
        outcome: "MANUAL_REVIEW_RETAINED",
        failureCode: "SUBSCRIPTION_CREATE_MODE_MISMATCH",
      }),
    ]));
  });

  it("keeps multiple exact provider matches in manual review without cancelling or recreating them", async () => {
    const fakeRazorpay = createFakeRazorpayClient();
    let accepted: ReturnType<typeof providerSubscriptionForCreate> | null = null;
    vi.mocked(fakeRazorpay.createSubscription).mockImplementationOnce(async input => {
      accepted = providerSubscriptionForCreate(input, "sub_duplicate_a");
      throw new RazorpayApiError("provider response was lost", { kind: "NETWORK" });
    });
    setRazorpayClientForTests(fakeRazorpay);
    const user = await createUser();
    const org = await createOrg({ billingModelVersion: "LEGACY", ownerId: user.id });

    await expect(BillingService.createSubscriptionCheckout(user.id, org.id, { plan: "BASIC" }))
      .rejects.toBeInstanceOf(BillingManualReviewRequiredError);
    const change = await testPrisma.organizationBillingChange.findFirstOrThrow({
      where: { organizationId: org.id, provisioningIntentVersion: 1 },
    });
    if (!accepted) throw new Error("Accepted provider subscription was not captured");
    const acceptedProvider = accepted as ReturnType<typeof providerSubscriptionForCreate>;
    vi.mocked(fakeRazorpay.listSubscriptions!).mockResolvedValueOnce({
      entity: "collection",
      count: 2,
      items: [acceptedProvider, { ...acceptedProvider, id: "sub_duplicate_b" }],
    });

    await expect(BillingService.retryBillingOperation(user.id, org.id, change.id))
      .rejects.toBeInstanceOf(BillingManualReviewRequiredError);

    expect(fakeRazorpay.createSubscription).toHaveBeenCalledTimes(1);
    expect(fakeRazorpay.cancelSubscription).not.toHaveBeenCalled();
    await expect(testPrisma.organizationBillingChange.findUniqueOrThrow({
      where: { id: change.id },
    })).resolves.toMatchObject({
      failureCategory: "MANUAL_REVIEW_REQUIRED",
      failureCode: "SUBSCRIPTION_CREATE_MULTIPLE_MATCHES",
      resolvedAt: null,
    });
    await expect(testPrisma.organizationSubscription.count({
      where: { organizationId: org.id },
    })).resolves.toBe(0);
  });

  it("keeps an authorized or charged unknown match in manual review without granting access", async () => {
    const fakeRazorpay = createFakeRazorpayClient();
    let accepted: ReturnType<typeof providerSubscriptionForCreate> | null = null;
    vi.mocked(fakeRazorpay.createSubscription).mockImplementationOnce(async input => {
      accepted = providerSubscriptionForCreate(input, "sub_unknown_charged");
      throw new RazorpayApiError("provider response was lost", { kind: "NETWORK" });
    });
    setRazorpayClientForTests(fakeRazorpay);
    const user = await createUser();
    const org = await createOrg({ billingModelVersion: "LEGACY", ownerId: user.id });

    await expect(BillingService.createSubscriptionCheckout(user.id, org.id, { plan: "BASIC" }))
      .rejects.toBeInstanceOf(BillingManualReviewRequiredError);
    const change = await testPrisma.organizationBillingChange.findFirstOrThrow({
      where: { organizationId: org.id, provisioningIntentVersion: 1 },
    });
    if (!accepted) throw new Error("Accepted provider subscription was not captured");
    const acceptedProvider = accepted as ReturnType<typeof providerSubscriptionForCreate>;
    vi.mocked(fakeRazorpay.listSubscriptions!).mockResolvedValueOnce({
      entity: "collection",
      count: 1,
      items: [{ ...acceptedProvider, status: "authenticated", paid_count: 1 }],
    });

    await expect(BillingService.retryBillingOperation(user.id, org.id, change.id))
      .rejects.toBeInstanceOf(BillingManualReviewRequiredError);

    expect(fakeRazorpay.createSubscription).toHaveBeenCalledTimes(1);
    expect(fakeRazorpay.cancelSubscription).not.toHaveBeenCalled();
    await expect(testPrisma.organizationBillingChange.findUniqueOrThrow({
      where: { id: change.id },
    })).resolves.toMatchObject({
      failureCategory: "MANUAL_REVIEW_REQUIRED",
      failureCode: "SUBSCRIPTION_CREATE_UNSAFE_MATCH",
      resolvedAt: null,
    });
    await expect(testPrisma.organizationSubscription.count({
      where: { organizationId: org.id },
    })).resolves.toBe(0);
  });

  it("rejects wrong-mode subscriptions in checkout, verification, recovery, and signed webhooks", async () => {
    const fakeRazorpay = createFakeRazorpayClient();
    setRazorpayClientForTests(fakeRazorpay);
    const user = await createUser();
    const org = await createOrg({ ownerId: user.id, billingModelVersion: "WORKSPACE_V2" });
    await createBranch({ organizationId: org.id });
    const checkout = await BillingService.createSubscriptionCheckout(user.id, org.id, { plan: "BASIC" });
    await testPrisma.organizationSubscription.update({
      where: { currentOrganizationId: org.id },
      data: { providerMode: "LIVE" },
    });

    await expect(
      BillingService.createSubscriptionCheckout(user.id, org.id, { plan: "BASIC" })
    ).rejects.toThrow("belongs to Razorpay LIVE mode");
    await expect(BillingService.verifySubscriptionSuccess(user.id, org.id, {
      changeId: checkout.changeId,
      razorpay_subscription_id: "sub_basic",
      razorpay_payment_id: "pay_wrongmode",
      razorpay_signature: hmacSha256Hex("pay_wrongmode|sub_basic", "secret"),
    })).rejects.toThrow("belongs to Razorpay LIVE mode");

    await testPrisma.organizationSubscription.update({
      where: { currentOrganizationId: org.id },
      data: { status: "PENDING" },
    });
    await expect(BillingService.getRecoveryCheckout(user.id, org.id))
      .rejects.toThrow("belongs to Razorpay LIVE mode");

    const rawBody = JSON.stringify({
      event: "subscription.halted",
      payload: {
        subscription: {
          entity: {
            id: "sub_basic",
            entity: "subscription",
            plan_id: "plan_basic",
            status: "halted",
            total_count: 120,
          },
        },
      },
    });
    await expect(BillingService.handleRazorpayWebhook(
      rawBody,
      hmacSha256Hex(rawBody, "webhook_secret"),
      "evt_wrong_provider_mode"
    )).rejects.toThrow("belongs to Razorpay LIVE mode");
    await expect(testPrisma.organizationSubscription.findUniqueOrThrow({
      where: { currentOrganizationId: org.id },
    })).resolves.toMatchObject({ providerMode: "LIVE", status: "PENDING" });
    expect(fakeRazorpay.createSubscription).toHaveBeenCalledTimes(1);
  });

  it("waits for provider terminality before replacing a stale CREATED checkout", async () => {
    const fakeRazorpay = createFakeRazorpayClient();
    const createSubscription = vi.mocked(fakeRazorpay.createSubscription);
    const originalCreate = createSubscription.getMockImplementation();
    if (!originalCreate) throw new Error("Missing fake Razorpay subscription implementation");
    let providerSequence = 0;
    createSubscription.mockImplementation(async input => ({
      ...await originalCreate(input),
      id: `sub_basic_quantity_${++providerSequence}`,
      quantity: input.quantity,
    }));
    setRazorpayClientForTests(fakeRazorpay);
    const user = await createUser();
    const org = await createOrg({
      ownerId: user.id,
      billingModelVersion: "WORKSPACE_V2",
      selectedPostTrialPlan: "BASIC",
    });
    const offer = await testPrisma.billingOffer.create({
      data: {
        providerMode: "TEST",
        name: "Basic launch offer",
        plan: "BASIC",
        razorpayOfferId: "offer_basic_quantity",
        discountType: "PERCENTAGE",
        discountValue: 10,
        durationType: "LIMITED_CYCLES",
        durationCycles: 2,
      },
    });
    const grant = await testPrisma.organizationOfferGrant.create({
      data: {
        organizationId: org.id,
        billingOfferId: offer.id,
        status: "ELIGIBLE",
      },
    });
    await createBranch({ organizationId: org.id, name: "First branch" });

    const first = await BillingService.createSubscriptionCheckout(user.id, org.id, { plan: "BASIC" });
    await createBranch({ organizationId: org.id, name: "Second branch" });
    await expect(BillingService.createSubscriptionCheckout(user.id, org.id, { plan: "BASIC" })).rejects.toThrow("still live");
    vi.mocked(fakeRazorpay.fetchSubscription).mockResolvedValueOnce({ id: first.subscriptionId, entity: "subscription", plan_id: "plan_basic", status: "cancelled", total_count: 120, quantity: 1 });
    const replacement = await BillingService.createSubscriptionCheckout(user.id, org.id, { plan: "BASIC" });

    expect(first).toMatchObject({ subscriptionId: "sub_basic_quantity_1", summary: { quantity: 1 } });
    expect(replacement).toMatchObject({ subscriptionId: "sub_basic_quantity_2", summary: { quantity: 2 } });
    expect(fakeRazorpay.cancelSubscription).not.toHaveBeenCalled();
    expect(createSubscription).toHaveBeenCalledTimes(2);
    expect(createSubscription).toHaveBeenNthCalledWith(1, expect.objectContaining({
      offer_id: "offer_basic_quantity",
      quantity: 1,
    }));
    expect(createSubscription).toHaveBeenNthCalledWith(2, expect.objectContaining({
      offer_id: "offer_basic_quantity",
      quantity: 2,
    }));
    await expect(testPrisma.organizationBillingChange.count({
      where: {
        organizationId: org.id,
        type: "SUBSCRIPTION_AUTHORIZATION",
        operationStatus: { in: ["CHECKOUT_OPEN", "VERIFYING", "AWAITING_PROVIDER_CONFIRMATION"] },
      },
    })).resolves.toBe(1);
    await expect(testPrisma.organizationSubscription.findUniqueOrThrow({
      where: { currentOrganizationId: org.id },
    })).resolves.toMatchObject({
      razorpaySubscriptionId: "sub_basic_quantity_2",
      quantity: 2,
      status: "CREATED",
      billingOfferId: offer.id,
    });
    await expect(testPrisma.organizationOfferGrant.findUniqueOrThrow({
      where: { id: grant.id },
    })).resolves.toMatchObject({
      status: "RESERVED",
      subscriptionId: "sub_basic_quantity_2",
    });
  });

  it("releases a reserved offer when checkout replacement fails and reapplies it on retry", async () => {
    const fakeRazorpay = createFakeRazorpayClient();
    const createSubscription = vi.mocked(fakeRazorpay.createSubscription);
    const originalCreate = createSubscription.getMockImplementation();
    if (!originalCreate) throw new Error("Missing fake Razorpay subscription implementation");
    let providerAttempt = 0;
    createSubscription.mockImplementation(async input => {
      providerAttempt += 1;
      if (providerAttempt === 2) {
        throw new RazorpayApiError("Razorpay replacement unavailable", {
          kind: "REQUEST",
          status: 400,
        });
      }
      return {
        ...await originalCreate(input),
        id: `sub_basic_offer_retry_${providerAttempt}`,
        quantity: input.quantity,
      };
    });
    setRazorpayClientForTests(fakeRazorpay);
    const user = await createUser();
    const org = await createOrg({
      ownerId: user.id,
      billingModelVersion: "WORKSPACE_V2",
      selectedPostTrialPlan: "BASIC",
    });
    const offer = await testPrisma.billingOffer.create({
      data: {
        providerMode: "TEST",
        name: "Retry-safe Basic offer",
        plan: "BASIC",
        razorpayOfferId: "offer_basic_retry",
        discountType: "PERCENTAGE",
        discountValue: 10,
        durationType: "LIMITED_CYCLES",
        durationCycles: 2,
      },
    });
    const grant = await testPrisma.organizationOfferGrant.create({
      data: {
        organizationId: org.id,
        billingOfferId: offer.id,
        status: "ELIGIBLE",
      },
    });
    await createBranch({ organizationId: org.id, name: "First branch" });
    await BillingService.createSubscriptionCheckout(user.id, org.id, { plan: "BASIC" });
    await createBranch({ organizationId: org.id, name: "Second branch" });

    vi.mocked(fakeRazorpay.fetchSubscription).mockResolvedValueOnce({ id: "sub_basic_offer_retry_1", entity: "subscription", plan_id: "plan_basic", status: "cancelled", total_count: 120, quantity: 1 });
    await expect(BillingService.createSubscriptionCheckout(user.id, org.id, { plan: "BASIC" }))
      .rejects.toThrow("Razorpay replacement unavailable");
    await expect(testPrisma.organizationSubscription.findUniqueOrThrow({
      where: { currentOrganizationId: org.id },
    })).resolves.toMatchObject({
      razorpaySubscriptionId: "sub_basic_offer_retry_1",
      status: "CANCELLED",
    });
    await expect(testPrisma.organizationOfferGrant.findUniqueOrThrow({
      where: { id: grant.id },
    })).resolves.toMatchObject({
      status: "ELIGIBLE",
      subscriptionId: null,
      reservedAt: null,
    });

    vi.mocked(fakeRazorpay.fetchSubscription).mockResolvedValueOnce({
      id: "sub_basic_offer_retry_1",
      entity: "subscription",
      plan_id: "plan_basic",
      status: "cancelled",
      total_count: 120,
      quantity: 1,
      paid_count: 0,
    });

    const retry = await BillingService.createSubscriptionCheckout(user.id, org.id, { plan: "BASIC" });
    expect(retry).toMatchObject({
      subscriptionId: "sub_basic_offer_retry_3",
      summary: { quantity: 2 },
    });
    expect(createSubscription).toHaveBeenNthCalledWith(3, expect.objectContaining({
      offer_id: "offer_basic_retry",
      quantity: 2,
    }));
    await expect(testPrisma.organizationOfferGrant.findUniqueOrThrow({
      where: { id: grant.id },
    })).resolves.toMatchObject({
      status: "RESERVED",
      subscriptionId: "sub_basic_offer_retry_3",
    });
  });

  it("reuses a dismissed checkout and permits plan switching after provider expiry", async () => {
    const fakeRazorpay = createFakeRazorpayClient();
    setRazorpayClientForTests(fakeRazorpay);
    const user = await createUser();
    const org = await createOrg({ billingModelVersion: "LEGACY", ownerId: user.id });

    const first = await BillingService.createSubscriptionCheckout(user.id, org.id, { plan: "BASIC" });
    const retried = await BillingService.createSubscriptionCheckout(user.id, org.id, { plan: "BASIC" });
    await expect(BillingService.createSubscriptionCheckout(user.id, org.id, { plan: "STANDARD" })).rejects.toThrow("still live");
    vi.mocked(fakeRazorpay.fetchSubscription).mockResolvedValueOnce({ id: first.subscriptionId, entity: "subscription", plan_id: "plan_basic", status: "cancelled", total_count: 120, quantity: 1 });
    const switched = await BillingService.createSubscriptionCheckout(user.id, org.id, { plan: "STANDARD" });

    expect(retried.subscriptionId).toBe(first.subscriptionId);
    expect(switched).toMatchObject({
      subscriptionId: "sub_standard",
      amount: 29900,
      plan: { id: "STANDARD", shortName: "Standard" },
    });
    expect(fakeRazorpay.cancelSubscription).not.toHaveBeenCalled();
    expect(fakeRazorpay.createSubscription).toHaveBeenCalledTimes(2);
    const currentSubscription = await testPrisma.organizationSubscription.findUniqueOrThrow({
      where: { currentOrganizationId: org.id },
    });
    expect(currentSubscription).toMatchObject({
      plan: "STANDARD",
      razorpaySubscriptionId: "sub_standard",
      status: "CREATED",
    });
    const retiredSubscription = await testPrisma.organizationSubscription.findUniqueOrThrow({
      where: { razorpaySubscriptionId: "sub_basic" },
    });
    expect(retiredSubscription).toMatchObject({
      currentOrganizationId: null,
      plan: "BASIC",
      razorpaySubscriptionId: "sub_basic",
      status: "CANCELLED",
    });
    expect(currentSubscription.replacesSubscriptionId).toBe(retiredSubscription.id);
    await expect(testPrisma.organizationSubscription.count({
      where: { organizationId: org.id },
    })).resolves.toBe(2);
    const history = await testPrisma.organizationSubscriptionHistory.findMany({
      where: { organizationId: org.id },
      orderBy: { createdAt: "asc" },
    });
    expect(history.map(entry => entry.event)).toEqual([null, "checkout_replaced", null]);
    const authorizationOperations = await testPrisma.organizationBillingChange.findMany({
      where: { organizationId: org.id, type: "SUBSCRIPTION_AUTHORIZATION" },
      orderBy: { sequence: "asc" },
    });
    expect(authorizationOperations).toHaveLength(2);
    expect(authorizationOperations[0]).toMatchObject({
      toPlan: "BASIC",
      status: "SUPERSEDED",
      operationStatus: "ABANDONED",
    });
    expect(authorizationOperations[1]).toMatchObject({
      toPlan: "STANDARD",
      status: "AWAITING_PAYMENT",
      operationStatus: "CHECKOUT_OPEN",
    });
  });

  it("does not drop a locally expired provider identity when provider cleanup fails", async () => {
    const fakeRazorpay = createFakeRazorpayClient();
    setRazorpayClientForTests(fakeRazorpay);
    const user = await createUser();
    const org = await createOrg({ billingModelVersion: "LEGACY", ownerId: user.id });
    const first = await BillingService.createSubscriptionCheckout(user.id, org.id, { plan: "BASIC" });
    const lapsedAt = new Date("2026-08-11T00:00:00.000Z");
    await testPrisma.organizationSubscription.update({
      where: { currentOrganizationId: org.id },
      data: {
        status: "EXPIRED",
        providerPaymentMethod: "EMANDATE",
        authorizationLapsedAt: lapsedAt,
      },
    });
    vi.mocked(fakeRazorpay.fetchSubscription).mockResolvedValueOnce({
      id: first.subscriptionId,
      entity: "subscription",
      plan_id: "plan_basic",
      status: "authenticated",
      total_count: 120,
      quantity: 1,
      payment_method: "emandate",
    });
    vi.mocked(fakeRazorpay.cancelSubscription).mockRejectedValueOnce(
      new Error("provider cancellation unavailable")
    );

    await expect(BillingService.createSubscriptionCheckout(user.id, org.id, { plan: "STANDARD" }))
      .rejects.toThrow("still live");

    expect(fakeRazorpay.createSubscription).toHaveBeenCalledTimes(1);
    expect(fakeRazorpay.cancelSubscription).not.toHaveBeenCalled();
    await expect(testPrisma.organizationSubscription.findMany({
      where: { organizationId: org.id },
    })).resolves.toEqual([
      expect.objectContaining({
        currentOrganizationId: org.id,
        razorpaySubscriptionId: first.subscriptionId,
        status: "EXPIRED",
      }),
    ]);
  });

  it.each(["card", "upi"] as const)(
    "reopens the same initial provider identity after a normal %s checkout failure",
    async providerMethod => {
      const fakeRazorpay = createFakeRazorpayClient();
      setRazorpayClientForTests(fakeRazorpay);
      const user = await createUser();
      const org = await createOrg({ billingModelVersion: "LEGACY", ownerId: user.id });
      const checkout = await BillingService.createSubscriptionCheckout(user.id, org.id, { plan: "BASIC" });
      await BillingService.recordCheckoutEvent(user.id, org.id, checkout.changeId, {
        event: "FAILED",
        reason: "network_error",
        source: "network",
      });
      vi.mocked(fakeRazorpay.fetchSubscription).mockResolvedValueOnce({
        id: checkout.subscriptionId,
        entity: "subscription",
        plan_id: "plan_basic",
        status: "created",
        total_count: 120,
        quantity: 1,
        payment_method: providerMethod,
      });

      const retried = await BillingService.retryBillingOperation(user.id, org.id, checkout.changeId);

      expect(retried).toMatchObject({
        subscriptionId: checkout.subscriptionId,
        operation: { operationStatus: "CHECKOUT_OPEN" },
      });
      expect(fakeRazorpay.createSubscription).toHaveBeenCalledTimes(1);
      expect(fakeRazorpay.cancelSubscription).not.toHaveBeenCalled();
      await expect(testPrisma.organizationSubscription.findUniqueOrThrow({
        where: { currentOrganizationId: org.id },
      })).resolves.toMatchObject({ razorpaySubscriptionId: checkout.subscriptionId });
    }
  );

  it("leaves only the winning authorization active when different plans race", async () => {
    const fakeRazorpay = createFakeRazorpayClient();
    setRazorpayClientForTests(fakeRazorpay);
    const user = await createUser();
    const org = await createOrg({ billingModelVersion: "LEGACY", ownerId: user.id });

    await Promise.allSettled([
      BillingService.createSubscriptionCheckout(user.id, org.id, { plan: "BASIC" }),
      BillingService.createSubscriptionCheckout(user.id, org.id, { plan: "STANDARD" }),
    ]);

    const subscription = await testPrisma.organizationSubscription.findUniqueOrThrow({
      where: { currentOrganizationId: org.id },
    });
    const operations = await testPrisma.organizationBillingChange.findMany({
      where: { organizationId: org.id, type: "SUBSCRIPTION_AUTHORIZATION" },
      orderBy: { sequence: "asc" },
    });
    const active = operations.filter(operation =>
      ["CHECKOUT_OPEN", "VERIFYING", "AWAITING_PROVIDER_CONFIRMATION"].includes(operation.operationStatus)
    );
    expect(active).toHaveLength(1);
    expect(active[0]).toMatchObject({
      organizationSubscriptionId: subscription.id,
      toPlan: subscription.plan,
      toQuantity: subscription.quantity,
    });
    expect(operations.length).toBeGreaterThanOrEqual(1);
    expect(operations
      .filter(operation => operation.id !== active[0].id)
      .every(operation => operation.status === "SUPERSEDED" && operation.operationStatus === "ABANDONED"))
      .toBe(true);
  });

  it("recovers a known provider identity after local finalization fails without cancelling or recreating it", async () => {
    const fakeRazorpay = createFakeRazorpayClient();
    let accepted: Awaited<ReturnType<typeof fakeRazorpay.createSubscription>> | null = null;
    vi.mocked(fakeRazorpay.createSubscription).mockImplementationOnce(async input => {
      accepted = {
        id: "sub_orphan",
        entity: "subscription" as const,
        plan_id: input.plan_id,
        customer_id: { invalid: true } as never,
        status: "created",
        total_count: input.total_count,
        quantity: input.quantity,
        paid_count: 0,
        remaining_count: input.total_count,
        start_at: input.start_at ?? null,
        expire_by: input.expire_by ?? null,
        offer_id: input.offer_id ?? null,
        notes: input.notes,
      };
      return accepted;
    });
    setRazorpayClientForTests(fakeRazorpay);
    const user = await createUser();
    const org = await createOrg({ billingModelVersion: "LEGACY", ownerId: user.id });

    await expect(BillingService.createSubscriptionCheckout(user.id, org.id, { plan: "BASIC" }))
      .rejects.toBeInstanceOf(BillingManualReviewRequiredError);

    expect(fakeRazorpay.cancelSubscription).not.toHaveBeenCalled();
    const change = await testPrisma.organizationBillingChange.findFirstOrThrow({
      where: { organizationId: org.id, provisioningIntentVersion: 1 },
    });
    expect(change).toMatchObject({
      authorizedRazorpaySubscriptionId: "sub_orphan",
      failureCategory: "MANUAL_REVIEW_REQUIRED",
      failureCode: "SUBSCRIPTION_CREATE_LOCAL_FINALIZATION_FAILED",
      resolvedAt: null,
    });
    await expect(testPrisma.organizationSubscription.findUnique({
      where: { currentOrganizationId: org.id },
    })).resolves.toBeNull();

    if (!accepted) throw new Error("Provider create was not captured");
    const acceptedProvider = accepted as Awaited<
      ReturnType<typeof fakeRazorpay.createSubscription>
    >;
    vi.mocked(fakeRazorpay.listSubscriptions!).mockResolvedValueOnce({
      entity: "collection",
      count: 1,
      items: [{ ...acceptedProvider, customer_id: "cust_recovered" }],
    });

    await expect(BillingService.retryBillingOperation(user.id, org.id, change.id))
      .resolves.toMatchObject({
        resolutionOutcome: "PROVIDER_STATE_ADOPTED",
        checkout: { subscriptionId: "sub_orphan" },
      });
    expect(fakeRazorpay.createSubscription).toHaveBeenCalledTimes(1);
    expect(fakeRazorpay.cancelSubscription).not.toHaveBeenCalled();
    await expect(testPrisma.organizationSubscription.findUniqueOrThrow({
      where: { currentOrganizationId: org.id },
    })).resolves.toMatchObject({
      razorpaySubscriptionId: "sub_orphan",
      status: "CREATED",
    });
  });

  it("verifies checkout signatures server-side before activating a subscription", async () => {
    const fakeRazorpay = createFakeRazorpayClient();
    setRazorpayClientForTests(fakeRazorpay);
    const user = await createUser();
    const org = await createOrg({ billingModelVersion: "LEGACY", ownerId: user.id });
    const checkout = await BillingService.createSubscriptionCheckout(user.id, org.id, { plan: "BASIC", returnPath: `/org/${org.id}/analytics` });

    const result = await BillingService.verifySubscriptionSuccess(user.id, org.id, {
      changeId: checkout.changeId,
      razorpay_subscription_id: "sub_basic",
      razorpay_payment_id: "pay_auth",
      razorpay_signature: hmacSha256Hex("pay_auth|sub_basic", "secret"),
    });

    expect(result.verified).toBe(true);
    expect(result.operation).toMatchObject({ operationStatus: "APPLIED", returnPath: `/org/${org.id}/analytics` });
    expect(result.subscription?.status).toBe("ACTIVE");
    const stored = await testPrisma.organizationSubscription.findUnique({
      where: { currentOrganizationId: org.id },
    });
    expect(stored?.authPaymentId).toBe("pay_auth");
    expect(stored?.currentEnd?.toISOString()).toBe("2026-02-01T00:00:00.000Z");
    const history = await testPrisma.organizationSubscriptionHistory.findMany({
      where: { organizationId: org.id },
      orderBy: { createdAt: "asc" },
    });
    expect(history.map(entry => entry.source)).toEqual(["CHECKOUT", "VERIFICATION"]);
  });

  it.each([undefined, null])("settles a signed callback through invoice binding when payment subscription_id is %s", async subscriptionId => {
    const fakeRazorpay = createFakeRazorpayClient();
    setRazorpayClientForTests(fakeRazorpay);
    const user = await createUser();
    const org = await createOrg({ ownerId: user.id, billingModelVersion: "WORKSPACE_V2" });
    await createBranch({ organizationId: org.id });
    const checkout = await issueBeforeProHold(() => BillingService.createSubscriptionCheckout(user.id, org.id, { plan: "PRO" }));
    const providerNow = Math.floor(Date.now() / 1000);
    const periodStart = providerNow - 60;
    const periodEnd = periodStart + 30 * 24 * 60 * 60;
    vi.mocked(fakeRazorpay.fetchSubscription).mockResolvedValue({
      id: "sub_pro", entity: "subscription", plan_id: "plan_pro", status: "active",
      total_count: 120, quantity: 1, paid_count: 1, current_start: periodStart,
      current_end: periodEnd, charge_at: periodEnd, offer_id: null, payment_method: "card",
    });
    vi.mocked(fakeRazorpay.fetchSubscriptionInvoices).mockResolvedValue({
      entity: "collection", count: 1, items: [{
        id: "inv_callback", entity: "invoice", subscription_id: "sub_pro", payment_id: "pay_callback",
        status: "paid", amount: 49_900, amount_paid: 49_900, amount_due: 0, currency: "INR",
        billing_start: periodStart, billing_end: periodEnd, issued_at: periodStart, paid_at: providerNow,
      }],
    });
    vi.mocked(fakeRazorpay.fetchPayment).mockResolvedValue({
      id: "pay_callback", entity: "payment", amount: 49_900, currency: "INR", status: "captured",
      order_id: null, invoice_id: "inv_callback", subscription_id: subscriptionId,
      method: "card", captured: true,
    });
    const callback = {
      changeId: checkout.changeId, razorpay_subscription_id: "sub_pro", razorpay_payment_id: "pay_callback",
      razorpay_signature: hmacSha256Hex("pay_callback|sub_pro", "secret"),
    };

    await expect(BillingService.verifySubscriptionSuccess(user.id, org.id, callback))
      .resolves.toMatchObject({ verified: true, operation: { operationStatus: "APPLIED" } });
    await expect(testPrisma.organizationSubscription.findUniqueOrThrow({ where: { currentOrganizationId: org.id } }))
      .resolves.toMatchObject({ plan: "PRO", status: "ACTIVE", paidThrough: new Date(periodEnd * 1000),
        confirmedCommercialIntentChangeId: checkout.changeId });
    await expect(testPrisma.organizationSubscriptionInvoice.findUniqueOrThrow({ where: { razorpayInvoiceId: "inv_callback" } }))
      .resolves.toMatchObject({ organizationId: org.id, razorpayPaymentId: "pay_callback", status: "paid", paymentMethod: "CARD" });
    await expect(EntitlementService.getOrganizationProfile(org.id))
      .resolves.toMatchObject({ canWrite: true, effectivePlan: "PRO",
        entitlements: expect.arrayContaining(["STAFF_MANAGEMENT", "ADVANCED_ANALYTICS", "AI_ACCESS"]) });
    await expect(BillingService.verifySubscriptionSuccess(user.id, org.id, callback))
      .resolves.toMatchObject({ verified: true, operation: { operationStatus: "APPLIED" } });
    expect(fakeRazorpay.createSubscription).toHaveBeenCalledTimes(1);
    expect(fakeRazorpay.updateSubscription).not.toHaveBeenCalled();
    expect(fakeRazorpay.cancelSubscription).not.toHaveBeenCalled();
  });

  it.each(["authorized", "refunded", "refunded-after-quarantine", "refunded-after-fetch-delay"] as const)("preserves signed future-start authorization without a payment subscription field across read-only reconciliation: %s", async tokenState => {
    const fakeRazorpay = createFakeRazorpayClient();
    setRazorpayClientForTests(fakeRazorpay);
    const user = await createUser();
    const org = await createOrg({ ownerId: user.id, billingModelVersion: "WORKSPACE_V2" });
    await createBranch({ organizationId: org.id });
    const now = new Date();
    const trialEndsAt = new Date(now.getTime() + 30 * 24 * 60 * 60 * 1000);
    await testPrisma.ownerTrialGrant.create({ data: {
      ownerId: user.id, organizationId: org.id, source: "ONBOARDING", status: "ACTIVE",
      claimedAt: now, trialStartedAt: now, trialEndsAt, consumedAt: now,
    } });
    const checkout = await BillingService.createSubscriptionCheckout(user.id, org.id, { plan: "BASIC" });
    vi.mocked(fakeRazorpay.fetchSubscription).mockResolvedValue({
      id: "sub_basic", entity: "subscription", plan_id: "plan_basic", status: "authenticated",
      total_count: 120, quantity: 1, paid_count: 0, start_at: Math.floor(trialEndsAt.getTime() / 1000),
      current_start: null, current_end: null, offer_id: null,
    });
    vi.mocked(fakeRazorpay.fetchPayment).mockResolvedValue({
      id: "pay_futureauth", entity: "payment", amount: 500, currency: "INR", status: tokenState === "authorized" ? "authorized" : "refunded",
      order_id: null, invoice_id: null, method: "card", captured: false,
      amount_refunded: tokenState === "refunded-after-quarantine" ? 499 : 500, refund_status: "full",
    });

    const callback = { changeId: checkout.changeId, razorpay_subscription_id: "sub_basic", razorpay_payment_id: "pay_futureauth",
      razorpay_signature: hmacSha256Hex("pay_futureauth|sub_basic", "secret") };
    await expect(BillingService.verifySubscriptionSuccess(user.id, org.id, { ...callback, razorpay_signature: "invalid" }))
      .rejects.toThrow("Invalid Razorpay signature");
    await expect(testPrisma.organizationBillingChangeAudit.count({ where: { changeId: checkout.changeId,
      outcome: "SUBSCRIPTION_CALLBACK_SIGNATURE_VERIFIED" } })).resolves.toBe(0);
    if (tokenState === "refunded-after-quarantine") {
      await expect(BillingService.verifySubscriptionSuccess(user.id, org.id, callback))
        .rejects.toBeInstanceOf(BillingManualReviewRequiredError);
      await expect(testPrisma.organizationSubscription.findUniqueOrThrow({ where: { currentOrganizationId: org.id } }))
        .resolves.toMatchObject({ authPaymentId: null, paidThrough: null, confirmedCommercialIntentChangeId: null });
      vi.mocked(fakeRazorpay.fetchPayment).mockResolvedValue({ id: "pay_futureauth", entity: "payment", amount: 500,
        currency: "INR", status: "refunded", captured: false, amount_refunded: 500, refund_status: "full",
        order_id: null, invoice_id: null, method: "card" });
    } else if (tokenState === "refunded-after-fetch-delay") {
      vi.mocked(fakeRazorpay.fetchPayment).mockRejectedValueOnce(new Error("temporary provider read delay"));
      await expect(BillingService.verifySubscriptionSuccess(user.id, org.id, callback))
        .resolves.toMatchObject({ pending: true });
      vi.mocked(fakeRazorpay.fetchPayment).mockResolvedValueOnce({ id: "pay_unrelated_refund", entity: "payment", amount: 500,
        currency: "INR", status: "refunded", captured: false, amount_refunded: 500, refund_status: "full",
        order_id: null, invoice_id: null, method: "card" });
      await expect(BillingReconciliationService.reconcileProviderSubscription("sub_basic", {
        paymentId: "pay_unrelated_refund", commercialIntentChangeId: checkout.changeId,
      })).rejects.toBeInstanceOf(BillingManualReviewRequiredError);
      await expect(testPrisma.organizationSubscription.findUniqueOrThrow({ where: { currentOrganizationId: org.id } }))
        .resolves.toMatchObject({ authPaymentId: null, paidThrough: null, confirmedCommercialIntentChangeId: null });
    } else {
      await expect(BillingService.verifySubscriptionSuccess(user.id, org.id, callback))
        .resolves.toMatchObject({ verified: true, operation: { operationStatus: "APPLIED" } });
    }
    await expect(testPrisma.organizationBillingChangeAudit.count({ where: { changeId: checkout.changeId,
      organizationId: org.id, outcome: "SUBSCRIPTION_CALLBACK_SIGNATURE_VERIFIED",
      dedupeKey: `verified-subscription-callback:${checkout.changeId}:TEST:sub_basic:pay_futureauth` } })).resolves.toBe(1);
    vi.stubEnv("RAZORPAY_BILLING_WRITES_ENABLED", "false");
    if (tokenState.startsWith("refunded-after-")) {
      await expect(BillingService.reconcileMutation(user.id, org.id, checkout.changeId))
        .resolves.toMatchObject({ reconciliation: { evidenceKind: "AUTHORIZATION_ONLY", confirmedPaidPeriod: false } });
    } else {
      await expect(BillingReconciliationService.reconcileProviderSubscription("sub_basic", {
        paymentId: "pay_futureauth", commercialIntentChangeId: checkout.changeId,
      })).resolves.toMatchObject({ evidenceKind: "AUTHORIZATION_ONLY", confirmedPaidPeriod: false });
    }
    await expect(testPrisma.organizationSubscription.findUniqueOrThrow({ where: { currentOrganizationId: org.id } }))
      .resolves.toMatchObject({ status: "AUTHENTICATED", paidThrough: null, authPaymentId: "pay_futureauth",
        confirmedCommercialIntentChangeId: checkout.changeId });
    vi.stubEnv("RAZORPAY_BILLING_WRITES_ENABLED", "false");
    await expect(BillingReconciliationService.reconcileProviderSubscription("sub_basic", {
      paymentId: "pay_futureauth", commercialIntentChangeId: checkout.changeId,
    })).resolves.toMatchObject({ evidenceKind: "AUTHORIZATION_ONLY", confirmedPaidPeriod: false });
    await expect(testPrisma.organizationBillingChange.findUniqueOrThrow({ where: { id: checkout.changeId } }))
      .resolves.toMatchObject({ status: "APPLIED", failureCategory: null });

    // Trial access is a separate grant. Once it expires, mandate authorization
    // alone must leave this V2 workspace read-only with no paid features.
    await testPrisma.ownerTrialGrant.updateMany({ where: { organizationId: org.id },
      data: { trialEndsAt: new Date(Date.now() - 1_000) } });
    await expect(EntitlementService.getOrganizationProfile(org.id))
      .resolves.toMatchObject({ canWrite: false, effectivePlan: "BASIC", entitlements: [] });
    expect(fakeRazorpay.createSubscription).toHaveBeenCalledTimes(1);
    expect(fakeRazorpay.updateSubscription).not.toHaveBeenCalled();
    expect(fakeRazorpay.cancelSubscription).not.toHaveBeenCalled();
  });

  it.each(["authorized", "refunded"] as const)("does not bind an unverified payment hint without direct subscription or invoice evidence: %s", async paymentStatus => {
    const fakeRazorpay = createFakeRazorpayClient();
    setRazorpayClientForTests(fakeRazorpay);
    const user = await createUser();
    const org = await createOrg({ ownerId: user.id, billingModelVersion: "WORKSPACE_V2" });
    await createBranch({ organizationId: org.id });
    const checkout = await BillingService.createSubscriptionCheckout(user.id, org.id, { plan: "BASIC" });
    vi.mocked(fakeRazorpay.fetchPayment).mockResolvedValue({
      id: "pay_unverified", entity: "payment", amount: 500, currency: "INR", status: paymentStatus,
      order_id: null, invoice_id: null, method: "card", captured: false,
      amount_refunded: 500, refund_status: "full",
    });
    await BillingService.recordCheckoutEvent(user.id, org.id, checkout.changeId, {
      event: "AWAITING_PROVIDER_CONFIRMATION", reason: "result_unknown", paymentId: "pay_unverified",
    });
    await expect(BillingService.reconcileMutation(user.id, org.id, checkout.changeId))
      .rejects.toBeInstanceOf(BillingManualReviewRequiredError);
    await expect(testPrisma.organizationSubscription.findUniqueOrThrow({ where: { currentOrganizationId: org.id } }))
      .resolves.toMatchObject({ authPaymentId: null, confirmedCommercialIntentChangeId: null, paidThrough: null });
    await expect(EntitlementService.getOrganizationProfile(org.id))
      .resolves.toMatchObject({ canWrite: false, effectivePlan: "BASIC", entitlements: [] });
  });

  it("waits seven days for a verified eMandate that remains CREATED without granting paid access", async () => {
    const fakeRazorpay = createFakeRazorpayClient();
    vi.mocked(fakeRazorpay.fetchSubscription).mockResolvedValue({
      id: "sub_basic",
      entity: "subscription",
      plan_id: "plan_basic",
      status: "created",
      total_count: 120,
      quantity: 1,
      payment_method: "emandate",
    });
    vi.mocked(fakeRazorpay.fetchPayment).mockResolvedValue({
      id: "pay_emandateauth",
      entity: "payment",
      amount: 9900,
      currency: "INR",
      status: "authorized",
      order_id: null,
      method: "emandate",
      captured: false,
    });
    setRazorpayClientForTests(fakeRazorpay);
    const user = await createUser();
    const org = await createOrg({ billingModelVersion: "LEGACY", ownerId: user.id });
    const checkout = await BillingService.createSubscriptionCheckout(user.id, org.id, { plan: "BASIC" });

    const result = await BillingService.verifySubscriptionSuccess(user.id, org.id, {
      changeId: checkout.changeId,
      razorpay_subscription_id: "sub_basic",
      razorpay_payment_id: "pay_emandateauth",
      razorpay_signature: hmacSha256Hex("pay_emandateauth|sub_basic", "secret"),
    });

    expect(result).toMatchObject({ verified: true, pending: true });
    const [operation, subscription] = await Promise.all([
      testPrisma.organizationBillingChange.findUniqueOrThrow({ where: { id: checkout.changeId } }),
      testPrisma.organizationSubscription.findUniqueOrThrow({ where: { currentOrganizationId: org.id } }),
    ]);
    expect(operation).toMatchObject({
      status: "AWAITING_PAYMENT",
      operationStatus: "AWAITING_PROVIDER_CONFIRMATION",
      failureCode: "EMANDATE_AUTHORIZATION_PENDING",
    });
    expect(operation.confirmationDeadlineAt!.getTime() - operation.verificationStartedAt!.getTime())
      .toBe(7 * 24 * 60 * 60 * 1000);
    expect(subscription).toMatchObject({
      status: "CREATED",
      providerPaymentMethod: "EMANDATE",
      paidThrough: null,
    });
    await expect(BillingReconciliationService.reconcileProviderSubscription("sub_basic", {
      paymentId: "pay_emandateauth", commercialIntentChangeId: checkout.changeId,
    })).resolves.toMatchObject({ evidenceKind: "AUTHORIZATION_ONLY", confirmedPaidPeriod: false,
      subscription: { status: "CREATED", paidThrough: null } });
    expect(fakeRazorpay.cancelSubscription).not.toHaveBeenCalled();
  });

  it("fails closed when a verified callback reports an unknown recurring payment method", async () => {
    const fakeRazorpay = createFakeRazorpayClient();
    vi.mocked(fakeRazorpay.fetchPayment).mockResolvedValue({
      id: "pay_walletauth",
      entity: "payment",
      amount: 9900,
      currency: "INR",
      status: "authorized",
      order_id: null,
      subscription_id: "sub_basic",
      method: "wallet",
      captured: false,
    });
    setRazorpayClientForTests(fakeRazorpay);
    const user = await createUser();
    const org = await createOrg({ billingModelVersion: "LEGACY", ownerId: user.id });
    const checkout = await BillingService.createSubscriptionCheckout(user.id, org.id, { plan: "BASIC" });

    const result = await BillingService.verifySubscriptionSuccess(user.id, org.id, {
      changeId: checkout.changeId,
      razorpay_subscription_id: "sub_basic",
      razorpay_payment_id: "pay_walletauth",
      razorpay_signature: hmacSha256Hex("pay_walletauth|sub_basic", "secret"),
    });

    expect(result).toMatchObject({ verified: true, pending: true });
    await expect(testPrisma.organizationBillingChange.findUniqueOrThrow({ where: { id: checkout.changeId } }))
      .resolves.toMatchObject({
        operationStatus: "AWAITING_PROVIDER_CONFIRMATION",
        failureCategory: "UNKNOWN_PAYMENT_METHOD",
        failureCode: "UNKNOWN",
      });
    await expect(testPrisma.organizationSubscription.findUniqueOrThrow({
      where: { currentOrganizationId: org.id },
    })).resolves.toMatchObject({ status: "CREATED", providerPaymentMethod: "UNKNOWN", paidThrough: null });
    expect(fakeRazorpay.cancelSubscription).not.toHaveBeenCalled();
  });

  it("does not advance a checkout operation when its callback signature is invalid", async () => {
    const fakeRazorpay = createFakeRazorpayClient();
    setRazorpayClientForTests(fakeRazorpay);
    const user = await createUser();
    const org = await createOrg({ billingModelVersion: "LEGACY", ownerId: user.id });
    const checkout = await BillingService.createSubscriptionCheckout(user.id, org.id, { plan: "BASIC" });

    await expect(BillingService.verifySubscriptionSuccess(user.id, org.id, {
      changeId: checkout.changeId,
      razorpay_subscription_id: "sub_basic",
      razorpay_payment_id: "pay_auth",
      razorpay_signature: "invalid-signature",
    })).rejects.toThrow("Invalid Razorpay signature");

    const operation = await testPrisma.organizationBillingChange.findUnique({
      where: { id: checkout.changeId },
    });
    expect(operation).toMatchObject({
      status: "AWAITING_PAYMENT",
      operationStatus: "CHECKOUT_OPEN",
      verificationStartedAt: null,
    });
    expect(fakeRazorpay.fetchSubscription).not.toHaveBeenCalled();
    expect(fakeRazorpay.fetchPayment).not.toHaveBeenCalled();
  });

  it("persists sanitized checkout outcomes idempotently and lets provider success win", async () => {
    const fakeRazorpay = createFakeRazorpayClient();
    setRazorpayClientForTests(fakeRazorpay);
    const user = await createUser();
    const org = await createOrg({ billingModelVersion: "LEGACY", ownerId: user.id });
    const checkout = await BillingService.createSubscriptionCheckout(user.id, org.id, { plan: "BASIC" });

    const declined = await BillingService.recordCheckoutEvent(user.id, org.id, checkout.changeId, {
      event: "DECLINED",
      failureCode: "BAD CODE<>",
      reason: "card_declined",
      source: "bank",
      step: "authentication",
      paymentId: "pay_declined",
    });
    expect(declined.operation).toMatchObject({
      operationStatus: "DECLINED",
      queueStatus: "FAILED",
      failureCategory: "CUSTOMER_OR_ISSUER_DECLINED",
      providerPaymentId: "pay_declined",
    });
    expect(declined.operation.failureCode).not.toContain("<");

    const duplicate = await BillingService.recordCheckoutEvent(user.id, org.id, checkout.changeId, {
      event: "ABANDONED",
    });
    expect(duplicate).toMatchObject({ ignored: true, operation: { operationStatus: "DECLINED" } });

    const verified = await BillingService.verifySubscriptionSuccess(user.id, org.id, {
      changeId: checkout.changeId,
      razorpay_subscription_id: "sub_basic",
      razorpay_payment_id: "pay_auth",
      razorpay_signature: hmacSha256Hex("pay_auth|sub_basic", "secret"),
    });
    expect(verified.operation.operationStatus).toBe("APPLIED");

    const lateDismissal = await BillingService.recordCheckoutEvent(user.id, org.id, checkout.changeId, {
      event: "ABANDONED",
    });
    expect(lateDismissal).toMatchObject({ ignored: true, operation: { operationStatus: "APPLIED" } });
    const overview = await BillingService.listPlansForOrganization(user.id, org.id);
    expect(overview.experience.activeOperation).toBeNull();
    expect(overview.experience.latestOperation?.status).toBe("APPLIED");
    expect(overview.experience.customerState).not.toBe("PAYMENT_DECLINED");
  });

  it("never reopens a terminal Checkout decline during reconciliation", async () => {
    const fakeRazorpay = createFakeRazorpayClient();
    setRazorpayClientForTests(fakeRazorpay);
    const user = await createUser();
    const org = await createOrg({ billingModelVersion: "LEGACY", ownerId: user.id });
    const checkout = await BillingService.createSubscriptionCheckout(user.id, org.id, { plan: "BASIC" });
    await BillingService.recordCheckoutEvent(user.id, org.id, checkout.changeId, {
      event: "DECLINED",
      reason: "payment_declined",
      source: "bank",
      paymentId: "pay_declined",
    });
    vi.mocked(fakeRazorpay.fetchSubscription).mockClear();
    vi.mocked(fakeRazorpay.fetchPayment).mockClear();

    const result = await BillingService.reconcileMutation(user.id, org.id, checkout.changeId);

    expect(result).toMatchObject({ pending: false, operation: { operationStatus: "DECLINED" } });
    expect(fakeRazorpay.fetchSubscription).not.toHaveBeenCalled();
    expect(fakeRazorpay.fetchPayment).not.toHaveBeenCalled();
  });

  it("uses the stored payment id and resolves a provider-reported failed authorization", async () => {
    const fakeRazorpay = createFakeRazorpayClient();
    vi.mocked(fakeRazorpay.fetchSubscription).mockResolvedValue({
      id: "sub_basic",
      entity: "subscription",
      plan_id: "plan_basic",
      status: "created",
      total_count: 120,
      quantity: 1,
    });
    vi.mocked(fakeRazorpay.fetchPayment).mockResolvedValue({
      id: "pay_failed",
      entity: "payment",
      amount: 500,
      currency: "INR",
      status: "failed",
      order_id: null,
      subscription_id: "sub_basic",
      method: "card",
      captured: false,
      error_code: "BAD_REQUEST_ERROR",
      error_description: "Payment failed",
      error_source: "bank",
      error_step: "payment_authorization",
      error_reason: "payment_failed",
    });
    setRazorpayClientForTests(fakeRazorpay);
    const user = await createUser();
    const org = await createOrg({ billingModelVersion: "LEGACY", ownerId: user.id });
    const checkout = await BillingService.createSubscriptionCheckout(user.id, org.id, { plan: "BASIC" });
    await BillingService.recordCheckoutEvent(user.id, org.id, checkout.changeId, {
      event: "AWAITING_PROVIDER_CONFIRMATION",
      reason: "result_unknown",
      paymentId: "pay_failed",
    });

    const result = await BillingService.reconcileMutation(user.id, org.id, checkout.changeId);

    expect(fakeRazorpay.fetchPayment).toHaveBeenCalledWith("pay_failed");
    expect(result.operation).toMatchObject({
      queueStatus: "FAILED",
      operationStatus: "FAILED",
      providerPaymentId: "pay_failed",
      failureCategory: "BANK_OR_ISSUER_ERROR",
    });
  });

  it("returns an unconfirmed provider response to awaiting instead of leaving VERIFYING", async () => {
    const fakeRazorpay = createFakeRazorpayClient();
    vi.mocked(fakeRazorpay.fetchSubscription).mockResolvedValue({
      id: "sub_basic",
      entity: "subscription",
      plan_id: "plan_basic",
      status: "created",
      total_count: 120,
      quantity: 1,
    });
    setRazorpayClientForTests(fakeRazorpay);
    const user = await createUser();
    const org = await createOrg({ billingModelVersion: "LEGACY", ownerId: user.id });
    const checkout = await BillingService.createSubscriptionCheckout(user.id, org.id, { plan: "BASIC" });
    await BillingService.recordCheckoutEvent(user.id, org.id, checkout.changeId, {
      event: "AWAITING_PROVIDER_CONFIRMATION",
      reason: "result_unknown",
    });

    const result = await BillingService.reconcileMutation(user.id, org.id, checkout.changeId);

    expect(result.operation).toMatchObject({
      queueStatus: "AWAITING_PAYMENT",
      operationStatus: "AWAITING_PROVIDER_CONFIRMATION",
    });
  });

  it("expires a stale unsupported-card authorization instead of polling it again", async () => {
    const fakeRazorpay = createFakeRazorpayClient();
    setRazorpayClientForTests(fakeRazorpay);
    const user = await createUser();
    const org = await createOrg({ billingModelVersion: "LEGACY", ownerId: user.id });
    const checkout = await BillingService.createSubscriptionCheckout(user.id, org.id, { plan: "STANDARD" });
    await BillingService.recordCheckoutEvent(user.id, org.id, checkout.changeId, {
      event: "AWAITING_PROVIDER_CONFIRMATION",
      failureCode: "BAD_REQUEST_ERROR",
      source: "customer",
      step: "payment_initiation",
      reason: "card_mandate_card_not_supported",
    });
    await testPrisma.organizationBillingChange.update({
      where: { id: checkout.changeId },
      data: { confirmationDeadlineAt: new Date(Date.now() - 60_000) },
    });
    vi.mocked(fakeRazorpay.fetchSubscription).mockClear();

    const result = await BillingService.reconcileMutation(user.id, org.id, checkout.changeId);

    expect(fakeRazorpay.fetchSubscription).not.toHaveBeenCalled();
    expect(result).toMatchObject({
      pending: false,
      operation: {
        queueStatus: "FAILED",
        operationStatus: "FAILED",
        failureCategory: "CONFIRMATION_TIMEOUT",
        failureCode: "BAD_REQUEST_ERROR|customer|payment_initiation|card_mandate_card_not_supported",
      },
    });
    const overview = await BillingService.listPlansForOrganization(user.id, org.id);
    expect(overview.experience).toMatchObject({
      customerState: "PAYMENT_FAILED",
      paymentAction: "RETRY_AUTHORIZATION",
      activeOperation: null,
      latestOperation: {
        id: checkout.changeId,
        status: "FAILED",
        failureCategory: "CONFIRMATION_TIMEOUT",
      },
    });
  });

  it("uses a signed payment.failed webhook to resolve an open authorization", async () => {
    const fakeRazorpay = createFakeRazorpayClient();
    vi.mocked(fakeRazorpay.fetchSubscription).mockResolvedValue({
      id: "sub_basic",
      entity: "subscription",
      plan_id: "plan_basic",
      status: "created",
      total_count: 120,
      quantity: 1,
    });
    vi.mocked(fakeRazorpay.fetchPayment).mockResolvedValue({
      id: "pay_webhook_failed",
      entity: "payment",
      amount: 500,
      currency: "INR",
      status: "failed",
      order_id: null,
      subscription_id: "sub_basic",
      method: "card",
      captured: false,
      error_code: "BAD_REQUEST_ERROR",
      error_source: "customer",
      error_step: "payment_authentication",
      error_reason: "payment_cancelled",
    });
    setRazorpayClientForTests(fakeRazorpay);
    const user = await createUser();
    const org = await createOrg({ ownerId: user.id, billingModelVersion: "WORKSPACE_V2" });
    await createBranch({ organizationId: org.id });
    const checkout = await BillingService.createSubscriptionCheckout(user.id, org.id, { plan: "BASIC" });
    const rawBody = JSON.stringify({
      event: "payment.failed",
      payload: {
        payment: {
          entity: {
            id: "pay_webhook_failed",
            entity: "payment",
            amount: 500,
            currency: "INR",
            status: "failed",
            order_id: null,
            subscription_id: "sub_basic",
            method: "card",
            captured: false,
            error_code: "BAD_REQUEST_ERROR",
            error_source: "customer",
            error_step: "payment_authentication",
            error_reason: "payment_cancelled",
          },
        },
      },
    });

    await BillingService.handleRazorpayWebhook(
      rawBody,
      hmacSha256Hex(rawBody, "webhook_secret"),
      "evt_checkout_cancelled"
    );

    await expect(testPrisma.organizationBillingChange.findUniqueOrThrow({
      where: { id: checkout.changeId },
    })).resolves.toMatchObject({
      status: "UNDONE",
      operationStatus: "ABANDONED",
      providerPaymentId: "pay_webhook_failed",
      failureCategory: "CHECKOUT_ABANDONED",
    });
  });

  it("keeps an ambiguous Checkout result pending instead of claiming a failure", async () => {
    const fakeRazorpay = createFakeRazorpayClient();
    setRazorpayClientForTests(fakeRazorpay);
    const user = await createUser();
    const org = await createOrg({ billingModelVersion: "LEGACY", ownerId: user.id });
    const checkout = await BillingService.createSubscriptionCheckout(user.id, org.id, { plan: "BASIC" });

    const pending = await BillingService.recordCheckoutEvent(user.id, org.id, checkout.changeId, {
      event: "AWAITING_PROVIDER_CONFIRMATION",
      reason: "result_unknown",
      source: "network",
    });

    expect(pending.operation).toMatchObject({
      queueStatus: "AWAITING_PAYMENT",
      operationStatus: "AWAITING_PROVIDER_CONFIRMATION",
      failureCategory: "PROVIDER_CONFIRMATION_PENDING",
    });
    const overview = await BillingService.listPlansForOrganization(user.id, org.id);
    expect(overview.experience).toMatchObject({
      authorizationStatus: "VERIFYING",
      paymentAction: "WAIT_FOR_CONFIRMATION",
      activeOperation: { id: checkout.changeId },
    });
  });

  it("surfaces a real Checkout dismissal while ignoring deliberate billing-change undos", async () => {
    const fakeRazorpay = createFakeRazorpayClient();
    setRazorpayClientForTests(fakeRazorpay);
    const user = await createUser();
    const org = await createOrg({ billingModelVersion: "LEGACY", ownerId: user.id });
    const checkout = await BillingService.createSubscriptionCheckout(user.id, org.id, { plan: "BASIC" });

    await BillingService.recordCheckoutEvent(user.id, org.id, checkout.changeId, {
      event: "ABANDONED",
    });

    const overview = await BillingService.listPlansForOrganization(user.id, org.id);
    expect(overview.experience).toMatchObject({
      customerState: "PAYMENT_NOT_COMPLETED",
      paymentAction: "RETRY_AUTHORIZATION",
      latestOperation: {
        type: "SUBSCRIPTION_AUTHORIZATION",
        status: "ABANDONED",
        failureCategory: "CHECKOUT_ABANDONED",
      },
    });
  });

  it("returns a reload-safe pending result when callback provider fetch is delayed", async () => {
    const fakeRazorpay = createFakeRazorpayClient();
    vi.mocked(fakeRazorpay.fetchSubscription).mockRejectedValueOnce(new Error("temporary provider outage"));
    setRazorpayClientForTests(fakeRazorpay);
    const user = await createUser();
    const org = await createOrg({ billingModelVersion: "LEGACY", ownerId: user.id });
    const checkout = await BillingService.createSubscriptionCheckout(user.id, org.id, { plan: "BASIC" });

    const result = await BillingService.verifySubscriptionSuccess(user.id, org.id, {
      changeId: checkout.changeId,
      razorpay_subscription_id: "sub_basic",
      razorpay_payment_id: "pay_auth",
      razorpay_signature: hmacSha256Hex("pay_auth|sub_basic", "secret"),
    });

    expect(result).toMatchObject({
      verified: false,
      pending: true,
      operation: { operationStatus: "AWAITING_PROVIDER_CONFIRMATION" },
      processingUrl: `/org/${org.id}/billing/processing/${checkout.changeId}`,
    });
  });

  it("does not let a transient callback error regress webhook-confirmed success", async () => {
    const fakeRazorpay = createFakeRazorpayClient();
    let rejectSubscriptionFetch!: (reason?: unknown) => void;
    vi.mocked(fakeRazorpay.fetchSubscription).mockImplementationOnce(() => new Promise((_, reject) => {
      rejectSubscriptionFetch = reject;
    }));
    setRazorpayClientForTests(fakeRazorpay);
    const user = await createUser();
    const org = await createOrg({ billingModelVersion: "LEGACY", ownerId: user.id });
    const checkout = await BillingService.createSubscriptionCheckout(user.id, org.id, { plan: "BASIC" });

    const verification = BillingService.verifySubscriptionSuccess(user.id, org.id, {
      changeId: checkout.changeId,
      razorpay_subscription_id: "sub_basic",
      razorpay_payment_id: "pay_auth",
      razorpay_signature: hmacSha256Hex("pay_auth|sub_basic", "secret"),
    });
    await vi.waitFor(() => expect(fakeRazorpay.fetchSubscription).toHaveBeenCalledTimes(1));
    const providerConfirmedAt = new Date("2026-08-06T12:00:00.000Z");
    await testPrisma.organizationBillingChange.update({
      where: { id: checkout.changeId },
      data: {
        status: "APPLIED",
        operationStatus: "APPLIED",
        providerConfirmedAt,
        appliedAt: providerConfirmedAt,
        resolvedAt: providerConfirmedAt,
      },
    });
    rejectSubscriptionFetch(new Error("temporary Razorpay outage"));

    const result = await verification;
    expect(result).toMatchObject({ verified: true, operation: { operationStatus: "APPLIED" } });
    await expect(testPrisma.organizationBillingChange.findUniqueOrThrow({
      where: { id: checkout.changeId },
    })).resolves.toMatchObject({
      status: "APPLIED",
      operationStatus: "APPLIED",
      providerConfirmedAt,
      appliedAt: providerConfirmedAt,
      resolvedAt: providerConfirmedAt,
      failureCategory: null,
    });
  });

  it("lets only one concurrent callback claim provider verification", async () => {
    const fakeRazorpay = createFakeRazorpayClient();
    let resolveSubscriptionFetch!: (subscription: Awaited<ReturnType<RazorpayApiClient["fetchSubscription"]>>) => void;
    vi.mocked(fakeRazorpay.fetchSubscription).mockImplementationOnce(() => new Promise(resolve => {
      resolveSubscriptionFetch = resolve;
    }));
    setRazorpayClientForTests(fakeRazorpay);
    const user = await createUser();
    const org = await createOrg({ billingModelVersion: "LEGACY", ownerId: user.id });
    const checkout = await BillingService.createSubscriptionCheckout(user.id, org.id, { plan: "BASIC" });
    const input = {
      changeId: checkout.changeId,
      razorpay_subscription_id: "sub_basic",
      razorpay_payment_id: "pay_auth",
      razorpay_signature: hmacSha256Hex("pay_auth|sub_basic", "secret"),
    };

    const first = BillingService.verifySubscriptionSuccess(user.id, org.id, input);
    await vi.waitFor(() => expect(fakeRazorpay.fetchSubscription).toHaveBeenCalledTimes(1));
    const second = await BillingService.verifySubscriptionSuccess(user.id, org.id, input);
    expect(second).toMatchObject({
      verified: false,
      pending: true,
      operation: { operationStatus: "VERIFYING" },
    });
    resolveSubscriptionFetch({
      id: "sub_basic",
      entity: "subscription",
      plan_id: "plan_basic",
      customer_id: "cust_test",
      status: "active",
      total_count: 120,
      quantity: 1,
      paid_count: 1,
      remaining_count: 119,
      current_start: 1767225600,
      current_end: 1769904000,
      charge_at: 1769904000,
      ended_at: null,
    });

    await expect(first).resolves.toMatchObject({
      verified: true,
      operation: { operationStatus: "APPLIED" },
    });
    expect(fakeRazorpay.fetchSubscription).toHaveBeenCalledTimes(1);
    expect(fakeRazorpay.fetchPayment).toHaveBeenCalledTimes(1);
  });

  it("holds duplicate Checkout after callback quarantine and recovers access before a later plan change", async () => {
    const fakeRazorpay = createFakeRazorpayClient();
    setRazorpayClientForTests(fakeRazorpay);
    const user = await createUser();
    const org = await createOrg({ ownerId: user.id, billingModelVersion: "WORKSPACE_V2" });
    await createBranch({ organizationId: org.id });
    const checkout = await issueBeforeProHold(() => BillingService.createSubscriptionCheckout(user.id, org.id, { plan: "PRO" }));
    const providerNow = Math.floor(Date.now() / 1000);
    const periodStart = providerNow - 60;
    const periodEnd = periodStart + 30 * 24 * 60 * 60;
    vi.mocked(fakeRazorpay.fetchSubscription).mockResolvedValue({
      id: "sub_pro", entity: "subscription", plan_id: "plan_pro", status: "active",
      total_count: 120, quantity: 1, paid_count: 1, current_start: periodStart,
      current_end: periodEnd, charge_at: periodEnd, offer_id: null, payment_method: "card",
    });
    vi.mocked(fakeRazorpay.fetchPayment).mockResolvedValue({
      id: "pay_recovery", entity: "payment", amount: 49_900, currency: "INR", status: "captured",
      order_id: null, subscription_id: "sub_foreign", method: "card", captured: true,
    });
    const callback = {
      changeId: checkout.changeId, razorpay_subscription_id: "sub_pro", razorpay_payment_id: "pay_recovery",
      razorpay_signature: hmacSha256Hex("pay_recovery|sub_pro", "secret"),
    };
    await expect(BillingService.verifySubscriptionSuccess(user.id, org.id, callback))
      .rejects.toBeInstanceOf(BillingManualReviewRequiredError);
    await expect(testPrisma.organizationBillingChange.findUniqueOrThrow({ where: { id: checkout.changeId } }))
      .resolves.toMatchObject({ status: "FAILED", failureCategory: "MANUAL_REVIEW_REQUIRED",
        failureCode: "PAYMENT_SUBSCRIPTION_MISMATCH", resolvedAt: null });
    await expect(EntitlementService.getOrganizationProfile(org.id))
      .resolves.toMatchObject({ canWrite: false, accessMode: "READ_ONLY", entitlements: [] });

    // Both same-plan retry and changed-plan Start must keep the original
    // operation held; neither may issue another Checkout payload or plan create.
    await expect(BillingService.createSubscriptionCheckout(user.id, org.id, { plan: "PRO" })).rejects.toThrow("coming soon");
    for (const plan of ["STANDARD", "BASIC"] as const) {
      await expect(BillingService.createSubscriptionCheckout(user.id, org.id, { plan }))
        .rejects.toBeInstanceOf(BillingManualReviewRequiredError);
    }
    await expect(testPrisma.organizationBillingChange.count({ where: {
      organizationId: org.id, type: "SUBSCRIPTION_AUTHORIZATION",
    } })).resolves.toBe(1);
    expect(fakeRazorpay.createSubscription).toHaveBeenCalledTimes(1);
    expect(fakeRazorpay.createPlan).toHaveBeenCalledTimes(1);
    expect(fakeRazorpay.updateSubscription).not.toHaveBeenCalled();
    expect(fakeRazorpay.cancelSubscription).not.toHaveBeenCalled();

    // Historical duplicate authorization rows may predate the guard. The
    // existing owner dismissal operation retires only that local Checkout.
    const original = await testPrisma.organizationBillingChange.findUniqueOrThrow({ where: { id: checkout.changeId } });
    const legacyDuplicate = await testPrisma.organizationBillingChange.create({ data: {
      organizationId: org.id, organizationSubscriptionId: original.organizationSubscriptionId,
      sequence: original.sequence + 1, idempotencyKey: "historical-duplicate-checkout",
      type: "SUBSCRIPTION_AUTHORIZATION", status: "AWAITING_PAYMENT", operationStatus: "CHECKOUT_OPEN",
      fromPlan: "PRO", toPlan: "PRO", fromQuantity: 1, toQuantity: 1, createdByUserId: user.id,
    } });
    await testPrisma.organization.update({ where: { id: org.id }, data: { billingMutationSequence: legacyDuplicate.sequence } });
    await expect(BillingService.recordCheckoutEvent(user.id, org.id, legacyDuplicate.id, { event: "ABANDONED" }))
      .resolves.toMatchObject({ operation: { id: legacyDuplicate.id, queueStatus: "UNDONE", operationStatus: "ABANDONED" } });
    await expect(testPrisma.organizationBillingChange.findUniqueOrThrow({ where: { id: checkout.changeId } }))
      .resolves.toMatchObject({ status: "FAILED", failureCategory: "MANUAL_REVIEW_REQUIRED", resolvedAt: null });
    expect(fakeRazorpay.cancelSubscription).not.toHaveBeenCalled();

    // Provider reads later supply the exact invoice/payment binding. Missing
    // payment.subscription_id is permitted only through this invoice evidence.
    vi.mocked(fakeRazorpay.fetchSubscriptionInvoices).mockResolvedValue({
      entity: "collection", count: 1, items: [{
        id: "inv_recovery", entity: "invoice", subscription_id: "sub_pro", payment_id: "pay_recovery",
        status: "paid", amount: 49_900, amount_paid: 49_900, amount_due: 0, currency: "INR",
        billing_start: periodStart, billing_end: periodEnd, issued_at: periodStart, paid_at: providerNow,
      }],
    });
    vi.mocked(fakeRazorpay.fetchPayment).mockResolvedValue({
      id: "pay_recovery", entity: "payment", amount: 49_900, currency: "INR", status: "captured",
      order_id: null, invoice_id: "inv_recovery", method: "card", captured: true,
    });
    vi.stubEnv("RAZORPAY_BILLING_WRITES_ENABLED", "false");
    await expect(BillingService.retryBillingOperation(user.id, org.id, checkout.changeId))
      .resolves.toMatchObject({ resolutionOutcome: "PROVIDER_STATE_ADOPTED",
        operation: { id: checkout.changeId, operationStatus: "APPLIED" } });
    for (const entitlement of ["STAFF_MANAGEMENT", "ADVANCED_ANALYTICS", "AI_ACCESS"] as const) {
      await expect(EntitlementService.assertOrganizationEntitlement(org.id, entitlement))
        .resolves.toMatchObject({ effectivePlan: "PRO", canWrite: true });
    }
    await expect(BillingService.listPlansForOrganization(user.id, org.id))
      .resolves.toMatchObject({ experience: { effectivePlan: "PRO",
        entitlements: expect.arrayContaining(["STAFF_MANAGEMENT", "ADVANCED_ANALYTICS", "AI_ACCESS"]) } });
    expect(fakeRazorpay.createSubscription).toHaveBeenCalledTimes(1);
    expect(fakeRazorpay.updateSubscription).not.toHaveBeenCalled();
    expect(fakeRazorpay.cancelSubscription).not.toHaveBeenCalled();

    vi.stubEnv("RAZORPAY_BILLING_WRITES_ENABLED", "true");
    // Domestic cards cannot change plan in place. The recovered owner can
    // prepare one fresh mandate without losing the already-paid Standard term.
    vi.stubEnv("RAZORPAY_MULTI_METHOD_SUBSCRIPTIONS_ENABLED", "false");
    await expect(BillingService.changeWorkspacePlan(user.id, org.id, "BASIC", "plan-after-callback-recovery"))
      .resolves.toMatchObject({ purpose: "REPLACEMENT", testMode: true, subscriptionId: "sub_basic",
        plan: { id: "BASIC" }, summary: { planFeeDueToday: 0, firstChargeAt: new Date(periodEnd * 1000).toISOString() },
        operation: { operationStatus: "CHECKOUT_OPEN" } });
    expect(fakeRazorpay.createSubscription).toHaveBeenCalledTimes(2);
    expect(fakeRazorpay.createSubscription).toHaveBeenLastCalledWith(expect.objectContaining({
      plan_id: "plan_basic", quantity: 1, start_at: periodEnd,
    }));
    expect(fakeRazorpay.updateSubscription).not.toHaveBeenCalled();
    expect(fakeRazorpay.cancelSubscription).not.toHaveBeenCalled();
    await expect(testPrisma.organizationSubscription.findFirstOrThrow({ where: { currentOrganizationId: org.id } }))
      .resolves.toMatchObject({ razorpaySubscriptionId: "sub_pro", paidThrough: new Date(periodEnd * 1000) });
    await expect(EntitlementService.getOrganizationProfile(org.id))
      .resolves.toMatchObject({ effectivePlan: "PRO", canWrite: true });
  }, 60_000);

  it("does not reopen Checkout when provider success wins a retry race", async () => {
    const fakeRazorpay = createFakeRazorpayClient();
    setRazorpayClientForTests(fakeRazorpay);
    const user = await createUser();
    const org = await createOrg({ billingModelVersion: "LEGACY", ownerId: user.id });
    const checkout = await BillingService.createSubscriptionCheckout(user.id, org.id, { plan: "BASIC" });
    await BillingService.recordCheckoutEvent(user.id, org.id, checkout.changeId, {
      event: "FAILED",
      reason: "network_error",
      source: "network",
    });
    let resolveSubscriptionFetch!: (subscription: Awaited<ReturnType<RazorpayApiClient["fetchSubscription"]>>) => void;
    vi.mocked(fakeRazorpay.fetchSubscription).mockImplementationOnce(() => new Promise(resolve => {
      resolveSubscriptionFetch = resolve;
    }));

    const retry = BillingService.retryBillingOperation(user.id, org.id, checkout.changeId);
    await vi.waitFor(() => expect(fakeRazorpay.fetchSubscription).toHaveBeenCalledTimes(1));
    const providerConfirmedAt = new Date("2026-08-06T13:00:00.000Z");
    await testPrisma.organizationBillingChange.update({
      where: { id: checkout.changeId },
      data: {
        status: "APPLIED",
        operationStatus: "APPLIED",
        providerConfirmedAt,
        appliedAt: providerConfirmedAt,
        resolvedAt: providerConfirmedAt,
      },
    });
    resolveSubscriptionFetch({
      id: "sub_basic",
      entity: "subscription",
      plan_id: "plan_basic",
      status: "created",
      total_count: 120,
      paid_count: 0,
      remaining_count: 120,
    });

    const result = await retry;
    expect(result).toMatchObject({
      reconciled: true,
      operation: { operationStatus: "APPLIED" },
    });
    expect(result).not.toHaveProperty("keyId");
    await expect(testPrisma.organizationBillingChange.findUniqueOrThrow({
      where: { id: checkout.changeId },
    })).resolves.toMatchObject({
      status: "APPLIED",
      operationStatus: "APPLIED",
      providerConfirmedAt,
    });
  });

  it("only exposes a provider-confirmed charge date after card authorization", async () => {
    const user = await createUser();
    const org = await createOrg({
      ownerId: user.id,
      billingModelVersion: "WORKSPACE_V2",
      selectedPostTrialPlan: "BASIC",
    });
    const chargeAt = new Date("2026-09-01T00:00:00.000Z");
    const subscription = await testPrisma.organizationSubscription.create({
      data: {
        organizationId: org.id,
        currentOrganizationId: org.id,
        providerMode: "TEST",
        plan: "BASIC",
        amount: 99,
        amountSubunits: 9900,
        totalCount: 120,
        quantity: 1,
        razorpayPlanId: "plan_basic",
        razorpaySubscriptionId: "sub_charge_date",
        status: "CREATED",
        providerPaymentMethod: "UNKNOWN",
        chargeAt,
      },
    });

    const before = await BillingService.listPlansForOrganization(user.id, org.id);
    expect(before.experience).toMatchObject({ authorizationStatus: "NOT_AUTHORIZED", nextChargeAt: null });

    await testPrisma.organizationSubscription.update({
      where: { id: subscription.id },
      data: { status: "AUTHENTICATED", providerPaymentMethod: "CARD" },
    });
    const after = await BillingService.listPlansForOrganization(user.id, org.id);
    expect(after.experience).toMatchObject({
      authorizationStatus: "AUTHORIZED",
      nextChargeAt: chargeAt.toISOString(),
    });
  });

  it("lets an owner schedule cancellation at the end of an active cycle", async () => {
    const fakeRazorpay = createFakeRazorpayClient();
    setRazorpayClientForTests(fakeRazorpay);
    const user = await createUser();
    const org = await createOrg({ billingModelVersion: "LEGACY", ownerId: user.id });
    const checkout = await BillingService.createSubscriptionCheckout(user.id, org.id, { plan: "BASIC" });
    await BillingService.verifySubscriptionSuccess(user.id, org.id, {
      changeId: checkout.changeId,
      razorpay_subscription_id: "sub_basic",
      razorpay_payment_id: "pay_auth",
      razorpay_signature: hmacSha256Hex("pay_auth|sub_basic", "secret"),
    });

    const result = await BillingService.requestCancellation(user.id, org.id);

    expect(result).toMatchObject({ cancelled: false, scheduled: true });
    expect(result.subscription).toMatchObject({
      status: "ACTIVE",
      cancelAtCycleEnd: true,
    });
    expect(fakeRazorpay.cancelSubscription).toHaveBeenCalledWith("sub_basic", {
      cancel_at_cycle_end: true,
    });
    const lastHistory = await testPrisma.organizationSubscriptionHistory.findFirst({
      where: { organizationId: org.id },
      orderBy: { createdAt: "desc" },
    });
    expect(lastHistory).toMatchObject({
      source: "CUSTOMER_CANCELLATION",
      event: "cancel_at_cycle_end",
      fromStatus: "ACTIVE",
      toStatus: "ACTIVE",
    });
  });

  it("does not offer cycle-end cancellation before a subscription is active", async () => {
    const fakeRazorpay = createFakeRazorpayClient();
    setRazorpayClientForTests(fakeRazorpay);
    const user = await createUser();
    const org = await createOrg({ billingModelVersion: "LEGACY", ownerId: user.id });
    await BillingService.createSubscriptionCheckout(user.id, org.id, { plan: "BASIC" });

    await expect(BillingService.requestCancellation(user.id, org.id)).rejects.toThrow(
      "Only an active subscription"
    );
    expect(fakeRazorpay.cancelSubscription).not.toHaveBeenCalled();
  });

  it("keeps billing recovery available while a V2 organization is read-only", async () => {
    const user = await createUser();
    const org = await createOrg({ ownerId: user.id, billingModelVersion: "WORKSPACE_V2" });
    await testPrisma.organization.update({
      where: { id: org.id },
      data: { contactEmail: "billing-recovery@example.test", contactPhone: "98765 43210" },
    });
    await testPrisma.organizationSubscription.create({
      data: {
        organizationId: org.id,
        currentOrganizationId: org.id,
        providerMode: "TEST",
        plan: "BASIC",
        amount: 99,
        amountSubunits: 9900,
        totalCount: 120,
        quantity: 1,
        razorpayPlanId: "plan_basic",
        razorpaySubscriptionId: "sub_recovery",
        status: "HALTED",
        providerPaymentMethod: "CARD",
      },
    });

    await expect(BillingService.getRecoveryCheckout(user.id, org.id)).resolves.toMatchObject({
      subscriptionId: "sub_recovery",
      subscription_card_change: true,
      testMode: true,
      prefill: { email: "billing-recovery@example.test", contact: "+919876543210" },
      description: "Recover payment for Basic: 1 branch x Rs.99 = Rs.99/month",
      config: { display: { sequence: ["block.cards"] } },
    });
  });

  it("persists one reload-safe checkout operation for payment recovery", async () => {
    const fakeRazorpay = createFakeRazorpayClient();
    setRazorpayClientForTests(fakeRazorpay);
    const owner = await createUser();
    const organization = await createOrg({ ownerId: owner.id, billingModelVersion: "WORKSPACE_V2" });
    await testPrisma.organizationSubscription.create({
      data: {
        organizationId: organization.id,
        currentOrganizationId: organization.id,
        providerMode: "TEST",
        plan: "BASIC",
        amount: 99,
        amountSubunits: 9900,
        totalCount: 120,
        quantity: 1,
        razorpayPlanId: "plan_basic",
        razorpaySubscriptionId: "sub_recovery",
        status: "HALTED",
        providerPaymentMethod: "CARD",
      },
    });

    const first = await BillingService.getRecoveryCheckout(owner.id, organization.id, `/org/${organization.id}/settings#billing`);
    const second = await BillingService.getRecoveryCheckout(owner.id, organization.id, "/ignored-on-reload");
    if (!("changeId" in first) || !("changeId" in second)) {
      throw new Error("Expected a Razorpay recovery checkout payload");
    }

    expect(first).toMatchObject({ subscription_card_change: true, changeId: second.changeId });
    await expect(testPrisma.organizationBillingChange.count({ where: { organizationId: organization.id } })).resolves.toBe(1);
    await expect(testPrisma.organizationBillingChange.findUniqueOrThrow({ where: { id: first.changeId } }))
      .resolves.toMatchObject({ status: "AWAITING_PAYMENT", operationStatus: "CHECKOUT_OPEN" });
  });

  it("reopens a failed recovery retry in Razorpay card-change mode", async () => {
    const fakeRazorpay = createFakeRazorpayClient();
    setRazorpayClientForTests(fakeRazorpay);
    const owner = await createUser();
    const organization = await createOrg({ ownerId: owner.id, billingModelVersion: "WORKSPACE_V2" });
    await testPrisma.organizationSubscription.create({
      data: {
        organizationId: organization.id,
        currentOrganizationId: organization.id,
        providerMode: "TEST",
        plan: "BASIC",
        amount: 99,
        amountSubunits: 9900,
        totalCount: 120,
        quantity: 1,
        razorpayPlanId: "plan_basic",
        razorpaySubscriptionId: "sub_recovery",
        status: "HALTED",
        providerPaymentMethod: "CARD",
      },
    });
    const checkout = await BillingService.getRecoveryCheckout(owner.id, organization.id);
    if (!("changeId" in checkout)) {
      throw new Error("Expected a Razorpay recovery checkout payload");
    }
    await BillingService.recordCheckoutEvent(owner.id, organization.id, checkout.changeId, {
      event: "FAILED",
      reason: "network_error",
      source: "network",
    });

    const retried = await BillingService.retryBillingOperation(owner.id, organization.id, checkout.changeId);

    expect(retried).toMatchObject({
      changeId: checkout.changeId,
      subscriptionId: "sub_recovery",
      subscription_card_change: true,
      config: { display: { sequence: ["block.cards"] } },
    });
  });

  it("keeps an early V2 cancellation local and undoable until the cutoff", async () => {
    const user = await createUser();
    const org = await createOrg({ ownerId: user.id, billingModelVersion: "WORKSPACE_V2" });
    const now = new Date();
    const paidThrough = new Date(now.getTime() + 17 * 24 * 60 * 60 * 1000);
    await createSaasSubscription({
      organizationId: org.id,
      plan: "PRO",
      status: "ACTIVE",
      paidThrough,
    });

    const scheduled = await BillingService.requestCancellation(user.id, org.id, "cancel-early", now);
    expect(scheduled).toMatchObject({ scheduled: true, undoable: true });
    await expect(BillingService.undoWorkspaceCancellation(user.id, org.id, now))
      .resolves.toEqual({ undone: true });

    const overview = await BillingService.listPlansForOrganization(user.id, org.id);
    expect(overview.experience).toMatchObject({
      customerState: "PRO_ACTIVE",
      paymentAction: "NONE",
      latestOperation: {
        type: "CANCELLATION",
        status: "ABANDONED",
      },
    });
    expect(overview.experience.customerMessage).not.toContain("Payment was not completed");
  });

  it("recovers a branch cancellation, replays its Undo truthfully, and schedules a fresh request", async () => {
    const provider = createFakeRazorpayClient();
    setRazorpayClientForTests(provider);
    const owner = await createUser();
    const org = await createOrg({ ownerId: owner.id, billingModelVersion: "BRANCH_V3" });
    const branch = await createBranch({ organizationId: org.id, selectedPlan: "STANDARD" });
    await createSaasSubscription({ organizationId: org.id, agreementBranchId: branch.id, plan: "STANDARD" });
    const run = <T>(work: () => Promise<T>) => withOwnerBillingScope(owner.id, org.id, branch.id, work);
    const cancel = (key: string) => run(() => BillingService.requestCancellation(owner.id, org.id, key));
    const originalKey = crypto.randomUUID();
    await cancel(originalKey); // The caller never received the acknowledgement.
    const overview = await BillingService.listPlansForOrganization(owner.id, org.id, branch.id);
    const scheduled = overview.experience.scheduledChanges.find(change => change.type === "CANCELLATION");
    expect(scheduled).toMatchObject({ status: "SCHEDULED" });
    await expect(run(() => BillingService.undoWorkspaceCancellation(owner.id, org.id))).resolves.toMatchObject({
      undone: true, clientIntent: { key: originalKey, resolved: true },
    });

    await expect(cancel(originalKey)).resolves.toMatchObject({
      cancelled: false, scheduled: false, undoable: false,
      clientIntent: { key: originalKey, resolved: true },
      change: { id: scheduled!.id, status: "UNDONE" },
      subscription: { status: "ACTIVE", cancelAtCycleEnd: false },
    });
    const freshKey = crypto.randomUUID();
    await expect(cancel(freshKey)).resolves.toMatchObject({
      cancelled: false, scheduled: true, undoable: true,
      clientIntent: { key: freshKey, resolved: false },
      change: { idempotencyKey: freshKey, status: "QUEUED" },
    });
    const changes = await testPrisma.organizationBillingChange.findMany({
      where: { organizationId: org.id, agreementBranchId: branch.id, type: "CANCELLATION" },
      orderBy: { sequence: "asc" }, select: { idempotencyKey: true, status: true },
    });
    expect(changes).toEqual([
      { idempotencyKey: originalKey, status: "UNDONE" },
      { idempotencyKey: freshKey, status: "QUEUED" },
    ]);
    expect(provider.cancelSubscription).not.toHaveBeenCalled();
  });

  it("processes Razorpay subscription webhooks idempotently from provider state", async () => {
    const fakeRazorpay = createFakeRazorpayClient();
    setRazorpayClientForTests(fakeRazorpay);
    const user = await createUser();
    const org = await createOrg({ ownerId: user.id, billingModelVersion: "WORKSPACE_V2" });
    await createBranch({ organizationId: org.id });
    await BillingService.createSubscriptionCheckout(user.id, org.id, { plan: "BASIC" });
    const rawBody = JSON.stringify({
      event: "subscription.charged",
      payload: {
        subscription: {
          entity: {
            id: "sub_basic",
      entity: "subscription" as const,
            plan_id: "plan_basic",
            customer_id: "cust_webhook",
            status: "active",
            total_count: 120,
            current_start: 1767225600,
            current_end: 1769904000,
            charge_at: 1769904000,
            ended_at: null,
          },
        },
        payment: {
          entity: {
            id: "pay_webhook",
            entity: "payment",
            amount: 9900,
            currency: "INR",
            status: "captured",
            order_id: null,
            subscription_id: "sub_basic",
          },
        },
      },
    });
    const signature = hmacSha256Hex(rawBody, "webhook_secret");

    const first = await BillingService.handleRazorpayWebhook(rawBody, signature, "evt_subscription_charged");
    vi.mocked(fakeRazorpay.fetchSubscription).mockRejectedValueOnce(new Error("provider unavailable"));
    const second = await BillingService.handleRazorpayWebhook(rawBody, signature, "evt_subscription_charged");

    expect(first).toMatchObject({
      ok: true,
      event: "subscription.charged",
      organizationId: org.id,
      razorpayPaymentId: "pay_webhook",
      razorpaySubscriptionId: "sub_basic",
    });
    expect(second).toMatchObject({ ok: true, duplicate: true });
    expect(fakeRazorpay.fetchSubscription).toHaveBeenCalledTimes(1);
    await expect(testPrisma.razorpayWebhookEvent.count()).resolves.toBe(1);
    const stored = await testPrisma.organizationSubscription.findUnique({
      where: { currentOrganizationId: org.id },
    });
    expect(stored).toMatchObject({
      status: "ACTIVE",
      authPaymentId: "pay_webhook",
      razorpayCustomerId: "cust_test",
    });
  });

  it("reconciles invoice-only paid webhooks using the invoice subscription and payment ids", async () => {
    const fakeRazorpay = createFakeRazorpayClient();
    setRazorpayClientForTests(fakeRazorpay);
    const user = await createUser();
    const org = await createOrg({ ownerId: user.id, billingModelVersion: "WORKSPACE_V2" });
    await createBranch({ organizationId: org.id });
    await BillingService.createSubscriptionCheckout(user.id, org.id, { plan: "BASIC" });
    const providerNow = Math.floor(Date.now() / 1000);
    const periodStart = providerNow - 60;
    const periodEnd = periodStart + 30 * 24 * 60 * 60;

    vi.mocked(fakeRazorpay.fetchSubscription).mockResolvedValue({
      id: "sub_basic",
      entity: "subscription",
      plan_id: "plan_basic",
      status: "active",
      total_count: 120,
      quantity: 1,
      paid_count: 1,
      current_start: periodStart,
      current_end: periodEnd,
      charge_at: periodEnd,
      offer_id: null,
      payment_method: "card",
    });

    vi.mocked(fakeRazorpay.fetchSubscriptionInvoices).mockResolvedValue({
      entity: "collection",
      count: 1,
      items: [{
        id: "inv_paid_only",
        entity: "invoice",
        subscription_id: "sub_basic",
        payment_id: "pay_invoice_only",
        status: "paid",
        amount: 9900,
        amount_paid: 9900,
        amount_due: 0,
        currency: "INR",
        billing_start: periodStart,
        billing_end: periodEnd,
        issued_at: periodStart,
        paid_at: providerNow,
      }],
    });
    vi.mocked(fakeRazorpay.fetchPayment).mockResolvedValue({
      id: "pay_invoice_only",
      entity: "payment",
      amount: 9900,
      currency: "INR",
      status: "captured",
      order_id: null,
      invoice_id: "inv_paid_only",
      subscription_id: "sub_basic",
      method: "card",
      captured: true,
    });

    const rawBody = JSON.stringify({
      event: "invoice.paid",
      payload: {
        invoice: {
          entity: {
            id: "inv_paid_only",
            entity: "invoice",
            subscription_id: "sub_basic",
            payment_id: "pay_invoice_only",
            status: "paid",
            amount: 9900,
            amount_paid: 9900,
            amount_due: 0,
            currency: "INR",
            billing_start: periodStart,
            billing_end: periodEnd,
          },
        },
      },
    });

    const result = await BillingService.handleRazorpayWebhook(
      rawBody,
      hmacSha256Hex(rawBody, "webhook_secret"),
      "evt_invoice_paid_only"
    );

    expect(result).toMatchObject({
      ok: true,
      event: "invoice.paid",
      organizationId: org.id,
      razorpaySubscriptionId: "sub_basic",
      razorpayPaymentId: "pay_invoice_only",
    });
    await expect(testPrisma.organizationSubscriptionInvoice.findUnique({
      where: { razorpayInvoiceId: "inv_paid_only" },
    })).resolves.toMatchObject({
      organizationId: org.id,
      razorpayPaymentId: "pay_invoice_only",
      status: "paid",
      paymentMethod: "CARD",
    });
  });

  it("quarantines a captured payment without exact capture evidence and preserves access", async () => {
    const fakeRazorpay = createFakeRazorpayClient();
    setRazorpayClientForTests(fakeRazorpay);
    const user = await createUser();
    const org = await createOrg({ ownerId: user.id, billingModelVersion: "WORKSPACE_V2" });
    await createBranch({ organizationId: org.id });
    const checkout = await BillingService.createSubscriptionCheckout(
      user.id,
      org.id,
      { plan: "BASIC" }
    );
    const providerNow = Math.floor(Date.now() / 1000);
    const periodStart = providerNow - 60;
    const periodEnd = providerNow + 30 * 24 * 60 * 60;

    vi.mocked(fakeRazorpay.fetchSubscription).mockResolvedValue({
      id: "sub_basic",
      entity: "subscription",
      plan_id: "plan_basic",
      status: "active",
      total_count: 120,
      quantity: 1,
      paid_count: 1,
      current_start: periodStart,
      current_end: periodEnd,
      offer_id: null,
      payment_method: "card",
    });
    vi.mocked(fakeRazorpay.fetchSubscriptionInvoices).mockResolvedValue({
      entity: "collection",
      count: 1,
      items: [{
        id: "inv_missing_capture",
        entity: "invoice",
        subscription_id: "sub_basic",
        payment_id: "pay_missing_capture",
        status: "paid",
        amount: 9900,
        amount_paid: 9900,
        amount_due: 0,
        currency: "INR",
        billing_start: periodStart,
        billing_end: periodEnd,
        issued_at: periodStart,
        paid_at: providerNow,
      }],
    });
    vi.mocked(fakeRazorpay.fetchPayment).mockResolvedValue({
      id: "pay_missing_capture",
      entity: "payment",
      amount: 9900,
      currency: "INR",
      status: "captured",
      order_id: null,
      invoice_id: "inv_missing_capture",
      subscription_id: "sub_basic",
      method: "card",
    });

    await expect(BillingReconciliationService.reconcileByOrganization(org.id))
      .rejects.toThrow("Razorpay returned malformed commercial evidence");

    await expect(testPrisma.organizationSubscription.findUniqueOrThrow({
      where: { currentOrganizationId: org.id },
    })).resolves.toMatchObject({
      plan: "BASIC",
      quantity: 1,
      paidThrough: null,
      confirmedCommercialIntentChangeId: null,
      lastConfirmedInvoiceId: null,
      lastConfirmedPaymentId: null,
    });
    await expect(testPrisma.organizationBillingChange.findUniqueOrThrow({
      where: { id: checkout.changeId },
    })).resolves.toMatchObject({
      status: "FAILED",
      operationStatus: "FAILED",
      failureCategory: "MANUAL_REVIEW_REQUIRED",
      failureCode: "MALFORMED_PROVIDER_EVIDENCE",
      resolvedAt: null,
    });
  });

  it.each([
    ["incomplete", "INCOMPLETE_PROVIDER_EVIDENCE", "count-mismatch", null],
    ["ambiguous", "AMBIGUOUS_PROVIDER_EVIDENCE", "duplicate", null],
    ["incomplete paid sibling", "INCOMPLETE_PROVIDER_EVIDENCE", "malformed-paid", null],
    ["explicit-payment ambiguous", "AMBIGUOUS_PROVIDER_EVIDENCE", "duplicate", "pay_current_primary"],
  ] as const)(
    "quarantines %s current-period invoice evidence without advancing entitlement",
    async (_label, failureCode, collectionKind, explicitPaymentId) => {
      const fakeRazorpay = createFakeRazorpayClient();
      setRazorpayClientForTests(fakeRazorpay);
      const user = await createUser();
      const org = await createOrg({ ownerId: user.id, billingModelVersion: "WORKSPACE_V2" });
      await createBranch({ organizationId: org.id });
      const checkout = await BillingService.createSubscriptionCheckout(
        user.id,
        org.id,
        { plan: "BASIC" }
      );
      const providerNow = Math.floor(Date.now() / 1000);
      const periodStart = providerNow - 60;
      const periodEnd = providerNow + 30 * 24 * 60 * 60;
      const firstInvoice = {
        id: "inv_current_primary",
        entity: "invoice" as const,
        subscription_id: "sub_basic",
        payment_id: "pay_current_primary",
        status: "paid",
        amount: 9900,
        amount_paid: 9900,
        amount_due: 0,
        currency: "INR",
        billing_start: periodStart,
        billing_end: periodEnd,
        issued_at: periodStart,
        paid_at: providerNow,
      };

      vi.mocked(fakeRazorpay.fetchSubscription).mockResolvedValue({
        id: "sub_basic",
        entity: "subscription",
        plan_id: "plan_basic",
        status: "active",
        total_count: 120,
        quantity: 1,
        paid_count: 1,
        current_start: periodStart,
        current_end: periodEnd,
        offer_id: null,
        payment_method: "card",
      });
      vi.mocked(fakeRazorpay.fetchSubscriptionInvoices).mockResolvedValue({
        entity: "collection",
        count: 2,
        items: collectionKind === "duplicate"
          ? [
              firstInvoice,
              {
                ...firstInvoice,
                id: "inv_current_duplicate",
                payment_id: "pay_current_duplicate",
              },
            ]
          : collectionKind === "malformed-paid"
            ? [
                firstInvoice,
                {
                  ...firstInvoice,
                  id: "inv_current_incomplete",
                  payment_id: null,
                  billing_start: null,
                  billing_end: null,
                },
              ]
            : [firstInvoice],
      });

      await expect(BillingReconciliationService.reconcileByOrganization(
        org.id,
        explicitPaymentId ? { paymentId: explicitPaymentId } : {}
      ))
        .rejects.toThrow();
      if (explicitPaymentId) {
        expect(fakeRazorpay.fetchPayment).toHaveBeenCalledWith(explicitPaymentId);
      } else {
        expect(fakeRazorpay.fetchPayment).not.toHaveBeenCalled();
      }
      await expect(testPrisma.organizationSubscription.findUniqueOrThrow({
        where: { currentOrganizationId: org.id },
      })).resolves.toMatchObject({
        paidThrough: null,
        confirmedCommercialIntentChangeId: null,
        lastConfirmedInvoiceId: null,
        lastConfirmedPaymentId: null,
      });
      await expect(testPrisma.organizationBillingChange.findUniqueOrThrow({
        where: { id: checkout.changeId },
      })).resolves.toMatchObject({
        status: "FAILED",
        operationStatus: "FAILED",
        failureCategory: "MANUAL_REVIEW_REQUIRED",
        failureCode,
        resolvedAt: null,
      });
    }
  );

  it("does not advance or regress paidThrough from an invoice for an older provider period", async () => {
    const fakeRazorpay = createFakeRazorpayClient();
    setRazorpayClientForTests(fakeRazorpay);
    const user = await createUser();
    const org = await createOrg({ ownerId: user.id, billingModelVersion: "WORKSPACE_V2" });
    await createBranch({ organizationId: org.id });
    await BillingService.createSubscriptionCheckout(user.id, org.id, { plan: "BASIC" });
    const existingPaidThrough = new Date("2026-05-01T00:00:00.000Z");
    await testPrisma.organizationSubscription.update({
      where: { currentOrganizationId: org.id },
      data: { status: "PENDING", providerPaymentMethod: "CARD", paidThrough: existingPaidThrough },
    });
    vi.mocked(fakeRazorpay.fetchSubscription).mockResolvedValue({
      id: "sub_basic",
      entity: "subscription",
      plan_id: "plan_basic",
      status: "pending",
      total_count: 120,
      quantity: 1,
      current_start: 1772323200,
      current_end: 1775001600,
      payment_method: "card",
    });
    vi.mocked(fakeRazorpay.fetchSubscriptionInvoices).mockResolvedValue({
      entity: "collection",
      count: 1,
      items: [{
        id: "inv_old_period",
        entity: "invoice",
        subscription_id: "sub_basic",
        payment_id: "pay_old_period",
        status: "paid",
        amount: 9900,
        amount_paid: 9900,
        amount_due: 0,
        currency: "INR",
        billing_start: 1767225600,
        billing_end: 1769904000,
        issued_at: 1767225600,
        paid_at: 1767225601,
      }],
    });
    vi.mocked(fakeRazorpay.fetchPayment).mockResolvedValue({
      id: "pay_old_period",
      entity: "payment",
      amount: 9900,
      currency: "INR",
      status: "captured",
      order_id: null,
      invoice_id: "inv_old_period",
      subscription_id: "sub_basic",
      method: "card",
      captured: true,
    });

    const result = await BillingReconciliationService.reconcileByOrganization(org.id);

    expect(result.confirmedPaidPeriod).toBe(false);
    expect(result.subscription.paidThrough).toEqual(existingPaidThrough);
    await expect(testPrisma.organizationSubscriptionHistory.count({
      where: { organizationId: org.id, event: "provider_paid_period_confirmed" },
    })).resolves.toBe(0);
  });

  it("rejects a lost-callback authorization whose provider plan or quantity differs", async () => {
    const fakeRazorpay = createFakeRazorpayClient();
    setRazorpayClientForTests(fakeRazorpay);
    const user = await createUser();
    const org = await createOrg({
      ownerId: user.id,
      billingModelVersion: "WORKSPACE_V2",
      selectedPostTrialPlan: "BASIC",
    });
    await createBranch({ organizationId: org.id });
    const checkout = await BillingService.createSubscriptionCheckout(user.id, org.id, { plan: "BASIC" });
    await testPrisma.saasRazorpayPlan.create({
      data: {
        providerMode: "TEST",
        catalogKey: "razorpay-plan:v2:TEST:PRO:INR:49900:monthly:1",
        plan: "PRO",
        amount: 499,
        amountSubunits: 49900,
        razorpayPlanId: "plan_pro",
        active: true,
      },
    });
    vi.mocked(fakeRazorpay.fetchSubscription).mockResolvedValue({
      id: "sub_basic",
      entity: "subscription",
      plan_id: "plan_pro",
      status: "authenticated",
      total_count: 120,
      quantity: 2,
      payment_method: "card",
    });
    vi.mocked(fakeRazorpay.fetchPayment).mockResolvedValue({
      id: "pay_mismatched_authorization",
      entity: "payment",
      amount: 500,
      currency: "INR",
      status: "authorized",
      order_id: null,
      subscription_id: "sub_basic",
      method: "card",
      captured: false,
    });
    const rawBody = JSON.stringify({
      event: "subscription.authenticated",
      payload: {
        subscription: {
          entity: {
            id: "sub_basic",
            entity: "subscription",
            plan_id: "plan_pro",
            status: "authenticated",
            total_count: 120,
            quantity: 2,
          },
        },
        payment: {
          entity: {
            id: "pay_mismatched_authorization",
            entity: "payment",
            amount: 500,
            currency: "INR",
            status: "authorized",
            order_id: null,
            subscription_id: "sub_basic",
            method: "card",
          },
        },
      },
    });

    await expect(BillingService.handleRazorpayWebhook(
      rawBody,
      hmacSha256Hex(rawBody, "webhook_secret"),
      "evt_mismatched_authorization"
    )).rejects.toThrow("The provider plan does not match the commercial authorization");
    await expect(testPrisma.organizationSubscription.findUniqueOrThrow({
      where: { currentOrganizationId: org.id },
    })).resolves.toMatchObject({ plan: "BASIC", quantity: 1, paidThrough: null, authPaymentId: null });
    await expect(testPrisma.organizationBillingChange.findUniqueOrThrow({
      where: { id: checkout.changeId },
    })).resolves.not.toMatchObject({ operationStatus: "APPLIED" });
    await expect(testPrisma.razorpayWebhookEvent.findUniqueOrThrow({
      where: { eventId: "evt_mismatched_authorization" },
    })).resolves.toMatchObject({ processedAt: null });
  });

  it("completes lost-callback card authorization from a signed webhook without inventing paid access", async () => {
    const fakeRazorpay = createFakeRazorpayClient();
    setRazorpayClientForTests(fakeRazorpay);
    const user = await createUser();
    const org = await createOrg({
      ownerId: user.id,
      billingModelVersion: "WORKSPACE_V2",
      selectedPostTrialPlan: "BASIC",
    });
    await createBranch({ organizationId: org.id });
    const checkout = await BillingService.createSubscriptionCheckout(user.id, org.id, { plan: "BASIC" });
    const rawBody = JSON.stringify({
      event: "subscription.authenticated",
      payload: {
        subscription: {
          entity: {
            id: "sub_basic",
            entity: "subscription",
            plan_id: "plan_basic",
            status: "authenticated",
            total_count: 120,
            quantity: 1,
          },
        },
        payment: {
          entity: {
            id: "pay_webhook_auth",
            entity: "payment",
            amount: 500,
            currency: "INR",
            status: "authorized",
            order_id: null,
            subscription_id: "sub_basic",
            method: "card",
          },
        },
      },
    });

    await BillingService.handleRazorpayWebhook(
      rawBody,
      hmacSha256Hex(rawBody, "webhook_secret"),
      "evt_lost_callback_authorized"
    );

    const [subscription, operation] = await Promise.all([
      testPrisma.organizationSubscription.findUniqueOrThrow({
        where: { currentOrganizationId: org.id },
      }),
      testPrisma.organizationBillingChange.findUniqueOrThrow({ where: { id: checkout.changeId } }),
    ]);
    expect(subscription).toMatchObject({
      providerPaymentMethod: "CARD",
      paidThrough: null,
    });
    expect(operation).toMatchObject({
      status: "APPLIED",
      operationStatus: "APPLIED",
      providerPaymentId: "pay_webhook_auth",
    });
  });

  it("accepts lost-callback UPI authorization without inventing paid access", async () => {
    const fakeRazorpay = createFakeRazorpayClient();
    vi.mocked(fakeRazorpay.fetchSubscription).mockResolvedValue({
      id: "sub_basic",
      entity: "subscription",
      plan_id: "plan_basic",
      status: "authenticated",
      total_count: 120,
      quantity: 1,
      payment_method: "upi",
    });
    vi.mocked(fakeRazorpay.fetchPayment).mockResolvedValue({
      id: "pay_webhook_upi",
      entity: "payment",
      amount: 500,
      currency: "INR",
      status: "authorized",
      order_id: null,
      subscription_id: "sub_basic",
      method: "upi",
      captured: false,
    });
    setRazorpayClientForTests(fakeRazorpay);
    const user = await createUser();
    const org = await createOrg({
      ownerId: user.id,
      billingModelVersion: "WORKSPACE_V2",
      selectedPostTrialPlan: "BASIC",
    });
    await createBranch({ organizationId: org.id });
    await testPrisma.saasRazorpayPlan.create({
      data: {
        providerMode: "TEST",
        catalogKey: "razorpay-plan:v2:TEST:BASIC:INR:9900:monthly:1",
        plan: "BASIC",
        amount: 99,
        amountSubunits: 9900,
        currency: "INR",
        period: "monthly",
        interval: 1,
        razorpayPlanId: "plan_basic",
        active: true,
      },
    });
    const subscription = await testPrisma.organizationSubscription.create({
      data: {
        organizationId: org.id,
        currentOrganizationId: org.id,
        providerMode: "TEST",
        plan: "BASIC",
        amount: 99,
        amountSubunits: 9900,
        totalCount: 120,
        quantity: 1,
        razorpayPlanId: "plan_basic",
        razorpaySubscriptionId: "sub_basic",
        status: "CREATED",
        createdByUserId: user.id,
      },
    });
    await testPrisma.organization.update({
      where: { id: org.id },
      data: { billingMutationSequence: 1 },
    });
    const checkout = await testPrisma.organizationBillingChange.create({
      data: {
        organizationId: org.id,
        organizationSubscriptionId: subscription.id,
        sequence: 1,
        idempotencyKey: "lost-callback-upi-authorization",
        type: "SUBSCRIPTION_AUTHORIZATION",
        status: "AWAITING_PAYMENT",
        operationStatus: "CHECKOUT_OPEN",
        toPlan: "BASIC",
        toQuantity: 1,
        ...exactBasicAuthorizationIntent(),
      },
    });
    const rawBody = JSON.stringify({
      event: "subscription.authenticated",
      payload: {
        subscription: {
          entity: {
            id: "sub_basic",
            entity: "subscription",
            plan_id: "plan_basic",
            status: "authenticated",
            total_count: 120,
            quantity: 1,
            payment_method: "upi",
          },
        },
        payment: {
          entity: {
            id: "pay_webhook_upi",
            entity: "payment",
            amount: 500,
            currency: "INR",
            status: "authorized",
            order_id: null,
            subscription_id: "sub_basic",
            method: "upi",
          },
        },
      },
    });

    await BillingService.handleRazorpayWebhook(
      rawBody,
      hmacSha256Hex(rawBody, "webhook_secret"),
      "evt_lost_callback_upi"
    );

    expect(fakeRazorpay.cancelSubscription).not.toHaveBeenCalled();
    await expect(testPrisma.organizationSubscription.findUniqueOrThrow({
      where: { currentOrganizationId: org.id },
    })).resolves.toMatchObject({
      providerPaymentMethod: "UPI",
      status: "AUTHENTICATED",
      paidThrough: null,
    });
    await expect(testPrisma.organizationBillingChange.findUniqueOrThrow({
      where: { id: checkout.id },
    })).resolves.toMatchObject({
      status: "APPLIED",
      operationStatus: "APPLIED",
      providerPaymentId: "pay_webhook_upi",
    });
    await expect(testPrisma.organizationBillingChange.count({
      where: { organizationId: org.id, type: "UNSUPPORTED_METHOD_CANCELLATION" },
    })).resolves.toBe(0);
  });

  it("accepts lost-callback eMandate authorization without scheduling cancellation", async () => {
    const fakeRazorpay = createFakeRazorpayClient();
    vi.mocked(fakeRazorpay.fetchSubscription).mockResolvedValue({
      id: "sub_basic",
      entity: "subscription",
      plan_id: "plan_basic",
      status: "authenticated",
      total_count: 120,
      quantity: 1,
      payment_method: "emandate",
    });
    vi.mocked(fakeRazorpay.fetchPayment).mockResolvedValue({
      id: "pay_webhook_emandate",
      entity: "payment",
      amount: 500,
      currency: "INR",
      status: "authorized",
      order_id: null,
      subscription_id: "sub_basic",
      method: "emandate",
      captured: false,
    });
    setRazorpayClientForTests(fakeRazorpay);
    const user = await createUser();
    const org = await createOrg({
      ownerId: user.id,
      billingModelVersion: "WORKSPACE_V2",
      selectedPostTrialPlan: "BASIC",
    });
    await createBranch({ organizationId: org.id });
    await testPrisma.saasRazorpayPlan.create({
      data: {
        providerMode: "TEST",
        catalogKey: "razorpay-plan:v2:TEST:BASIC:INR:9900:monthly:1",
        plan: "BASIC",
        amount: 99,
        amountSubunits: 9900,
        currency: "INR",
        period: "monthly",
        interval: 1,
        razorpayPlanId: "plan_basic",
        active: true,
      },
    });
    const subscription = await testPrisma.organizationSubscription.create({
      data: {
        organizationId: org.id,
        currentOrganizationId: org.id,
        providerMode: "TEST",
        plan: "BASIC",
        amount: 99,
        amountSubunits: 9900,
        totalCount: 120,
        quantity: 1,
        razorpayPlanId: "plan_basic",
        razorpaySubscriptionId: "sub_basic",
        status: "CREATED",
        createdByUserId: user.id,
      },
    });
    await testPrisma.organization.update({
      where: { id: org.id },
      data: { billingMutationSequence: 1 },
    });
    const checkout = await testPrisma.organizationBillingChange.create({
      data: {
        organizationId: org.id,
        organizationSubscriptionId: subscription.id,
        sequence: 1,
        idempotencyKey: "lost-callback-emandate-authorization",
        type: "SUBSCRIPTION_AUTHORIZATION",
        status: "AWAITING_PAYMENT",
        operationStatus: "CHECKOUT_OPEN",
        toPlan: "BASIC",
        toQuantity: 1,
        ...exactBasicAuthorizationIntent(),
      },
    });
    const rawBody = JSON.stringify({
      event: "subscription.authenticated",
      payload: {
        subscription: {
          entity: {
            id: "sub_basic",
            entity: "subscription",
            plan_id: "plan_basic",
            status: "authenticated",
            total_count: 120,
            quantity: 1,
            payment_method: "emandate",
          },
        },
        payment: {
          entity: {
            id: "pay_webhook_emandate",
            entity: "payment",
            amount: 500,
            currency: "INR",
            status: "authorized",
            order_id: null,
            subscription_id: "sub_basic",
            method: "emandate",
          },
        },
      },
    });

    await BillingService.handleRazorpayWebhook(
      rawBody,
      hmacSha256Hex(rawBody, "webhook_secret"),
      "evt_lost_callback_emandate"
    );

    expect(fakeRazorpay.cancelSubscription).not.toHaveBeenCalled();
    await expect(testPrisma.organizationSubscription.findUniqueOrThrow({
      where: { currentOrganizationId: org.id },
    })).resolves.toMatchObject({
      providerPaymentMethod: "EMANDATE",
      status: "AUTHENTICATED",
      paidThrough: null,
    });

    await expect(testPrisma.organizationBillingChange.findUniqueOrThrow({
      where: { id: checkout.id },
    })).resolves.toMatchObject({
      status: "APPLIED",
      operationStatus: "APPLIED",
      providerPaymentId: "pay_webhook_emandate",
    });
    await expect(testPrisma.organizationBillingChange.count({
      where: { organizationId: org.id, type: "UNSUPPORTED_METHOD_CANCELLATION" },
    })).resolves.toBe(0);
  });

  it("retries a previously failed webhook event", async () => {
    const fakeRazorpay = createFakeRazorpayClient();
    setRazorpayClientForTests(fakeRazorpay);
    const user = await createUser();
    const org = await createOrg({ billingModelVersion: "LEGACY", ownerId: user.id });
    await BillingService.createSubscriptionCheckout(user.id, org.id, { plan: "BASIC" });
    const rawBody = JSON.stringify({
      event: "subscription.activated",
      payload: {
        subscription: {
          entity: {
            id: "sub_basic",
      entity: "subscription" as const,
            plan_id: "plan_basic",
            status: "active",
            total_count: 120,
          },
        },
      },
    });
    const payloadHash = sha256Hex(rawBody);
    await testPrisma.razorpayWebhookEvent.create({
      data: {
        eventId: "evt_retry",
        event: "subscription.activated",
        payloadHash,
        processingError: "Temporary database failure",
        processedAt: null,
      },
    });

    const result = await BillingService.handleRazorpayWebhook(
      rawBody,
      hmacSha256Hex(rawBody, "webhook_secret"),
      "evt_retry"
    );

    expect(result).toMatchObject({ ok: true, event: "subscription.activated" });
    const event = await testPrisma.razorpayWebhookEvent.findUnique({
      where: { eventId: "evt_retry" },
    });
    expect(event?.processedAt).not.toBeNull();
    expect(event?.processingError).toBeNull();
  });

  it("verifies the signature before parsing malformed webhook JSON", async () => {
    const rawBody = Buffer.from("{", "utf8");

    await expect(BillingService.handleRazorpayWebhook(
      rawBody,
      "invalid-signature",
      "evt_invalid_before_parse"
    )).rejects.toThrow("Invalid Razorpay webhook signature");
    await expect(testPrisma.razorpayWebhookEvent.count()).resolves.toBe(0);

    await expect(BillingService.handleRazorpayWebhook(
      rawBody,
      hmacSha256Hex(rawBody, "webhook_secret"),
      "evt_invalid_after_signature"
    )).rejects.toThrow("Invalid Razorpay webhook payload");
    await expect(testPrisma.razorpayWebhookEvent.count()).resolves.toBe(0);
  });

  it("rejects an event-id collision without overwriting the original receipt", async () => {
    const firstBody = JSON.stringify({ event: "payment.captured", payload: {} });
    const secondBody = JSON.stringify({ event: "payment.failed", payload: {} });

    await BillingService.handleRazorpayWebhook(
      firstBody,
      hmacSha256Hex(firstBody, "webhook_secret"),
      "evt_collision"
    );
    await expect(BillingService.handleRazorpayWebhook(
      secondBody,
      hmacSha256Hex(secondBody, "webhook_secret"),
      "evt_collision"
    )).rejects.toThrow("Razorpay webhook event id collision");

    await expect(testPrisma.razorpayWebhookEvent.findUniqueOrThrow({
      where: { eventId: "evt_collision" },
    })).resolves.toMatchObject({
      event: "payment.captured",
      payloadHash: sha256Hex(firstBody),
      attemptCount: 1,
    });
  });

  it("accepts an in-flight duplicate without repeating provider reconciliation", async () => {
    const fakeRazorpay = createFakeRazorpayClient();
    const fetchSubscription = vi.mocked(fakeRazorpay.fetchSubscription);
    const originalFetch = fetchSubscription.getMockImplementation();
    if (!originalFetch) throw new Error("Missing fake Razorpay fetch implementation");
    const providerStarted = deferred();
    const releaseProvider = deferred();
    fetchSubscription.mockImplementationOnce(async subscriptionId => {
      providerStarted.resolve();
      await releaseProvider.promise;
      return originalFetch(subscriptionId);
    });
    setRazorpayClientForTests(fakeRazorpay);
    const user = await createUser();
    const org = await createOrg({ billingModelVersion: "LEGACY", ownerId: user.id });
    await BillingService.createSubscriptionCheckout(user.id, org.id, { plan: "BASIC" });
    const rawBody = subscriptionActivatedWebhookBody();
    const signature = hmacSha256Hex(rawBody, "webhook_secret");

    const owner = BillingService.handleRazorpayWebhook(
      rawBody,
      signature,
      "evt_concurrent_duplicate"
    );
    await providerStarted.promise;
    const duplicate = await BillingService.handleRazorpayWebhook(
      rawBody,
      signature,
      "evt_concurrent_duplicate"
    );

    expect(duplicate).toMatchObject({
      ok: true,
      event: "subscription.activated",
      duplicate: true,
      processing: true,
    });
    expect(fetchSubscription).toHaveBeenCalledTimes(1);

    releaseProvider.resolve();
    await expect(owner).resolves.toMatchObject({
      ok: true,
      event: "subscription.activated",
      organizationId: org.id,
    });
    await expect(testPrisma.razorpayWebhookEvent.findUniqueOrThrow({
      where: { eventId: "evt_concurrent_duplicate" },
    })).resolves.toMatchObject({
      attemptCount: 1,
      processingToken: null,
      processingLeaseUntil: null,
      processingError: null,
    });
  });

  it("reclaims an expired webhook processing lease", async () => {
    const fakeRazorpay = createFakeRazorpayClient();
    setRazorpayClientForTests(fakeRazorpay);
    const user = await createUser();
    const org = await createOrg({ billingModelVersion: "LEGACY", ownerId: user.id });
    await BillingService.createSubscriptionCheckout(user.id, org.id, { plan: "BASIC" });
    const rawBody = subscriptionActivatedWebhookBody();
    const startedAt = new Date(Date.now() - 5 * 60 * 1000);
    await testPrisma.razorpayWebhookEvent.create({
      data: {
        eventId: "evt_expired_claim",
        event: "subscription.activated",
        payloadHash: sha256Hex(rawBody),
        processingToken: "expired-token",
        processingStartedAt: startedAt,
        processingLeaseUntil: new Date(Date.now() - 1_000),
        attemptCount: 1,
      },
    });

    await expect(BillingService.handleRazorpayWebhook(
      rawBody,
      hmacSha256Hex(rawBody, "webhook_secret"),
      "evt_expired_claim"
    )).resolves.toMatchObject({ ok: true, organizationId: org.id });

    const receipt = await testPrisma.razorpayWebhookEvent.findUniqueOrThrow({
      where: { eventId: "evt_expired_claim" },
    });
    expect(receipt.attemptCount).toBe(2);
    expect(receipt.processingStartedAt!.getTime()).toBeGreaterThan(startedAt.getTime());
    expect(receipt.processingToken).toBeNull();
    expect(receipt.processingLeaseUntil).toBeNull();
    expect(receipt.processedAt).not.toBeNull();
    expect(fakeRazorpay.fetchSubscription).toHaveBeenCalledTimes(1);
  });

  it("prevents an expired stale processor from finalizing a successor claim", async () => {
    const fakeRazorpay = createFakeRazorpayClient();
    const fetchSubscription = vi.mocked(fakeRazorpay.fetchSubscription);
    const originalFetch = fetchSubscription.getMockImplementation();
    if (!originalFetch) throw new Error("Missing fake Razorpay fetch implementation");
    const firstStarted = deferred();
    const secondStarted = deferred();
    const releaseFirst = deferred();
    const releaseSecond = deferred();
    let providerAttempt = 0;
    fetchSubscription.mockImplementation(async subscriptionId => {
      providerAttempt += 1;
      if (providerAttempt === 1) {
        firstStarted.resolve();
        await releaseFirst.promise;
      } else if (providerAttempt === 2) {
        secondStarted.resolve();
        await releaseSecond.promise;
      }
      return originalFetch(subscriptionId);
    });
    setRazorpayClientForTests(fakeRazorpay);
    const user = await createUser();
    const org = await createOrg({ billingModelVersion: "LEGACY", ownerId: user.id });
    await BillingService.createSubscriptionCheckout(user.id, org.id, { plan: "BASIC" });
    const rawBody = subscriptionActivatedWebhookBody();
    const signature = hmacSha256Hex(rawBody, "webhook_secret");

    const first = BillingService.handleRazorpayWebhook(
      rawBody,
      signature,
      "evt_stale_processor"
    );
    await firstStarted.promise;
    const firstReceipt = await testPrisma.razorpayWebhookEvent.findUniqueOrThrow({
      where: { eventId: "evt_stale_processor" },
    });
    expect(firstReceipt.processingToken).not.toBeNull();
    await testPrisma.razorpayWebhookEvent.update({
      where: { id: firstReceipt.id },
      data: { processingLeaseUntil: new Date(Date.now() - 1_000) },
    });

    const second = BillingService.handleRazorpayWebhook(
      rawBody,
      signature,
      "evt_stale_processor"
    );
    await secondStarted.promise;
    const successor = await testPrisma.razorpayWebhookEvent.findUniqueOrThrow({
      where: { eventId: "evt_stale_processor" },
    });
    expect(successor.attemptCount).toBe(2);
    expect(successor.processingToken).not.toBe(firstReceipt.processingToken);

    releaseFirst.resolve();
    await expect(first).resolves.toMatchObject({
      ok: true,
      duplicate: true,
      processing: true,
    });
    await expect(testPrisma.razorpayWebhookEvent.findUniqueOrThrow({
      where: { eventId: "evt_stale_processor" },
    })).resolves.toMatchObject({
      attemptCount: 2,
      processingToken: successor.processingToken,
      processedAt: null,
    });

    releaseSecond.resolve();
    await expect(second).resolves.toMatchObject({ ok: true, organizationId: org.id });
    await expect(testPrisma.razorpayWebhookEvent.findUniqueOrThrow({
      where: { eventId: "evt_stale_processor" },
    })).resolves.toMatchObject({
      attemptCount: 2,
      processingToken: null,
      processingLeaseUntil: null,
      processingError: null,
    });
    expect(fetchSubscription).toHaveBeenCalledTimes(2);
  });

  it("keeps a legacy webhook retryable until provider reconciliation succeeds", async () => {
    const fakeRazorpay = createFakeRazorpayClient();
    setRazorpayClientForTests(fakeRazorpay);
    const user = await createUser();
    const org = await createOrg({
      ownerId: user.id,
      billingModelVersion: "LEGACY",
      selectedPostTrialPlan: "BASIC",
    });
    await createBranch({ organizationId: org.id });
    await BillingService.createSubscriptionCheckout(user.id, org.id, { plan: "BASIC" });
    vi.mocked(fakeRazorpay.fetchSubscription)
      .mockRejectedValueOnce(new Error("temporary provider outage"));

    const rawBody = JSON.stringify({
      event: "subscription.activated",
      payload: {
        subscription: {
          entity: {
            id: "sub_basic",
            entity: "subscription",
            plan_id: "plan_basic",
            status: "active",
            total_count: 120,
            quantity: 1,
          },
        },
      },
    });
    const signature = hmacSha256Hex(rawBody, "webhook_secret");

    await expect(BillingService.handleRazorpayWebhook(
      rawBody,
      signature,
      "evt_provider_retry"
    )).rejects.toThrow("temporary provider outage");
    await expect(testPrisma.razorpayWebhookEvent.findUniqueOrThrow({
      where: { eventId: "evt_provider_retry" },
    })).resolves.toMatchObject({
      processedAt: null,
      processingError: "Razorpay webhook reconciliation failed",
      processingToken: null,
      processingLeaseUntil: null,
      attemptCount: 1,
    });

    await expect(BillingService.handleRazorpayWebhook(
      rawBody,
      signature,
      "evt_provider_retry"
    )).resolves.toMatchObject({
      ok: true,
      organizationId: org.id,
      razorpaySubscriptionId: "sub_basic",
    });
    const event = await testPrisma.razorpayWebhookEvent.findUniqueOrThrow({
      where: { eventId: "evt_provider_retry" },
    });
    expect(event.processedAt).not.toBeNull();
    expect(event.processingError).toBeNull();
    expect(event.attemptCount).toBe(2);
    expect(event.processingToken).toBeNull();
    expect(fakeRazorpay.fetchSubscription).toHaveBeenCalledTimes(2);
    await expect(testPrisma.organizationSubscriptionHistory.count({
      where: { organizationId: org.id, event: "subscription.activated" },
    })).resolves.toBe(0);
  });

  it("uses fetched provider status instead of a signed legacy webhook snapshot", async () => {
    const fakeRazorpay = createFakeRazorpayClient();
    vi.mocked(fakeRazorpay.fetchSubscription).mockResolvedValue({
      id: "sub_basic",
      entity: "subscription",
      plan_id: "plan_basic",
      status: "authenticated",
      total_count: 120,
      quantity: 1,
      paid_count: 0,
      remaining_count: 120,
      current_start: null,
      current_end: null,
      charge_at: null,
      ended_at: null,
      offer_id: null,
    });
    setRazorpayClientForTests(fakeRazorpay);
    const user = await createUser();
    const org = await createOrg({ billingModelVersion: "LEGACY", ownerId: user.id });
    await BillingService.createSubscriptionCheckout(user.id, org.id, { plan: "BASIC" });

    async function sendStatus(status: string, eventId: string) {
      const body = JSON.stringify({
        event: `subscription.${status}`,
        payload: {
          subscription: {
            entity: {
              id: "sub_basic",
              entity: "subscription",
              plan_id: "plan_basic",
              status,
              total_count: 120,
            },
          },
          payment: {
            entity: {
              id: "pay_provider_authorization",
              entity: "payment",
              amount: 9900,
              currency: "INR",
              status: "captured",
              captured: true,
              order_id: null,
              subscription_id: "sub_basic",
              method: "card",
            },
          },
        },
      });
      return BillingService.handleRazorpayWebhook(
        body,
        hmacSha256Hex(body, "webhook_secret"),
        eventId
      );
    }

    await sendStatus("active", "evt_active");
    await sendStatus("cancelled", "evt_stale_cancelled");
    await expect(testPrisma.organizationSubscription.findUnique({
      where: { currentOrganizationId: org.id },
    })).resolves.toMatchObject({ status: "AUTHENTICATED", paidThrough: null });
    expect(fakeRazorpay.fetchSubscription).toHaveBeenCalledTimes(2);
    await expect(testPrisma.organizationSubscriptionHistory.count({
      where: { organizationId: org.id, event: { startsWith: "subscription." } },
    })).resolves.toBe(0);
  });
});
