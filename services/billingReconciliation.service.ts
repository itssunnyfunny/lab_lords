import { billingTransaction, billingRecordScope, currentSlot, isPendingSlot, isRetiredAggregateReceipt, lockBillingCoordinator, billingCoordinator } from "@/services/billingAgreementScope.service";
import { isPaymentRecoveryAuthorization, isRecoverableMandateStatus } from "@/lib/billingState";
import {
  BillingManualReviewRequiredError,
  BillingResourceNotFoundError,
} from "@/lib/billingErrors";
import { OrganizationAccessNotFoundError } from "@/lib/organizationErrors";
import { prisma } from "@/lib/prisma";
import {
  fromRazorpaySubunits,
  getRazorpayClient,
  RazorpayConfigurationError,
  resolveRazorpayMode,
  type RazorpayInvoice,
  type RazorpayInvoices,
  type RazorpayPayment,
  type RazorpayPlan,
  type RazorpaySubscription,
} from "@/lib/razorpay";
import {
  commercialEvidenceMessage,
  readCommercialIntentSnapshot,
  validateExactCommercialEvidence,
  readVerifiedSubscriptionCallbackBinding,
  type CommercialEvidenceMismatchCode,
  type ExactCommercialEvidenceResult,
} from "@/services/billingCommercialEvidence.service";
import { recordBillingMutationAudit } from "@/services/billingMutationAudit.service";
import { BILLING_PAID_EVIDENCE_INCLUDE, resolveTrustedPaidThrough } from "@/services/billingPaidEvidence.service";
import { confirmReconciledBillingProviderAction } from "@/services/billingProviderAction.service";
import {
  isSupportedProviderPaymentMethod,
  normalizeProviderPaymentMethod,
  safeRazorpayHostedUrl,
} from "@/services/billingPaymentMethod.service";
import type {
  OrganizationBillingChange,
  OrganizationSubscription,
  Prisma,
  SaasSubscriptionStatus,
} from "@/app/generated/prisma/client";

export type BillingCommercialEvidenceKind =
  | "PENDING"
  | "AUTHORIZATION_ONLY"
  | "EXACT_SETTLEMENT"
  | "DEFINITELY_REJECTED";

type BillingReconciliationResult = {
  subscription: OrganizationSubscription;
  confirmedPaidPeriod: boolean;
  evidenceKind: BillingCommercialEvidenceKind;
  commercialIntentChangeId: string | null;
  payment: RazorpayPayment | null;
  invoices: RazorpayInvoices;
  recoveryCheckoutMethod?: { hostedRecoveryUrl: string } | { subscription_card_change: true };
};

type ReconciliationOptions = {
  includeRecoveryCheckoutMethod?: boolean;
  paymentId?: string | null;
  now?: Date;
  commercialIntentChangeId?: string | null;
  expectedAttemptCount?: number;
  expectedVerificationStartedAt?: Date | null;
};

const SUBSCRIPTION_STATUSES = new Set([
  "CREATED", "AUTHENTICATED", "ACTIVE", "PENDING", "HALTED", "PAUSED",
  "CANCELLED", "COMPLETED", "EXPIRED",
]);
const ACTIVE_AUTHORIZATION_STATUSES = [
  "CHECKOUT_OPEN",
  "VERIFYING",
  "AWAITING_PROVIDER_CONFIRMATION",
] as const;

class StaleCommercialReconciliationError extends Error {}

function normalizedProviderStatus(value: unknown) {
  return typeof value === "string" && value.trim()
    ? value.trim().toLowerCase()
    : null;
}

function status(value: unknown): SaasSubscriptionStatus {
  const normalized = normalizedProviderStatus(value)?.toUpperCase() ?? "PENDING";
  return (SUBSCRIPTION_STATUSES.has(normalized) ? normalized : "PENDING") as SaasSubscriptionStatus;
}

function date(value: number | null | undefined) {
  return value && value > 0 ? new Date(value * 1000) : null;
}

function currentPeriodInvoices(
  subscription: RazorpaySubscription,
  invoices: RazorpayInvoice[],
  cancelledPeriod?: OrganizationSubscription
) {
  // A cancelled mandate can omit both dates. Match the stored cycle for
  // duplicate detection, but never replace conflicting provider dates.
  const fallback = subscription.current_start == null && subscription.current_end == null
    ? cancelledPeriod : null;
  const start = fallback?.currentStart ? fallback.currentStart.getTime() / 1000 : subscription.current_start;
  const end = fallback?.currentEnd ? fallback.currentEnd.getTime() / 1000 : subscription.current_end;
  return [...invoices]
    .filter(invoice =>
      normalizedProviderStatus(invoice.status) === "paid"
      && invoice.payment_id
      && invoice.subscription_id === subscription.id
      && invoice.billing_start === start
      && invoice.billing_end === end
    )
    .sort((left, right) => (right.paid_at ?? 0) - (left.paid_at ?? 0));
}

function paidInvoiceHasIncompleteIdentity(invoice: RazorpayInvoice) {
  if (normalizedProviderStatus(invoice.status) !== "paid") return false;
  return typeof invoice.subscription_id !== "string"
    || invoice.subscription_id.trim().length === 0
    || typeof invoice.payment_id !== "string"
    || invoice.payment_id.trim().length === 0
    || !Number.isSafeInteger(invoice.billing_start)
    || Number(invoice.billing_start) <= 0
    || !Number.isSafeInteger(invoice.billing_end)
    || Number(invoice.billing_end) <= Number(invoice.billing_start);
}

function hasProviderInvoiceCollectionShape(value: unknown): value is RazorpayInvoices {
  if (!value || typeof value !== "object") return false;
  const collection = value as Record<string, unknown>;
  if (collection.entity !== "collection"
    || !Number.isSafeInteger(collection.count)
    || Number(collection.count) < 0
    || !Array.isArray(collection.items)) return false;
  return collection.items.every(item => {
    if (!item || typeof item !== "object") return false;
    const invoice = item as Record<string, unknown>;
    const optionalId = (candidate: unknown) => candidate == null
      || (typeof candidate === "string" && candidate.trim().length > 0);
    const optionalTimestamp = (candidate: unknown) => candidate == null
      || (Number.isSafeInteger(candidate) && Number(candidate) > 0);
    return invoice.entity === "invoice"
      && typeof invoice.id === "string"
      && invoice.id.trim().length > 0
      && typeof invoice.status === "string"
      && invoice.status.trim().length > 0
      && Number.isSafeInteger(invoice.amount)
      && Number(invoice.amount) > 0
      && Number.isSafeInteger(invoice.amount_paid)
      && Number(invoice.amount_paid) >= 0
      && Number.isSafeInteger(invoice.amount_due)
      && Number(invoice.amount_due) >= 0
      && typeof invoice.currency === "string"
      && invoice.currency.trim().length === 3
      && optionalId(invoice.subscription_id)
      && optionalId(invoice.payment_id)
      && optionalTimestamp(invoice.billing_start)
      && optionalTimestamp(invoice.billing_end)
      && optionalTimestamp(invoice.issued_at)
      && optionalTimestamp(invoice.paid_at);
  });
}

async function resolveCommercialIntent(
  local: OrganizationSubscription,
  now: Date,
  explicitChangeId?: string | null
) {
  if (explicitChangeId) {
    return prisma.organizationBillingChange.findFirst({
      where: {
        ...billingRecordScope(),
        id: explicitChangeId,
        organizationId: local.organizationId,
        OR: [
          { organizationSubscriptionId: local.id },
          { replacementSubscriptionId: local.id },
        ],
      },
    });
  }

  const replacement = await prisma.organizationBillingChange.findUnique({
    where: { ...billingRecordScope(), replacementSubscriptionId: local.id },
  });
  // After promotion this mandate can recover or renew independently. The
  // original replacement receipt describes its cutover, not every later debit.
  if (replacement && (!local.agreementBranchId || local.currentAgreementBranchId !== local.agreementBranchId)) {
    return replacement;
  }

  const authorization = await prisma.organizationBillingChange.findFirst({
    where: {
      ...billingRecordScope(),
      organizationId: local.organizationId,
      organizationSubscriptionId: local.id,
      type: "SUBSCRIPTION_AUTHORIZATION",
      operationStatus: { in: [...ACTIVE_AUTHORIZATION_STATUSES] },
    },
    orderBy: { sequence: "desc" },
  });
  if (authorization) return authorization;

  const activeChange = await prisma.organizationBillingChange.findFirst({
    where: {
      ...billingRecordScope(),
      organizationId: local.organizationId,
      organizationSubscriptionId: local.id,
      replacementSubscriptionId: null,
      type: { notIn: ["SUBSCRIPTION_AUTHORIZATION", "COMMERCIAL_RECONCILIATION"] },
      commercialIntentVersion: 1,
      OR: [
        { status: "AWAITING_PAYMENT" },
        { status: "SCHEDULED", effectiveAt: { lte: now } },
      ],
    },
    orderBy: { sequence: "asc" },
  });
  if (activeChange) return activeChange;

  const legacyTransition = await prisma.organizationBillingChange.findFirst({
    where: {
      ...billingRecordScope(),
      organizationId: local.organizationId,
      organizationSubscriptionId: local.id,
      replacementSubscriptionId: null,
      type: "LEGACY_TRANSITION",
      commercialIntentVersion: 1,
      status: "FAILED",
      failureCategory: "MANUAL_REVIEW_REQUIRED",
    },
    orderBy: { sequence: "desc" },
  });
  if (legacyTransition) return legacyTransition;

  if (!local.confirmedCommercialIntentChangeId) {
    if (!local.agreementBranchId) return null;
    // Closing an unpaid browser checkout does not erase the provider CREATE
    // or its immutable price and branch binding. Its late provider observation
    // still requires that exact intent, including a delayed terminal status.
    return prisma.organizationBillingChange.findFirst({
      where: {
        ...billingRecordScope(), organizationId: local.organizationId, organizationSubscriptionId: local.id,
        type: "SUBSCRIPTION_AUTHORIZATION", provisioningIntentVersion: 1, commercialIntentVersion: 1,
        authorizedProviderMode: local.providerMode, authorizedRazorpaySubscriptionId: local.razorpaySubscriptionId,
        authorizedQuantity: 1,
      },
      orderBy: { sequence: "asc" },
    });
  }
  return prisma.organizationBillingChange.findFirst({
    where: {
      ...billingRecordScope(),
      id: local.confirmedCommercialIntentChangeId,
      organizationId: local.organizationId,
    },
  });
}

function commercialSnapshotOrNull(intent: OrganizationBillingChange | null) {
  if (!intent) return null;
  try {
    return readCommercialIntentSnapshot(intent);
  } catch {
    return null;
  }
}

async function revokeInvalidReplacementAccess(
  tx: Prisma.TransactionClient,
  intent: OrganizationBillingChange,
  now: Date
) {
  if (!intent.replacementSubscriptionId
    || !intent.accessGrantedAt
    || intent.accessRevokedAt) return;
  await tx.organizationBillingChange.updateMany({
    where: { ...billingRecordScope(), id: intent.id, accessRevokedAt: null },
    data: { accessRevokedAt: now },
  });
  if (!intent.branchId || isRetiredAggregateReceipt(intent.organizationId)) return;
  if (["TRIAL_SUBSCRIPTION_UPDATE", "QUANTITY_INCREASE"].includes(intent.type)) {
    await tx.branch.updateMany({
      where: { id: intent.branchId, billingStatus: "ACTIVE" },
      data: { billingStatus: "PENDING_ACTIVATION", billingActivatedAt: null },
    });
  }
  if (intent.type === "BRANCH_REACTIVATION") {
    await tx.branch.updateMany({
      where: { id: intent.branchId, billingStatus: "ACTIVE" },
      data: { billingStatus: "ARCHIVED", billingArchivedAt: now },
    });
  }
}

async function quarantineCommercialMismatch(input: {
  local: OrganizationSubscription;
  intent: OrganizationBillingChange | null;
  code: CommercialEvidenceMismatchCode;
  now: Date;
  options: ReconciliationOptions;
}): Promise<never> {
  const message = commercialEvidenceMessage(input.code);
  const review = await billingTransaction(async tx => {
    await lockBillingCoordinator(tx, input.local.organizationId);
    const currentLocal = await tx.organizationSubscription.findUnique({
      where: { ...billingRecordScope(), id: input.local.id },
    });
    if (!currentLocal
      || currentLocal.organizationId !== input.local.organizationId
      || currentLocal.razorpaySubscriptionId !== input.local.razorpaySubscriptionId) {
      throw new StaleCommercialReconciliationError();
    }

    const intent = input.intent
      ? await tx.organizationBillingChange.findUnique({ where: { ...billingRecordScope(), id: input.intent.id } })
      : null;
    const historicalIntent = Boolean(
      intent
      && currentLocal.confirmedCommercialIntentChangeId === intent.id
      && intent.status === "APPLIED"
      && intent.type !== "COMMERCIAL_RECONCILIATION"
    );

    if (intent && !historicalIntent) {
      const exactCallbackAttempt = input.options.expectedAttemptCount != null
        && input.options.expectedVerificationStartedAt != null;
      const persisted = await tx.organizationBillingChange.updateMany({
        where: { ...exactCallbackAttempt
          ? {
              id: intent.id,
              operationStatus: "VERIFYING",
              attemptCount: input.options.expectedAttemptCount,
              verificationStartedAt: input.options.expectedVerificationStartedAt,
            }
          : {
              id: intent.id,
              status: intent.status,
              operationStatus: intent.operationStatus,
              updatedAt: intent.updatedAt,
              NOT: { status: { in: ["UNDONE", "SUPERSEDED"] } },
            }, ...billingRecordScope() },
        data: {
          status: "FAILED",
          operationStatus: "FAILED",
          failureCategory: "MANUAL_REVIEW_REQUIRED",
          failureCode: input.code,
          lastError: message,
          failedAt: input.now,
          resolvedAt: null,
        },
      });
      if (persisted.count !== 1) {
        const latest = await tx.organizationBillingChange.findUnique({ where: { ...billingRecordScope(), id: intent.id } });
        if (latest?.failureCategory === "MANUAL_REVIEW_REQUIRED") return latest;
        throw new StaleCommercialReconciliationError();
      }
      await revokeInvalidReplacementAccess(tx, intent, input.now);
      await recordBillingMutationAudit(tx, {
        changeId: intent.id,
        organizationId: intent.organizationId,
        organizationSubscriptionId: intent.organizationSubscriptionId ?? currentLocal.id,
        attemptCount: intent.attemptCount,
        outcome: intent.failureCategory === "MANUAL_REVIEW_REQUIRED"
          ? "MANUAL_REVIEW_RETAINED"
          : "MANUAL_REVIEW_REQUIRED",
        failureCode: input.code,
      });
      return tx.organizationBillingChange.findUniqueOrThrow({ where: { ...billingRecordScope(), id: intent.id } });
    }

    const sourceIntentId = intent?.id ?? "missing";
    const idempotencyKey = [
      "commercial-reconciliation",
      currentLocal.organizationId,
      currentLocal.id,
      sourceIntentId,
    ].join(":");
    const existing = await tx.organizationBillingChange.findUnique({
      where: { ...billingRecordScope(), idempotencyKey },
    });
    if (existing) {
      const retained = await tx.organizationBillingChange.update({
        where: { ...billingRecordScope(), id: existing.id },
        data: {
          status: "FAILED",
          operationStatus: "FAILED",
          failureCategory: "MANUAL_REVIEW_REQUIRED",
          failureCode: input.code,
          lastError: message,
          failedAt: existing.failedAt ?? input.now,
          resolvedAt: null,
        },
      });
      await recordBillingMutationAudit(tx, {
        changeId: retained.id,
        organizationId: retained.organizationId,
        organizationSubscriptionId: retained.organizationSubscriptionId,
        attemptCount: retained.attemptCount,
        outcome: "MANUAL_REVIEW_RETAINED",
        failureCode: input.code,
      });
      return retained;
    }

    // Some historical/manual rows predate the organization sequence counter.
    // The organization row is locked above, so advance from both durable
    // sources instead of assuming the counter is already caught up.
    const [organization, existingSequence] = await Promise.all([
      billingCoordinator(tx).findUniqueOrThrow({
        where: { id: currentLocal.organizationId },
        select: { billingMutationSequence: true },
      }),
      tx.organizationBillingChange.aggregate({
        where: { ...billingRecordScope(), organizationId: currentLocal.organizationId },
        _max: { sequence: true },
      }),
    ]);
    const nextSequence = Math.max(
      organization.billingMutationSequence,
      existingSequence._max.sequence ?? 0
    ) + 1;
    await billingCoordinator(tx).update({
      where: { id: currentLocal.organizationId },
      data: { billingMutationSequence: nextSequence },
    });
    const snapshot = commercialSnapshotOrNull(intent);
    const created = await tx.organizationBillingChange.create({
      data: {
        ...billingRecordScope(),
        organizationId: currentLocal.organizationId,
        organizationSubscriptionId: currentLocal.id,
        sequence: nextSequence,
        idempotencyKey,
        type: "COMMERCIAL_RECONCILIATION",
        status: "FAILED",
        operationStatus: "FAILED",
        fromPlan: currentLocal.plan,
        toPlan: snapshot?.authorizedPlan ?? currentLocal.plan,
        fromQuantity: currentLocal.quantity,
        toQuantity: snapshot?.authorizedQuantity ?? currentLocal.quantity,
        ...(snapshot ?? {}),
        failureCategory: "MANUAL_REVIEW_REQUIRED",
        failureCode: input.code,
        lastError: message,
        failedAt: input.now,
      },
    });
    await recordBillingMutationAudit(tx, {
      changeId: created.id,
      organizationId: created.organizationId,
      organizationSubscriptionId: created.organizationSubscriptionId,
      attemptCount: created.attemptCount,
      outcome: "MANUAL_REVIEW_REQUIRED",
      failureCode: input.code,
    });
    return created;
  });

  throw new BillingManualReviewRequiredError(review.id, message);
}

function evidenceMatchesStoredInvoice(input: {
  stored: {
    commercialEvidenceVersion: number | null;
    commercialIntentChangeId: string | null;
    providerMode: string | null;
    razorpaySubscriptionId: string | null;
    razorpayPlanId: string | null;
    providerQuantity: number | null;
    razorpayOfferId: string | null;
    paymentAmountSubunits: number | null;
    paymentCurrency: string | null;
    paymentStatus: string | null;
    paymentCaptured: boolean | null;
    periodStart: Date | null;
    periodEnd: Date | null;
  };
  intentId: string;
  providerMode: string;
  providerSubscription: RazorpaySubscription;
  payment: RazorpayPayment;
  periodStart: Date;
  periodEnd: Date;
}) {
  const stored = input.stored;
  return stored.commercialEvidenceVersion === 1
    && stored.commercialIntentChangeId === input.intentId
    && stored.providerMode === input.providerMode
    && stored.razorpaySubscriptionId === input.providerSubscription.id
    && stored.razorpayPlanId === input.providerSubscription.plan_id
    && stored.providerQuantity === input.providerSubscription.quantity
    && stored.razorpayOfferId === (input.providerSubscription.offer_id ?? null)
    && stored.paymentAmountSubunits === input.payment.amount
    && stored.paymentCurrency === input.payment.currency.toUpperCase()
    && stored.paymentStatus?.toLowerCase() === "captured"
    && stored.paymentCaptured === true
    && stored.periodStart?.getTime() === input.periodStart.getTime()
    && stored.periodEnd?.getTime() === input.periodEnd.getTime();
}

export class BillingReconciliationService {
  static async reconcileByOrganization(
    organizationId: string,
    options: ReconciliationOptions = {}
  ) {
    const local = await prisma.organizationSubscription.findUnique({
      where: { ...billingRecordScope(), ...currentSlot(organizationId) },
    });
    if (!local) throw new BillingResourceNotFoundError("Subscription not found");
    return this.reconcileProviderSubscription(local.razorpaySubscriptionId, options);
  }

  static async reconcileProviderSubscription(
    razorpaySubscriptionId: string,
    options: ReconciliationOptions = {},
    staleRetry = 0
  ): Promise<BillingReconciliationResult> {
    const now = options.now ?? new Date();
    const initialLocal = await prisma.organizationSubscription.findUnique({
      where: { ...billingRecordScope(), razorpaySubscriptionId },
    });
    if (!initialLocal) throw new BillingResourceNotFoundError("Subscription not found");
    let localBeforeFetch = initialLocal;
    const providerMode = resolveRazorpayMode();
    if (localBeforeFetch.providerMode !== providerMode) {
      throw new RazorpayConfigurationError(
        `Subscription provider mode ${localBeforeFetch.providerMode} cannot be reconciled in ${providerMode} mode`
      );
    }
    const [intent, organizationSnapshot, sourceReplacement] = await Promise.all([
      resolveCommercialIntent(localBeforeFetch, now, options.commercialIntentChangeId),
      billingCoordinator(prisma).findUnique({
        where: { id: localBeforeFetch.organizationId },
        select: { billingMutationSequence: true },
      }),
      prisma.organizationBillingChange.findFirst({
        where: {
          ...billingRecordScope(),
          organizationId: localBeforeFetch.organizationId,
          organizationSubscriptionId: localBeforeFetch.id,
          replacementSubscriptionId: { not: null },
          status: "SCHEDULED",
          effectiveAt: { not: null },
        },
        orderBy: { sequence: "desc" },
      }),
    ]);
    if (!organizationSnapshot) throw new OrganizationAccessNotFoundError();

    const razorpay = getRazorpayClient();
    const [providerSubscription, invoices, explicitPayment] = await Promise.all([
      razorpay.fetchSubscription(razorpaySubscriptionId),
      razorpay.fetchSubscriptionInvoices(razorpaySubscriptionId),
      options.paymentId ? razorpay.fetchPayment(options.paymentId) : Promise.resolve(null),
    ]);
    const retiredReceipt = isRetiredAggregateReceipt(localBeforeFetch.organizationId);
    if (retiredReceipt && (!["CANCELLED", "COMPLETED", "EXPIRED"].includes(localBeforeFetch.status)
      || !["cancelled", "completed", "expired"].includes(providerSubscription.status))) {
      // A converted mandate is retained for history. Unexpected renewal needs
      // operator review and must not reactivate the old subscription or branch.
      return quarantineCommercialMismatch({ local: localBeforeFetch, intent: null,
        code: "RETIRED_AGGREGATE_STATE_MISMATCH", now, options });
    }
    if (!hasProviderInvoiceCollectionShape(invoices)) {
      return quarantineCommercialMismatch({
        local: localBeforeFetch,
        intent,
        code: "MALFORMED_PROVIDER_EVIDENCE",
        now,
        options,
      });
    }
    if (invoices.count !== invoices.items.length) {
      return quarantineCommercialMismatch({
        local: localBeforeFetch,
        intent,
        code: "INCOMPLETE_PROVIDER_EVIDENCE",
        now,
        options,
      });
    }
    if (invoices.items.some(paidInvoiceHasIncompleteIdentity)) {
      return quarantineCommercialMismatch({
        local: localBeforeFetch,
        intent,
        code: "INCOMPLETE_PROVIDER_EVIDENCE",
        now,
        options,
      });
    }
    const subscriptionEvidence = validateExactCommercialEvidence({
      intent,
      organizationId: localBeforeFetch.organizationId,
      providerMode,
      localSubscription: localBeforeFetch,
      providerSubscription,
      payment: null,
      invoice: null,
      providerPlan: null,
      now,
    });
    if (subscriptionEvidence.kind === "MISMATCH") {
      return quarantineCommercialMismatch({
        local: localBeforeFetch,
        intent,
        code: subscriptionEvidence.code,
        now,
        options,
      });
    }
    const negativeLifecycle = ["pending", "paused", "halted", "cancelled", "completed", "expired"]
      .includes(providerSubscription.status.toLowerCase());
    // Only an explicit resume may receive a method from this exact provider read.
    // Passive polling and webhook reconciliation never expose a hosted payment link.
    let recoveryCheckoutMethod: BillingReconciliationResult["recoveryCheckoutMethod"];
    if (options.includeRecoveryCheckoutMethod && intent && isPaymentRecoveryAuthorization(intent)
      && intent.id === options.commercialIntentChangeId && isRecoverableMandateStatus(providerSubscription.status)) {
      const hostedRecoveryUrl = safeRazorpayHostedUrl(providerSubscription.short_url);
      const method = providerSubscription.payment_method == null ? localBeforeFetch.providerPaymentMethod
        : normalizeProviderPaymentMethod(providerSubscription.payment_method);
      if (hostedRecoveryUrl) recoveryCheckoutMethod = { hostedRecoveryUrl };
      else if (method === "CARD") recoveryCheckoutMethod = { subscription_card_change: true };
    }
    const branchCurrent = localBeforeFetch.agreementBranchId != null
      && localBeforeFetch.currentAgreementBranchId === localBeforeFetch.agreementBranchId;
    const cancelledBranch = branchCurrent && providerSubscription.status.toLowerCase() === "cancelled";
    const paidCancellation = cancelledBranch && localBeforeFetch.paidThrough != null && localBeforeFetch.paidThrough > now;
    let trustedCancelledPeriod = false;
    if ((branchCurrent || isPendingSlot(localBeforeFetch, localBeforeFetch.organizationId)) && negativeLifecycle) {
      const stored = await billingTransaction(async tx => {
        await lockBillingCoordinator(tx, localBeforeFetch.organizationId);
        const organization = await billingCoordinator(tx).findUniqueOrThrow({ where: { id: localBeforeFetch.organizationId } });
        const where = { ...billingRecordScope(), id: localBeforeFetch.id };
        const paid = paidCancellation
          ? await tx.organizationSubscription.findUniqueOrThrow({ where, include: BILLING_PAID_EVIDENCE_INCLUDE })
          : null;
        const local = paid ?? await tx.organizationSubscription.findUniqueOrThrow({ where });
        const lockedIntent = intent ? await tx.organizationBillingChange.findUnique({ where: { ...billingRecordScope(), id: intent.id } }) : null;
        if (organization.billingMutationSequence !== organizationSnapshot.billingMutationSequence
          || local.updatedAt.getTime() !== localBeforeFetch.updatedAt.getTime()
          || lockedIntent?.updatedAt.getTime() !== intent?.updatedAt.getTime()) return null;
        const subscription = await tx.organizationSubscription.update({ where, data: {
          status: providerSubscription.status.toUpperCase() as SaasSubscriptionStatus,
          lastReconciledAt: now,
        } });
        return { subscription, trustedPeriod: resolveTrustedPaidThrough(paid, now) != null };
      });
      if (!stored) {
        if (staleRetry >= 2) throw new StaleCommercialReconciliationError();
        return this.reconcileProviderSubscription(razorpaySubscriptionId, options, staleRetry + 1);
      }
      // Lifecycle is independent from paid evidence. Continue validating any
      // invoice/payment so a negative mandate state cannot conceal settlement.
      localBeforeFetch = stored.subscription;
      trustedCancelledPeriod = stored.trustedPeriod;
    }
    if (invoices.items.some(invoice =>
      normalizedProviderStatus(invoice.status) === "paid"
      && invoice.subscription_id !== providerSubscription.id
    )) {
      return quarantineCommercialMismatch({
        local: localBeforeFetch,
        intent,
        code: "MALFORMED_PROVIDER_EVIDENCE",
        now,
        options,
      });
    }
    const matchingCurrentInvoices = currentPeriodInvoices(providerSubscription, invoices.items,
      paidCancellation ? localBeforeFetch : undefined);
    if (matchingCurrentInvoices.length > 1) {
      return quarantineCommercialMismatch({
        local: localBeforeFetch,
        intent,
        code: "AMBIGUOUS_PROVIDER_EVIDENCE",
        now,
        options,
      });
    }
    // A status-only cancellation can omit the current period. Still verify the
    // original receipt if returned, including any contradictory period dates.
    const cancelledInvoice = paidCancellation
      ? invoices.items.find(invoice => invoice.id === localBeforeFetch.lastConfirmedInvoiceId)
      : null;
    const selectedInvoice = explicitPayment?.invoice_id
      ? invoices.items.find(invoice => invoice.id === explicitPayment.invoice_id) ?? null
      : explicitPayment
        ? null
        : matchingCurrentInvoices[0] ?? cancelledInvoice ?? null;
    const payment = explicitPayment
      ?? (selectedInvoice?.payment_id
        ? await razorpay.fetchPayment(selectedInvoice.payment_id)
        : null);
    // Invoice and cancellation webhooks can report the same missing link.
    // Key that review to the original settlement even during a later recovery.
    const paymentId = options.paymentId ?? selectedInvoice?.payment_id;
    const unlinkedInvoice = (retiredReceipt || cancelledBranch) && paymentId && !payment?.invoice_id
      ? invoices.items.find(invoice => invoice.payment_id === paymentId && normalizedProviderStatus(invoice.status) === "paid")
      : null;
    if (unlinkedInvoice) {
      const confirmedId = localBeforeFetch.confirmedCommercialIntentChangeId;
      let reviewIntent: OrganizationBillingChange | null = null;
      if (cancelledBranch && confirmedId && paymentId === localBeforeFetch.lastConfirmedPaymentId
        && unlinkedInvoice.id === localBeforeFetch.lastConfirmedInvoiceId) {
        reviewIntent = intent?.id === confirmedId
          ? intent : await resolveCommercialIntent(localBeforeFetch, now, confirmedId);
      }
      return quarantineCommercialMismatch({ local: localBeforeFetch,
        intent: reviewIntent?.status === "APPLIED" ? reviewIntent : null,
        code: "INVOICE_PAYMENT_MISMATCH", now, options });
    }
    const periodStart = date(selectedInvoice?.billing_start);
    const periodEnd = date(selectedInvoice?.billing_end);
    const recovering = intent && isPaymentRecoveryAuthorization(intent) && !intent.resolvedAt;
    // The mandate ended during an already settled cycle. Require the original
    // trusted pointers and an exact replay before acknowledging cancellation.
    const cancelledCycle = trustedCancelledPeriod && selectedInvoice != null
      && selectedInvoice.id === localBeforeFetch.lastConfirmedInvoiceId
      && matchingCurrentInvoices[0]?.id === selectedInvoice.id
      && payment?.id === localBeforeFetch.lastConfirmedPaymentId
      && intent?.id === localBeforeFetch.confirmedCommercialIntentChangeId;
    if ((retiredReceipt || localBeforeFetch.agreementBranchId) && selectedInvoice && payment && periodStart && periodEnd
      && localBeforeFetch.paidThrough && periodEnd <= localBeforeFetch.paidThrough
      && (retiredReceipt || recovering || cancelledCycle || periodEnd < localBeforeFetch.paidThrough || periodEnd <= now)) {
      // Acknowledge only the original settlement, without treating it as a
      // new authorization or renewal.
      const old = await prisma.organizationSubscriptionInvoice.findFirst({ where: {
        ...billingRecordScope(), organizationId: localBeforeFetch.organizationId, organizationSubscriptionId: localBeforeFetch.id,
        razorpayInvoiceId: selectedInvoice.id, razorpayPaymentId: payment.id, commercialEvidenceVersion: 1,
        evidenceConfirmedAt: { not: null }, evidenceFailureCode: null, status: "paid", amountDueSubunits: 0,
        ...(retiredReceipt && { commercialIntentChange: {
          agreementBranchId: null, organizationId: localBeforeFetch.organizationId,
          status: "APPLIED", operationStatus: "APPLIED", authorizedProviderMode: providerMode,
          authorizedRazorpaySubscriptionId: razorpaySubscriptionId,
          OR: [{ organizationSubscriptionId: localBeforeFetch.id }, { replacementSubscriptionId: localBeforeFetch.id }],
        } }),
      } });
      if (old?.commercialIntentChangeId && selectedInvoice.status === "paid" && selectedInvoice.amount_due === 0
        && selectedInvoice.paid_at && selectedInvoice.paid_at * 1000 === old.paidAt?.getTime()
        && selectedInvoice.amount === old.amountSubunits && selectedInvoice.amount_paid === old.amountPaidSubunits
        && selectedInvoice.amount === selectedInvoice.amount_paid && selectedInvoice.amount === payment.amount
        && selectedInvoice.currency === old.currency && selectedInvoice.payment_id === payment.id
        && payment.entity === "payment" && (options.paymentId == null || payment.id === options.paymentId)
        && payment.invoice_id === selectedInvoice.id && payment.status === "captured" && payment.captured === true
        && (payment.amount_refunded ?? 0) === 0 && payment.refund_status == null
        && typeof payment.currency === "string" && payment.currency.toUpperCase() === old.currency
        && (payment.subscription_id == null || payment.subscription_id === razorpaySubscriptionId)
        && invoices.items.filter(item => item.id === selectedInvoice.id || item.payment_id === payment.id).length === 1
        && evidenceMatchesStoredInvoice({ stored: old, intentId: old.commercialIntentChangeId,
          providerMode, providerSubscription, payment, periodStart, periodEnd })) {
        if (options.paymentId && !options.commercialIntentChangeId && matchingCurrentInvoices.some(invoice => invoice.id !== selectedInvoice.id)) {
          return this.reconcileProviderSubscription(razorpaySubscriptionId, { ...options, paymentId: null }, staleRetry);
        }
        return { subscription: localBeforeFetch, confirmedPaidPeriod: false, evidenceKind: "PENDING",
          commercialIntentChangeId: intent?.id ?? null, payment: null, invoices, recoveryCheckoutMethod };
      }
      if (recovering) return quarantineCommercialMismatch({ local: localBeforeFetch, intent,
        code: "STALE_SETTLEMENT", now, options });
    }
    if (retiredReceipt && selectedInvoice) {
      return quarantineCommercialMismatch({ local: localBeforeFetch, intent: null,
        code: "RETIRED_AGGREGATE_STATE_MISMATCH", now, options });
    }
    const providerPlan: RazorpayPlan | null = selectedInvoice && razorpay.fetchPlan
      ? await razorpay.fetchPlan(providerSubscription.plan_id)
      : null;

    const evidence = validateExactCommercialEvidence({
      intent,
      organizationId: localBeforeFetch.organizationId,
      providerMode,
      localSubscription: localBeforeFetch,
      providerSubscription,
      payment,
      expectedPaymentId: paymentId ?? null,
      verifiedCallbackBinding: await readVerifiedSubscriptionCallbackBinding({
        intent, subscriptionId: razorpaySubscriptionId, paymentId: payment?.id,
      }),
      completeInvoiceHistoryEmpty: invoices.count === 0 && invoices.items.length === 0,
      invoice: selectedInvoice,
      providerPlan,
      now,
    });

    if (evidence.kind === "MISMATCH"
      && evidence.code === "PAYMENT_NOT_AUTHORIZED") {
      if (normalizedProviderStatus(payment?.status) === "failed") {
        return {
          subscription: localBeforeFetch,
          confirmedPaidPeriod: false,
          evidenceKind: "DEFINITELY_REJECTED",
          recoveryCheckoutMethod,
          commercialIntentChangeId: intent?.id ?? null,
          payment,
          invoices,
        };
      }
    }
    if (evidence.kind === "MISMATCH") {
      return quarantineCommercialMismatch({
        local: localBeforeFetch,
        intent,
        code: evidence.code,
        now,
        options,
      });
    }
    if (evidence.kind === "PENDING") {
      const scheduledReplacement = sourceReplacement;
      const scheduledAt = scheduledReplacement?.effectiveAt
        && providerSubscription.has_scheduled_changes === true
        && providerSubscription.change_scheduled_at
        && providerSubscription.change_scheduled_at > 0
        ? new Date(providerSubscription.change_scheduled_at * 1000)
        : null;
      if (scheduledReplacement
        && scheduledAt
        && scheduledAt.getTime() === scheduledReplacement.effectiveAt!.getTime()) {
        const recovered = await billingTransaction(async tx => {
          await lockBillingCoordinator(tx, localBeforeFetch.organizationId);
          const [organization, local, lockedIntent, lockedReplacement] = await Promise.all([
            billingCoordinator(tx).findUniqueOrThrow({
              where: { id: localBeforeFetch.organizationId },
              select: { billingMutationSequence: true },
            }),
            tx.organizationSubscription.findUniqueOrThrow({ where: { ...billingRecordScope(), id: localBeforeFetch.id } }),
            intent
              ? tx.organizationBillingChange.findUnique({ where: { ...billingRecordScope(), id: intent.id } })
              : Promise.resolve(null),
            tx.organizationBillingChange.findUnique({ where: { ...billingRecordScope(), id: scheduledReplacement.id } }),
          ]);
          if (organization.billingMutationSequence !== organizationSnapshot.billingMutationSequence
            || local.updatedAt.getTime() !== localBeforeFetch.updatedAt.getTime()
            || lockedIntent?.updatedAt.getTime() !== intent?.updatedAt.getTime()
            || lockedReplacement?.updatedAt.getTime() !== scheduledReplacement.updatedAt.getTime()
            || lockedReplacement?.status !== "SCHEDULED"
            || lockedReplacement.effectiveAt?.getTime() !== scheduledAt.getTime()) {
            return { stale: true as const };
          }
          const stored = await tx.organizationSubscription.update({
            where: { ...billingRecordScope(), id: local.id },
            data: {
              cancelAtCycleEnd: true,
              cancellationRequestedAt: local.cancellationRequestedAt ?? now,
              cancellationScheduledAt: scheduledAt,
              lastReconciledAt: now,
            },
          });
          const confirmed = await tx.organizationBillingChange.updateMany({
            where: {
              ...billingRecordScope(),
              id: lockedReplacement.id,
              status: "SCHEDULED",
              operationStatus: lockedReplacement.operationStatus,
              updatedAt: lockedReplacement.updatedAt,
            },
            data: {
              operationStatus: "SCHEDULED",
              providerConfirmedAt: lockedReplacement.providerConfirmedAt ?? now,
              lastError: null,
            },
          });
          if (confirmed.count !== 1) return { stale: true as const };
          return { stale: false as const, stored };
        });
        if (recovered.stale) {
          if (staleRetry >= 2) throw new StaleCommercialReconciliationError();
          return this.reconcileProviderSubscription(razorpaySubscriptionId, options, staleRetry + 1);
        }
        return {
          subscription: recovered.stored,
          confirmedPaidPeriod: false,
          evidenceKind: "PENDING",
          recoveryCheckoutMethod,
          commercialIntentChangeId: intent?.id ?? null,
          payment,
          invoices,
        };
      }
      return {
        subscription: localBeforeFetch,
        confirmedPaidPeriod: false,
        evidenceKind: "PENDING",
        recoveryCheckoutMethod,
        commercialIntentChangeId: intent?.id ?? null,
        payment,
        invoices,
      };
    }

    const paymentMethod = normalizeProviderPaymentMethod(payment?.method);
    if (!payment || !isSupportedProviderPaymentMethod(paymentMethod)) {
      return quarantineCommercialMismatch({
        local: localBeforeFetch,
        intent,
        code: "MALFORMED_PROVIDER_EVIDENCE",
        now,
        options,
      });
    }

    if (evidence.kind === "AUTHORIZATION_ONLY") {
      try {
        const authorization = await billingTransaction(async tx => {
          await lockBillingCoordinator(tx, localBeforeFetch.organizationId);
          const organization = await billingCoordinator(tx).findUniqueOrThrow({
            where: { id: localBeforeFetch.organizationId },
            select: { billingMutationSequence: true },
          });
          const local = await tx.organizationSubscription.findUniqueOrThrow({
            where: { ...billingRecordScope(), id: localBeforeFetch.id },
          });
          const lockedIntent = intent
            ? await tx.organizationBillingChange.findUnique({ where: { ...billingRecordScope(), id: intent.id } })
            : null;
          if (organization.billingMutationSequence !== organizationSnapshot.billingMutationSequence
            || local.updatedAt.getTime() !== localBeforeFetch.updatedAt.getTime()
            || lockedIntent?.updatedAt.getTime() !== intent?.updatedAt.getTime()) {
            return { stale: true as const };
          }
          if (options.expectedAttemptCount != null
            && options.expectedVerificationStartedAt != null
            && (lockedIntent?.operationStatus !== "VERIFYING"
              || lockedIntent.attemptCount !== options.expectedAttemptCount
              || lockedIntent.verificationStartedAt?.getTime()
                !== options.expectedVerificationStartedAt.getTime())) {
            return { stale: true as const };
          }
          const lockedEvidence = validateExactCommercialEvidence({
            intent: lockedIntent,
            organizationId: local.organizationId,
            providerMode,
            localSubscription: local,
            providerSubscription,
            payment,
            expectedPaymentId: options.paymentId ?? payment.id,
            verifiedCallbackBinding: await readVerifiedSubscriptionCallbackBinding({
              intent: lockedIntent, subscriptionId: razorpaySubscriptionId, paymentId: payment.id,
            }, tx),
            completeInvoiceHistoryEmpty: invoices.count === 0 && invoices.items.length === 0,
            invoice: null,
            providerPlan: null,
            now,
          });
          if (lockedEvidence.kind !== "AUTHORIZATION_ONLY" || !lockedIntent) {
            return { mismatch: lockedEvidence };
          }
          let providerStatus = status(providerSubscription.status);
          if (providerStatus === "CREATED" && paymentMethod !== "EMANDATE") {
            providerStatus = "AUTHENTICATED";
          }
          const stored = await tx.organizationSubscription.update({
            where: { ...billingRecordScope(), id: local.id },
            data: {
              status: providerStatus,
              authPaymentId: payment.id,
              providerPaymentMethod: paymentMethod,
              confirmedCommercialIntentChangeId: lockedIntent.id,
              providerStartAt: date(providerSubscription.start_at),
              authorizationExpiresAt: date(providerSubscription.expire_by),
              currentStart: date(providerSubscription.current_start),
              currentEnd: date(providerSubscription.current_end),
              chargeAt: date(providerSubscription.charge_at),
              endedAt: date(providerSubscription.ended_at),
              lastReconciledAt: now,
            },
          });
          return { stale: false as const, stored };
        });
        if ("stale" in authorization && authorization.stale) {
          if (staleRetry >= 2) throw new StaleCommercialReconciliationError();
          return this.reconcileProviderSubscription(razorpaySubscriptionId, options, staleRetry + 1);
        }
        if ("mismatch" in authorization) {
          const mismatch = authorization.mismatch as ExactCommercialEvidenceResult;
          return quarantineCommercialMismatch({
            local: localBeforeFetch,
            intent,
            code: mismatch.kind === "MISMATCH"
              ? mismatch.code
              : "MALFORMED_PROVIDER_EVIDENCE",
            now,
            options,
          });
        }
        return {
          subscription: authorization.stored,
          confirmedPaidPeriod: false,
          evidenceKind: "AUTHORIZATION_ONLY",
          commercialIntentChangeId: intent?.id ?? null,
          payment,
          invoices,
        };
      } catch (error) {
        if (error instanceof BillingManualReviewRequiredError) throw error;
        return quarantineCommercialMismatch({
          local: localBeforeFetch,
          intent,
          code: "COMMERCIAL_FINALIZATION_FAILED",
          now,
          options,
        });
      }
    }

    if (!selectedInvoice || !providerPlan || evidence.kind !== "EXACT_SETTLEMENT" || !intent) {
      return quarantineCommercialMismatch({
        local: localBeforeFetch,
        intent,
        code: "MALFORMED_PROVIDER_EVIDENCE",
        now,
        options,
      });
    }
    const settlement = evidence;
    // Fetching a paid invoice can straddle the settlement second. Keep the
    // confirmation pointer at the observation time, after provider reads.
    const evidenceObservedAt = new Date(Math.max(now.getTime(), Date.now()));

    try {
      const reconciliation = await billingTransaction(async tx => {
        await lockBillingCoordinator(tx, localBeforeFetch.organizationId);
        const organization = await billingCoordinator(tx).findUniqueOrThrow({
          where: { id: localBeforeFetch.organizationId },
          select: { billingMutationSequence: true },
        });
        const local = await tx.organizationSubscription.findUniqueOrThrow({
          where: { ...billingRecordScope(), id: localBeforeFetch.id },
        });
        const lockedIntent = await tx.organizationBillingChange.findUnique({
          where: { ...billingRecordScope(), id: intent.id },
        });
        if (organization.billingMutationSequence !== organizationSnapshot.billingMutationSequence
          || local.updatedAt.getTime() !== localBeforeFetch.updatedAt.getTime()
          || lockedIntent?.updatedAt.getTime() !== intent.updatedAt.getTime()) {
          return { stale: true as const };
        }
        const lockedEvidence = validateExactCommercialEvidence({
          intent: lockedIntent,
          organizationId: local.organizationId,
          providerMode,
          localSubscription: local,
          providerSubscription,
          payment,
          expectedPaymentId: options.paymentId ?? payment.id,
          invoice: selectedInvoice,
          providerPlan,
          now,
        });
        if (lockedEvidence.kind !== "EXACT_SETTLEMENT" || !lockedIntent) {
          return { mismatch: lockedEvidence };
        }

        const existingEvidence = await tx.organizationSubscriptionInvoice.findUnique({
          where: { ...billingRecordScope(), razorpayInvoiceId: selectedInvoice.id },
        });
        if (existingEvidence?.commercialEvidenceVersion != null
          && !evidenceMatchesStoredInvoice({
            stored: existingEvidence,
            intentId: lockedIntent.id,
            providerMode,
            providerSubscription,
            payment,
            periodStart: lockedEvidence.periodStart,
            periodEnd: lockedEvidence.periodEnd,
          })) {
          return {
            mismatch: {
              kind: "MISMATCH" as const,
              code: "MALFORMED_PROVIDER_EVIDENCE" as const,
            },
          };
        }

        for (const invoice of invoices.items) {
          const exactInvoice = invoice.id === selectedInvoice.id;
          await tx.organizationSubscriptionInvoice.upsert({
            where: { ...billingRecordScope(), razorpayInvoiceId: invoice.id },
            create: {
              ...billingRecordScope(),
              organizationId: local.organizationId,
              organizationSubscriptionId: local.id,
              razorpayInvoiceId: invoice.id,
              razorpayPaymentId: invoice.payment_id ?? null,
              status: invoice.status,
              amountSubunits: invoice.amount,
              amountPaidSubunits: invoice.amount_paid,
              amountDueSubunits: invoice.amount_due,
              currency: invoice.currency.toUpperCase(),
              paymentMethod: exactInvoice ? paymentMethod : "UNKNOWN",
              periodStart: date(invoice.billing_start),
              periodEnd: date(invoice.billing_end),
              issuedAt: date(invoice.issued_at),
              paidAt: date(invoice.paid_at),
              ...(exactInvoice
                ? {
                    commercialEvidenceVersion: 1,
                    commercialIntentChangeId: lockedIntent.id,
                    providerMode,
                    razorpaySubscriptionId: providerSubscription.id,
                    razorpayPlanId: providerSubscription.plan_id,
                    providerQuantity: providerSubscription.quantity!,
                    razorpayOfferId: providerSubscription.offer_id ?? null,
                    paymentAmountSubunits: payment.amount,
                    paymentCurrency: payment.currency.toUpperCase(),
                    paymentStatus: payment.status.toLowerCase(),
                    paymentCaptured: payment.captured === true,
                    evidenceConfirmedAt: evidenceObservedAt,
                    evidenceFailureCode: null,
                  }
                : {}),
            },
            update: {
              razorpayPaymentId: invoice.payment_id ?? undefined,
              status: invoice.status,
              amountPaidSubunits: invoice.amount_paid,
              amountDueSubunits: invoice.amount_due,
              periodStart: date(invoice.billing_start),
              periodEnd: date(invoice.billing_end),
              paidAt: date(invoice.paid_at),
              ...(exactInvoice
                ? {
                    paymentMethod,
                    commercialEvidenceVersion: 1,
                    commercialIntentChangeId: lockedIntent.id,
                    providerMode,
                    razorpaySubscriptionId: providerSubscription.id,
                    razorpayPlanId: providerSubscription.plan_id,
                    providerQuantity: providerSubscription.quantity!,
                    razorpayOfferId: providerSubscription.offer_id ?? null,
                    paymentAmountSubunits: payment.amount,
                    paymentCurrency: payment.currency.toUpperCase(),
                    paymentStatus: payment.status.toLowerCase(),
                    paymentCaptured: payment.captured === true,
                    evidenceConfirmedAt: existingEvidence?.evidenceConfirmedAt ?? evidenceObservedAt,
                    evidenceFailureCode: null,
                  }
                : {}),
            },
          });
        }

        const frozen = readCommercialIntentSnapshot(lockedIntent, {
          requireBoundSubscription: true,
        });
        const paidThrough = !local.paidThrough || settlement.periodEnd > local.paidThrough
          ? settlement.periodEnd
          : local.paidThrough;
        const stored = await tx.organizationSubscription.update({
          where: { ...billingRecordScope(), id: local.id },
          data: {
            plan: frozen.authorizedPlan,
            amount: fromRazorpaySubunits(
              frozen.authorizedUnitAmountSubunits,
              frozen.authorizedCurrency
            ),
            amountSubunits: frozen.authorizedUnitAmountSubunits,
            currency: frozen.authorizedCurrency,
            period: frozen.authorizedPeriod,
            interval: frozen.authorizedInterval,
            razorpayPlanId: frozen.authorizedRazorpayPlanId,
            quantity: frozen.authorizedQuantity,
            status: status(providerSubscription.status),
            authPaymentId: local.authPaymentId ?? payment.id,
            providerPaymentMethod: paymentMethod,
            confirmedCommercialIntentChangeId: lockedIntent.id,
            providerStartAt: date(providerSubscription.start_at),
            authorizationExpiresAt: date(providerSubscription.expire_by),
            currentStart: settlement.periodStart,
            currentEnd: settlement.periodEnd,
            chargeAt: date(providerSubscription.charge_at),
            endedAt: date(providerSubscription.ended_at),
            paidThrough,
            lastConfirmedInvoiceId: selectedInvoice.id,
            lastConfirmedPaymentId: payment.id,
            lastPaymentConfirmedAt: evidenceObservedAt,
            lastReconciledAt: now,
          },
        });

        await tx.organizationSubscriptionHistory.upsert({
          where: { ...billingRecordScope(), dedupeKey: `paid:${local.razorpaySubscriptionId}:${selectedInvoice.id}` },
          create: {
            ...billingRecordScope(),
            organizationId: local.organizationId,
            organizationSubscriptionId: local.id,
            razorpaySubscriptionId: local.razorpaySubscriptionId,
            razorpayPaymentId: payment.id,
            plan: frozen.authorizedPlan,
            fromStatus: local.status,
            toStatus: stored.status,
            source: "WEBHOOK",
            event: "provider_paid_period_confirmed",
            amountSubunits: frozen.authorizedUnitAmountSubunits,
            quantity: frozen.authorizedQuantity,
            unitAmountSubunits: frozen.authorizedUnitAmountSubunits,
            totalAmountSubunits: selectedInvoice.amount,
            paidThrough,
            dedupeKey: `paid:${local.razorpaySubscriptionId}:${selectedInvoice.id}`,
            currency: frozen.authorizedCurrency,
          },
          update: {},
        });

        if (frozen.authorizedRazorpayOfferId) {
          await tx.organizationOfferGrant.updateMany({
            where: {
              organizationId: local.organizationId,
              status: "RESERVED",
              billingOffer: {
                providerMode,
                razorpayOfferId: frozen.authorizedRazorpayOfferId,
              },
            },
            data: { status: "REDEEMED", redeemedAt: now },
          });
        }

        const replacement = lockedIntent.replacementSubscriptionId === local.id
          && (!local.agreementBranchId || local.currentAgreementBranchId !== local.agreementBranchId);
        if (replacement) {
          const retainsManualReview = lockedIntent.failureCategory === "MANUAL_REVIEW_REQUIRED"
            || lockedIntent.failureCode?.startsWith("SOURCE_CANCELLATION_");
          const recorded = await tx.organizationBillingChange.updateMany({
            where: {
              ...billingRecordScope(),
              id: lockedIntent.id,
              status: lockedIntent.status,
              operationStatus: lockedIntent.operationStatus,
              updatedAt: lockedIntent.updatedAt,
            },
            data: {
              providerInvoiceId: selectedInvoice.id,
              providerPaymentId: payment.id,
              providerConfirmedAt: now,
              ...(retainsManualReview
                ? {}
                : {
                    failureCategory: null,
                    failureCode: null,
                    lastError: null,
                  }),
            },
          });
          if (recorded.count !== 1) throw new StaleCommercialReconciliationError();
        } else if (lockedIntent.status !== "APPLIED"
          || lockedIntent.type === "COMMERCIAL_RECONCILIATION") {
          const applied = await tx.organizationBillingChange.updateMany({
            where: { ...options.expectedAttemptCount != null
              && options.expectedVerificationStartedAt != null
              ? {
                  id: lockedIntent.id,
                  operationStatus: "VERIFYING",
                  attemptCount: options.expectedAttemptCount,
                  verificationStartedAt: options.expectedVerificationStartedAt,
                }
              : {
                  id: lockedIntent.id,
                  status: lockedIntent.status,
                  operationStatus: lockedIntent.operationStatus,
                  updatedAt: lockedIntent.updatedAt,
                }, ...billingRecordScope() },
            data: {
              status: "APPLIED",
              operationStatus: "APPLIED",
              providerInvoiceId: selectedInvoice.id,
              providerPaymentId: payment.id,
              providerConfirmedAt: now,
              appliedAt: now,
              resolvedAt: now,
              failureCategory: null,
              failureCode: null,
              lastError: null,
            },
          });
          if (applied.count !== 1) throw new StaleCommercialReconciliationError();
          if (lockedIntent.type === "COMMERCIAL_RECONCILIATION"
            || lockedIntent.failureCategory === "MANUAL_REVIEW_REQUIRED") {
            await recordBillingMutationAudit(tx, {
              changeId: lockedIntent.id,
              organizationId: lockedIntent.organizationId,
              organizationSubscriptionId: lockedIntent.organizationSubscriptionId,
              attemptCount: lockedIntent.attemptCount,
              outcome: "PROVIDER_STATE_ADOPTED",
            });
          }
          if (!retiredReceipt && lockedIntent.branchId
            && ["QUANTITY_INCREASE", "BRANCH_REACTIVATION"].includes(lockedIntent.type)) {
            await tx.branch.update({
              where: { id: lockedIntent.branchId },
              data: { billingStatus: "ACTIVE", billingActivatedAt: now, billingArchivedAt: null },
            });
          }
          if (!retiredReceipt && lockedIntent.branchId && lockedIntent.type === "BRANCH_REMOVAL") {
            await tx.branch.update({
              where: { id: lockedIntent.branchId },
              data: { billingStatus: "ARCHIVED", billingArchivedAt: now },
            });
          }
        }

        if (!replacement && stored.agreementBranchId && stored.currentAgreementBranchId === stored.agreementBranchId
          && stored.status === "ACTIVE" && settlement.periodEnd > now) {
          await tx.branch.updateMany({
            where: { id: stored.agreementBranchId, organizationId: stored.organizationId, billingStatus: "PENDING_ACTIVATION" },
            data: { billingStatus: "ACTIVE", billingActivatedAt: now, billingArchivedAt: null },
          });
        }

        // Exact settlement proves an in-place update reached its frozen target.
        // Resolve that receipt atomically with adoption, including rows adopted
        // by an older worker. Settlement never proves cancellation or replacement
        // actions, which retain their own outcome and reconciliation boundaries.
        if (!replacement && [
          "TRIAL_SUBSCRIPTION_UPDATE", "PLAN_UPGRADE", "PLAN_DOWNGRADE",
          "QUANTITY_INCREASE", "BRANCH_REMOVAL", "BRANCH_REACTIVATION", "LEGACY_TRANSITION",
        ].includes(lockedIntent.type)) {
          await confirmReconciledBillingProviderAction(tx, {
            organizationId: lockedIntent.organizationId,
            identity: lockedIntent.id,
            purpose: "MUTATE",
            provider: providerSubscription,
          });
        }

        return { stale: false as const, subscription: stored };
      });

      if ("stale" in reconciliation && reconciliation.stale) {
        if (staleRetry >= 2) throw new StaleCommercialReconciliationError();
        return this.reconcileProviderSubscription(razorpaySubscriptionId, options, staleRetry + 1);
      }
      if ("mismatch" in reconciliation) {
        const mismatch = reconciliation.mismatch as ExactCommercialEvidenceResult;
        return quarantineCommercialMismatch({
          local: localBeforeFetch,
          intent,
          code: mismatch.kind === "MISMATCH"
            ? mismatch.code
            : "MALFORMED_PROVIDER_EVIDENCE",
          now,
          options,
        });
      }
      return {
        subscription: reconciliation.subscription,
        confirmedPaidPeriod: true,
        evidenceKind: "EXACT_SETTLEMENT",
        commercialIntentChangeId: intent?.id ?? null,
        payment,
        invoices,
      };
    } catch (error) {
      if (error instanceof BillingManualReviewRequiredError) throw error;
      if (error instanceof StaleCommercialReconciliationError && staleRetry < 2) {
        return this.reconcileProviderSubscription(razorpaySubscriptionId, options, staleRetry + 1);
      }
      return quarantineCommercialMismatch({
        local: localBeforeFetch,
        intent,
        code: "COMMERCIAL_FINALIZATION_FAILED",
        now,
        options,
      });
    }
  }
}
