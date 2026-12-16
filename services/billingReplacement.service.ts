import { billingTransaction, billingRecordScope, currentSlot, pendingSlot, isCurrentSlot, isPendingSlot, lockBillingCoordinator, billingCoordinator } from "@/services/billingAgreementScope.service";
import { executeBillingProviderAction, confirmReconciledBillingProviderAction, getConfirmedBillingProviderResponse } from "@/services/billingProviderAction.service";
import crypto from "node:crypto";
import { prisma } from "@/lib/prisma";
import {
  BillingChangeInProgressError,
  BillingManualReviewRequiredError,
  BillingReplacementNotReadyError,
} from "@/lib/billingErrors";
import {
  getRazorpayClient,
  fromRazorpaySubunits,
  RazorpayApiError,
  resolveRazorpayMode,
  type RazorpaySubscription,
} from "@/lib/razorpay";
import { getBillingPlan, billingPlanRank } from "@/lib/billingPlans";
import { assertRazorpayBillingWritesEnabled } from "@/lib/billingFeature";
import { ensureRazorpayPlanCatalogEntry } from "@/services/razorpayPlanCatalog.service";
import { normalizeProviderPaymentMethod } from "@/services/billingPaymentMethod.service";
import { BillingReconciliationService } from "@/services/billingReconciliation.service";
import { recordBillingMutationAudit } from "@/services/billingMutationAudit.service";
import {
  buildCommercialIntentSnapshot,
  captureProcessingCommercialIntent,
  readCommercialIntentSnapshot,
} from "@/services/billingCommercialEvidence.service";
import {
  addCalendarMonthsUtc,
  getBranchReplacementSchedule,
  getReplacementChargeGraceEndsAt,
  getReplacementUndoCutoffAt,
  getSafeReplacementCycleBoundary,
  isReplacementAuthorizationReady,
  isReplacementMutationEligible,
  isReplacementPromotionReady,
  isSupportedRecurringPaymentMethod,
  normalizeReplacementPaymentMethod,
  REPLACEMENT_SAFE_CYCLE_LEAD_MS,
} from "@/services/billingReplacementPolicy";
import type {
  BillingChangeType,
  OrganizationBillingChange,
  OrganizationSubscription,
  Prisma,
  SaasSubscriptionStatus,
} from "@/app/generated/prisma/client";

const TERMINAL_PROVIDER_STATUSES = new Set(["cancelled", "completed", "expired"]);
const OPEN_CHANGE_STATUSES = ["QUEUED", "PROCESSING", "AWAITING_PAYMENT", "SCHEDULED"] as const;
const REPLACEMENT_PROVIDER_LEASE_MS = 2 * 60 * 1000;
const REPLACEMENT_PROVISIONING_INTENT_VERSION = 2;
const SOURCE_CANCELLATION_PROCESSING_CODE = "SOURCE_CANCELLATION_PROCESSING";
const CANDIDATE_CANCELLATION_PROCESSING_CODE = "CANDIDATE_CANCELLATION_PROCESSING";
const CANDIDATE_CANCELLATION_OUTCOME_UNKNOWN_CODE = "CANDIDATE_CANCELLATION_OUTCOME_UNKNOWN";
const CANDIDATE_CANCELLATION_PROVIDER_REJECTED_CODE = "CANDIDATE_CANCELLATION_PROVIDER_REJECTED";
const CANDIDATE_CANCELLATION_LEASE_EXPIRED_CODE = "CANDIDATE_CANCELLATION_LEASE_EXPIRED";
const CANDIDATE_CANCELLATION_RETRY_SAFE_CODE = "CANDIDATE_CANCELLATION_RETRY_SAFE";
const REPLACEMENT_UNDO_CANCELLATION_PROCESSING_PREFIX = "REPLACEMENT_UNDO_CANCELLATION_PROCESSING_";
const REPLACEMENT_UNDO_CANCELLATION_OUTCOME_UNKNOWN_PREFIX = "REPLACEMENT_UNDO_CANCELLATION_OUTCOME_UNKNOWN_";
const REPLACEMENT_UNDO_CANCELLATION_PROVIDER_REJECTED_PREFIX = "REPLACEMENT_UNDO_CANCELLATION_PROVIDER_REJECTED_";
const REPLACEMENT_UNDO_CANCELLATION_LEASE_EXPIRED_PREFIX = "REPLACEMENT_UNDO_CANCELLATION_LEASE_EXPIRED_";
const REPLACEMENT_UNDO_CANCELLATION_RETRY_SAFE_PREFIX = "REPLACEMENT_UNDO_CANCELLATION_RETRY_SAFE_";
const TRUSTWORTHY_REPLACEMENT_ACCESS_STATUSES = new Set(["AUTHENTICATED", "ACTIVE"]);
const IMMEDIATE_ACCESS_CHANGE_TYPES = new Set([
  "TRIAL_SUBSCRIPTION_UPDATE",
  "PLAN_UPGRADE",
  "QUANTITY_INCREASE",
  "BRANCH_REACTIVATION",
]);

export type ReplacementAccessAction = "GRANT" | "REVOKE" | "NONE";

type SyncAuthorizedAccessOptions = {
  resolveManualReview?: boolean;
};

export type ReplacementAccessDecisionInput = {
  changeType: string;
  changeStatus: string;
  failureCategory: string | null | undefined;
  sourcePlan: string;
  sourceQuantity: number;
  targetPlan: string;
  targetQuantity: number;
  candidatePlan: string;
  candidateQuantity: number;
  candidateStatus: string;
  candidatePaymentMethod: string | null | undefined;
  candidateProviderPlanId: string;
  targetProviderPlanId: string | null | undefined;
  accessGrantedAt: Date | null;
  accessRevokedAt: Date | null;
  effectiveAt: Date | null;
  accessGraceEndsAt: Date | null;
  now: Date;
};

type ReplacementAccessTrustInput = Pick<
  ReplacementAccessDecisionInput,
  | "changeStatus"
  | "failureCategory"
  | "candidateStatus"
  | "candidatePaymentMethod"
  | "effectiveAt"
  | "accessGraceEndsAt"
  | "now"
>;

function hasTrustworthyReplacementAccessState(input: ReplacementAccessTrustInput) {
  if (!OPEN_CHANGE_STATUSES.includes(
    input.changeStatus as typeof OPEN_CHANGE_STATUSES[number]
  ) || input.failureCategory === "MANUAL_REVIEW_REQUIRED") return false;
  if (!isSupportedRecurringPaymentMethod(input.candidatePaymentMethod)) return false;

  const candidateStatus = input.candidateStatus.trim().toUpperCase();
  if (TRUSTWORTHY_REPLACEMENT_ACCESS_STATUSES.has(candidateStatus)) return true;

  return candidateStatus === "PENDING"
    && normalizeReplacementPaymentMethod(input.candidatePaymentMethod) === "EMANDATE"
    && input.effectiveAt != null
    && input.now >= input.effectiveAt
    && input.accessGraceEndsAt != null
    && input.now < input.accessGraceEndsAt;
}

function planRank(plan: string) {
  return billingPlanRank(plan);
}

function isImmediateAccessIncrease(input: Pick<
  ReplacementAccessDecisionInput,
  "changeType" | "sourcePlan" | "sourceQuantity" | "targetPlan" | "targetQuantity"
>) {
  if (!IMMEDIATE_ACCESS_CHANGE_TYPES.has(input.changeType)) return false;
  if (planRank(input.targetPlan) < planRank(input.sourcePlan)) return false;
  if (input.changeType === "TRIAL_SUBSCRIPTION_UPDATE") {
    return input.targetQuantity >= input.sourceQuantity
      && (
        planRank(input.targetPlan) > planRank(input.sourcePlan)
        || input.targetQuantity > input.sourceQuantity
      );
  }
  if (input.changeType === "PLAN_UPGRADE") {
    return planRank(input.targetPlan) > planRank(input.sourcePlan)
      && input.targetQuantity >= input.sourceQuantity;
  }
  return input.targetPlan === input.sourcePlan
    && input.targetQuantity > input.sourceQuantity;
}

/**
 * Decides whether complimentary replacement access may be changed. This is
 * deliberately independent from canonical billing promotion: authorization
 * can grant an upgrade/addition, while downgrades and removals wait for the
 * paid cutover.
 */
export function getReplacementAccessAction(
  input: ReplacementAccessDecisionInput
): ReplacementAccessAction {
  if (input.changeStatus === "APPLIED" || input.accessRevokedAt) return "NONE";
  if (!hasTrustworthyReplacementAccessState(input)) {
    return input.accessGrantedAt ? "REVOKE" : "NONE";
  }
  if (input.accessGrantedAt || !isImmediateAccessIncrease(input)) return "NONE";
  if (input.candidatePlan !== input.targetPlan
    || input.candidateQuantity !== input.targetQuantity
    || !input.targetProviderPlanId) return "NONE";
  return isReplacementAuthorizationReady({
    providerStatus: input.candidateStatus,
    paymentMethod: input.candidatePaymentMethod,
    providerPlanId: input.candidateProviderPlanId,
    providerQuantity: input.candidateQuantity,
    targetPlanId: input.targetProviderPlanId,
    targetQuantity: input.targetQuantity,
  }) ? "GRANT" : "NONE";
}

export type AuthorizedReplacementOverrideInput = {
  changeType: string;
  changeStatus: string;
  failureCategory: string | null | undefined;
  sourceSubscriptionId: string;
  changeSourceSubscriptionId: string | null;
  candidateSubscriptionId: string;
  changeCandidateSubscriptionId: string | null;
  sourcePlan: string;
  sourceQuantity: number;
  candidatePlan: string;
  candidateQuantity: number;
  candidateStatus: string;
  candidatePaymentMethod: string | null | undefined;
  accessGrantedAt: Date | null;
  accessRevokedAt: Date | null;
  effectiveAt: Date | null;
  accessGraceEndsAt: Date | null;
  now: Date;
};

/** Returns the fail-closed read override represented by a granted change. */
export function deriveAuthorizedReplacementOverride(
  input: AuthorizedReplacementOverrideInput
) {
  if (!input.accessGrantedAt || input.accessRevokedAt) return null;
  if (input.changeSourceSubscriptionId !== input.sourceSubscriptionId
    || input.changeCandidateSubscriptionId !== input.candidateSubscriptionId) return null;
  if (!hasTrustworthyReplacementAccessState(input)) return null;
  if (!isSupportedRecurringPaymentMethod(input.candidatePaymentMethod)) return null;
  if (!isImmediateAccessIncrease({
    changeType: input.changeType,
    sourcePlan: input.sourcePlan,
    sourceQuantity: input.sourceQuantity,
    targetPlan: input.candidatePlan,
    targetQuantity: input.candidateQuantity,
  })) return null;
  return {
    plan: input.candidatePlan,
    accessGrantedAt: input.accessGrantedAt,
    accessRevokedAt: input.accessRevokedAt,
    graceEndsAt: normalizeReplacementPaymentMethod(input.candidatePaymentMethod) === "EMANDATE"
      ? input.accessGraceEndsAt
      : null,
  };
}

type ReplacementWithSource = OrganizationBillingChange & {
  organizationSubscription: (OrganizationSubscription & {
    billingOffer: {
      durationType: "SINGLE_USE" | "LIMITED_CYCLES";
      durationCycles: number;
    } | null;
  }) | null;
  replacementSubscription: OrganizationSubscription | null;
};

type CandidateCancellationIntent = "FAILURE" | "UNDO_RESTORE" | "UNDO_ARCHIVE";

type ReplacementCancellationChange = OrganizationBillingChange & {
  organizationSubscription: OrganizationSubscription | null;
  replacementSubscription: OrganizationSubscription | null;
};

function dateFromTimestamp(value: number | null | undefined) {
  return value && value > 0 ? new Date(value * 1000) : null;
}

function timestamp(value: Date) {
  return Math.floor(value.getTime() / 1000);
}

function isUnpaidPreStartSource(source: OrganizationSubscription, effectiveAt: Date) {
  return source.providerStartAt?.getTime() === effectiveAt.getTime()
    && source.currentStart == null && source.currentEnd == null
    && source.paidThrough == null && source.lastConfirmedInvoiceId == null
    && source.lastConfirmedPaymentId == null && source.lastPaymentConfirmedAt == null;
}

/** A future mandate can be retired immediately only while it is provably uncharged. */
async function readUnchargedPreStartSource(input: {
  changeId: string;
  source: OrganizationSubscription;
  effectiveAt: Date;
  offerId: string | null;
  now: Date;
  recoveringTerminal?: boolean;
}) {
  const { source, effectiveAt } = input;
  const matches = (provider: RazorpaySubscription) =>
    provider.entity === "subscription" && provider.id === source.razorpaySubscriptionId
    && provider.plan_id === source.razorpayPlanId && provider.quantity === source.quantity
    && provider.total_count === source.totalCount && (provider.offer_id ?? null) === input.offerId
    && dateFromTimestamp(provider.start_at)?.getTime() === effectiveAt.getTime()
    && provider.paid_count === 0 && provider.current_start == null && provider.current_end == null
    && (input.recoveringTerminal
      ? TERMINAL_PROVIDER_STATUSES.has(provider.status.toLowerCase())
      : provider.status.toLowerCase() === "authenticated" && provider.ended_at == null
        && provider.has_scheduled_changes !== true
        && effectiveAt.getTime() > Math.max(input.now.getTime(), Date.now()));
  if (source.providerMode !== resolveRazorpayMode() || !isUnpaidPreStartSource(source, effectiveAt)) {
    throw new BillingManualReviewRequiredError(input.changeId, "The original mandate is no longer an uncharged future subscription");
  }
  const client = getRazorpayClient();
  if (!matches(await client.fetchSubscription(source.razorpaySubscriptionId))) {
    throw new BillingManualReviewRequiredError(input.changeId, "The original mandate's future unpaid terms could not be verified");
  }
  const invoices = await client.fetchSubscriptionInvoices(source.razorpaySubscriptionId);
  if (invoices.entity !== "collection" || !Array.isArray(invoices.items)
    || invoices.count !== 0 || invoices.items.length !== 0) {
    throw new BillingManualReviewRequiredError(input.changeId, "The original mandate has invoice activity or incomplete invoice evidence");
  }
  // A charge or status transition during the invoice read must block cancellation.
  const fresh = await client.fetchSubscription(source.razorpaySubscriptionId);
  if (!matches(fresh)) {
    throw new BillingManualReviewRequiredError(input.changeId, "The original mandate changed during cancellation verification");
  }
  return fresh;
}

function mapProviderStatus(value: unknown): SaasSubscriptionStatus {
  const normalized = typeof value === "string" ? value.trim().toUpperCase() : "PENDING";
  return [
    "CREATED",
    "AUTHENTICATED",
    "ACTIVE",
    "PENDING",
    "PAUSED",
    "HALTED",
    "CANCELLED",
    "COMPLETED",
    "EXPIRED",
  ].includes(normalized)
    ? normalized as SaasSubscriptionStatus
    : "PENDING";
}

function isDefinitelyRejectedProviderError(error: unknown) {
  return error instanceof RazorpayApiError
    && error.status !== 408
    && ["AUTHENTICATION", "NOT_FOUND", "RATE_LIMIT", "REQUEST"].includes(error.kind);
}

function cancellationErrorMessage(error: unknown) {
  return error instanceof Error ? error.message : "Razorpay cancellation outcome is unknown";
}

function undoCancellationCode(prefix: string, intent: CandidateCancellationIntent) {
  return `${prefix}${intent === "UNDO_ARCHIVE" ? "ARCHIVE" : "RESTORE"}`;
}

function candidateCancellationIntentFromChange(
  change: Pick<OrganizationBillingChange, "failureCode" | "operationStatus">
): CandidateCancellationIntent | null {
  const code = change.failureCode ?? "";
  if (code.startsWith(REPLACEMENT_UNDO_CANCELLATION_PROCESSING_PREFIX)
    || code.startsWith(REPLACEMENT_UNDO_CANCELLATION_OUTCOME_UNKNOWN_PREFIX)
    || code.startsWith(REPLACEMENT_UNDO_CANCELLATION_PROVIDER_REJECTED_PREFIX)
    || code.startsWith(REPLACEMENT_UNDO_CANCELLATION_LEASE_EXPIRED_PREFIX)) {
    return code.endsWith("ARCHIVE") ? "UNDO_ARCHIVE" : "UNDO_RESTORE";
  }
  if ([
    "CANDIDATE_CANCELLATION_PENDING",
    CANDIDATE_CANCELLATION_PROCESSING_CODE,
    CANDIDATE_CANCELLATION_OUTCOME_UNKNOWN_CODE,
    CANDIDATE_CANCELLATION_PROVIDER_REJECTED_CODE,
    CANDIDATE_CANCELLATION_LEASE_EXPIRED_CODE,
  ].includes(code)) return "FAILURE";
  return null;
}

export function isCandidateCancellationReconciliationCode(code: string | null | undefined) {
  return candidateCancellationIntentFromChange({
    failureCode: code ?? null,
    operationStatus: "FAILED",
  }) != null;
}

function candidateCancellationRetryIntent(code: string | null | undefined): CandidateCancellationIntent | null {
  if (code === CANDIDATE_CANCELLATION_RETRY_SAFE_CODE) return "FAILURE";
  if (code?.startsWith(REPLACEMENT_UNDO_CANCELLATION_RETRY_SAFE_PREFIX)) {
    return code.endsWith("ARCHIVE") ? "UNDO_ARCHIVE" : "UNDO_RESTORE";
  }
  return null;
}

export function isCandidateCancellationRetrySafeCode(code: string | null | undefined) {
  return candidateCancellationRetryIntent(code) != null;
}

// A checkout hold must not strand an existing replacement. Only an exact
// provider read can advance a rejected cancellation to a safe retry.
export function candidateCancellationAction(change: {
  status: string; operationStatus: string; failureCode: string | null;
  failureCategory: string | null; replacementSubscriptionId?: string | null;
}) {
  if (!change.replacementSubscriptionId || change.status !== "FAILED"
    || !["FAILED", "DECLINED", "ABANDONED"].includes(change.operationStatus)) return;
  if (isCandidateCancellationReconciliationCode(change.failureCode)) return "CHECK" as const;
  if (change.failureCategory === "PROVIDER_REJECTED" && isCandidateCancellationRetrySafeCode(change.failureCode)) {
    return "RETRY" as const;
  }
}

function assertExactCandidateSubscriptionResponse(
  value: unknown,
  candidate: Pick<OrganizationSubscription, "razorpaySubscriptionId" | "razorpayPlanId" | "quantity">
): asserts value is RazorpaySubscription {
  if (!value || typeof value !== "object") {
    throw new Error("Razorpay returned a malformed replacement cancellation response");
  }
  const provider = value as Partial<RazorpaySubscription>;
  if (provider.entity !== "subscription"
    || provider.id !== candidate.razorpaySubscriptionId
    || provider.plan_id !== candidate.razorpayPlanId
    || provider.quantity !== candidate.quantity
    || typeof provider.status !== "string"
    || ![
      "created", "authenticated", "active", "pending", "paused", "halted",
      "cancelled", "completed", "expired",
    ].includes(provider.status.toLowerCase())) {
    throw new Error("Razorpay did not return the exact replacement candidate");
  }
}

function assertTerminalCandidateCancellationResponse(
  value: unknown,
  candidate: Pick<OrganizationSubscription, "razorpaySubscriptionId" | "razorpayPlanId" | "quantity">
): asserts value is RazorpaySubscription {
  assertExactCandidateSubscriptionResponse(value, candidate);
  if (!TERMINAL_PROVIDER_STATUSES.has(value.status.toLowerCase())) {
    throw new Error("Razorpay did not confirm the exact replacement candidate cancellation");
  }
}

function getDefaultSubscriptionCycles() {
  const raw = process.env.RAZORPAY_DEFAULT_SUBSCRIPTION_CYCLES;
  if (raw == null || raw.trim() === "") return 120;
  const parsed = Number(raw);
  if (!Number.isInteger(parsed) || parsed < 1 || parsed > 1200) {
    throw new Error("RAZORPAY_DEFAULT_SUBSCRIPTION_CYCLES must be an integer from 1 to 1200");
  }
  return parsed;
}

function intervalMonths(subscription: Pick<OrganizationSubscription, "period" | "interval">) {
  const period = subscription.period.trim().toLowerCase();
  if (period === "yearly" || period === "annual") return subscription.interval * 12;
  if (period !== "monthly") {
    throw new Error(`Replacement scheduling does not support the ${subscription.period} period`);
  }
  return subscription.interval;
}

export function isSameReplacementProvisioningIntent(
  provider: RazorpaySubscription | null | undefined,
  input: {
    organizationId: string;
    agreementBranchId?: string | null;
    changeId: string;
    sourceProviderSubscriptionId: string;
    providerMode: string;
    providerPlanId: string;
    quantity: number;
    startAt: number;
    expireBy: number;
    totalCount: number;
  }
) {
  return provider != null && typeof provider === "object" && provider.entity === "subscription"
    && typeof provider.id === "string" && provider.id.trim().length > 0
    && (provider.notes?.branch_agreement_id ?? null) === (input.agreementBranchId ?? null)
    && provider.notes?.organization_id === input.organizationId
    && provider.notes?.billing_change_id === input.changeId
    && provider.notes?.replacement_source_subscription_id === input.sourceProviderSubscriptionId
    && provider.notes?.provider_mode === input.providerMode
    && provider.notes?.billing_type === "saas_subscription_replacement"
    && provider.plan_id === input.providerPlanId
    && provider.quantity === input.quantity
    && provider.total_count === input.totalCount
    && (provider.offer_id == null || provider.offer_id === "")
    && provider.start_at === input.startAt
    && provider.expire_by === input.expireBy;
}

async function releaseLease(
  tx: Prisma.TransactionClient,
  organizationId: string,
  leaseToken: string
) {
  await billingCoordinator(tx).updateMany({
    where: { id: organizationId, billingMutationLeaseToken: leaseToken },
    data: { billingMutationLeaseToken: null, billingMutationLeaseUntil: null },
  });
}

async function finalizeCandidateCancellation(
  tx: Prisma.TransactionClient,
  input: {
    change: ReplacementCancellationChange;
    provider: RazorpaySubscription;
    intent: CandidateCancellationIntent;
    now: Date;
    expectedWhere: Prisma.OrganizationBillingChangeWhereInput;
  }
) {
  const change = input.change;
  const candidate = change.replacementSubscription;
  if (!candidate) throw new Error("Replacement candidate disappeared during cancellation finalization");
  assertTerminalCandidateCancellationResponse(input.provider, candidate);

  const candidateReleased = await tx.organizationSubscription.updateMany({
    where: {
      ...billingRecordScope(),
      id: candidate.id,
      ...pendingSlot(change.organizationId),
      razorpaySubscriptionId: candidate.razorpaySubscriptionId,
    },
    data: {
      pendingReplacementOrganizationId: null, pendingAgreementBranchId: null,
      status: mapProviderStatus(input.provider.status),
      cancelledAt: candidate.cancelledAt ?? input.now,
      endedAt: dateFromTimestamp(input.provider.ended_at) ?? candidate.endedAt ?? input.now,
      lastReconciledAt: input.now,
    },
  });
  if (candidateReleased.count !== 1) {
    throw new Error("Replacement candidate slot changed during cancellation finalization");
  }

  const undoRequested = input.intent !== "FAILURE";
  const sourceCancellationCommitted = Boolean(
    change.organizationSubscription?.cancelAtCycleEnd
    || change.organizationSubscription?.cancellationScheduledAt
  );
  const failureEvent = ["ABANDONED", "DECLINED", "FAILED"].includes(change.operationStatus)
    ? change.operationStatus
    : "FAILED";
  const operationStatus = undoRequested ? "ABANDONED" : failureEvent;
  const terminalStatus = undoRequested || operationStatus === "ABANDONED" ? "UNDONE" : "FAILED";
  const sourceStillRequiresReview = !undoRequested && sourceCancellationCommitted;

  if (undoRequested && change.branchId) {
    if (change.type === "BRANCH_REMOVAL") {
      await tx.branch.updateMany({
        where: { id: change.branchId, organizationId: change.organizationId },
        data: {
          billingStatus: "ACTIVE",
          billingArchivedAt: null,
        },
      });
    } else if (["TRIAL_SUBSCRIPTION_UPDATE", "QUANTITY_INCREASE", "BRANCH_REACTIVATION"]
      .includes(change.type)) {
      await tx.branch.updateMany({
        where: { id: change.branchId, organizationId: change.organizationId },
        data: input.intent === "UNDO_ARCHIVE"
          ? {
              billingStatus: "ARCHIVED",
              billingActivatedAt: null,
              billingArchivedAt: input.now,
            }
          : change.type === "BRANCH_REACTIVATION"
            ? { billingStatus: "ARCHIVED", billingArchivedAt: input.now }
            : { billingStatus: "PENDING_ACTIVATION", billingActivatedAt: null },
      });
    }
  }

  const finalized = await tx.organizationBillingChange.updateMany({
    where: { ...billingRecordScope(), id: change.id, ...input.expectedWhere },
    data: {
      status: terminalStatus,
      operationStatus,
      failureCategory: undoRequested
        ? null
        : sourceStillRequiresReview
          ? "MANUAL_REVIEW_REQUIRED"
          : operationStatus === "ABANDONED"
            ? "CHECKOUT_ABANDONED"
            : "PROVIDER_AUTHORIZATION_FAILED",
      failureCode: sourceStillRequiresReview ? "SOURCE_CANCELLATION_REQUIRES_REVIEW" : null,
      lastError: undoRequested
        ? null
        : sourceStillRequiresReview
          ? "The replacement candidate is cancelled, but source cancellation still requires manual recovery"
          : change.lastError,
      failedAt: terminalStatus === "FAILED" ? (change.failedAt ?? input.now) : null,
      abandonedAt: terminalStatus === "UNDONE" ? (change.abandonedAt ?? input.now) : change.abandonedAt,
      undoneAt: terminalStatus === "UNDONE" ? (change.undoneAt ?? input.now) : change.undoneAt,
      resolvedAt: sourceStillRequiresReview ? null : input.now,
      accessRevokedAt: change.accessGrantedAt ? (change.accessRevokedAt ?? input.now) : change.accessRevokedAt,
      processingStartedAt: null,
    },
  });
  if (finalized.count !== 1) {
    throw new Error("Replacement cancellation attempt changed before finalization");
  }
  if (undoRequested && change.agreementBranchId && change.fromPlan && change.fromPlan !== change.toPlan) {
    await billingCoordinator(tx).update({ where: { id: change.organizationId }, data: { selectedPostTrialPlan: change.fromPlan } });
  }
  await confirmReconciledBillingProviderAction(tx, { organizationId: change.organizationId,
    identity: change.id, purpose: "CANCEL_CANDIDATE", provider: input.provider });
  if (change.failureCategory === "MANUAL_REVIEW_REQUIRED"
    || isCandidateCancellationReconciliationCode(change.failureCode)) {
    await recordBillingMutationAudit(tx, {
      changeId: change.id,
      organizationId: change.organizationId,
      organizationSubscriptionId: change.organizationSubscriptionId,
      attemptCount: change.attemptCount,
      outcome: "PROVIDER_STATE_ADOPTED",
    });
  }
  return tx.organizationBillingChange.findUniqueOrThrow({ where: { ...billingRecordScope(), id: change.id } });
}

async function finalizeRejectedCandidateCancellationAttempt(
  input: {
    change: OrganizationBillingChange;
    leaseToken: string;
    processingCode: string;
    rejectedCode: string;
    error: unknown;
    now: Date;
  }
) {
  return billingTransaction(async tx => {
    await lockBillingCoordinator(tx, input.change.organizationId);
    const organization = await billingCoordinator(tx).findUnique({
      where: { id: input.change.organizationId },
      select: { billingMutationLeaseToken: true },
    });
    if (organization?.billingMutationLeaseToken !== input.leaseToken) {
      return tx.organizationBillingChange.findUniqueOrThrow({ where: { ...billingRecordScope(), id: input.change.id } });
    }
    await tx.organizationBillingChange.updateMany({
      where: {
        ...billingRecordScope(),
        id: input.change.id,
        status: "PROCESSING",
        attemptCount: input.change.attemptCount,
        processingStartedAt: input.change.processingStartedAt,
        failureCode: input.processingCode,
      },
      data: {
        status: "FAILED",
        failureCategory: "PROVIDER_REJECTED",
        failureCode: input.rejectedCode,
        lastError: cancellationErrorMessage(input.error),
        failedAt: input.now,
        resolvedAt: input.now,
      },
    });
    await releaseLease(tx, input.change.organizationId, input.leaseToken);
    return tx.organizationBillingChange.findUniqueOrThrow({ where: { ...billingRecordScope(), id: input.change.id } });
  });
}

async function quarantineCandidateCancellationAttempt(
  input: {
    change: OrganizationBillingChange;
    leaseToken: string;
    processingCode: string;
    outcomeUnknownCode: string;
    error: unknown;
    now: Date;
  }
) {
  return billingTransaction(async tx => {
    await lockBillingCoordinator(tx, input.change.organizationId);
    const organization = await billingCoordinator(tx).findUnique({
      where: { id: input.change.organizationId },
      select: { billingMutationLeaseToken: true },
    });
    if (organization?.billingMutationLeaseToken !== input.leaseToken) {
      return tx.organizationBillingChange.findUniqueOrThrow({ where: { ...billingRecordScope(), id: input.change.id } });
    }
    const quarantined = await tx.organizationBillingChange.updateMany({
      where: {
        ...billingRecordScope(),
        id: input.change.id,
        status: "PROCESSING",
        attemptCount: input.change.attemptCount,
        processingStartedAt: input.change.processingStartedAt,
        failureCode: input.processingCode,
      },
      data: {
        status: "FAILED",
        operationStatus: input.processingCode === SOURCE_CANCELLATION_PROCESSING_CODE ? "FAILED" : undefined,
        failureCategory: "MANUAL_REVIEW_REQUIRED",
        failureCode: input.outcomeUnknownCode,
        lastError: `Replacement cancellation outcome is unknown: ${cancellationErrorMessage(input.error)}`,
        failedAt: input.now,
        resolvedAt: null,
      },
    });
    if (quarantined.count === 1) {
      await recordBillingMutationAudit(tx, {
        changeId: input.change.id,
        organizationId: input.change.organizationId,
        organizationSubscriptionId: input.change.organizationSubscriptionId,
        attemptCount: input.change.attemptCount,
        outcome: "MANUAL_REVIEW_REQUIRED",
        failureCode: input.outcomeUnknownCode,
      });
    }
    await releaseLease(tx, input.change.organizationId, input.leaseToken);
    return tx.organizationBillingChange.findUniqueOrThrow({ where: { ...billingRecordScope(), id: input.change.id } });
  });
}

export class BillingReplacementService {
  static async reconcileSourceCancellation(changeId: string, now = new Date()) {
    const snapshot = await prisma.organizationBillingChange.findUniqueOrThrow({
      where: { ...billingRecordScope(), id: changeId }, include: { organizationSubscription: { include: { billingOffer: true } } },
    });
    const source = snapshot.organizationSubscription;
    if (!source || source.providerMode !== resolveRazorpayMode()
      || source.razorpaySubscriptionId !== snapshot.authorizedSourceRazorpaySubscriptionId) {
      throw new BillingManualReviewRequiredError(changeId);
    }
    const action = await prisma.billingProviderAction.findFirst({ where: {
      ...billingRecordScope(),
      organizationId: snapshot.organizationId, changeId, purpose: "CANCEL_SOURCE", providerMode: source.providerMode,
    }, select: { request: true } });
    const request = action?.request as { method?: string; args?: unknown[] } | undefined;
    const immediate = request?.method === "cancelSubscription"
      && request.args?.[0] === source.razorpaySubscriptionId
      && (request.args?.[1] as { cancel_at_cycle_end?: boolean } | undefined)?.cancel_at_cycle_end === false;
    if (immediate && !snapshot.effectiveAt) throw new BillingManualReviewRequiredError(changeId);
    const provider = immediate
      ? await readUnchargedPreStartSource({ changeId, source, effectiveAt: snapshot.effectiveAt!,
          offerId: source.billingOffer?.razorpayOfferId ?? null, now, recoveringTerminal: true })
      : await getRazorpayClient().fetchSubscription(source.razorpaySubscriptionId);
    const actionResponse = await getConfirmedBillingProviderResponse(snapshot.organizationId, changeId, "CANCEL_SOURCE");
    return billingTransaction(async tx => {
      await lockBillingCoordinator(tx, snapshot.organizationId);
      const organization = await billingCoordinator(tx).findUniqueOrThrow({ where: { id: snapshot.organizationId } });
      const change = await tx.organizationBillingChange.findUniqueOrThrow({ where: { ...billingRecordScope(), id: changeId } });
      const current = await tx.organizationSubscription.findUniqueOrThrow({ where: { ...billingRecordScope(), id: source.id } });
      if (organization.billingMutationLeaseToken || change.status !== "FAILED"
        || change.updatedAt.getTime() !== snapshot.updatedAt.getTime()
        || current.updatedAt.getTime() !== source.updatedAt.getTime()
        || !isCurrentSlot(current, change.organizationId)) {
        throw new BillingManualReviewRequiredError(changeId);
      }
      if (immediate && await tx.organizationSubscriptionInvoice.findFirst({ where: {
        ...billingRecordScope(),
        organizationId: change.organizationId, OR: [
          { organizationSubscriptionId: source.id }, { razorpaySubscriptionId: source.razorpaySubscriptionId },
        ],
      }, select: { id: true } })) throw new BillingManualReviewRequiredError(changeId);
      const admitted = await tx.organizationBillingChangeAudit.findFirst({ where: {
        ...billingRecordScope(),
        changeId, outcome: "PROVIDER_MUTATION_ADMITTED", failureCode: SOURCE_CANCELLATION_PROCESSING_CODE,
      } });
      const confirmed = await tx.organizationBillingChangeAudit.findFirst({ where: {
        ...billingRecordScope(),
        changeId, outcome: "PROVIDER_STATE_ADOPTED", failureCode: "SOURCE_CANCELLATION_CONFIRMED",
        providerSubscriptionId: source.razorpaySubscriptionId,
      } });
      const ended = TERMINAL_PROVIDER_STATUSES.has(provider.status.toLowerCase());
      const scheduledAt = dateFromTimestamp(provider.change_scheduled_at);
      // A scheduled-change flag alone does not identify cancellation. Reuse
      // the confirmed cancellation response, or require terminal source truth.
      if (!admitted || provider.id !== source.razorpaySubscriptionId
        || provider.plan_id !== source.razorpayPlanId || provider.quantity !== source.quantity
        || (!ended && (!(confirmed || (actionResponse?.id === source.razorpaySubscriptionId
          && actionResponse.has_scheduled_changes === true
          && dateFromTimestamp(actionResponse.change_scheduled_at)?.getTime() === change.effectiveAt?.getTime())) || provider.has_scheduled_changes !== true
          || scheduledAt?.getTime() !== change.effectiveAt?.getTime()))) {
        throw new BillingManualReviewRequiredError(changeId);
      }
      await tx.organizationSubscription.update({ where: { ...billingRecordScope(), id: source.id }, data: {
        cancelAtCycleEnd: !immediate, cancellationRequestedAt: source.cancellationRequestedAt ?? admitted.createdAt,
        cancellationScheduledAt: immediate ? null : change.effectiveAt, lastReconciledAt: now,
        ...(ended ? { status: mapProviderStatus(provider.status), endedAt: dateFromTimestamp(provider.ended_at) ?? now } : {}),
      } });
      const recovered = await tx.organizationBillingChange.update({ where: { ...billingRecordScope(), id: changeId }, data: {
        status: "SCHEDULED", operationStatus: "SCHEDULED", failureCategory: null, failureCode: null,
        lastError: null, failedAt: null, processingStartedAt: null, providerConfirmedAt: now,
      } });
      await confirmReconciledBillingProviderAction(tx, { organizationId: change.organizationId,
        identity: changeId, purpose: "CANCEL_SOURCE", provider });
      await recordBillingMutationAudit(tx, { changeId, organizationId: change.organizationId,
        organizationSubscriptionId: source.id, attemptCount: change.attemptCount,
        outcome: "PROVIDER_STATE_ADOPTED", failureCode: "SOURCE_CANCELLATION_RECOVERED" });
      return recovered;
    });
  }

  static async reconcileProvisioning(changeId: string, now = new Date()) {
    const leaseToken = crypto.randomUUID();
    const claimed = await billingTransaction(async tx => {
      const initial = await tx.organizationBillingChange.findUniqueOrThrow({ where: { ...billingRecordScope(), id: changeId } });
      await lockBillingCoordinator(tx, initial.organizationId);
      const organization = await billingCoordinator(tx).findUniqueOrThrow({ where: { id: initial.organizationId } });
      if (organization.billingMutationLeaseToken) throw new BillingChangeInProgressError(changeId);
      const change = await tx.organizationBillingChange.findUniqueOrThrow({ where: { ...billingRecordScope(), id: changeId } });
      if (change.status !== "FAILED" || change.replacementSubscriptionId
        || change.provisioningIntentVersion !== REPLACEMENT_PROVISIONING_INTENT_VERSION) {
        throw new BillingManualReviewRequiredError(changeId);
      }
      await billingCoordinator(tx).update({ where: { id: change.organizationId }, data: {
        billingMutationLeaseToken: leaseToken,
        billingMutationLeaseUntil: new Date(now.getTime() + REPLACEMENT_PROVIDER_LEASE_MS),
      } });
      return tx.organizationBillingChange.update({ where: { ...billingRecordScope(), id: changeId }, data: {
        status: "PROCESSING", processingStartedAt: now, attemptCount: { increment: 1 },
      } });
    });
    try {
      return (await this.provisionClaimedChange(changeId, leaseToken, now, false)).change;
    } catch (error) {
      await billingTransaction(async tx => {
        await lockBillingCoordinator(tx, claimed.organizationId);
        const owner = await billingCoordinator(tx).findFirst({ where: { id: claimed.organizationId, billingMutationLeaseToken: leaseToken } });
        if (!owner) return;
        await tx.organizationBillingChange.updateMany({ where: { ...billingRecordScope(), id: changeId, status: "PROCESSING",
          attemptCount: claimed.attemptCount, processingStartedAt: claimed.processingStartedAt }, data: {
          status: "FAILED", operationStatus: "FAILED", failureCategory: "MANUAL_REVIEW_REQUIRED",
          failureCode: "REPLACEMENT_PROVISIONING_OUTCOME_UNKNOWN", failedAt: now, resolvedAt: null,
          lastError: "Replacement creation could not be reconciled; no new provider action was submitted",
        } });
        await recordBillingMutationAudit(tx, { changeId, organizationId: claimed.organizationId,
          organizationSubscriptionId: claimed.organizationSubscriptionId, attemptCount: claimed.attemptCount,
          outcome: "MANUAL_REVIEW_RETAINED", failureCode: "REPLACEMENT_PROVISIONING_OUTCOME_UNKNOWN" });
        await releaseLease(tx, claimed.organizationId, leaseToken);
      });
      throw error;
    }
  }

  static async assertNoOpenReplacement(
    tx: Prisma.TransactionClient,
    organizationId: string,
    allowedChangeId?: string
  ) {
    const existing = await tx.organizationBillingChange.findFirst({
      where: {
        ...billingRecordScope(),
        organizationId,
        AND: [{ OR: [
          { status: { in: [...OPEN_CHANGE_STATUSES] } },
          { status: "FAILED", failureCategory: "MANUAL_REVIEW_REQUIRED", resolvedAt: null },
        ] }],
        type: {
          in: [
            "PAYMENT_METHOD_REPLACEMENT",
            "TRIAL_SUBSCRIPTION_UPDATE",
            "PLAN_UPGRADE",
            "PLAN_DOWNGRADE",
            "QUANTITY_INCREASE",
            "BRANCH_REMOVAL",
            "BRANCH_REACTIVATION",
          ],
        },
        OR: [
          { replacementSubscriptionId: { not: null } },
          { organizationSubscription: { providerPaymentMethod: { in: ["CARD", "UPI", "EMANDATE"] } } },
          { type: "PAYMENT_METHOD_REPLACEMENT" },
        ],
        ...(allowedChangeId ? { id: { not: allowedChangeId } } : {}),
      },
      orderBy: { sequence: "asc" },
    });
    if (existing) throw new BillingChangeInProgressError(existing.id);

    const pending = await tx.organizationSubscription.findUnique({
      where: { ...billingRecordScope(), ...pendingSlot(organizationId) },
      select: { replacementBillingChange: { select: { id: true } } },
    });
    const pendingChangeId = pending?.replacementBillingChange?.id;
    if (pending && pendingChangeId !== allowedChangeId) {
      throw new BillingChangeInProgressError(pendingChangeId ?? "pending-replacement");
    }
  }

  /**
   * Provisions (or adopts) the provider candidate for a mutation already
   * claimed under BillingMutationService's organization lease.
   */
  static async provisionClaimedChange(
    changeId: string,
    leaseToken: string,
    now = new Date(),
    allowCreate = true
  ) {
    let change = await prisma.organizationBillingChange.findUnique({
      where: { ...billingRecordScope(), id: changeId },
      include: {
        organizationSubscription: { include: { billingOffer: true } },
        replacementSubscription: true,
      },
    }) as ReplacementWithSource | null;
    if (!change || change.status !== "PROCESSING") {
      throw new Error("Claimed replacement billing change not found");
    }
    const organizationId = change.organizationId;
    const source = change.organizationSubscription;
    if (!source || !isCurrentSlot(source, change.organizationId)) {
      throw new Error("Replacement source is no longer the current subscription");
    }
    if (!isReplacementMutationEligible({
      sourcePaymentMethod: source.providerPaymentMethod,
      mutationType: change.type,
    })) {
      throw new Error("This billing change does not require subscription replacement");
    }
    if (change.replacementSubscription) {
      await billingTransaction(tx => releaseLease(tx, organizationId, leaseToken));
      return { change, subscription: change.replacementSubscription, adopted: true };
    }
    if (change.attemptCount > 1 && change.provisioningIntentVersion == null) {
      throw new BillingManualReviewRequiredError(change.id,
        "The earlier replacement attempt has no durable dispatch evidence; manual review is required");
    }
    // Establish the dispatch protocol before any fallible provider reads. A
    // known pre-dispatch failure under this protocol remains safely retryable.
    if (change.provisioningIntentVersion == null) {
      await billingTransaction(async tx => {
        await lockBillingCoordinator(tx, organizationId);
        const owner = await billingCoordinator(tx).findFirst({ where: {
          id: organizationId, billingMutationLeaseToken: leaseToken,
        } });
        if (!owner) throw new Error("Replacement provisioning lease was lost");
        const marked = await tx.organizationBillingChange.updateMany({ where: {
          ...billingRecordScope(),
          id: change!.id, status: "PROCESSING", attemptCount: change!.attemptCount,
          processingStartedAt: change!.processingStartedAt, provisioningIntentVersion: null,
        }, data: { provisioningIntentVersion: REPLACEMENT_PROVISIONING_INTENT_VERSION,
          provisioningSourceSubscriptionId: source.id } });
        if (marked.count !== 1) throw new Error("Replacement provisioning attempt changed");
      });
    }

    assertRazorpayBillingWritesEnabled();
    const providerMode = resolveRazorpayMode();
    if (source.providerMode !== providerMode) {
      throw new Error(`Subscription provider mode ${source.providerMode} cannot be replaced in ${providerMode} mode`);
    }
    const intendedPlan = change.toPlan ?? source.plan;
    const intendedQuantity = change.toQuantity ?? source.quantity;
    if (change.agreementBranchId && (intendedQuantity !== 1 || source.quantity !== 1)) {
      throw new Error("A branch subscription must have quantity one");
    }
    if (!Number.isInteger(intendedQuantity) || intendedQuantity < 1) {
      throw new Error("A replacement subscription must retain at least one billable branch");
    }
    let commercialIntent;
    if (change.commercialIntentVersion != null) {
      commercialIntent = readCommercialIntentSnapshot(change);
      if (commercialIntent.authorizedProviderMode !== providerMode
        || commercialIntent.authorizedSourceRazorpaySubscriptionId
          !== source.razorpaySubscriptionId
        || commercialIntent.authorizedSourceRazorpayPlanId !== source.razorpayPlanId
        || commercialIntent.authorizedPlan !== intendedPlan
        || commercialIntent.authorizedQuantity !== intendedQuantity
        || commercialIntent.authorizedRazorpayOfferId != null) {
        throw new Error("The immutable commercial authorization does not match this replacement");
      }
    } else {
      const targetPlan = getBillingPlan(intendedPlan);
      if (!targetPlan?.amount) {
        throw new Error("Target billing plan is not available for replacement");
      }
      const mapping = await ensureRazorpayPlanCatalogEntry({
        plan: targetPlan.id,
        name: targetPlan.name,
        description: targetPlan.description,
        amount: targetPlan.amount,
        currency: targetPlan.currency,
        period: targetPlan.period,
        interval: targetPlan.interval,
      });
      if (mapping.providerMode !== providerMode) {
        throw new Error("Razorpay plan mapping belongs to the wrong provider mode");
      }
      commercialIntent = buildCommercialIntentSnapshot({
        providerMode,
        sourceRazorpaySubscriptionId: source.razorpaySubscriptionId,
        razorpaySubscriptionId: null,
        sourceRazorpayPlanId: source.razorpayPlanId,
        razorpayPlanId: mapping.razorpayPlanId,
        plan: mapping.plan,
        quantity: intendedQuantity,
        unitAmountSubunits: mapping.amountSubunits,
        currency: mapping.currency,
        period: mapping.period,
        interval: mapping.interval,
        offer: null,
        capturedAt: now,
      });
      change = await captureProcessingCommercialIntent({
        change,
        leaseToken,
        intent: commercialIntent,
      }) as ReplacementWithSource;
    }
    const targetPlanId = commercialIntent.authorizedPlan;
    const targetQuantity = commercialIntent.authorizedQuantity;
    const targetProviderPlanId = commercialIntent.authorizedRazorpayPlanId;
    const targetAmountSubunits = commercialIntent.authorizedUnitAmountSubunits;
    const targetCurrency = commercialIntent.authorizedCurrency;
    const targetPeriod = commercialIntent.authorizedPeriod;
    const targetInterval = commercialIntent.authorizedInterval;
    const targetAmount = fromRazorpaySubunits(targetAmountSubunits, targetCurrency);

    const razorpay = getRazorpayClient();
    const providerSource = await razorpay.fetchSubscription(source.razorpaySubscriptionId);
    if (providerSource.id !== source.razorpaySubscriptionId) {
      throw new Error("Razorpay source subscription mismatch during replacement");
    }
    const providerBoundary = dateFromTimestamp(providerSource.current_end);
    const futureStartBoundary = dateFromTimestamp(providerSource.start_at) ?? source.providerStartAt;
    const currentBoundary = providerBoundary
      ?? source.currentEnd
      ?? source.paidThrough
      ?? futureStartBoundary;
    if (!currentBoundary) throw new Error("A current billing-cycle boundary is required for replacement");
    const isPreStartSource = providerBoundary == null && source.currentEnd == null
      && source.paidThrough == null && futureStartBoundary != null;
    // An uncharged mandate has no renewable paid cycle to advance. Its
    // replacement must share the first charge boundary so source retirement
    // can prove that two mandates will not charge at different future dates.
    if (!change.agreementBranchId && isPreStartSource && (futureStartBoundary.getTime() < now.getTime() + REPLACEMENT_SAFE_CYCLE_LEAD_MS
      || (change.authorizedProviderStartAt != null
        && timestamp(change.authorizedProviderStartAt) !== timestamp(futureStartBoundary)))) {
      throw new Error("The first charge is too close or changed; this mandate cannot be safely replaced yet");
    }

    const cadenceMonths = intervalMonths(source);
    let discountSafeBoundary = currentBoundary;
    if (source.billingOffer?.durationType === "LIMITED_CYCLES") {
      const confirmedRenewals = Math.max(providerSource.paid_count ?? 0, 0);
      const discountedRenewalsRemaining = Math.max(
        source.billingOffer.durationCycles - confirmedRenewals,
        0
      );
      if (discountedRenewalsRemaining > 1) {
        discountSafeBoundary = addCalendarMonthsUtc(
          currentBoundary,
          discountedRenewalsRemaining * cadenceMonths
        );
      } else if (discountedRenewalsRemaining === 1) {
        discountSafeBoundary = addCalendarMonthsUtc(currentBoundary, cadenceMonths);
      }
    }
    if (isPreStartSource && discountSafeBoundary.getTime() !== currentBoundary.getTime()) {
      throw new Error("The original discounted authorization must complete before replacing this mandate");
    }
    const cycle = { now, currentCycleEnd: discountSafeBoundary, intervalMonths: cadenceMonths };
    const branchSchedule = change.agreementBranchId ? getBranchReplacementSchedule(cycle) : null;
    // A request with a displayed quote freezes both dates at admission. Check
    // the freshly fetched provider cycle before creating a collectible mandate.
    if (branchSchedule && change.undoCutoffAt && !change.authorizedProviderStartAt
      && change.effectiveAt?.getTime() !== branchSchedule.effectiveAt.getTime()) {
      throw new Error("The provider charge date changed. Undo this request and review the new date in Billing");
    }
    const effectiveAt = change.authorizedProviderStartAt ?? branchSchedule?.effectiveAt
      ?? (isPreStartSource ? futureStartBoundary : getSafeReplacementCycleBoundary(cycle));
    const undoCutoffAt = change.authorizedProviderExpireAt ?? branchSchedule?.undoCutoffAt ?? getReplacementUndoCutoffAt(effectiveAt);
    const accessGraceEndsAt = getReplacementChargeGraceEndsAt(effectiveAt);
    const totalCount = change.authorizedTotalCount
      ?? Math.max(providerSource.remaining_count ?? getDefaultSubscriptionCycles(), 1);
    const providerIntent = {
      agreementBranchId: change.agreementBranchId,
      organizationId: change.organizationId,
      changeId: change.id,
      sourceProviderSubscriptionId: source.razorpaySubscriptionId,
      providerMode,
      providerPlanId: targetProviderPlanId,
      quantity: targetQuantity,
      startAt: timestamp(effectiveAt),
      expireBy: timestamp(undoCutoffAt),
      totalCount,
    };
    // Freeze the exact provider request before discovery/dispatch. Future
    // reconciliation must not shift its identity into a later billing cycle.
    await billingTransaction(async tx => {
      await lockBillingCoordinator(tx, organizationId);
      const owner = await billingCoordinator(tx).findFirst({ where: {
        id: organizationId, billingMutationLeaseToken: leaseToken,
      } });
      if (!owner) throw new Error("Replacement provisioning lease was lost");
      const saved = await tx.organizationBillingChange.updateMany({
        where: { ...billingRecordScope(), id: change!.id, status: "PROCESSING", attemptCount: change!.attemptCount,
          processingStartedAt: change!.processingStartedAt },
        data: { provisioningIntentVersion: REPLACEMENT_PROVISIONING_INTENT_VERSION,
          provisioningSourceSubscriptionId: source.id,
          authorizedProviderStartAt: effectiveAt, authorizedProviderExpireAt: undoCutoffAt,
          authorizedTotalCount: totalCount },
      });
      if (saved.count !== 1) throw new Error("Replacement provisioning attempt changed");
    });

    let providerCandidate: RazorpaySubscription | null = null;
    let adopted = false;
    const confirmedCreate = await getConfirmedBillingProviderResponse(organizationId, change.id, "CREATE");
    if (change.authorizedRazorpaySubscriptionId) {
      providerCandidate = await razorpay.fetchSubscription(change.authorizedRazorpaySubscriptionId);
      adopted = true;
    } else if (confirmedCreate && !razorpay.listSubscriptions) {
      providerCandidate = await razorpay.fetchSubscription(confirmedCreate.id);
      adopted = true;
    } else if (razorpay.listSubscriptions) {
      const matches: RazorpaySubscription[] = [];
      for (let skip = 0; ; skip += 100) {
        const page = await razorpay.listSubscriptions({ count: 100, skip });
        matches.push(...page.items.filter(candidate => isSameReplacementProvisioningIntent(candidate, providerIntent)));
        if (page.items.length < 100) break;
      }
      const liveMatches = matches
        .filter(candidate => isSameReplacementProvisioningIntent(candidate, providerIntent))
        .filter(candidate => !TERMINAL_PROVIDER_STATUSES.has(candidate.status.toLowerCase()))
        .sort((left, right) => (left.created_at ?? 0) - (right.created_at ?? 0));
      const ambiguousMatches = liveMatches.filter(candidate =>
        candidate.status.toLowerCase() !== "created"
        || candidate.paid_count !== 0
      );
      if (ambiguousMatches.length > 0 || liveMatches.length > 1) {
        throw new BillingManualReviewRequiredError(change.id,
          "Ambiguous or authorized replacement subscriptions require manual review");
      }
      providerCandidate = liveMatches[0] ?? null;
      adopted = providerCandidate != null;
    }

    if (!providerCandidate) {
      if (!allowCreate) throw new BillingManualReviewRequiredError(change.id,
        "Provider discovery does not confirm the earlier create; no new create was submitted");
      await billingTransaction(async tx => {
        await lockBillingCoordinator(tx, organizationId);
        const owner = await billingCoordinator(tx).findFirst({ where: {
          id: organizationId, billingMutationLeaseToken: leaseToken,
        } });
        if (!owner) throw new Error("Replacement provisioning lease was lost before dispatch");
        const admitted = await tx.organizationBillingChange.updateMany({
          where: { ...billingRecordScope(), id: change!.id, status: "PROCESSING", attemptCount: change!.attemptCount,
            processingStartedAt: change!.processingStartedAt, providerMutationAdmittedAt: null },
          data: { providerMutationAdmittedAt: now },
        });
        if (admitted.count !== 1) throw new BillingManualReviewRequiredError(change!.id,
          "An earlier replacement create may have been accepted; no second create was submitted");
        await billingCoordinator(tx).update({ where: { id: organizationId }, data: {
          billingMutationLeaseUntil: new Date(Date.now() + REPLACEMENT_PROVIDER_LEASE_MS),
        } });
        await recordBillingMutationAudit(tx, { changeId: change!.id, organizationId,
          organizationSubscriptionId: source.id, attemptCount: change!.attemptCount,
          outcome: "PROVIDER_MUTATION_ADMITTED" });
      });
      providerCandidate = await executeBillingProviderAction({ organizationId, change, leaseToken, purpose: "CREATE", command: { method: "createSubscription", args: [{
        plan_id: targetProviderPlanId,
        total_count: totalCount,
        quantity: targetQuantity,
        customer_notify: true,
        start_at: providerIntent.startAt,
        expire_by: providerIntent.expireBy,
        notes: {
          app: "lab_lords",
          billing_type: "saas_subscription_replacement",
          organization_id: change.organizationId,
          ...(change.agreementBranchId ? { branch_agreement_id: change.agreementBranchId } : {}),
          provider_mode: providerMode,
          billing_change_id: change.id,
          replacement_source_subscription_id: source.razorpaySubscriptionId,
          plan: targetPlanId,
        },
      }] } });
    }
    if (!isSameReplacementProvisioningIntent(providerCandidate, providerIntent)) {
      throw new Error("Razorpay replacement does not match the expected plan and branch quantity");
    }
    if (providerCandidate.status.toLowerCase() !== "created" || providerCandidate.paid_count !== 0) {
      throw new BillingManualReviewRequiredError(change.id, "Replacement authorization requires reconciliation");
    }
    // Bind the confirmed provider identity separately from local subscription
    // finalization, so a failed local write can reuse this exact provider row.
    await billingTransaction(async tx => {
      await lockBillingCoordinator(tx, organizationId);
      const owner = await billingCoordinator(tx).findFirst({ where: { id: organizationId, billingMutationLeaseToken: leaseToken } });
      if (!owner) throw new Error("Replacement provisioning lease was lost after dispatch");
      const bound = await tx.organizationBillingChange.updateMany({
        where: { ...billingRecordScope(), id: change!.id, status: "PROCESSING", attemptCount: change!.attemptCount,
          processingStartedAt: change!.processingStartedAt,
          OR: [{ authorizedRazorpaySubscriptionId: null }, { authorizedRazorpaySubscriptionId: providerCandidate!.id }] },
        data: { authorizedRazorpaySubscriptionId: providerCandidate!.id,
          providerMutationAdmittedAt: change!.providerMutationAdmittedAt ?? now },
      });
      if (bound.count !== 1) throw new Error("Replacement provider identity could not be retained");
    });

    const stored = await billingTransaction(async tx => {
        await lockBillingCoordinator(tx, change.organizationId);
        const leaseOwner = await billingCoordinator(tx).findFirst({
          where: { id: change.organizationId, billingMutationLeaseToken: leaseToken },
          select: { id: true },
        });
        if (!leaseOwner) throw new Error("Billing mutation lease was lost while saving replacement");
        await this.assertNoOpenReplacement(tx, change.organizationId, change.id);

        const current = await tx.organizationSubscription.findUnique({
          where: { ...billingRecordScope(), ...currentSlot(change.organizationId) },
        });
        if (current?.id !== source.id || current.razorpaySubscriptionId !== source.razorpaySubscriptionId) {
          throw new Error("Current subscription changed while replacement was being created");
        }
        const latestChange = await tx.organizationBillingChange.findUnique({ where: { ...billingRecordScope(), id: change.id } });
        if (!latestChange || latestChange.status !== "PROCESSING" || latestChange.replacementSubscriptionId) {
          throw new Error("Replacement billing change changed while provider subscription was being created");
        }
        if (latestChange.attemptCount !== change.attemptCount
          || latestChange.processingStartedAt?.getTime() !== change.processingStartedAt?.getTime()) {
          throw new Error("Replacement billing attempt changed while provider subscription was being created");
        }
        if (latestChange.authorizedRazorpaySubscriptionId != null
          && latestChange.authorizedRazorpaySubscriptionId !== providerCandidate!.id) {
          throw new Error("Replacement provider identity conflicts with the commercial authorization");
        }
        if (latestChange.authorizedRazorpaySubscriptionId == null) {
          const bound = await tx.organizationBillingChange.updateMany({
            where: {
              ...billingRecordScope(),
              id: change.id,
              status: "PROCESSING",
              attemptCount: change.attemptCount,
              processingStartedAt: change.processingStartedAt,
              authorizedRazorpaySubscriptionId: null,
            },
            data: { authorizedRazorpaySubscriptionId: providerCandidate!.id },
          });
          if (bound.count !== 1) {
            throw new Error("Replacement provider identity could not be bound to this attempt");
          }
        }

        const candidate = await tx.organizationSubscription.create({
          data: {
            ...billingRecordScope(),
            organizationId: change.organizationId,
            ...pendingSlot(change.organizationId),
            replacesSubscriptionId: source.id,
            providerMode,
            plan: targetPlanId,
            amount: targetAmount,
            amountSubunits: targetAmountSubunits,
            currency: targetCurrency,
            period: targetPeriod,
            interval: targetInterval,
            totalCount: providerCandidate!.total_count,
            quantity: targetQuantity,
            razorpayPlanId: targetProviderPlanId,
            razorpaySubscriptionId: providerCandidate!.id,
            razorpayCustomerId: providerCandidate!.customer_id ?? null,
            status: mapProviderStatus(providerCandidate!.status),
            providerStartAt: dateFromTimestamp(providerCandidate!.start_at) ?? effectiveAt,
            authorizationExpiresAt: dateFromTimestamp(providerCandidate!.expire_by) ?? undoCutoffAt,
            providerPaymentMethod: normalizeProviderPaymentMethod(providerCandidate!.payment_method),
            currentStart: dateFromTimestamp(providerCandidate!.current_start),
            currentEnd: dateFromTimestamp(providerCandidate!.current_end),
            chargeAt: dateFromTimestamp(providerCandidate!.charge_at),
            endedAt: dateFromTimestamp(providerCandidate!.ended_at),
            createdByUserId: change.createdByUserId,
          },
        });
        const updatedChange = await tx.organizationBillingChange.update({
          where: { ...billingRecordScope(), id: change.id },
          data: {
            replacementSubscriptionId: candidate.id,
            status: "AWAITING_PAYMENT",
            operationStatus: "CHECKOUT_OPEN",
            effectiveAt,
            undoCutoffAt,
            accessGraceEndsAt,
            confirmationDeadlineAt: undoCutoffAt,
            checkoutOpenedAt: now,
            processingStartedAt: null,
            lastError: null,
            failureCategory: null,
            failureCode: null,
            failedAt: null,
            resolvedAt: null,
          },
        });
        if (!allowCreate) {
          await recordBillingMutationAudit(tx, { changeId: change.id,
            organizationId: change.organizationId, organizationSubscriptionId: source.id,
            attemptCount: change.attemptCount, outcome: "PROVIDER_STATE_ADOPTED",
            providerSubscriptionId: providerCandidate!.id });
        }
        await releaseLease(tx, change.organizationId, leaseToken);
        await confirmReconciledBillingProviderAction(tx, { organizationId, identity: change.id,
          purpose: "CREATE", provider: providerCandidate! });
        return { change: updatedChange, subscription: candidate };
    });
    return { ...stored, adopted };
  }

  /**
   * Applies or revokes the temporary access attached to an authorized
   * replacement. Call this after a server-side provider refresh of the
   * candidate; it never changes the current subscription slot or its billing
   * facts.
   */
  static async syncAuthorizedAccess(
    changeId: string,
    now = new Date(),
    options: SyncAuthorizedAccessOptions = {}
  ) {
    return billingTransaction(async tx => {
      const initial = await tx.organizationBillingChange.findUnique({
        where: { ...billingRecordScope(), id: changeId },
        select: { organizationId: true },
      });
      if (!initial) throw new Error("Replacement billing change not found");
      await lockBillingCoordinator(tx, initial.organizationId);
      const change = await tx.organizationBillingChange.findUnique({
        where: { ...billingRecordScope(), id: changeId },
        include: {
          organizationSubscription: true,
          replacementSubscription: true,
          branch: true,
        },
      });
      const source = change?.organizationSubscription;
      const candidate = change?.replacementSubscription;
      if (!change || !source || !candidate) {
        throw new Error("Replacement billing change not found");
      }

      // Candidate evidence cannot resolve an in-flight or ambiguous source
      // cancellation. Its provider action has a separate durable admission.
      const cycleEndCancellationConfirmed = source.cancelAtCycleEnd
        && source.cancellationScheduledAt?.getTime() === change.effectiveAt?.getTime();
      // Immediate retirement has no cycle-end flag. Retain its completed
      // outcome only with terminal source state and this exact cancellation's
      // confirmation/recovery record; an admission alone stays unresolved.
      const immediateCancellationConfirmed = !source.cancelAtCycleEnd
        && source.cancellationRequestedAt != null && source.endedAt != null
        && ["CANCELLED", "COMPLETED", "EXPIRED"].includes(source.status)
        && Boolean(await tx.organizationBillingChangeAudit.findFirst({ where: {
          ...billingRecordScope(),
          organizationId: change.organizationId, changeId: change.id,
          change: { organizationSubscriptionId: source.id }, outcome: "PROVIDER_STATE_ADOPTED",
          failureCode: { in: ["SOURCE_CANCELLATION_CONFIRMED", "SOURCE_CANCELLATION_RECOVERED"] },
        } }));
      const sourceCancellationConfirmed = cycleEndCancellationConfirmed || immediateCancellationConfirmed;
      const sourceCancellationHeld = Boolean(change.failureCode?.startsWith("SOURCE_CANCELLATION_")
        || (!sourceCancellationConfirmed && await tx.organizationBillingChangeAudit.findFirst({ where: {
          ...billingRecordScope(),
          changeId: change.id, outcome: "PROVIDER_MUTATION_ADMITTED",
          failureCode: SOURCE_CANCELLATION_PROCESSING_CODE,
        } })));
      if (sourceCancellationHeld && change.status === "PROCESSING") {
        return { action: "NONE" as const, change, subscription: candidate };
      }

      let frozenIntent = null;
      try {
        frozenIntent = readCommercialIntentSnapshot(change, { requireBoundSubscription: true });
      } catch {
        // Missing or corrupt commercial evidence must never grant replacement access.
      }
      const exactIntentBound = Boolean(
        frozenIntent
        && (candidate.agreementBranchId ?? null) === (change.agreementBranchId ?? null)
        && (source.agreementBranchId ?? null) === (change.agreementBranchId ?? null)
        && candidate.confirmedCommercialIntentChangeId === change.id
        && frozenIntent.authorizedProviderMode === candidate.providerMode
        && frozenIntent.authorizedSourceRazorpaySubscriptionId
          === source.razorpaySubscriptionId
        && frozenIntent.authorizedRazorpaySubscriptionId
          === candidate.razorpaySubscriptionId
        && frozenIntent.authorizedPlan === candidate.plan
        && frozenIntent.authorizedQuantity === candidate.quantity
        && frozenIntent.authorizedRazorpayPlanId === candidate.razorpayPlanId
      );
      const targetPlan = frozenIntent?.authorizedPlan ?? source.plan;
      const targetQuantity = frozenIntent?.authorizedQuantity ?? source.quantity;
      const targetProviderPlanId = exactIntentBound
        ? frozenIntent!.authorizedRazorpayPlanId
        : null;
      const authorizationReady = exactIntentBound && isReplacementAuthorizationReady({
        providerStatus: candidate.status,
        paymentMethod: candidate.providerPaymentMethod,
        providerPlanId: candidate.razorpayPlanId,
        providerQuantity: candidate.quantity,
        targetPlanId: targetProviderPlanId ?? "",
        targetQuantity,
      });
      let decisionChange = change;
      const exactManualReviewResolution = authorizationReady
        && !sourceCancellationHeld
        && options.resolveManualReview === true
        && change.status === "FAILED"
        && change.operationStatus === "FAILED"
        && change.failureCategory === "MANUAL_REVIEW_REQUIRED";
      if (exactManualReviewResolution) {
        const resolved = await tx.organizationBillingChange.updateMany({
          where: {
            ...billingRecordScope(),
            id: change.id,
            replacementSubscriptionId: candidate.id,
            status: "FAILED",
            operationStatus: "FAILED",
            failureCategory: "MANUAL_REVIEW_REQUIRED",
            failureCode: change.failureCode,
            attemptCount: change.attemptCount,
            updatedAt: change.updatedAt,
          },
          data: {
            status: "SCHEDULED",
            operationStatus: "SCHEDULED",
            providerConfirmedAt: change.providerConfirmedAt ?? now,
            failureCategory: null,
            failureCode: null,
            lastError: null,
            failedAt: null,
            resolvedAt: null,
          },
        });
        if (resolved.count !== 1) {
          const latest = await tx.organizationBillingChange.findUniqueOrThrow({
            where: { ...billingRecordScope(), id: change.id },
            include: {
              organizationSubscription: true,
              replacementSubscription: true,
              branch: true,
            },
          });
          return { action: "NONE" as const, change: latest, subscription: candidate };
        }
        await recordBillingMutationAudit(tx, {
          changeId: change.id,
          organizationId: change.organizationId,
          organizationSubscriptionId: change.organizationSubscriptionId,
          attemptCount: change.attemptCount,
          outcome: "PROVIDER_STATE_ADOPTED",
        });
        decisionChange = await tx.organizationBillingChange.findUniqueOrThrow({
          where: { ...billingRecordScope(), id: change.id },
          include: {
            organizationSubscription: true,
            replacementSubscription: true,
            branch: true,
          },
        });
      } else if (authorizationReady && !sourceCancellationHeld
        && !["FAILED", "UNDONE", "SUPERSEDED", "APPLIED"].includes(change.status)
        && change.operationStatus !== "SCHEDULED") {
        decisionChange = await tx.organizationBillingChange.update({
          where: { ...billingRecordScope(), id: change.id },
          data: {
            status: "SCHEDULED",
            operationStatus: "SCHEDULED",
            providerConfirmedAt: change.providerConfirmedAt ?? now,
            failureCategory: null,
            failureCode: null,
            lastError: null,
          },
          include: {
            organizationSubscription: true,
            replacementSubscription: true,
            branch: true,
          },
        });
      }
      const action = getReplacementAccessAction({
        changeType: decisionChange.type,
        changeStatus: decisionChange.status,
        failureCategory: sourceCancellationHeld ? "MANUAL_REVIEW_REQUIRED" : decisionChange.failureCategory,
        sourcePlan: source.plan,
        sourceQuantity: source.quantity,
        targetPlan,
        targetQuantity,
        candidatePlan: candidate.plan,
        candidateQuantity: candidate.quantity,
        candidateStatus: candidate.status,
        candidatePaymentMethod: candidate.providerPaymentMethod,
        candidateProviderPlanId: candidate.razorpayPlanId,
        targetProviderPlanId,
        accessGrantedAt: decisionChange.accessGrantedAt,
        accessRevokedAt: decisionChange.accessRevokedAt,
        effectiveAt: decisionChange.effectiveAt,
        accessGraceEndsAt: decisionChange.accessGraceEndsAt,
        now,
      });

      if (action === "NONE") return { action, change: decisionChange, subscription: candidate };

      if (action === "GRANT") {
        // An independent plan update has an agreementBranchId and no operational
        // branchId. It never activates, archives or changes the branch's trial.
        if (!change.agreementBranchId && ["TRIAL_SUBSCRIPTION_UPDATE", "QUANTITY_INCREASE", "BRANCH_REACTIVATION"].includes(change.type)
          && (!change.branch || change.branch.billingStatus !== "PENDING_ACTIVATION")) {
          return { action: "NONE" as const, change, subscription: candidate };
        }
        const granted = await tx.organizationBillingChange.updateMany({
          where: { ...billingRecordScope(), id: change.id, accessGrantedAt: null, accessRevokedAt: null },
          data: { accessGrantedAt: now },
        });
        if (granted.count === 0) {
          const latest = await tx.organizationBillingChange.findUniqueOrThrow({ where: { ...billingRecordScope(), id: change.id } });
          return { action: "NONE" as const, change: latest, subscription: candidate };
        }
        if (change.branch && ["TRIAL_SUBSCRIPTION_UPDATE", "QUANTITY_INCREASE"].includes(change.type)) {
          await tx.branch.update({
            where: { id: change.branch.id },
            data: { billingStatus: "ACTIVE", billingActivatedAt: now, billingArchivedAt: null },
          });
        }
        if (change.branch && change.type === "BRANCH_REACTIVATION") {
          await tx.branch.update({
            where: { id: change.branch.id },
            data: {
              billingStatus: "ACTIVE",
              billingActivatedAt: now,
              billingArchivedAt: null,
            },
          });
        }
        const updated = await tx.organizationBillingChange.findUniqueOrThrow({ where: { ...billingRecordScope(), id: change.id } });
        return { action, change: updated, subscription: candidate };
      }

      const revoked = await tx.organizationBillingChange.updateMany({
        where: { ...billingRecordScope(), id: change.id, accessGrantedAt: { not: null }, accessRevokedAt: null },
        data: { accessRevokedAt: now },
      });
      if (revoked.count > 0 && change.branch?.billingStatus === "ACTIVE") {
        if (["TRIAL_SUBSCRIPTION_UPDATE", "QUANTITY_INCREASE"].includes(change.type)) {
          await tx.branch.update({
            where: { id: change.branch.id },
            data: { billingStatus: "PENDING_ACTIVATION", billingActivatedAt: null },
          });
        }
        if (change.type === "BRANCH_REACTIVATION") {
          await tx.branch.update({
            where: { id: change.branch.id },
            data: { billingStatus: "ARCHIVED", billingArchivedAt: now },
          });
        }
      }
      const updated = await tx.organizationBillingChange.findUniqueOrThrow({ where: { ...billingRecordScope(), id: change.id } });
      return { action, change: updated, subscription: candidate };
    });
  }

  /** Terminalizes Checkout and gives candidate cancellation one fenced attempt. */
  static async failReplacementCheckout(
    changeId: string,
    event: "ABANDONED" | "DECLINED" | "FAILED",
    now = new Date(),
    reason?: string,
    options: { expectedFailureCode?: string } = {}
  ) {
    const snapshot = await prisma.organizationBillingChange.findUnique({
      where: { ...billingRecordScope(), id: changeId },
      select: { organizationId: true },
    });
    if (!snapshot) throw new Error("Replacement billing change not found");
    assertRazorpayBillingWritesEnabled();
    const leaseToken = crypto.randomUUID();
    const claimed = await billingTransaction(async tx => {
      await lockBillingCoordinator(tx, snapshot.organizationId);
      const organization = await billingCoordinator(tx).findUniqueOrThrow({
        where: { id: snapshot.organizationId },
        select: { billingMutationLeaseToken: true, billingMutationLeaseUntil: true },
      });
      const change = await tx.organizationBillingChange.findUnique({
        where: { ...billingRecordScope(), id: changeId },
        include: {
          organizationSubscription: true,
          replacementSubscription: true,
          branch: true,
        },
      });
      const candidate = change?.replacementSubscription;
      if (!change || !candidate) throw new Error("Replacement billing change not found");
      if (options.expectedFailureCode && change.failureCode !== options.expectedFailureCode) {
        throw new BillingChangeInProgressError(
          change.id,
          "Replacement cancellation state changed before its safe retry"
        );
      }
      const retryIntent = candidateCancellationRetryIntent(change.failureCode);
      if (retryIntent && retryIntent !== "FAILURE") {
        throw new BillingChangeInProgressError(
          change.id,
          "Replacement undo cancellation must retain its original branch disposition"
        );
      }
      if (change.operationStatus === "APPLIED") {
        return { change, candidate, cancelCandidate: false };
      }
      if (change.status === "PROCESSING") {
        throw new BillingChangeInProgressError(change.id, "Replacement candidate cancellation is processing");
      }
      if (change.failureCategory === "MANUAL_REVIEW_REQUIRED"
        || isCandidateCancellationReconciliationCode(change.failureCode)) {
        throw new BillingManualReviewRequiredError(
          change.id,
          "Replacement candidate cancellation must be reconciled before any later mutation"
        );
      }

      const terminalStatus = event === "ABANDONED" ? "UNDONE" as const : "FAILED" as const;
      const alreadyTerminal = ["FAILED", "UNDONE", "SUPERSEDED"].includes(change.status);
      const revokeAccess = Boolean(change.accessGrantedAt && !change.accessRevokedAt);
      const candidateAlreadyArchived = !isPendingSlot(candidate, change.organizationId);
      const candidateAlreadyTerminal = TERMINAL_PROVIDER_STATUSES.has(candidate.status.toLowerCase());
      const cancellationPending = !candidateAlreadyArchived && !candidateAlreadyTerminal;
      const sourceCancellationCommitted = Boolean(
        change.organizationSubscription?.cancelAtCycleEnd
        || change.organizationSubscription?.cancellationScheduledAt
      );
      if (cancellationPending && (organization.billingMutationLeaseToken
        || (organization.billingMutationLeaseUntil && organization.billingMutationLeaseUntil > now))) {
        throw new BillingChangeInProgressError(change.id, "Another billing operation is still processing");
      }
      const failureCategory = sourceCancellationCommitted
        ? "MANUAL_REVIEW_REQUIRED" as const
        : event === "ABANDONED"
          ? "CHECKOUT_ABANDONED" as const
          : "PROVIDER_AUTHORIZATION_FAILED" as const;
      const lastError = sourceCancellationCommitted
        ? "The replacement failed after source cancellation was scheduled; manual recovery is required"
        : reason ?? (event === "ABANDONED"
          ? "Replacement checkout was closed before mandate authorization"
          : "Replacement mandate authorization failed");
      const processingStartedAt = cancellationPending ? now : null;
      const attemptCount = cancellationPending ? change.attemptCount + 1 : change.attemptCount;
      await tx.organizationBillingChange.update({
        where: { ...billingRecordScope(), id: change.id },
        data: {
          status: cancellationPending ? "PROCESSING" : terminalStatus,
          operationStatus: event,
          failureCategory,
          failureCode: cancellationPending ? CANDIDATE_CANCELLATION_PROCESSING_CODE : null,
          lastError,
          abandonedAt: event === "ABANDONED" ? (change.abandonedAt ?? now) : undefined,
          undoneAt: !cancellationPending && event === "ABANDONED" ? (change.undoneAt ?? now) : undefined,
          declinedAt: event === "DECLINED" ? (change.declinedAt ?? now) : undefined,
          failedAt: event === "ABANDONED" ? undefined : (change.failedAt ?? now),
          resolvedAt: cancellationPending || sourceCancellationCommitted ? null : now,
          accessRevokedAt: revokeAccess ? now : undefined,
          attemptCount,
          processingStartedAt,
        },
      });
      if (revokeAccess && change.branch?.billingStatus === "ACTIVE") {
        if (["TRIAL_SUBSCRIPTION_UPDATE", "QUANTITY_INCREASE"].includes(change.type)) {
          await tx.branch.update({
            where: { id: change.branch.id },
            data: { billingStatus: "PENDING_ACTIVATION", billingActivatedAt: null },
          });
        }
        if (change.type === "BRANCH_REACTIVATION") {
          await tx.branch.update({
            where: { id: change.branch.id },
            data: { billingStatus: "ARCHIVED", billingArchivedAt: now },
          });
        }
      }
      let updated = alreadyTerminal && !revokeAccess
        && !cancellationPending
          ? change
          : await tx.organizationBillingChange.findUniqueOrThrow({ where: { ...billingRecordScope(), id: change.id } });
      if (!candidateAlreadyArchived && candidateAlreadyTerminal) {
        await tx.organizationSubscription.update({
          where: { ...billingRecordScope(), id: candidate.id },
          data: {
            pendingReplacementOrganizationId: null, pendingAgreementBranchId: null,
            cancelledAt: candidate.cancelledAt ?? now,
            endedAt: candidate.endedAt ?? now,
          },
        });
        updated = await tx.organizationBillingChange.update({
          where: { ...billingRecordScope(), id: change.id },
          data: { failureCode: null, processingStartedAt: null },
        });
      }
      if (cancellationPending) {
        await billingCoordinator(tx).update({
          where: { id: change.organizationId },
          data: {
            billingMutationLeaseToken: leaseToken,
            billingMutationLeaseUntil: new Date(now.getTime() + REPLACEMENT_PROVIDER_LEASE_MS),
          },
        });
      }
      return {
        change: updated,
        candidate,
        cancelCandidate: !candidateAlreadyArchived && !candidateAlreadyTerminal,
      };
    });

    if (!claimed.cancelCandidate) return claimed.change;
    const processingCode = CANDIDATE_CANCELLATION_PROCESSING_CODE;
    try {
      const cancelled = await executeBillingProviderAction({ organizationId: claimed.change.organizationId, change: claimed.change, leaseToken, purpose: "CANCEL_CANDIDATE", command: { method: "cancelSubscription", args: [claimed.candidate.razorpaySubscriptionId, { cancel_at_cycle_end: false }] } });
      assertTerminalCandidateCancellationResponse(cancelled, claimed.candidate);
      return await billingTransaction(async tx => {
        await lockBillingCoordinator(tx, claimed.change.organizationId);
        const organization = await billingCoordinator(tx).findUniqueOrThrow({
          where: { id: claimed.change.organizationId },
          select: { billingMutationLeaseToken: true },
        });
        if (organization.billingMutationLeaseToken !== leaseToken) {
          throw new Error("Replacement cancellation lease was lost before finalization");
        }
        const latest = await tx.organizationBillingChange.findUnique({
          where: { ...billingRecordScope(), id: changeId },
          include: { organizationSubscription: true, replacementSubscription: true },
        }) as ReplacementCancellationChange | null;
        if (!latest?.replacementSubscription
          || latest.replacementSubscription.id !== claimed.candidate.id) {
          throw new Error("Replacement changed before candidate cancellation finalized");
        }
        const finalized = await finalizeCandidateCancellation(tx, {
          change: latest,
          provider: cancelled,
          intent: "FAILURE",
          now,
          expectedWhere: {
            status: "PROCESSING",
            attemptCount: claimed.change.attemptCount,
            processingStartedAt: claimed.change.processingStartedAt,
            failureCode: processingCode,
          },
        });
        await releaseLease(tx, claimed.change.organizationId, leaseToken);
        return finalized;
      });
    } catch (error) {
      if (isDefinitelyRejectedProviderError(error)) {
        await finalizeRejectedCandidateCancellationAttempt({
          change: claimed.change,
          leaseToken,
          processingCode,
          rejectedCode: CANDIDATE_CANCELLATION_PROVIDER_REJECTED_CODE,
          error,
          now,
        });
        throw error;
      }
      const quarantined = await quarantineCandidateCancellationAttempt({
        change: claimed.change,
        leaseToken,
        processingCode,
        outcomeUnknownCode: CANDIDATE_CANCELLATION_OUTCOME_UNKNOWN_CODE,
        error,
        now,
      });
      if (quarantined.failureCategory === "MANUAL_REVIEW_REQUIRED") {
        throw new BillingManualReviewRequiredError(quarantined.id);
      }
      throw error;
    }
  }

  static async scheduleSourceCancellation(changeId: string, now = new Date()) {
    const snapshot = await prisma.organizationBillingChange.findUnique({
      where: { ...billingRecordScope(), id: changeId },
      include: { organizationSubscription: true, replacementSubscription: true },
    });
    if (!snapshot?.organizationSubscription) {
      throw new Error("Replacement source subscription not found");
    }
    assertRazorpayBillingWritesEnabled();
    // The source boundary may have advanced since the candidate was created.
    // Fetch provider truth immediately before the cancellation decision.
    await BillingReconciliationService.reconcileProviderSubscription(
      snapshot.organizationSubscription.razorpaySubscriptionId,
      { now }
    );
    if (!snapshot.replacementSubscription) throw new BillingReplacementNotReadyError();
    const candidateEvidence = await BillingReconciliationService.reconcileProviderSubscription(
      snapshot.replacementSubscription.razorpaySubscriptionId,
      { now, commercialIntentChangeId: snapshot.id, paymentId: snapshot.providerPaymentId }
    );

    const leaseToken = crypto.randomUUID();
    const claim = await billingTransaction(async tx => {
      const initial = await tx.organizationBillingChange.findUnique({
        where: { ...billingRecordScope(), id: changeId },
        select: { organizationId: true },
      });
      if (!initial) throw new Error("Replacement billing change not found");
      await lockBillingCoordinator(tx, initial.organizationId);
      const organization = await billingCoordinator(tx).findUniqueOrThrow({
        where: { id: initial.organizationId },
        select: { billingMutationLeaseToken: true },
      });
      if (organization.billingMutationLeaseToken) {
        throw new Error("Another billing operation is still processing; retry shortly");
      }
      const change = await tx.organizationBillingChange.findUnique({
        where: { ...billingRecordScope(), id: changeId },
        include: { organizationSubscription: { include: { billingOffer: true } }, replacementSubscription: true },
      });
      const source = change?.organizationSubscription;
      const candidate = change?.replacementSubscription;
      if (!change || !source || !candidate) throw new Error("Replacement billing change not found");
      if (["FAILED", "UNDONE", "SUPERSEDED"].includes(change.status) || change.accessRevokedAt) {
        return { skipped: "REPLACEMENT_TERMINAL" as const };
      }
      if (["CANCELLED", "COMPLETED", "EXPIRED"].includes(source.status)) {
        return { skipped: "SOURCE_ALREADY_ENDED" as const };
      }
      if (source.cancelAtCycleEnd
        && source.cancellationScheduledAt
        && change.effectiveAt
        && source.cancellationScheduledAt.getTime() === change.effectiveAt.getTime()) {
        return { skipped: "ALREADY_SCHEDULED" as const };
      }
      // The immutable admission survives lifecycle projections and error-code
      // changes made by concurrent reconciliation. Never infer safe replay.
      if (await tx.organizationBillingChangeAudit.findFirst({ where: {
        ...billingRecordScope(),
        changeId: change.id, outcome: "PROVIDER_MUTATION_ADMITTED",
        failureCode: SOURCE_CANCELLATION_PROCESSING_CODE,
      } })) {
        return { skipped: "MANUAL_REVIEW_REQUIRED" as const };
      }
      if (!change.undoCutoffAt || now < change.undoCutoffAt) {
        return { skipped: "UNDO_WINDOW_OPEN" as const };
      }
      if (!change.effectiveAt) throw new Error("Replacement effective date is missing");
      if (now >= change.effectiveAt) {
        const revokeAccess = Boolean(change.accessGrantedAt && !change.accessRevokedAt);
        await tx.organizationBillingChange.update({
          where: { ...billingRecordScope(), id: change.id },
          data: {
            status: "FAILED",
            operationStatus: "FAILED",
            failureCategory: "MANUAL_REVIEW_REQUIRED",
            lastError: "Source cancellation was not submitted before the replacement effective date",
            failedAt: now,
            accessRevokedAt: revokeAccess ? now : undefined,
          },
        });
        if (revokeAccess && change.branchId) {
          if (["TRIAL_SUBSCRIPTION_UPDATE", "QUANTITY_INCREASE"].includes(change.type)) {
            await tx.branch.updateMany({
              where: { id: change.branchId, billingStatus: "ACTIVE" },
              data: { billingStatus: "PENDING_ACTIVATION", billingActivatedAt: null },
            });
          }
          if (change.type === "BRANCH_REACTIVATION") {
            await tx.branch.updateMany({
              where: { id: change.branchId, billingStatus: "ACTIVE" },
              data: { billingStatus: "ARCHIVED", billingArchivedAt: now },
            });
          }
        }
        return { skipped: "MANUAL_REVIEW_REQUIRED" as const };
      }
      const targetPlan = change.toPlan ?? source.plan;
      const targetQuantity = change.toQuantity ?? source.quantity;
      const frozen = readCommercialIntentSnapshot(change, { requireBoundSubscription: true });
      if (!["AUTHORIZATION_ONLY", "EXACT_SETTLEMENT"].includes(candidateEvidence.evidenceKind)
        || candidateEvidence.subscription.id !== candidate.id
        || candidateEvidence.subscription.updatedAt.getTime() !== candidate.updatedAt.getTime()
        || frozen.authorizedProviderMode !== candidate.providerMode
        || frozen.authorizedSourceRazorpaySubscriptionId !== source.razorpaySubscriptionId
        || frozen.authorizedRazorpaySubscriptionId !== candidate.razorpaySubscriptionId
        || candidate.plan !== targetPlan || !isReplacementAuthorizationReady({
        providerStatus: candidate.status,
        paymentMethod: candidate.providerPaymentMethod,
        providerPlanId: candidate.razorpayPlanId,
        providerQuantity: candidate.quantity,
        targetPlanId: frozen.authorizedRazorpayPlanId,
        targetQuantity,
      })) throw new BillingReplacementNotReadyError();
      // No paid-cycle boundary means cycle-end cancellation cannot protect the
      // first charge. Admit the separate proof below, and quarantine uncertainty
      // instead of leaving an authorized second mandate silently waiting.
      const cancelImmediately = source.currentEnd == null;
      if (!cancelImmediately
        && (!source.currentEnd || source.currentEnd.getTime() !== change.effectiveAt.getTime())) {
        return { skipped: "SOURCE_BOUNDARY_NOT_REACHED" as const };
      }
      if (!isCurrentSlot(source, change.organizationId)
        || !isPendingSlot(candidate, change.organizationId)) {
        throw new Error("Replacement slots changed before source cancellation");
      }
      await billingCoordinator(tx).update({
        where: { id: change.organizationId },
        data: {
          billingMutationLeaseToken: leaseToken,
          billingMutationLeaseUntil: new Date(now.getTime() + REPLACEMENT_PROVIDER_LEASE_MS),
        },
      });
      const admitted = await tx.organizationBillingChange.update({ where: { ...billingRecordScope(), id: change.id }, data: {
        status: "PROCESSING", processingStartedAt: now, attemptCount: { increment: 1 },
        failureCode: SOURCE_CANCELLATION_PROCESSING_CODE, failureCategory: null, resolvedAt: null,
      } });
      await recordBillingMutationAudit(tx, { changeId: change.id, organizationId: change.organizationId,
        organizationSubscriptionId: source.id, attemptCount: admitted.attemptCount,
        outcome: "PROVIDER_MUTATION_ADMITTED", failureCode: SOURCE_CANCELLATION_PROCESSING_CODE });
      return { skipped: null, change: admitted, source, candidate, cancelImmediately };
    });
    if (claim.skipped) {
      return {
        scheduled: ["SOURCE_ALREADY_ENDED", "ALREADY_SCHEDULED"].includes(claim.skipped),
        reason: claim.skipped,
      };
    }

    try {
      if (claim.cancelImmediately) {
        if (claim.source.status !== "AUTHENTICATED"
          || claim.candidate.providerStartAt?.getTime() !== claim.change.effectiveAt!.getTime()
          || claim.change.authorizedProviderStartAt?.getTime() !== claim.change.effectiveAt!.getTime()
          || claim.source.razorpayPlanId !== claim.change.authorizedSourceRazorpayPlanId
          || claim.source.providerMode !== claim.candidate.providerMode) {
          throw new BillingManualReviewRequiredError(changeId, "The original and replacement mandates do not share the verified first-charge boundary");
        }
        await readUnchargedPreStartSource({ changeId, source: claim.source,
          effectiveAt: claim.change.effectiveAt!, offerId: claim.source.billingOffer?.razorpayOfferId ?? null, now });
        await billingTransaction(async tx => {
          await lockBillingCoordinator(tx, claim.change.organizationId);
          const owner = await billingCoordinator(tx).findFirst({ where: {
            id: claim.change.organizationId, billingMutationLeaseToken: leaseToken,
          } });
          const latest = await tx.organizationBillingChange.findFirst({ where: {
            ...billingRecordScope(),
            id: changeId, status: "PROCESSING", attemptCount: claim.change.attemptCount,
            processingStartedAt: claim.change.processingStartedAt, failureCode: SOURCE_CANCELLATION_PROCESSING_CODE,
          }, include: { organizationSubscription: true, replacementSubscription: true } });
          const source = latest?.organizationSubscription;
          const candidate = latest?.replacementSubscription;
          const invoice = await tx.organizationSubscriptionInvoice.findFirst({ where: {
            ...billingRecordScope(),
            organizationId: claim.change.organizationId, OR: [
              { organizationSubscriptionId: claim.source.id },
              { razorpaySubscriptionId: claim.source.razorpaySubscriptionId },
            ],
          }, select: { id: true } });
          if (!owner || !source || !candidate || invoice || source.status !== "AUTHENTICATED"
            || !isCurrentSlot(source, claim.change.organizationId)
            || !isPendingSlot(candidate, claim.change.organizationId)
            || source.updatedAt.getTime() !== claim.source.updatedAt.getTime()
            || candidate.updatedAt.getTime() !== claim.candidate.updatedAt.getTime()
            || !isUnpaidPreStartSource(source, claim.change.effectiveAt!)) {
            throw new BillingManualReviewRequiredError(changeId, "Replacement state changed before retiring the original mandate");
          }
        });
      }
      const provider = await executeBillingProviderAction({ organizationId: claim.change.organizationId, change: claim.change, leaseToken, purpose: "CANCEL_SOURCE", command: { method: "cancelSubscription", args: [claim.source.razorpaySubscriptionId, { cancel_at_cycle_end: !claim.cancelImmediately }] } });
      if (provider.id !== claim.source.razorpaySubscriptionId) {
        throw new Error("Razorpay source mismatch while scheduling replacement cutover");
      }
      const providerStatus = provider.status.toLowerCase();
      const providerScheduledAt = dateFromTimestamp(provider.change_scheduled_at);
      const providerEnded = TERMINAL_PROVIDER_STATUSES.has(providerStatus);
      if (claim.cancelImmediately && (!providerEnded || provider.entity !== "subscription"
        || provider.plan_id !== claim.source.razorpayPlanId || provider.quantity !== claim.source.quantity
        || provider.total_count !== claim.source.totalCount || provider.paid_count !== 0
        || provider.current_start != null || provider.current_end != null
        || (provider.offer_id ?? null) !== (claim.source.billingOffer?.razorpayOfferId ?? null)
        || dateFromTimestamp(provider.start_at)?.getTime() !== claim.change.effectiveAt!.getTime())) {
        throw new Error("Razorpay did not confirm immediate retirement of the uncharged source mandate");
      }
      if (!providerEnded && (
        provider.has_scheduled_changes !== true
        || !providerScheduledAt
        || providerScheduledAt.getTime() !== claim.change.effectiveAt!.getTime()
      )) {
        throw new Error("Razorpay did not confirm the expected cycle-end source cancellation");
      }
      await billingTransaction(async tx => {
        await lockBillingCoordinator(tx, claim.change.organizationId);
        const owner = await billingCoordinator(tx).findFirst({ where: {
          id: claim.change.organizationId, billingMutationLeaseToken: leaseToken,
        } });
        const attempt = await tx.organizationBillingChange.findFirst({ where: {
          ...billingRecordScope(),
          id: changeId, status: "PROCESSING", attemptCount: claim.change.attemptCount,
          processingStartedAt: claim.change.processingStartedAt, failureCode: SOURCE_CANCELLATION_PROCESSING_CODE,
        } });
        if (!owner || !attempt) throw new Error("Source cancellation attempt changed before confirmation");
        await recordBillingMutationAudit(tx, { changeId, organizationId: claim.change.organizationId,
          organizationSubscriptionId: claim.source.id, attemptCount: claim.change.attemptCount,
          outcome: "PROVIDER_STATE_ADOPTED", failureCode: "SOURCE_CANCELLATION_CONFIRMED",
          providerSubscriptionId: provider.id });
      });
      await billingTransaction(async tx => {
        await lockBillingCoordinator(tx, claim.change.organizationId);
        const organization = await billingCoordinator(tx).findUniqueOrThrow({
          where: { id: claim.change.organizationId },
          select: { billingMutationLeaseToken: true },
        });
        if (organization.billingMutationLeaseToken !== leaseToken) {
          throw new Error("Billing mutation lease was lost during replacement cutover");
        }
        const latest = await tx.organizationBillingChange.findUnique({
          where: { ...billingRecordScope(), id: changeId },
          include: { organizationSubscription: true, replacementSubscription: true },
        });
        if (!latest?.organizationSubscription || !latest.replacementSubscription
          || latest.organizationSubscription.id !== claim.source.id
          || latest.replacementSubscription.id !== claim.candidate.id
          || latest.status !== "PROCESSING"
          || latest.failureCode !== SOURCE_CANCELLATION_PROCESSING_CODE
          || latest.attemptCount !== claim.change.attemptCount
          || latest.processingStartedAt?.getTime() !== claim.change.processingStartedAt?.getTime()) {
          throw new Error("Replacement changed during source cancellation");
        }
        await tx.organizationSubscription.update({
          where: { ...billingRecordScope(), id: claim.source.id },
          data: {
            cancelAtCycleEnd: !claim.cancelImmediately,
            cancellationRequestedAt: now,
            cancellationScheduledAt: claim.cancelImmediately ? null : providerScheduledAt ?? claim.change.effectiveAt,
            lastReconciledAt: now,
            ...(claim.cancelImmediately ? {
              status: mapProviderStatus(provider.status), endedAt: dateFromTimestamp(provider.ended_at) ?? now,
            } : {}),
          },
        });
        await tx.organizationBillingChange.update({
          where: { ...billingRecordScope(), id: claim.change.id },
          data: { status: "SCHEDULED", operationStatus: "SCHEDULED", providerConfirmedAt: now,
            failureCode: null, failureCategory: null, processingStartedAt: null },
        });
        await releaseLease(tx, claim.change.organizationId, leaseToken);
      });
      return { scheduled: true, reason: null };
    } catch (error) {
      await quarantineCandidateCancellationAttempt({
        change: claim.change, leaseToken, processingCode: SOURCE_CANCELLATION_PROCESSING_CODE,
        outcomeUnknownCode: "SOURCE_CANCELLATION_OUTCOME_UNKNOWN", error, now,
      });
      throw error;
    }
  }

  static async promoteIfReady(changeId: string, now = new Date()) {
    return billingTransaction(async tx => {
      const initial = await tx.organizationBillingChange.findUnique({
        where: { ...billingRecordScope(), id: changeId },
        select: { organizationId: true },
      });
      if (!initial) throw new Error("Replacement billing change not found");
      await lockBillingCoordinator(tx, initial.organizationId);
      const change = await tx.organizationBillingChange.findUnique({
        where: { ...billingRecordScope(), id: changeId },
        include: { organizationSubscription: true, replacementSubscription: true },
      });
      const source = change?.organizationSubscription;
      const candidate = change?.replacementSubscription;
      if (!change || !source || !candidate) throw new Error("Replacement billing change not found");
      if (change.status === "APPLIED") return { promoted: true, change, subscription: candidate };
      if (["FAILED", "UNDONE", "SUPERSEDED"].includes(change.status)) {
        return { promoted: false, manualReview: false, change, subscription: candidate };
      }
      const organization = await billingCoordinator(tx).findUniqueOrThrow({
        where: { id: change.organizationId },
        select: { billingMutationLeaseToken: true },
      });
      if (organization.billingMutationLeaseToken) {
        return {
          promoted: false,
          manualReview: false,
          deferredByLease: true,
          change,
          subscription: candidate,
        };
      }

      const failPromotion = async (message: string) => {
        const revokeAccess = Boolean(change.accessGrantedAt && !change.accessRevokedAt);
        const failed = await tx.organizationBillingChange.update({
          where: { ...billingRecordScope(), id: change.id },
          data: {
            status: "FAILED",
            operationStatus: "FAILED",
            failureCategory: "MANUAL_REVIEW_REQUIRED",
            failureCode: "REPLACEMENT_COMMERCIAL_EVIDENCE_INVALID",
            lastError: message,
            failedAt: now,
            accessRevokedAt: revokeAccess ? now : undefined,
          },
        });
        if (revokeAccess && change.branchId) {
          if (["TRIAL_SUBSCRIPTION_UPDATE", "QUANTITY_INCREASE"].includes(change.type)) {
            await tx.branch.updateMany({
              where: { id: change.branchId, billingStatus: "ACTIVE" },
              data: { billingStatus: "PENDING_ACTIVATION", billingActivatedAt: null },
            });
          }
          if (change.type === "BRANCH_REACTIVATION") {
            await tx.branch.updateMany({
              where: { id: change.branchId, billingStatus: "ACTIVE" },
              data: { billingStatus: "ARCHIVED", billingArchivedAt: now },
            });
          }
        }
        return { promoted: false, manualReview: true, change: failed, subscription: candidate };
      };

      let frozenIntent;
      try {
        frozenIntent = readCommercialIntentSnapshot(change, { requireBoundSubscription: true });
      } catch {
        return failPromotion("Replacement commercial authorization is missing or invalid");
      }
      const paidLooking = Boolean(
        candidate.paidThrough
        && candidate.lastConfirmedInvoiceId
        && candidate.lastConfirmedPaymentId
        && candidate.currentStart
        && candidate.currentEnd
        && candidate.currentStart <= now
        && candidate.currentEnd > now
        && candidate.paidThrough.getTime() >= candidate.currentEnd.getTime()
      );
      const invoiceEvidence = candidate.lastConfirmedInvoiceId
        ? await tx.organizationSubscriptionInvoice.findUnique({
            where: { ...billingRecordScope(), razorpayInvoiceId: candidate.lastConfirmedInvoiceId },
          })
        : null;
      const exactCommercialTuple = candidate.confirmedCommercialIntentChangeId === change.id
        && frozenIntent.authorizedProviderMode === candidate.providerMode
        && frozenIntent.authorizedSourceRazorpaySubscriptionId === source.razorpaySubscriptionId
        && frozenIntent.authorizedRazorpaySubscriptionId === candidate.razorpaySubscriptionId
        && frozenIntent.authorizedRazorpayPlanId === candidate.razorpayPlanId
        && frozenIntent.authorizedPlan === candidate.plan
        && frozenIntent.authorizedQuantity === candidate.quantity;
      const exactInvoiceEvidence = Boolean(
        invoiceEvidence
        && invoiceEvidence.commercialEvidenceVersion === 1
        && invoiceEvidence.commercialIntentChangeId === change.id
        && invoiceEvidence.organizationSubscriptionId === candidate.id
        && invoiceEvidence.providerMode === candidate.providerMode
        && invoiceEvidence.razorpaySubscriptionId === candidate.razorpaySubscriptionId
        && invoiceEvidence.razorpayPlanId === candidate.razorpayPlanId
        && invoiceEvidence.providerQuantity === candidate.quantity
        && invoiceEvidence.razorpayOfferId === frozenIntent.authorizedRazorpayOfferId
        && invoiceEvidence.razorpayPaymentId === candidate.lastConfirmedPaymentId
        && invoiceEvidence.paymentStatus?.toLowerCase() === "captured"
        && invoiceEvidence.paymentCaptured === true
        && invoiceEvidence.periodEnd?.getTime() === candidate.currentEnd?.getTime()
        && invoiceEvidence.periodEnd?.getTime() === candidate.paidThrough?.getTime()
      );
      const hasPaidPeriod = paidLooking && exactCommercialTuple && exactInvoiceEvidence;

      if (paidLooking && !hasPaidPeriod) {
        return failPromotion("Replacement paid state lacks exact linked commercial evidence");
      }

      if (hasPaidPeriod && !["CANCELLED", "COMPLETED", "EXPIRED"].includes(source.status)) {
        return failPromotion("Both source and replacement may have charged during cutover");
      }

      const ready = isReplacementPromotionReady({
        sourceStatus: source.status,
        providerStatus: candidate.status,
        paymentMethod: candidate.providerPaymentMethod,
        providerPlanId: candidate.razorpayPlanId,
        providerQuantity: candidate.quantity,
        targetPlanId: frozenIntent.authorizedRazorpayPlanId,
        targetQuantity: frozenIntent.authorizedQuantity,
        confirmedPaidPeriod: hasPaidPeriod,
      });
      if (!ready) return { promoted: false, manualReview: false, change, subscription: candidate };
      if (!isCurrentSlot(source, change.organizationId)
        || !isPendingSlot(candidate, change.organizationId)) {
        throw new Error("Replacement subscription slots changed before promotion");
      }

      await tx.organizationSubscription.update({
        where: { ...billingRecordScope(), id: source.id },
        data: { currentOrganizationId: null, currentAgreementBranchId: null },
      });
      const promoted = await tx.organizationSubscription.update({
        where: { ...billingRecordScope(), id: candidate.id },
        data: {
          pendingReplacementOrganizationId: null, pendingAgreementBranchId: null,
          ...currentSlot(change.organizationId),
        },
      });
      if (change.branchId
        && ["TRIAL_SUBSCRIPTION_UPDATE", "QUANTITY_INCREASE", "BRANCH_REACTIVATION"].includes(change.type)) {
        // An uninterrupted authorization already opened the branch. Promotion
        // changes the subscription slot without starting a new operating period.
        const activatedAt = change.accessGrantedAt && !change.accessRevokedAt ? change.accessGrantedAt : now;
        await tx.branch.update({
          where: { id: change.branchId },
          data: { billingStatus: "ACTIVE", billingActivatedAt: activatedAt, billingArchivedAt: null },
        });
      }
      if (change.branchId && change.type === "BRANCH_REMOVAL") {
        await tx.branch.update({
          where: { id: change.branchId },
          data: { billingStatus: "ARCHIVED", billingArchivedAt: now },
        });
      }
      const applied = await tx.organizationBillingChange.update({
        where: { ...billingRecordScope(), id: change.id },
        data: {
          status: "APPLIED",
          operationStatus: "APPLIED",
          providerConfirmedAt: now,
          appliedAt: now,
          resolvedAt: now,
          accessRevokedAt: change.accessGrantedAt && !change.accessRevokedAt ? now : undefined,
          lastError: null,
        },
      });
      await tx.organizationSubscriptionHistory.upsert({
        where: { ...billingRecordScope(), dedupeKey: `replacement-promoted:${candidate.razorpaySubscriptionId}` },
        create: {
          ...billingRecordScope(),
          organizationId: change.organizationId,
          organizationSubscriptionId: candidate.id,
          razorpaySubscriptionId: candidate.razorpaySubscriptionId,
          razorpayPaymentId: candidate.lastConfirmedPaymentId,
          plan: candidate.plan,
          fromStatus: source.status,
          toStatus: candidate.status,
          source: "SYSTEM",
          event: "replacement_promoted",
          amountSubunits: candidate.amountSubunits,
          quantity: candidate.quantity,
          unitAmountSubunits: candidate.amountSubunits,
          totalAmountSubunits: candidate.amountSubunits * candidate.quantity,
          paidThrough: candidate.paidThrough,
          dedupeKey: `replacement-promoted:${candidate.razorpaySubscriptionId}`,
          currency: candidate.currency,
        },
        update: { paidThrough: candidate.paidThrough },
      });
      return { promoted: true, change: applied, subscription: promoted };
    });
  }

  /** Reconciles an ambiguous candidate cancellation using provider reads only. */
  static async reconcileCandidateCancellation(changeId: string, now = new Date()) {
    const snapshot = await prisma.organizationBillingChange.findUnique({
      where: { ...billingRecordScope(), id: changeId },
      include: { organizationSubscription: true, replacementSubscription: true },
    }) as ReplacementCancellationChange | null;
    const candidate = snapshot?.replacementSubscription;
    const intent = snapshot ? candidateCancellationIntentFromChange(snapshot) : null;
    if (!snapshot || !candidate || !intent) {
      throw new Error("Replacement cancellation reconciliation is not available");
    }
    if (snapshot.status === "PROCESSING") {
      throw new BillingChangeInProgressError(snapshot.id, "Replacement candidate cancellation is processing");
    }
    if (candidate.providerMode !== resolveRazorpayMode()) {
      throw new Error("Replacement candidate belongs to another Razorpay mode");
    }

    const retainManualReview = async (error: unknown) => {
      const retained = await billingTransaction(async tx => {
        await lockBillingCoordinator(tx, snapshot.organizationId);
        const current = await tx.organizationBillingChange.findUnique({
          where: { ...billingRecordScope(), id: snapshot.id },
        });
        if (!current
          || current.status !== snapshot.status
          || current.updatedAt.getTime() !== snapshot.updatedAt.getTime()
          || current.attemptCount !== snapshot.attemptCount
          || current.failureCode !== snapshot.failureCode) {
          return current ?? snapshot;
        }
        const outcomeUnknownCode = intent === "FAILURE"
          ? CANDIDATE_CANCELLATION_OUTCOME_UNKNOWN_CODE
          : undoCancellationCode(REPLACEMENT_UNDO_CANCELLATION_OUTCOME_UNKNOWN_PREFIX, intent);
        const updated = await tx.organizationBillingChange.update({
          where: { ...billingRecordScope(), id: current.id },
          data: {
            status: "FAILED",
            failureCategory: "MANUAL_REVIEW_REQUIRED",
            failureCode: outcomeUnknownCode,
            lastError: `Provider read did not confirm candidate cancellation: ${cancellationErrorMessage(error)}`,
            failedAt: current.failedAt ?? now,
            resolvedAt: null,
          },
        });
        await recordBillingMutationAudit(tx, {
          changeId: current.id,
          organizationId: current.organizationId,
          organizationSubscriptionId: current.organizationSubscriptionId,
          attemptCount: current.attemptCount,
          outcome: "MANUAL_REVIEW_RETAINED",
          failureCode: outcomeUnknownCode,
        });
        return updated;
      });
      throw new BillingManualReviewRequiredError(retained.id);
    };

    let provider: RazorpaySubscription;
    try {
      provider = await getRazorpayClient().fetchSubscription(candidate.razorpaySubscriptionId);
      assertExactCandidateSubscriptionResponse(provider, candidate);
    } catch (error) {
      return retainManualReview(error);
    }

    const providerTerminal = TERMINAL_PROVIDER_STATUSES.has(provider.status.toLowerCase());
    const definitelyRejectedAttempt = snapshot.failureCode === CANDIDATE_CANCELLATION_PROVIDER_REJECTED_CODE
      || snapshot.failureCode?.startsWith(REPLACEMENT_UNDO_CANCELLATION_PROVIDER_REJECTED_PREFIX) === true;
    if (!providerTerminal && !definitelyRejectedAttempt) {
      return retainManualReview(new Error("Provider candidate is still nonterminal"));
    }

    if (!providerTerminal) {
      return billingTransaction(async tx => {
        await lockBillingCoordinator(tx, snapshot.organizationId);
        const organization = await billingCoordinator(tx).findUniqueOrThrow({
          where: { id: snapshot.organizationId },
          select: { billingMutationLeaseToken: true },
        });
        if (organization.billingMutationLeaseToken) {
          throw new BillingChangeInProgressError(snapshot.id, "Another billing operation is still processing");
        }
        const retrySafeCode = intent === "FAILURE"
          ? CANDIDATE_CANCELLATION_RETRY_SAFE_CODE
          : undoCancellationCode(REPLACEMENT_UNDO_CANCELLATION_RETRY_SAFE_PREFIX, intent);
        const reconciled = await tx.organizationBillingChange.updateMany({
          where: {
            ...billingRecordScope(),
            id: snapshot.id,
            status: snapshot.status,
            attemptCount: snapshot.attemptCount,
            processingStartedAt: snapshot.processingStartedAt,
            failureCode: snapshot.failureCode,
            updatedAt: snapshot.updatedAt,
          },
          data: {
            failureCategory: "PROVIDER_REJECTED",
            failureCode: retrySafeCode,
            lastError: "Provider read confirmed the definitely rejected cancellation did not terminate the candidate",
            resolvedAt: now,
          },
        });
        if (reconciled.count !== 1) {
          throw new BillingChangeInProgressError(snapshot.id, "Replacement changed during cancellation reconciliation");
        }
        await recordBillingMutationAudit(tx, {
          changeId: snapshot.id,
          organizationId: snapshot.organizationId,
          organizationSubscriptionId: snapshot.organizationSubscriptionId,
          attemptCount: snapshot.attemptCount,
          outcome: "PROVIDER_STATE_ADOPTED",
          failureCode: retrySafeCode,
        });
        return tx.organizationBillingChange.findUniqueOrThrow({ where: { ...billingRecordScope(), id: snapshot.id } });
      });
    }

    return billingTransaction(async tx => {
      await lockBillingCoordinator(tx, snapshot.organizationId);
      const organization = await billingCoordinator(tx).findUniqueOrThrow({
        where: { id: snapshot.organizationId },
        select: { billingMutationLeaseToken: true },
      });
      if (organization.billingMutationLeaseToken) {
        throw new BillingChangeInProgressError(snapshot.id, "Another billing operation is still processing");
      }
      const current = await tx.organizationBillingChange.findUnique({
        where: { ...billingRecordScope(), id: snapshot.id },
        include: { organizationSubscription: true, replacementSubscription: true },
      }) as ReplacementCancellationChange | null;
      if (!current?.replacementSubscription
        || current.replacementSubscription.id !== candidate.id
        || candidateCancellationIntentFromChange(current) !== intent) {
        throw new BillingChangeInProgressError(snapshot.id, "Replacement changed during cancellation reconciliation");
      }
      return finalizeCandidateCancellation(tx, {
        change: current,
        provider,
        intent,
        now,
        expectedWhere: {
          status: snapshot.status,
          attemptCount: snapshot.attemptCount,
          processingStartedAt: snapshot.processingStartedAt,
          failureCode: snapshot.failureCode,
          updatedAt: snapshot.updatedAt,
        },
      });
    });
  }

  /** Retries only a cancellation that a prior exact provider read marked safe. */
  static async retryCandidateCancellation(changeId: string, now = new Date()) {
    const change = await prisma.organizationBillingChange.findUnique({
      where: { ...billingRecordScope(), id: changeId },
      select: { failureCode: true, operationStatus: true, lastError: true },
    });
    const intent = candidateCancellationRetryIntent(change?.failureCode);
    if (!change || !intent || !change.failureCode) {
      throw new Error("Replacement candidate cancellation is not safe to retry");
    }
    if (intent === "FAILURE") {
      const event = ["ABANDONED", "DECLINED", "FAILED"].includes(change.operationStatus)
        ? change.operationStatus as "ABANDONED" | "DECLINED" | "FAILED"
        : "FAILED";
      return this.failReplacementCheckout(
        changeId,
        event,
        now,
        change.lastError ?? "Retrying a definitely rejected replacement candidate cancellation",
        { expectedFailureCode: change.failureCode }
      );
    }
    return this.undoReplacement(changeId, now, {
      branchDisposition: intent === "UNDO_ARCHIVE" ? "ARCHIVE" : "RESTORE",
      expectedFailureCode: change.failureCode,
    });
  }

  static async undoReplacement(
    changeId: string,
    now = new Date(),
    options: {
      branchDisposition?: "RESTORE" | "ARCHIVE";
      expectedFailureCode?: string;
    } = {}
  ) {
    const snapshot = await prisma.organizationBillingChange.findUnique({
      where: { ...billingRecordScope(), id: changeId },
      select: { organizationId: true },
    });
    if (!snapshot) throw new Error("Replacement billing change not found");
    assertRazorpayBillingWritesEnabled();
    const leaseToken = crypto.randomUUID();
    const intent: CandidateCancellationIntent = options.branchDisposition === "ARCHIVE"
      ? "UNDO_ARCHIVE"
      : "UNDO_RESTORE";
    const processingCode = undoCancellationCode(
      REPLACEMENT_UNDO_CANCELLATION_PROCESSING_PREFIX,
      intent
    );
    const outcomeUnknownCode = undoCancellationCode(
      REPLACEMENT_UNDO_CANCELLATION_OUTCOME_UNKNOWN_PREFIX,
      intent
    );
    const providerRejectedCode = undoCancellationCode(
      REPLACEMENT_UNDO_CANCELLATION_PROVIDER_REJECTED_PREFIX,
      intent
    );
    const claim = await billingTransaction(async tx => {
      await lockBillingCoordinator(tx, snapshot.organizationId);
      const organization = await billingCoordinator(tx).findUniqueOrThrow({
        where: { id: snapshot.organizationId },
        select: { billingMutationLeaseToken: true, billingMutationLeaseUntil: true },
      });
      if (organization.billingMutationLeaseToken
        || (organization.billingMutationLeaseUntil && organization.billingMutationLeaseUntil > now)) {
        throw new BillingChangeInProgressError(changeId, "Another billing operation is still processing");
      }
      const change = await tx.organizationBillingChange.findUnique({
        where: { ...billingRecordScope(), id: changeId },
        include: { replacementSubscription: true },
      });
      const candidate = change?.replacementSubscription;
      if (!change || !candidate) throw new Error("Replacement billing change not found");
      if (options.expectedFailureCode && change.failureCode !== options.expectedFailureCode) {
        throw new BillingChangeInProgressError(
          change.id,
          "Replacement cancellation state changed before its safe retry"
        );
      }
      const retryIntent = candidateCancellationRetryIntent(change.failureCode);
      if (retryIntent === "FAILURE" || (retryIntent && retryIntent !== intent)) {
        throw new BillingChangeInProgressError(
          change.id,
          "Replacement cancellation must retain its reconciled cleanup intent"
        );
      }
      if (change.status === "PROCESSING"
        || change.failureCategory === "MANUAL_REVIEW_REQUIRED") {
        throw new BillingChangeInProgressError(
          change.id,
          "The replacement provider outcome must be reconciled before it can be undone"
        );
      }
      if (change.status === "APPLIED") throw new Error("The replacement has already been applied");
      if (change.undoCutoffAt && now >= change.undoCutoffAt) {
        throw new Error("The replacement can no longer be undone");
      }
      if (!isPendingSlot(candidate, change.organizationId)) {
        throw new Error("The replacement is no longer pending for this workspace");
      }
      if (isCandidateCancellationReconciliationCode(change.failureCode)) {
        throw new BillingManualReviewRequiredError(
          change.id,
          "The earlier replacement cancellation must be reconciled before another mutation"
        );
      }
      const attemptCount = change.attemptCount + 1;
      const processingStartedAt = now;
      const claimed = await tx.organizationBillingChange.updateMany({
        where: {
          ...billingRecordScope(),
          id: change.id,
          status: change.status,
          attemptCount: change.attemptCount,
          updatedAt: change.updatedAt,
        },
        data: {
          status: "PROCESSING",
          operationStatus: "ABANDONED",
          failureCategory: null,
          failureCode: processingCode,
          lastError: "Replacement candidate cancellation is processing",
          resolvedAt: null,
          attemptCount,
          processingStartedAt,
        },
      });
      if (claimed.count !== 1) {
        throw new BillingChangeInProgressError(change.id, "Replacement changed while undo was claimed");
      }
      await billingCoordinator(tx).update({
        where: { id: change.organizationId },
        data: {
          billingMutationLeaseToken: leaseToken,
          billingMutationLeaseUntil: new Date(now.getTime() + REPLACEMENT_PROVIDER_LEASE_MS),
        },
      });
      const processingChange = await tx.organizationBillingChange.findUniqueOrThrow({
        where: { ...billingRecordScope(), id: change.id },
      });
      return { change: processingChange, candidate };
    });
    try {
      const cancelled = await executeBillingProviderAction({ organizationId: claim.change.organizationId, change: claim.change, leaseToken, purpose: "CANCEL_CANDIDATE", command: { method: "cancelSubscription", args: [claim.candidate.razorpaySubscriptionId, { cancel_at_cycle_end: false }] } });
      assertTerminalCandidateCancellationResponse(cancelled, claim.candidate);
      return await billingTransaction(async tx => {
        await lockBillingCoordinator(tx, claim.change.organizationId);
        const organization = await billingCoordinator(tx).findUniqueOrThrow({
          where: { id: claim.change.organizationId },
          select: { billingMutationLeaseToken: true },
        });
        if (organization.billingMutationLeaseToken !== leaseToken) {
          throw new Error("Billing mutation lease was lost while undoing replacement");
        }
        const latest = await tx.organizationBillingChange.findUnique({
          where: { ...billingRecordScope(), id: claim.change.id },
          include: { organizationSubscription: true, replacementSubscription: true },
        }) as ReplacementCancellationChange | null;
        if (!latest?.replacementSubscription
          || latest.replacementSubscription.id !== claim.candidate.id) {
          throw new Error("Replacement changed before undo completed");
        }
        const undone = await finalizeCandidateCancellation(tx, {
          change: latest,
          provider: cancelled,
          intent,
          now,
          expectedWhere: {
            status: "PROCESSING",
            attemptCount: claim.change.attemptCount,
            processingStartedAt: claim.change.processingStartedAt,
            failureCode: processingCode,
          },
        });
        await releaseLease(tx, claim.change.organizationId, leaseToken);
        return undone;
      });
    } catch (error) {
      if (isDefinitelyRejectedProviderError(error)) {
        await finalizeRejectedCandidateCancellationAttempt({
          change: claim.change,
          leaseToken,
          processingCode,
          rejectedCode: providerRejectedCode,
          error,
          now,
        });
        throw error;
      }
      const quarantined = await quarantineCandidateCancellationAttempt({
        change: claim.change,
        leaseToken,
        processingCode,
        outcomeUnknownCode,
        error,
        now,
      });
      if (quarantined.failureCategory === "MANUAL_REVIEW_REQUIRED") {
        throw new BillingManualReviewRequiredError(quarantined.id);
      }
      throw error;
    }
  }
}

export function isReplacementChangeType(type: BillingChangeType) {
  return [
    "PAYMENT_METHOD_REPLACEMENT",
    "TRIAL_SUBSCRIPTION_UPDATE",
    "PLAN_UPGRADE",
    "PLAN_DOWNGRADE",
    "QUANTITY_INCREASE",
    "BRANCH_REMOVAL",
    "BRANCH_REACTIVATION",
  ].includes(type);
}
