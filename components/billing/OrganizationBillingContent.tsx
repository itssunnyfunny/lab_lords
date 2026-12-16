"use client";
import { accountBillingHref, accountBillingProcessingDestination, accountBillingProcessingHref } from "@/lib/accountNavigation";
import { hasActiveBillingTrial, projectedBillableStatuses, PRO_CHECKOUT_PENDING } from "@/lib/billingState";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { format } from "date-fns";
import { AlertCircle, CheckCircle2, CreditCard, History, Loader2, Receipt, Sparkles, XCircle } from "lucide-react";
import { useTranslation } from "@/components/settings/LocalizedText";
import { AppButton } from "@/components/ui";
import { SettingsPanel, SettingsSubtleText, SettingsWorkspace } from "@/components/settings/SettingsWorkspace";
import { ConfirmDialog } from "@/components/ui/ConfirmDialog";
import { BillingPriceSummary } from "@/components/billing/BillingPriceSummary";
import { BillingPaymentMethodsOverview } from "@/components/billing/BillingPaymentMethodsOverview";
import { WorkspacePreviews } from "@/components/billing/WorkspacePreviews";
import { workspaceDowngradeNotice } from "@/lib/workspacePresentation";
import { CheckoutConfirmationDialog } from "@/components/billing/CheckoutConfirmationDialog";
import { PaymentOutcomeDialog, type PaymentOutcome } from "@/components/billing/PaymentOutcomeDialog";
import { getRazorpayCheckoutPayload, isRazorpayCheckoutPayload, isRazorpayCheckoutReady, openHostedPaymentRecovery, openRazorpayCheckout, RazorpayCheckoutScript, RECOVERY_UNAVAILABLE_MESSAGE, type RazorpayCheckoutEventResult, type RazorpayCheckoutMode, type RazorpayCheckoutPayloadLike } from "@/components/billing/RazorpayCheckoutLauncher";
import { formErrorBannerClass, formSuccessBannerClass, formWarningBannerClass } from "@/components/ui/formSurface";
import { billingForBranch, type BillingOverview, type BillingPlanDto, type OrganizationSubscriptionDto } from "@/lib/api/billing";
import { branchAccessLabel, branchPlanLabel } from "@/lib/branchBillingLabels";
import { billingPlanName, billingPlanRank, getBillingPlan, isBillingPlanId, isCheckoutBillingPlanId, PRO_COMING_SOON, type CheckoutBillingPlanId } from "@/lib/billingPlans";
import { cn } from "@/lib/utils";
import { getProviderPaymentMethodLabel, isSupportedRecurringPaymentMethod } from "@/lib/billingPaymentMethods";
import { BillingHistoryBrowser } from "@/components/billing/BillingHistoryBrowser";
import { BranchBillingControls } from "@/components/billing/BranchBillingControls";
import { BillingInvoiceHistory } from "@/components/billing/BillingInvoiceHistory";
import { useBillingExperience } from "@/components/billing/BillingExperienceProvider";

const BILLING_SECTIONS = [
    { id: "billing", label: "Overview", icon: CreditCard },
    { id: "plans", label: "Plans", icon: Sparkles },
    { id: "subscription", label: "Subscription controls", icon: CreditCard },
    { id: "branches", label: "Branch billing", icon: CreditCard },
    { id: "invoices", label: "Invoices", icon: Receipt },
    { id: "history", label: "Subscription history", icon: History },
];

type BillingContact = { branches?: { id: string; name: string; billingStatus: string }[]; contactEmail: string | null; contactPhone: string | null; owner?: { email: string } };

export function OrganizationBillingContent({ orgId, branchId, branchName, returnPath = accountBillingHref(orgId, branchId), children }: {
    orgId: string; branchId: string; branchName?: string; returnPath?: string; children?: React.ReactNode;
}) {
    const t = useTranslation();
    const billing = useMemo(() => billingForBranch(branchId), [branchId]);
    const refreshExperience = useBillingExperience()?.refresh;
    const [activeSection, setActiveSection] = useState("billing");
    const [org, setOrg] = useState<BillingContact>({ contactEmail: null, contactPhone: null });
    const router = useRouter();
    const searchParams = useSearchParams();
    const billingPlanParam = searchParams.get("billingPlan");
    const requestedBillingPlanId = isCheckoutBillingPlanId(billingPlanParam) ? billingPlanParam : null;
    const processingDestination = useCallback((path: string) => accountBillingProcessingDestination(path, returnPath), [returnPath]);

    const [billingOverview, setBillingOverview] = useState<BillingOverview | null>(null);
    const [billingLoading, setBillingLoading] = useState(true);
    const billingReadVersion = useRef(0);
    const directorySignature = useRef<string | undefined>(undefined);
    const mounted = useRef(false);
    const [billingAction, setBillingAction] = useState<CheckoutBillingPlanId | null>(null);
    const [billingOperationLoading, setBillingOperationLoading] = useState(false);
    const billingOperationInFlightRef = useRef(false);
    const [recoveryLoading, setRecoveryLoading] = useState(false);
    const [recoveryConfirmationOpen, setRecoveryConfirmationOpen] = useState(false);
    const [methodConfirmationOpen, setMethodConfirmationOpen] = useState(false);
    const [confirmationPlan, setConfirmationPlan] = useState<CheckoutBillingPlanId | null>(null);
    const [handledQueryPlan, setHandledQueryPlan] = useState<CheckoutBillingPlanId | null>(null);
    const [paymentOutcome, setPaymentOutcome] = useState<PaymentOutcome | null>(null);
    const [paymentOutcomeMode, setPaymentOutcomeMode] = useState<RazorpayCheckoutMode>("AUTHORIZATION");
    const [outcomeChangeId, setOutcomeChangeId] = useState<string | null>(null);
    const [outcomePlanId, setOutcomePlanId] = useState<CheckoutBillingPlanId | null>(null);
    const [retryingOutcome, setRetryingOutcome] = useState(false);
    const [cancelDialogOpen, setCancelDialogOpen] = useState(false);
    const [cancellingSubscription, setCancellingSubscription] = useState(false);
    const [checkoutScriptReady, setCheckoutScriptReady] = useState(
        () => isRazorpayCheckoutReady()
    );
    const [billingNotice, setBillingNotice] = useState<{ tone: "success" | "warning" | "error"; message: string } | null>(null);
    const setBillingOperationBusy = useCallback((busy: boolean) => {
        billingOperationInFlightRef.current = busy;
        setBillingOperationLoading(busy);
    }, []);

    const loadBilling = useCallback(async () => {
        if (!mounted.current) return;
        const version = ++billingReadVersion.current;
        setBillingLoading(true);
        try {
            const overview = await billing.getOverview(orgId);
            if (!mounted.current || version !== billingReadVersion.current) return;
            if (overview.experience.organizationId !== orgId || overview.experience.branch?.id !== branchId) {
                setBillingOverview(null);
                throw new Error("Branch billing details are unavailable. Refresh to try again.");
            }
            setBillingOverview(overview);
            {
                const { experience } = overview;
                const signature = JSON.stringify([experience.customerState, experience.effectivePlan, experience.branch?.billingStatus,
                    experience.selectedPostTrialPlan, experience.paidThrough, experience.nextChargeAt, experience.monthlyCommitmentSubunits,
                    experience.nextChargeAmountSubunits, experience.scheduledChanges]);
                if (directorySignature.current !== undefined && directorySignature.current !== signature) {
                    window.dispatchEvent(new Event("workspace-directory-changed"));
                }
                directorySignature.current = signature;
            }
            setBillingNotice(prev => prev?.tone === "error" ? null : prev);
            await refreshExperience?.();
        } catch (err) {
            if (!mounted.current || version !== billingReadVersion.current) return;
            setBillingOverview(null);
            setBillingNotice({
                tone: "error",
                message: err instanceof Error ? err.message : "Failed to load billing plans.",
            });
        } finally {
            if (mounted.current && version === billingReadVersion.current) setBillingLoading(false);
        }
    }, [billing, branchId, orgId, refreshExperience]);

    useEffect(() => {
        mounted.current = true;
        void loadBilling();
        return () => { mounted.current = false; billingReadVersion.current += 1; };
    }, [loadBilling]);
    useEffect(() => {
        const refresh = () => { if (document.visibilityState === "visible") void loadBilling(); };
        const interval = window.setInterval(refresh, 30_000);
        window.addEventListener("focus", refresh);
        window.addEventListener("billing-access-changed", refresh);
        return () => {
            window.clearInterval(interval);
            window.removeEventListener("focus", refresh);
            window.removeEventListener("billing-access-changed", refresh);
        };
    }, [branchId, loadBilling]);
    const [contactLoading, setContactLoading] = useState(true);
    const [contactRevision, setContactRevision] = useState(0);
    useEffect(() => {
        let active = true;
        void fetch(`/api/organizations/${encodeURIComponent(orgId)}`)
            .then(async response => response.ok ? response.json() as Promise<BillingContact> : null)
            .then(contact => { if (active && contact) setOrg(contact); })
            .catch(() => { /* Checkout obtains authoritative contact details from the server. */ })
            .finally(() => { if (active) setContactLoading(false); });
        return () => { active = false; };
    }, [orgId, contactRevision]);

    const launchCheckout = useCallback((
        payload: RazorpayCheckoutPayloadLike,
        mode: RazorpayCheckoutMode,
        planId: CheckoutBillingPlanId | null = null
    ) => {
        if (!mounted.current) return;
        openRazorpayCheckout({
            payload,
            mode,
            verify: async response => {
                const result = await billing.verifySubscription(orgId, {
                    changeId: payload.changeId,
                    razorpay_subscription_id: response.razorpay_subscription_id ?? payload.subscriptionId,
                    razorpay_payment_id: response.razorpay_payment_id,
                    razorpay_signature: response.razorpay_signature,
                });
                setBillingOverview(previous => previous
                    ? result.subscription.position === "PENDING_REPLACEMENT"
                        ? { ...previous, pendingReplacement: result.subscription }
                        : { ...previous, current: result.subscription }
                    : previous);
                return result;
            },
            recordEvent: async (checkoutResult: RazorpayCheckoutEventResult) => {
                await billing.recordCheckoutEvent(
                    orgId,
                    payload.changeId,
                    checkoutResult.event,
                    checkoutResult.failure
                );
            },
            navigate: processingUrl => { if (mounted.current) router.push(processingDestination(processingUrl)); },
            onStateChange: state => {
                if (!mounted.current) return;
                if (state === "OPEN") {
                    setBillingOperationBusy(true);
                    if (planId) setBillingAction(planId);
                    return;
                }
                if (state === "VERIFYING") {
                    setBillingOperationBusy(true);
                    setBillingNotice({ tone: "warning", message: "Razorpay authorization received. Verifying it securely..." });
                    return;
                }
                if (state === "AWAITING_PROVIDER_CONFIRMATION") {
                    setBillingOperationBusy(true);
                    setBillingNotice({ tone: "warning", message: "Confirmation is taking longer than usual. We are checking Razorpay before changing access." });
                    return;
                }
                if (state === "ABANDONED" || state === "DECLINED" || state === "FAILED") {
                    setOutcomeChangeId(payload.changeId);
                    setOutcomePlanId(planId);
                    setPaymentOutcomeMode(mode);
                    setPaymentOutcome({ status: state });
                    setBillingAction(null);
                    setBillingOperationBusy(false);
                    setRecoveryLoading(false);
                    void loadBilling();
                }
            },
            onVerificationError: () => {
                setBillingNotice({ tone: "warning", message: "Browser verification was interrupted. Provider reconciliation is continuing safely." });
            },
        });
    }, [billing, loadBilling, orgId, processingDestination, router, setBillingOperationBusy]);

    const requestSubscription = useCallback((planId: CheckoutBillingPlanId) => {
        if (!isCheckoutBillingPlanId(planId)) return;
        setBillingNotice(null);
        setPaymentOutcome(null);
        setConfirmationPlan(planId);
    }, []);

    const confirmSubscription = useCallback(async () => {
        const planId = confirmationPlan;
        if (!isCheckoutBillingPlanId(planId)) return;
        const current = billingOverview?.current;
        const providerUpdate = canChangeProviderPlan(current ?? null);
        const replacementUpdate = requiresReplacementPlanChange(current ?? null);

        if (current && RECOVERY_BILLING_STATUSES.has(current.status)) {
            setConfirmationPlan(null);
            setBillingNotice({
                tone: "warning",
                message: "Restore the subscription payment before changing the plan.",
            });
            return;
        }
        if (current?.cancelAtCycleEnd) {
            setConfirmationPlan(null);
            setBillingNotice({
                tone: "warning",
                message: "Undo the scheduled cancellation before changing the plan.",
            });
            return;
        }
        if (current && !TERMINAL_BILLING_STATUSES.has(current.status) && current.status !== "CREATED" && !providerUpdate) {
            setConfirmationPlan(null);
            setBillingNotice({
                tone: "warning",
                message: "This subscription needs a confirmed supported recurring payment method before its plan can be changed.",
            });
            return;
        }
        if (billingOperationInFlightRef.current) return;

        setBillingOperationBusy(true);
        setBillingAction(planId);
        setBillingNotice(null);
        try {
            if (providerUpdate) {
                if (replacementUpdate && !checkoutScriptReady && !isRazorpayCheckoutReady()) {
                    setBillingNotice({ tone: "warning", message: "Razorpay Checkout is still loading. Please try again in a moment." });
                    setBillingAction(null);
                    setBillingOperationBusy(false);
                    return;
                }
                setConfirmationPlan(null);
                const result = await billing.changePlan(
                    orgId,
                    planId,
                    returnPath + window.location.hash,
                    billingOverview?.experience.planChangeEffectiveAt
                );
                if (!mounted.current) return;
                if ("purpose" in result && isRazorpayCheckoutPayload(result)) {
                    setBillingOverview(previous => previous
                        ? { ...previous, pendingReplacement: result.subscription }
                        : previous);
                    launchCheckout(result, "AUTHORIZATION", planId);
                    return;
                }
                setBillingNotice({ tone: "warning", message: "Your plan change is being reconciled with Razorpay." });
                if (result.processingUrl) router.push(processingDestination(result.processingUrl));
                else {
                    await loadBilling();
                    setBillingAction(null);
                    setBillingOperationBusy(false);
                }
                return;
            }

            if (!checkoutScriptReady || !isRazorpayCheckoutReady()) {
                setBillingNotice({ tone: "warning", message: "Razorpay Checkout is still loading. Please try again in a moment." });
                setBillingAction(null);
                setBillingOperationBusy(false);
                return;
            }

            const checkout = await billing.createSubscription(
                orgId,
                planId,
                returnPath + window.location.hash
            );
            setBillingOverview(previous => previous ? { ...previous, current: checkout.subscription } : previous);
            launchCheckout(checkout, "AUTHORIZATION", planId);
            setConfirmationPlan(null);
        } catch (error) {
            await loadBilling();
            setBillingNotice({ tone: "error", message: error instanceof Error ? error.message : "Unable to start Razorpay authorization." });
            setBillingAction(null);
            setBillingOperationBusy(false);
        }
    }, [billing, billingOverview, checkoutScriptReady, confirmationPlan, launchCheckout, loadBilling, orgId, processingDestination, returnPath, router, setBillingOperationBusy]);

    const startRecovery = useCallback(async () => {
        if (billingOperationInFlightRef.current) return;
        setRecoveryLoading(true);
        setBillingOperationBusy(true);
        setBillingNotice(null);
        try {
            const recovery = await billing.createRecovery(orgId, returnPath + window.location.hash);
            if (!mounted.current) return;
            setRecoveryConfirmationOpen(false);
            if (openHostedPaymentRecovery(recovery)) return;
            if (!checkoutScriptReady || !isRazorpayCheckoutReady()) {
                router.push(processingDestination(recovery.processingUrl));
                return;
            }
            if (recovery.purpose === "REPLACEMENT") {
                setBillingOverview(previous => previous
                    ? { ...previous, pendingReplacement: recovery.subscription }
                    : previous);
            }
            launchCheckout(
                recovery,
                recovery.purpose === "REPLACEMENT" ? "AUTHORIZATION" : "RECOVERY"
            );
        } catch (error) {
            setBillingNotice({ tone: "error", message: error instanceof Error ? error.message : "Unable to start payment recovery." });
            setRecoveryLoading(false);
            setBillingOperationBusy(false);
        }
    }, [billing, checkoutScriptReady, launchCheckout, orgId, processingDestination, returnPath, router, setBillingOperationBusy]);

    const startPaymentMethodChange = useCallback(async () => {
        const current = billingOverview?.current;
        if (
            billingOperationInFlightRef.current
            || billingOverview?.pendingReplacement
            || !current
            || !isBillingPlanId(current.plan)
            || !isSupportedRecurringPaymentMethod(current.providerPaymentMethod)
        ) return;
        if (!checkoutScriptReady || !isRazorpayCheckoutReady()) {
            setBillingNotice({ tone: "warning", message: "Razorpay Checkout is still loading. Please try again in a moment." });
            return;
        }
        setBillingOperationBusy(true);
        setBillingNotice(null);
        try {
            const checkout = await billing.changePaymentMethod(
                orgId,
                returnPath + window.location.hash,
                billingOverview?.experience.planChangeEffectiveAt
            );
            setMethodConfirmationOpen(false);
            if (!("purpose" in checkout) || !isRazorpayCheckoutPayload(checkout)) {
                if (checkout.processingUrl) router.push(processingDestination(checkout.processingUrl));
                else await loadBilling();
                setBillingOperationBusy(false);
                return;
            }
            setBillingOverview(previous => previous
                ? { ...previous, pendingReplacement: checkout.subscription }
                : previous);
            launchCheckout(checkout, "AUTHORIZATION", current.plan);
        } catch (error) {
            setBillingNotice({
                tone: "error",
                message: error instanceof Error ? error.message : "Unable to start payment-method authorization.",
            });
            setBillingOperationBusy(false);
        }
    }, [billing, billingOverview, checkoutScriptReady, launchCheckout, loadBilling, orgId, processingDestination, returnPath, router, setBillingOperationBusy]);

    const retryBillingOperation = useCallback(async (changeId: string, planId: CheckoutBillingPlanId | null = null) => {
        const result = await billing.retryOperation(orgId, changeId);
        if (!mounted.current) return "REFRESHED" as const;
        if (openHostedPaymentRecovery(result)) return "CHECKOUT" as const;
        if ("recoveryUnavailable" in result && result.recoveryUnavailable) {
            await loadBilling();
            if (mounted.current) setBillingNotice({ tone: "warning", message: RECOVERY_UNAVAILABLE_MESSAGE });
            return "REFRESHED" as const;
        }
        const checkout = getRazorpayCheckoutPayload(result);
        if (checkout) {
            if (!checkoutScriptReady || !isRazorpayCheckoutReady()) {
                setBillingNotice({ tone: "warning", message: "Razorpay Checkout is still loading. Please try again in a moment." });
                return "REFRESHED" as const;
            }
            launchCheckout(checkout, checkout.subscription_card_change ? "RECOVERY" : "AUTHORIZATION", planId);
            return "CHECKOUT" as const;
        }
        if (result.processingUrl) {
            router.push(processingDestination(result.processingUrl));
            return "PROCESSING" as const;
        }
        await loadBilling();
        return "REFRESHED" as const;
    }, [billing, checkoutScriptReady, launchCheckout, loadBilling, orgId, processingDestination, router]);

    const retryPaymentOutcome = useCallback(async () => {
        if (billingOperationInFlightRef.current) return;
        if (paymentOutcomeMode !== "RECOVERY" && (!checkoutScriptReady || !isRazorpayCheckoutReady())) {
            setBillingNotice({ tone: "warning", message: "Razorpay Checkout is still loading. Please try again in a moment." });
            return;
        }
        if (!outcomeChangeId) {
            setPaymentOutcome(null);
            if (isCheckoutBillingPlanId(outcomePlanId)) setConfirmationPlan(outcomePlanId);
            return;
        }
        setBillingOperationBusy(true);
        setRetryingOutcome(true);
        setBillingNotice(null);
        try {
            const result = await retryBillingOperation(outcomeChangeId, outcomePlanId);
            setPaymentOutcome(null);
            if (result === "REFRESHED") setBillingOperationBusy(false);
        } catch (error) {
            setBillingNotice({ tone: "error", message: error instanceof Error ? error.message : "Unable to retry authorization." });
            setBillingOperationBusy(false);
        } finally {
            setRetryingOutcome(false);
        }
    }, [checkoutScriptReady, outcomeChangeId, outcomePlanId, paymentOutcomeMode, retryBillingOperation, setBillingOperationBusy]);

    const confirmCancellation = useCallback(async () => {
        if (!cancelDialogOpen || billingOperationInFlightRef.current) return;
        setBillingOperationBusy(true);
        setCancellingSubscription(true);
        setBillingNotice(null);
        try {
            const result = await billing.cancelSubscription(orgId);
            setBillingOverview(prev => prev ? { ...prev, current: result.subscription } : prev);
            setBillingNotice({
                tone: result.cancelled ? "success" : "warning",
                message: result.scheduled
                    ? getSubscriptionCancellationMode(billingOverview) === "TRIAL"
                        ? "Cancellation is scheduled before the first plan charge. Your trial end date is unchanged."
                        : "Cancellation is scheduled for the end of the current billing cycle."
                    : result.cancelled
                        ? "The subscription has been cancelled."
                        : "Cancellation has not been confirmed. Check your billing status before trying again.",
            });
            setCancelDialogOpen(false);
            await loadBilling();
        } catch (err) {
            setBillingNotice({
                tone: "error",
                message: err instanceof Error ? err.message : "Unable to cancel the subscription.",
            });
        } finally {
            setCancellingSubscription(false);
            setBillingOperationBusy(false);
        }
    }, [billing, billingOverview, cancelDialogOpen, loadBilling, orgId, setBillingOperationBusy]);

    const undoCancellation = useCallback(async () => {
        if (billingOperationInFlightRef.current) return;
        setBillingOperationBusy(true);
        setBillingNotice(null);
        try {
            await billing.undoCancellation(orgId);
            await loadBilling();
            setBillingNotice({ tone: "success", message: "The scheduled cancellation was undone." });
        } catch (error) {
            setBillingNotice({ tone: "error", message: error instanceof Error ? error.message : "Unable to undo cancellation." });
        } finally { setBillingOperationBusy(false); }
    }, [billing, loadBilling, orgId, setBillingOperationBusy]);

    const claimTrial = useCallback(async () => {
        if (billingOperationInFlightRef.current) return;
        setBillingOperationBusy(true);
        setBillingNotice(null);
        try {
            await billing.claimTrial(orgId);
            await loadBilling();
        } catch (error) {
            setBillingNotice({ tone: "error", message: error instanceof Error ? error.message : "Unable to start the trial." });
        } finally { setBillingOperationBusy(false); }
    }, [billing, loadBilling, orgId, setBillingOperationBusy]);

    const undoBillingChange = useCallback(async (changeId: string) => {
        if (billingOperationInFlightRef.current) return;
        setBillingOperationBusy(true);
        setBillingNotice(null);
        try {
            await billing.undoChange(orgId, changeId);
            await loadBilling();
            setBillingNotice({ tone: "success", message: "The pending billing change was undone." });
        } catch (error) {
            setBillingNotice({
                tone: "error",
                message: error instanceof Error ? error.message : "Unable to undo the billing change.",
            });
        } finally {
            setBillingOperationBusy(false);
        }
    }, [billing, loadBilling, orgId, setBillingOperationBusy]);

    useEffect(() => {
        if (!requestedBillingPlanId) return;
        setActiveSection("billing");

        if (!billingOverview || billingLoading || handledQueryPlan === requestedBillingPlanId) return;
        const selectedPlan = billingOverview.plans.find(plan => plan.id === requestedBillingPlanId);
        if (!selectedPlan) return;
        setHandledQueryPlan(requestedBillingPlanId);
        const current = billingOverview.current;
        const experience = billingOverview.experience;

        if (experience.activeOperation) {
            setBillingNotice({
                tone: "warning",
                message: "A billing confirmation is already in progress. Finish or reconcile it before starting another change.",
            });
            return;
        }
        if (current && RECOVERY_BILLING_STATUSES.has(current.status)) {
            setBillingNotice({
                tone: "warning",
                message: "Restore the current recurring payment before changing plans.",
            });
            return;
        }
        if (current?.cancelAtCycleEnd) {
            setBillingNotice({
                tone: "warning",
                message: "Undo the scheduled cancellation before changing plans.",
            });
            return;
        }

        if (isAuthorizedPostTrialPlan(selectedPlan, current, experience)) {
            setBillingNotice({
                tone: "success",
                message: `${selectedPlan.shortName} is already authorized for after the trial.`,
            });
            return;
        }

        if (isCurrentBillingPlan(selectedPlan, current, experience)) {
            setBillingNotice({
                tone: "success",
                message: `${selectedPlan.shortName} is already your current paid plan.`,
            });
            return;
        }

        if (!selectedPlan.active || selectedPlan.comingSoon) {
            setBillingNotice({
                tone: "warning",
                message: `${selectedPlan.shortName} is not available for checkout yet.`,
            });
            return;
        }

        setConfirmationPlan(requestedBillingPlanId);
    }, [
        billingLoading,
        billingOverview,
        handledQueryPlan,
        requestedBillingPlanId,
    ]);

    const handleBillingAction = useCallback(async () => {
        const experience = billingOverview?.experience;
        if (!experience || billingOperationInFlightRef.current) return;
        const operationId = experience.activeOperation?.id ?? experience.latestOperation?.id;
        setBillingOperationBusy(true);
        try {
            if (experience.paymentAction === "RECONCILE_SOURCE_CANCELLATION" && experience.activeOperation) {
                await billing.reconcileOperation(orgId, experience.activeOperation.id);
                await loadBilling();
                setBillingOperationBusy(false);
                return;
            }
            if (experience.paymentAction === "RETRY_BILLING_CHANGE" && experience.latestOperation?.candidateCancellation) {
                const { id, candidateCancellation } = experience.latestOperation;
                if (candidateCancellation === "CHECK") await billing.reconcileOperation(orgId, id);
                else await billing.retryOperation(orgId, id);
                await loadBilling();
                setBillingOperationBusy(false);
                return;
            }
            if (experience.paymentAction === "UPDATE_CARD") {
                setRecoveryConfirmationOpen(true);
                setBillingOperationBusy(false);
                return;
            }
            if ((experience.paymentAction === "WAIT_FOR_CONFIRMATION" || experience.paymentAction === "CHECK_PAYMENT_STATUS") && operationId) {
                router.push(processingDestination(accountBillingProcessingHref(orgId, operationId)));
                return;
            }
            if ((experience.paymentAction === "RESUME_PAYMENT_RECOVERY"
                || experience.paymentAction === "CONTINUE_CHECKOUT"
                || experience.paymentAction === "RETRY_AUTHORIZATION"
                || experience.paymentAction === "RETRY_BILLING_CHANGE") && operationId) {
                const checkoutRequired = experience.paymentAction === "CONTINUE_CHECKOUT" || experience.paymentAction === "RETRY_AUTHORIZATION";
                if (checkoutRequired && (!checkoutScriptReady || !isRazorpayCheckoutReady())) {
                    setBillingNotice({ tone: "warning", message: "Razorpay Checkout is still loading. Please try again in a moment." });
                    setBillingOperationBusy(false);
                    return;
                }
                const result = await retryBillingOperation(
                    operationId,
                    experience.selectedPostTrialPlan
                );
                if (result === "REFRESHED") setBillingOperationBusy(false);
                return;
            }
            if (experience.selectedPostTrialPlan) {
                requestSubscription(experience.selectedPostTrialPlan);
                setBillingOperationBusy(false);
                return;
            }
            setActiveSection("billing");
            setBillingOperationBusy(false);
        } catch (error) {
            setBillingNotice({
                tone: "error",
                message: error instanceof Error ? error.message : "Unable to continue the billing operation.",
            });
            setBillingOperationBusy(false);
        }
    }, [billing, billingOverview, checkoutScriptReady, loadBilling, orgId, processingDestination, requestSubscription, retryBillingOperation, router, setBillingOperationBusy]);

    const confirmationPlanDetails = confirmationPlan
        ? billingOverview?.plans.find(plan => plan.id === confirmationPlan) ?? null
        : null;
    const currentEffectivePlan = billingOverview?.experience.effectivePlan === "STANDARD_TRIAL"
        ? billingOverview.experience.trialPlan ?? "STANDARD"
        : billingOverview?.experience.effectivePlan;
    const currentFeatures = billingOverview?.plans.find(plan => plan.id === currentEffectivePlan)?.capabilities ?? [];
    const addedFeatures = confirmationPlanDetails?.capabilities.filter(feature =>
        feature.included && feature.id !== "MULTIPLE_BRANCHES" && !currentFeatures.some(current => current.id === feature.id && current.included)
    ).map(feature => feature.label);
    const confirmationUsesReplacement = requiresReplacementPlanChange(billingOverview?.current ?? null);
    const checkoutMethodAvailability: BillingOverview["checkoutMethodAvailability"] = billingOverview?.checkoutMethodAvailability
        ?? (billingOverview?.multiMethodSubscriptionsEnabled
            ? {
                mode: "PROVIDER_MANAGED",
                potentialMethods: ["CARD", "UPI", "EMANDATE"],
                providerControlsVisibility: true,
            }
            : undefined);
    const cancellationMode = getSubscriptionCancellationMode(billingOverview);
    const scheduledCancellation = billingOverview?.experience.scheduledChanges.find(change => change.type === "CANCELLATION" && change.status === "SCHEDULED");
    const cancellationScheduled = Boolean(billingOverview?.current?.cancelAtCycleEnd || scheduledCancellation);
    const cancellationDate = scheduledCancellation?.effectiveAt ?? billingOverview?.current?.cancellationScheduledAt;
    const pendingReplacement = billingOverview?.pendingReplacement ?? null;
    const projectedBranchCount = org.branches?.filter(branch => projectedBillableStatuses.some(status => status === branch.billingStatus)).length ?? 0;
    const pendingReplacementChange = billingOverview?.scheduledChanges
        .slice()
        .reverse()
        .find(change => PENDING_REPLACEMENT_CHANGE_TYPES.has(change.type)
            && change.replacementSubscriptionId === pendingReplacement?.id) ?? null;
    const pendingReplacementEffectiveAt = pendingReplacementChange?.effectiveAt
        ?? pendingReplacement?.providerStartAt
        ?? pendingReplacement?.chargeAt
        ?? null;
    const complimentaryReplacementAccess = hasComplimentaryReplacementAccess(billingOverview);
    const pendingReplacementCanUndo = Boolean(
        pendingReplacementChange
        && UNDOABLE_REPLACEMENT_STATUSES.has(pendingReplacementChange.status)
        && pendingReplacementChange.failureCategory !== "MANUAL_REVIEW_REQUIRED"
        && !billingOverview?.current?.cancelAtCycleEnd
        && (
            !pendingReplacementChange.undoCutoffAt
            || new Date(pendingReplacementChange.undoCutoffAt).getTime() > Date.now()
        )
    );

    return (
        <>
            {billingOverview && billingOverview.experience.paymentAction !== "CHECK_PAYMENT_STATUS" && <RazorpayCheckoutScript
                onReady={() => setCheckoutScriptReady(true)}
                onError={() => {
                    setCheckoutScriptReady(false);
                    setBillingNotice({
                        tone: "error",
                        message: "Razorpay Checkout could not be loaded. Check your connection and refresh the page.",
                    });
                }}
            />}
            <SettingsWorkspace
                title={t("Billing and plans")}
                subtitle={branchName ?? t.owned("Subscription payments and access for your organization.")}
                navigation="tabs"
                beforeNavigation={children}
                sections={BILLING_SECTIONS}
                activeSection={activeSection}
                onSectionChange={setActiveSection}
            >
                <SettingsPanel id="billing" title={t.owned("Current subscription")} icon={CreditCard}>
                    {getBillingPlan(billingPlanParam ?? "")?.comingSoon && billingOverview
                        && billingOverview.experience.customerMessage !== PRO_CHECKOUT_PENDING && !billingOverview.experience.latestOperation?.candidateCancellation && (
                        <p role="status" className={cn(formWarningBannerClass, "mx-5 my-4 px-4 py-2 text-sm")}>{t.owned(billingOverview.experience.activeOperation || pendingReplacement ? PRO_CHECKOUT_PENDING : PRO_COMING_SOON)}</p>
                    )}
                    {billingNotice && (
                        <div role={billingNotice.tone === "error" ? "alert" : "status"} className={cn(
                            "mx-5 my-4 flex items-center gap-2 px-4 py-2 text-sm",
                            billingNotice.tone === "success"
                                ? formSuccessBannerClass
                                : billingNotice.tone === "warning"
                                    ? formWarningBannerClass
                                    : formErrorBannerClass
                        )}>
                            {billingNotice.tone === "error" ? <AlertCircle size={14} /> : <CheckCircle2 size={14} />}
                            <span>{billingNotice.tone === "error" ? t.error(billingNotice.message) : t.owned(billingNotice.message)}</span>
                        </div>
                    )}

                    {!billingOverview && !billingLoading ? (
                        <div className="px-5 py-4"><AppButton variant="secondary" onClick={() => void loadBilling()}>{t("Retry")}</AppButton></div>
                    ) : null}
                    {billingOverview ? (
                        <BillingPriceSummary experience={billingOverview.experience} current={billingOverview.current} />
                    ) : null}

                    {billingOverview?.razorpayTestMode ? (
                        <p role="status" className={cn(formWarningBannerClass, "mx-5 mt-4 px-4 py-3 text-sm")}>{t("Payments are for testing. No real money is collected.")}</p>
                    ) : null}

                    {billingOverview?.experience && (
                        <div className="mx-5 mt-4 rounded-[var(--ui-radius-panel)] border border-[color:var(--ui-form-surface-border)] bg-[color:var(--ui-form-muted-surface-bg)] px-4 py-3 text-sm">
                            <p className="font-semibold text-[color:var(--text-primary)]">{t.owned(branchAccessLabel(billingOverview.experience.customerState))}</p>
                            <p className="mt-1 text-[color:var(--text-secondary)]">{t.owned(billingOverview.experience.customerMessage)}</p>
                            {billingOverview.experience.paymentAction === "RECONCILE_SOURCE_CANCELLATION" && (
                                <p className="mt-1">{t.owned("Razorpay still needs to confirm cancellation of the previous subscription.")}</p>
                            )}
                            {billingOverview.experience.paymentAction !== "NONE"
                                && billingOverview.experience.paymentAction !== "CHOOSE_PLAN"
                                && billingOverview.experience.paymentAction !== "AUTHORIZE_CARD" ? (
                                <AppButton
                                    className="mt-3"
                                    size="sm"
                                    onClick={() => void handleBillingAction()}
                                    isLoading={recoveryLoading || billingOperationLoading}
                                    disabled={recoveryLoading || billingOperationLoading}
                                >
                                    {t.owned(formatBillingAction(billingOverview.experience))}
                                </AppButton>
                            ) : null}
                        </div>
                    )}


                    {pendingReplacement ? (
                        <section
                            className="mx-5 mt-4 rounded-[var(--ui-radius-panel)] border border-[color:var(--ui-badge-cyan-border)] bg-[color:var(--ui-badge-cyan-bg)] px-4 py-3 text-sm"
                            aria-label={t("Scheduled subscription change")}
                        >
                            <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
                                <div>
                                    <p className="font-semibold text-[color:var(--text-primary)]">{t("Change to {shortName}", { shortName: pendingReplacement.shortName })}</p>
                                    <p className="mt-1 text-[color:var(--text-secondary)]">
                                        {getProviderPaymentMethodLabel(pendingReplacement.providerPaymentMethod)}
                                        {pendingReplacementEffectiveAt
                                            ? t(" · starts {date}", {date:format(new Date(pendingReplacementEffectiveAt), "PP")})
                                            : t(" · start date appears after Razorpay confirms the payment authorization")}
                                    </p>
                                    <p className="mt-1 text-xs text-[color:var(--text-secondary)]">
                                        {t("Until the change starts, charges and invoices follow your current subscription. Your paid-through date stays the same.")}</p>
                                    {pendingReplacementChange?.undoCutoffAt && <p className="mt-1 text-xs">
                                        {t.owned("Undo deadline")} · {format(new Date(pendingReplacementChange.undoCutoffAt), "PPpp")}
                                    </p>}
                                    {complimentaryReplacementAccess ? (
                                        <p className="mt-2 font-medium text-[color:var(--ui-badge-success-text)]">
                                            {t("Complimentary upgrade access is active while billing remains on the current subscription.")}</p>
                                    ) : null}
                                </div>
                                {pendingReplacementCanUndo && pendingReplacementChange ? (
                                    <AppButton
                                        variant="secondary"
                                        size="sm"
                                        disabled={billingOperationLoading}
                                        isLoading={billingOperationLoading}
                                        onClick={() => void undoBillingChange(pendingReplacementChange.id)}
                                    >
                                        {t("Undo")}</AppButton>
                                ) : null}
                            </div>
                        </section>
                    ) : null}

                    {billingOverview ? (
                        <BillingPaymentMethodsOverview
                            availability={checkoutMethodAvailability}
                            currentMethod={billingOverview.current?.providerPaymentMethod}
                            canChangeMethod={Boolean(
                                billingOverview.current
                                && isSupportedRecurringPaymentMethod(billingOverview.current.providerPaymentMethod)
                                && isBillingPlanId(billingOverview.current.plan)
                                && (billingOverview.current.status === "ACTIVE" || billingOverview.current.status === "AUTHENTICATED")
                                && !billingOverview.current.cancelAtCycleEnd
                                && !pendingReplacement
                            )}
                            changeDisabled={Boolean(billingOverview.experience.activeOperation)}
                            changeLoading={billingOperationLoading}
                            onChangeMethod={() => setMethodConfirmationOpen(true)}
                        />
                    ) : null}

                </SettingsPanel>
                <SettingsPanel id="plans" title={t("Plans")} description={t("Choose the features your workspace needs.")} icon={Sparkles}>
                    <section className="px-5 py-5" aria-labelledby="billing-plans-title">
                        <div className="mb-4">
                            <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-[color:var(--text-muted)]">{t("Plans")}</p>
                            <h3 id="billing-plans-title" className="mt-1 text-base font-semibold text-[color:var(--text-primary)]">
                                {t("Choose the right workspace plan")}</h3>
                            <p className="mt-1 text-xs leading-5 text-[color:var(--text-secondary)]">
                                {t.owned("The selected plan applies only to this branch. Review its charge date and amount before authorizing.")}</p>
                        </div>
                        {billingLoading ? (
                            <div className="flex min-h-28 items-center justify-center text-sm text-[color:var(--text-primary)]">
                                <Loader2 className="mr-2 animate-spin" size={18} />
                                {t("Loading billing plans...")}</div>
                        ) : (
                            <div className="grid gap-3 xl:grid-cols-3">
                                {(billingOverview?.plans ?? []).map(plan => (
                                    <BillingPlanCard
                                        key={plan.id}
                                        plan={plan}
                                        current={billingOverview?.current ?? null}
                                        experience={billingOverview?.experience ?? null}
                                        busyPlan={billingAction}
                                        checkoutReady={checkoutScriptReady}
                                        operationBusy={billingOperationLoading}
                                        onStart={requestSubscription}
                                    />
                                ))}
                            </div>
                        )}
                        <WorkspacePreviews />
                    </section>

                </SettingsPanel>
                <SettingsPanel id="subscription" title={t("Subscription controls")} description={t("Manage renewals and scheduled changes.")} icon={CreditCard}>
                    {billingOverview?.current
                        && (cancellationScheduled || cancellationMode != null) ? (
                        <section className="space-y-3 px-5 py-4" aria-labelledby="subscription-controls-title">
                            <div>
                                <h3 id="subscription-controls-title" className="text-sm font-semibold text-[color:var(--text-primary)]">{t("Subscription controls")}</h3>
                                <p className="mt-1 text-xs text-[color:var(--text-secondary)]">
                                    {t.owned(cancellationMode === "TRIAL" ? "Cancelling the authorized subscription keeps your trial end date unchanged." : "Cancellation preserves access through the end of the current paid billing cycle.")}</p>
                            </div>
                            {cancellationScheduled ? (
                                <div className={cn(formWarningBannerClass, "px-4 py-3 text-sm")}>
                                    {cancellationDate
                                        ? t("Cancellation is scheduled for {date}.", { date: format(new Date(cancellationDate), "PP") })
                                        : t("Cancellation is scheduled")}
                                    {scheduledCancellation && canUndoScheduledChange(scheduledCancellation) && <div className="mt-3"><AppButton variant="secondary" size="sm" disabled={billingOperationLoading} isLoading={billingOperationLoading} onClick={() => void undoCancellation()}>{t("Undo cancellation")}</AppButton></div>}
                                </div>
                            ) : cancellationMode ? (
                                <div className="flex flex-wrap justify-end gap-2">
                                    <AppButton
                                        variant="secondary"
                                        size="sm"
                                        onClick={() => setCancelDialogOpen(true)}
                                        disabled={billingOperationLoading || Boolean(billingOverview.experience.activeOperation) || Boolean(pendingReplacement)}
                                    >
                                        {t.owned(cancellationMode === "TRIAL" ? "Cancel before first charge" : "Cancel at cycle end")}</AppButton>
                                </div>
                            ) : null}
                        </section>
                    ) : null}

                    {billingOverview?.ownerTrialEligibility?.claimable && !billingOverview.trial && (
                        <div className="mx-5 mt-4 rounded-[var(--ui-radius-panel)] border border-[color:var(--ui-badge-cyan-border)] bg-[color:var(--ui-badge-cyan-bg)] px-4 py-3 text-sm text-[color:var(--text-primary)]">
                            <div className="flex flex-wrap items-center justify-between gap-3">
                                <span>{t("Your owner account has one available 30-day Standard trial.")}</span>
                                <AppButton size="sm" disabled={billingOperationLoading} isLoading={billingOperationLoading} onClick={() => void claimTrial()}>
                                    {t("Start trial here")}</AppButton>
                            </div>
                        </div>
                    )}

                    {(billingOverview?.experience.scheduledChanges.length ?? 0) > 0 && (
                        <div className="border-t border-[color:var(--ui-form-section-divider)] px-5 py-4">
                            <h3 className="text-sm font-semibold text-[color:var(--text-primary)]">{t("Scheduled changes")}</h3>
                            <div className="mt-3 space-y-2">
                                {billingOverview?.experience.scheduledChanges.map(change => (
                                    <div key={change.id} className="flex flex-wrap items-center justify-between gap-3 rounded-[var(--ui-radius-control)] border border-[color:var(--ui-form-surface-border)] px-3 py-2 text-xs">
                                        <span className="text-[color:var(--text-primary)]">
                                            {t.owned(formatBillingChangeType(change.type))} · {change.status === "SCHEDULED" ? t("Scheduled") : t("Awaiting confirmation")}
                                            {change.effectiveAt ? ` · ${format(new Date(change.effectiveAt), "PP")}` : ""}
                                        </span>
                                        {canUndoScheduledChange(change) && (
                                            <AppButton variant="secondary" size="sm" disabled={billingOperationLoading} onClick={() => void undoBillingChange(change.id)}>
                                                {t("Undo")}</AppButton>
                                        )}
                                    </div>
                                ))}
                            </div>
                        </div>
                    )}

                </SettingsPanel>
                <SettingsPanel id="branches" title={t.owned("Branch billing")} description={branchName} icon={CreditCard}>
                    <div className="space-y-3 p-4">
                        {org.branches?.filter(branch => branch.id === branchId).map(branch => <div key={branch.id} className="rounded-[var(--ui-radius-control)] border border-[color:var(--ui-panel-border)]" data-selected-branch={searchParams.get("branchId") === branch.id || undefined}>
                            <h3 className="px-3 py-3 text-sm font-semibold">{branch.name}{searchParams.get("branchId") === branch.id && <span className="ml-2 text-xs font-normal text-[color:var(--text-muted)]">{t.owned("Selected branch")}</span>}</h3>
                            <BranchBillingControls organizationId={orgId} branchId={branch.id} branchName={branch.name} billingStatus={branch.billingStatus}
                                returnTo={searchParams.get("returnTo")}
                                canChange={Boolean(billingOverview?.entitlements.canWrite) && !billingOperationLoading}
                                finalBranch={projectedBranchCount <= 1}
                                onChanged={status => {
                                    if (status) setOrg(current => ({ ...current, branches: current.branches?.map(item => item.id === branch.id ? { ...item, billingStatus: status } : item) }));
                                    else setContactRevision(current => current + 1);
                                    window.dispatchEvent(new Event("billing-access-changed"));
                                    void loadBilling();
                                }} />
                        </div>)}
                        {!org.branches && <div role="status" className="text-sm">{contactLoading ? t("Loading") : <><p>{t.owned("Branch billing details are unavailable. Refresh to try again.")}</p><AppButton variant="secondary" onClick={() => { setContactLoading(true); setContactRevision(value => value + 1); }}>{t("Refresh")}</AppButton></>}</div>}
                    </div>
                </SettingsPanel>

                <BillingInvoiceHistory branchId={branchId} organizationId={orgId} refreshKey={billingOverview} />
                <SettingsPanel id="history" title={t("Subscription history")} icon={History}>
                    <div className="px-5 py-4"><BillingHistoryBrowser branchId={branchId} organizationId={orgId} /></div>
                    {(billingOverview?.history.length ?? 0) > 0 ? (
                        <div className="border-t border-[color:var(--ui-form-section-divider)] px-5 py-4">
                            <h3 className="text-sm font-semibold text-[color:var(--text-primary)]">{t("Subscription history")}</h3>
                            <div className="mt-3 space-y-2">
                                {billingOverview?.history.slice(0, 8).map(entry => (
                                    <div
                                        key={entry.id}
                                        className="flex flex-col gap-1 rounded-[var(--ui-radius-control)] border border-[color:var(--ui-form-surface-border)] bg-[color:var(--ui-form-surface-bg)] px-3 py-2 text-xs sm:flex-row sm:items-center sm:justify-between"
                                    >
                                        <span className="font-medium text-[color:var(--text-primary)]">
                                            {entry.plan} · {entry.fromStatus ? `${entry.fromStatus} → ` : ""}{entry.toStatus}
                                        </span>
                                        <span className="text-[color:var(--text-secondary)]">
                                            {entry.source.replaceAll("_", " ")} · {format(new Date(entry.createdAt), "PPp")}
                                        </span>
                                    </div>
                                ))}
                            </div>
                        </div>
                    ) : <p className="px-5 py-4 text-sm text-[color:var(--text-secondary)]">{t("No subscription activity yet.")}</p>}
                </SettingsPanel>

            </SettingsWorkspace>
            {confirmationPlanDetails && billingOverview ? (
                <CheckoutConfirmationDialog
                    branchName={branchName}
                    currentPlanName={billingOverview.current ? billingPlanName(billingOverview.current.plan) : branchPlanLabel(billingOverview.experience.effectivePlan)}
                    isOpen={confirmationPlan != null}
                    loading={billingAction === confirmationPlanDetails.id}
                    purpose={confirmationUsesReplacement ? "REPLACEMENT" : "PLAN"}
                    planName={confirmationPlanDetails.shortName}
                    undoCutoffAt={confirmationUsesReplacement ? billingOverview.experience.planChangeUndoCutoffAt : null}
                    addedFeatures={addedFeatures}
                    downgradeNotice={workspaceDowngradeNotice(billingOverview.experience.effectivePlan, confirmationPlanDetails.id)}
                    {...getPlanConfirmationQuote(confirmationPlanDetails, billingOverview.experience, confirmationUsesReplacement)}
                    changeTiming="AUTHORIZATION"
                    trialEndsAt={billingOverview.experience.trialEndsAt}
                    existingCoverageEndsAt={billingOverview.experience.legacyCoverageEndsAt}
                    providerChargeAt={billingOverview.experience.nextChargeAt}
                    priorBoundary={billingOverview.experience.planChangePriorBoundary}
                    effectiveAt={confirmationUsesReplacement ? billingOverview.experience.planChangeEffectiveAt ?? null : null}
                    contactEmail={org.contactEmail || org.owner?.email}
                    contactPhone={org.contactPhone}
                    testMode={billingOverview.razorpayTestMode}
                    multiMethodEnabled={checkoutMethodAvailability?.mode === "PROVIDER_MANAGED"}
                    onClose={() => setConfirmationPlan(null)}
                    onConfirm={confirmSubscription}
                />
            ) : null}
            <PaymentOutcomeDialog
                outcome={paymentOutcome}
                mode={paymentOutcomeMode}
                retrying={retryingOutcome}
                onRetry={retryPaymentOutcome}
                onClose={() => setPaymentOutcome(null)}
            />
            {billingOverview?.current ? (
                <CheckoutConfirmationDialog
                    branchName={branchName}
                    currentPlanName={billingOverview.current ? billingPlanName(billingOverview.current.plan) : undefined}
                    isOpen={recoveryConfirmationOpen || methodConfirmationOpen}
                    loading={methodConfirmationOpen ? billingOperationLoading : recoveryLoading}
                    purpose={methodConfirmationOpen ? "REPLACEMENT" : "RECOVERY"}
                    planName={billingPlanName(billingOverview.current.plan)}
                    unitAmount={billingOverview.current.unitAmount}
                    quantity={billingOverview.current.quantity}
                    monthlyTotal={billingOverview.experience.monthlyCommitmentSubunits == null ? null : billingOverview.experience.monthlyCommitmentSubunits / 100}
                    trialActive={false}
                    changeTiming="AUTHORIZATION"
                    trialEndsAt={null}
                    providerChargeAt={billingOverview.experience.nextChargeAt}
                    priorBoundary={billingOverview.experience.planChangePriorBoundary}
                    effectiveAt={methodConfirmationOpen ? billingOverview.experience.planChangeEffectiveAt ?? null : null}
                    undoCutoffAt={methodConfirmationOpen ? billingOverview.experience.planChangeUndoCutoffAt : null}
                    planFeeDueToday={methodConfirmationOpen ? 0 : billingOverview.current.monthlyTotal}
                    contactEmail={org.contactEmail || org.owner?.email}
                    contactPhone={org.contactPhone}
                    testMode={billingOverview.razorpayTestMode}
                    multiMethodEnabled={checkoutMethodAvailability?.mode === "PROVIDER_MANAGED"}
                    onClose={() => { setMethodConfirmationOpen(false); setRecoveryConfirmationOpen(false); }}
                    onConfirm={methodConfirmationOpen ? startPaymentMethodChange : startRecovery}
                />
            ) : null}
            <ConfirmDialog
                isOpen={cancelDialogOpen}
                onClose={() => setCancelDialogOpen(false)}
                onConfirm={confirmCancellation}
                loading={cancellingSubscription}
                variant="danger"
                title={t.owned(cancellationMode === "TRIAL" ? "Cancel the authorized subscription?" : "Cancel at cycle end?")}
                description={t.owned(cancellationMode === "TRIAL"
                    ? "Your trial keeps its original end date. Cancellation is scheduled before the first plan charge."
                    : "Your current access remains available until this billing cycle ends. Razorpay will not renew the subscription afterward. Already-paid fees are handled under the Cancellation and Refund Policy.")}
                confirmText="Schedule cancellation"
            />
        </>
    );
}
const TERMINAL_BILLING_STATUSES = new Set(["CANCELLED", "COMPLETED", "EXPIRED"]);
const PROVIDER_PLAN_UPDATE_STATUSES = new Set(["AUTHENTICATED", "ACTIVE"]);
const RECOVERY_BILLING_STATUSES = new Set(["PENDING", "HALTED", "PAUSED"]);
const PENDING_REPLACEMENT_CHANGE_TYPES = new Set([
    "PAYMENT_METHOD_REPLACEMENT",
    "PLAN_UPGRADE",
    "PLAN_DOWNGRADE",
    "TRIAL_SUBSCRIPTION_UPDATE",
    "QUANTITY_INCREASE",
    "BRANCH_REACTIVATION",
    "BRANCH_REMOVAL",
]);
const UNDOABLE_REPLACEMENT_STATUSES = new Set([
    "QUEUED",
    "AWAITING_PAYMENT",
    "SCHEDULED",
    "FAILED",
]);

function canUndoScheduledChange(change: BillingOverview["experience"]["scheduledChanges"][number]) {
    return change.status === "SCHEDULED" && change.canUndo !== false
        && change.failureCategory !== "MANUAL_REVIEW_REQUIRED"
        && (!change.undoCutoffAt || Date.parse(change.undoCutoffAt) > Date.now());
}

/** Mirror the existing service's paid-cycle or active owner-trial cancellation boundary. */
export function getSubscriptionCancellationMode(overview: BillingOverview | null, now = Date.now()): "PAID" | "TRIAL" | null {
    const current = overview?.current;
    if (!current) return null;
    if (current.status === "ACTIVE") return "PAID";
    if (current.status === "AUTHENTICATED"
        && overview.trial?.status === "ACTIVE" && overview.trial.endsAt
        && Date.parse(overview.trial.endsAt) > now) return "TRIAL";
    return null;
}

/** Display only a still-valid, server-recorded grant for this exact replacement. */
export function hasComplimentaryReplacementAccess(overview: BillingOverview | null, now = Date.now()) {
    const current = overview?.current;
    const candidate = overview?.pendingReplacement;
    if (!current || !candidate || !overview?.entitlements.canWrite) return false;
    const change = overview.scheduledChanges.find(item => item.replacementSubscriptionId === candidate.id
        && item.organizationSubscriptionId === current.id);
    if (!change?.accessGrantedAt || change.accessRevokedAt
        || change.failureCategory === "MANUAL_REVIEW_REQUIRED"
        || !["QUEUED", "PROCESSING", "AWAITING_PAYMENT", "SCHEDULED"].includes(change.status)
        || !isSupportedRecurringPaymentMethod(candidate.providerPaymentMethod)) return false;
    const authorizationCurrent = PROVIDER_PLAN_UPDATE_STATUSES.has(candidate.status)
        || (candidate.status === "PENDING" && candidate.providerPaymentMethod === "EMANDATE"
            && !!change.effectiveAt && Date.parse(change.effectiveAt) <= now
            && !!change.accessGraceEndsAt && Date.parse(change.accessGraceEndsAt) > now);
    if (!authorizationCurrent) return false;
    const planUpgrade = planRank(candidate.plan) > planRank(current.plan)
        && candidate.quantity >= current.quantity
        && overview.entitlements.effectivePlan === candidate.plan;
    const branchAddition = candidate.plan === current.plan && candidate.quantity > current.quantity;
    return planUpgrade || branchAddition;
}

function canChangeProviderPlan(subscription: OrganizationSubscriptionDto | null) {
    return Boolean(
        subscription
        && PROVIDER_PLAN_UPDATE_STATUSES.has(subscription.status)
        && isSupportedRecurringPaymentMethod(subscription.providerPaymentMethod)
        && !subscription.cancelAtCycleEnd
    );
}

function requiresReplacementPlanChange(subscription: OrganizationSubscriptionDto | null) {
    // CARD alone does not prove that Razorpay supports changing the mandate:
    // domestic cards cannot change plan/quantity in place. The server uses a
    // replacement until it has an explicit supported provider capability.
    return canChangeProviderPlan(subscription);
}

function planRank(plan: OrganizationSubscriptionDto["plan"]) {
    return billingPlanRank(plan);
}

function formatBillingAction({ paymentAction: action, latestOperation }: BillingOverview["experience"]) {
    if (action === "RETRY_BILLING_CHANGE" && latestOperation?.candidateCancellation) {
        return latestOperation.candidateCancellation === "CHECK" ? "Check cancellation status" : "Retry cancellation";
    }
    const labels: Record<BillingOverview["experience"]["paymentAction"], string> = {
        NONE: "Manage billing",
        CHOOSE_PLAN: "Choose plan",
        CONTINUE_CHECKOUT: "Continue authorization",
        RESUME_PAYMENT_RECOVERY: "Resume payment recovery",
        CHECK_PAYMENT_STATUS: "Check payment status",
        WAIT_FOR_CONFIRMATION: "View confirmation",
        RETRY_AUTHORIZATION: "Retry authorization",
        RETRY_BILLING_CHANGE: "Retry billing change",
        RECONCILE_SOURCE_CANCELLATION: "Check cancellation status",
        UPDATE_CARD: "Update payment method and retry",
        AUTHORIZE_CARD: "Authorize payment method",
    };
    return labels[action];
}

function formatBillingChangeType(type: string) {
    const labels: Record<string, string> = {
        SUBSCRIPTION_AUTHORIZATION: "Subscription authorization",
        TRIAL_SUBSCRIPTION_UPDATE: "Post-trial subscription update",
        PLAN_UPGRADE: "Plan upgrade",
        PLAN_DOWNGRADE: "Plan downgrade",
        QUANTITY_INCREASE: "Branch quantity increase",
        BRANCH_REMOVAL: "Branch removal",
        BRANCH_REACTIVATION: "Branch reactivation",
        PAYMENT_METHOD_REPLACEMENT: "Payment method replacement",
        CANCELLATION: "Subscription cancellation",
    };
    return labels[type] ?? "Billing change";
}

function formatPlanAmount(plan: BillingPlanDto) {
    if (plan.amount == null || plan.custom) return "Custom";
    return new Intl.NumberFormat("en-IN", {
        style: "currency",
        currency: plan.currency,
        maximumFractionDigits: 0,
    }).format(plan.amount);
}

export function getPlanConfirmationQuote(plan: BillingPlanDto, experience: BillingOverview["experience"], replacement: boolean) {
    const unitAmount = plan.amount ?? 0;
    const quantity = 1;
    const monthlyTotal = unitAmount;
    const trialActive = hasActiveBillingTrial(experience);
    return { unitAmount, quantity, monthlyTotal, trialActive, planFeeDueToday: trialActive || replacement || experience.legacyCoverageEndsAt ? 0 : monthlyTotal };
}

function isCurrentBillingPlan(
    plan: BillingPlanDto,
    current: OrganizationSubscriptionDto | null,
    experience: BillingOverview["experience"] | null | undefined
) {
    const effectivePlanId = experience?.effectivePlan;
    return current?.plan === plan.id
        && current.paidThrough != null
        && effectivePlanId === plan.id;
}

function isAuthorizedPostTrialPlan(
    plan: BillingPlanDto,
    current: OrganizationSubscriptionDto | null,
    experience: BillingOverview["experience"] | null | undefined
) {
    const selectedPlanId = experience?.selectedPostTrialPlan;
    return hasActiveBillingTrial(experience)
        && experience?.authorizationStatus === "AUTHORIZED"
        && selectedPlanId === plan.id
        && current?.plan === plan.id;
}

export function BillingPlanCard({
    plan,
    current,
    experience,
    busyPlan,
    checkoutReady,
    operationBusy,
    onStart,
}: {
    plan: BillingPlanDto;
    current: OrganizationSubscriptionDto | null;
    experience: BillingOverview["experience"] | null;
    busyPlan: CheckoutBillingPlanId | null;
    checkoutReady: boolean;
    operationBusy: boolean;
    onStart: (plan: CheckoutBillingPlanId) => void;
}) {
    const t = useTranslation();
    const isCurrent = isCurrentBillingPlan(plan, current, experience);
    const selectedPlanId = experience?.selectedPostTrialPlan;
    const isSelectedAfterTrial = hasActiveBillingTrial(experience) && selectedPlanId === plan.id;
    const isAuthorizedAfterTrial = isAuthorizedPostTrialPlan(plan, current, experience);
    const providerUpdate = canChangeProviderPlan(current);
    const replacementUpdate = requiresReplacementPlanChange(current);
    const recoveryRequired = Boolean(current && RECOVERY_BILLING_STATUSES.has(current.status));
    const cancellationScheduled = Boolean(current?.cancelAtCycleEnd);
    const unsupportedProviderUpdate = Boolean(
        current
        && !TERMINAL_BILLING_STATUSES.has(current.status)
        && current.status !== "CREATED"
        && !providerUpdate
        && !recoveryRequired
        && !cancellationScheduled
    );
    const isBusy = busyPlan === plan.id;
    const operationInProgress = Boolean(experience?.activeOperation);
    const requiresCheckout = !providerUpdate || replacementUpdate;
    const comingSoon = plan.comingSoon || getBillingPlan(plan.id)?.comingSoon;
    const disabled = comingSoon || !isCheckoutBillingPlanId(plan.id)
        || (!checkoutReady && requiresCheckout)
        || operationBusy
        || Boolean(busyPlan)
        || operationInProgress
        || isCurrent
        || isAuthorizedAfterTrial
        || recoveryRequired
        || cancellationScheduled
        || unsupportedProviderUpdate
        || !plan.active;
    let buttonLabel = `Authorize ${plan.shortName}`;
    if (isCurrent) buttonLabel = "Current plan";
    else if (isAuthorizedAfterTrial) buttonLabel = "Authorized for after trial";
    else if (comingSoon) buttonLabel = "Coming soon";
    else if (plan.custom) buttonLabel = "Custom";
    else if (recoveryRequired) buttonLabel = "Resolve payment first";
    else if (cancellationScheduled) buttonLabel = "Undo cancellation first";
    else if (unsupportedProviderUpdate) buttonLabel = "Payment method confirmation required";
    else if (operationInProgress) buttonLabel = "Authorization in progress";
    else if (!checkoutReady && requiresCheckout) buttonLabel = "Loading checkout...";
    else if (providerUpdate && hasActiveBillingTrial(experience)) {
        buttonLabel = `Change to ${plan.shortName} after trial`;
    } else if (providerUpdate && billingPlanRank(plan.id) > billingPlanRank(current?.plan)) {
        buttonLabel = `Upgrade to ${plan.shortName}`;
    } else if (providerUpdate && billingPlanRank(plan.id) < billingPlanRank(current?.plan)) {
        buttonLabel = `Change to ${plan.shortName}`;
    } else if (providerUpdate) buttonLabel = `Change to ${plan.shortName}`;

    return (
        <div className={cn(
            "flex min-h-[340px] flex-col rounded-[var(--ui-radius-panel)] border p-4",
            plan.featured
                ? "border-[color:var(--ui-badge-cyan-border)] bg-[color:var(--ui-badge-cyan-bg)]"
                : "border-[color:var(--ui-panel-border)] bg-[color:var(--ui-form-surface-bg)]"
        )}>
            <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                    <h3 className="text-sm font-semibold text-[color:var(--text-primary)]">{plan.shortName}</h3>
                    <SettingsSubtleText className="mt-1">{t.owned(plan.description)}</SettingsSubtleText>
                    {plan.availabilityNote && <SettingsSubtleText className="mt-2">{t.owned(plan.availabilityNote)}</SettingsSubtleText>}
                </div>
                {plan.featured && (
                    <span className="inline-flex shrink-0 items-center gap-1 rounded-full border border-[color:var(--ui-badge-cyan-border)] bg-[color:var(--ui-form-muted-surface-bg)] px-2 py-1 text-[10px] font-semibold uppercase text-[color:var(--ui-badge-cyan-text)]">
                        <Sparkles size={11} />
                        {t("Popular")}</span>
                )}
            </div>

            <div className="mt-5">
                <span className="text-2xl font-semibold text-[color:var(--text-primary)]">{formatPlanAmount(plan)}</span>
                {!plan.custom && <span className="ml-1 text-xs text-[color:var(--text-secondary)]">{t("/ branch / month")}</span>}
            </div>

            <div className="mt-4 flex flex-wrap gap-2">
                {isCurrent && current && (
                    <span className="rounded-full border border-[color:var(--ui-badge-success-border)] bg-[color:var(--ui-badge-success-bg)] px-2 py-1 text-[10px] font-semibold uppercase text-[color:var(--ui-badge-success-text)]">
                        {t("Current plan")}</span>
                )}
                {isAuthorizedAfterTrial ? (
                    <span className="rounded-full border border-[color:var(--ui-badge-success-border)] bg-[color:var(--ui-badge-success-bg)] px-2 py-1 text-[10px] font-semibold uppercase text-[color:var(--ui-badge-success-text)]">
                        {t("Authorized after trial")}</span>
                ) : isSelectedAfterTrial ? (
                    <span className="rounded-full border border-[color:var(--ui-badge-cyan-border)] bg-[color:var(--ui-badge-cyan-bg)] px-2 py-1 text-[10px] font-semibold uppercase text-[color:var(--ui-badge-cyan-text)]">
                        {t("Selected after trial")}</span>
                ) : null}
                {(!plan.active || comingSoon) && !isCurrent && !isAuthorizedAfterTrial && (
                    <span className="rounded-full border border-[color:var(--ui-form-surface-border)] bg-[color:var(--ui-form-muted-surface-bg)] px-2 py-1 text-[10px] font-semibold uppercase text-[color:var(--text-secondary)]">
                        {plan.custom ? t("Custom") : t.owned("Coming soon")}
                    </span>
                )}
            </div>

            <div className="mt-5 flex-1 space-y-2.5">
                {plan.capabilities.map(capability => (
                    <div key={capability.id} className={cn("flex gap-2 text-sm", capability.included ? "text-[color:var(--text-secondary)]" : "text-[color:var(--text-muted)]")}>
                        {capability.included ? (
                            <CheckCircle2 size={15} className="mt-0.5 shrink-0 text-[color:var(--ui-badge-success-text)]" />
                        ) : (
                            <XCircle size={15} className="mt-0.5 shrink-0 text-[color:var(--text-secondary)]" />
                        )}
                        <span>{t.owned(capability.label)}{capability.included ? "" : t.owned(capability.id === "WHATSAPP_INTEGRATION" ? " — Pro coming soon" : " — Standard")}</span>
                    </div>
                ))}
            </div>

            <AppButton
                variant={plan.featured ? "primary" : "secondary"}
                size="sm"
                className="mt-5 w-full"
                disabled={disabled}
                isLoading={isBusy}
                onClick={() => onStart(plan.id)}
            >
                {t.owned(buttonLabel)}
            </AppButton>
        </div>
    );
}
