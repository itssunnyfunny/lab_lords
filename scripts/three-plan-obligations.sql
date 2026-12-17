-- The source here predates branch agreements. Even one unresolved aggregate
-- obligation requires a separately reconciled transition with the original owner.
-- Only the names of blocking checks leave this session.
SELECT
  EXISTS (SELECT FROM "Organization" WHERE "billingMutationLeaseToken" IS NOT NULL
    OR "billingMutationLeaseUntil" IS NOT NULL) AS billing_lease,
  EXISTS (SELECT FROM "OrganizationSubscription"
    WHERE status NOT IN ('CANCELLED', 'COMPLETED', 'EXPIRED')
       OR ("providerMode" <> 'TEST' AND ("currentOrganizationId" IS NOT NULL OR "pendingReplacementOrganizationId" IS NOT NULL))
       OR "currentOrganizationId" <> "organizationId" OR "pendingReplacementOrganizationId" <> "organizationId"
       OR "paidThrough" > CURRENT_TIMESTAMP OR "currentEnd" > CURRENT_TIMESTAMP
       OR "chargeAt" > CURRENT_TIMESTAMP) AS subscription_or_remaining_access,
  EXISTS (SELECT FROM "OrganizationSubscriptionHistory"
    WHERE "paidThrough" > CURRENT_TIMESTAMP) AS remaining_historical_coverage,
  EXISTS (SELECT FROM "OrganizationBillingChange"
    WHERE status NOT IN ('APPLIED', 'UNDONE', 'SUPERSEDED', 'FAILED')
       OR "operationStatus" NOT IN ('APPLIED', 'DECLINED', 'ABANDONED', 'FAILED')
       OR "failureCategory" = 'MANUAL_REVIEW_REQUIRED'
       OR (status = 'FAILED' AND "resolvedAt" IS NULL)
       OR ("accessGraceEndsAt" > CURRENT_TIMESTAMP AND "accessRevokedAt" IS NULL)
       OR ("accessGrantedAt" IS NOT NULL AND "accessRevokedAt" IS NULL AND status <> 'APPLIED')
  ) AS unresolved_change,
  EXISTS (SELECT FROM "BillingProviderAction"
    WHERE status NOT IN ('CONFIRMED', 'REJECTED')) AS uncertain_provider_action,
  EXISTS (SELECT FROM "RazorpayWebhookEvent"
    WHERE "processedAt" IS NULL OR "processingToken" IS NOT NULL
       OR "processingError" IS NOT NULL OR "processingLeaseUntil" IS NOT NULL) AS unresolved_webhook,
  EXISTS (SELECT FROM "OrganizationSubscriptionInvoice"
    WHERE lower(status) NOT IN ('paid', 'cancelled', 'expired')
       OR "amountDueSubunits" <> 0 OR "evidenceFailureCode" IS NOT NULL
       OR "periodEnd" > CURRENT_TIMESTAMP
       -- Older paid rows can predate versioned payment evidence. Missing dates
       -- are unknown coverage, so a NULL comparison must also block recovery.
       OR (lower(status) = 'paid' AND (
         isfinite("periodStart") AND "periodStart" < "periodEnd"
         AND isfinite("paidAt") AND "paidAt" <= CURRENT_TIMESTAMP
         AND length(btrim("razorpayPaymentId")) > 0
         AND "amountSubunits" > 0 AND "amountPaidSubunits" = "amountSubunits"
         AND (("commercialEvidenceVersion" IS NULL AND "paymentAmountSubunits" IS NULL
               AND "paymentCurrency" IS NULL AND "paymentStatus" IS NULL AND "paymentCaptured" IS NULL)
           OR ("paymentAmountSubunits" = "amountSubunits" AND "paymentCurrency" = upper(currency)
               AND lower("paymentStatus") = 'captured' AND "paymentCaptured"))
       ) IS NOT TRUE)
       OR (lower(status) IN ('cancelled','expired') AND ("amountPaidSubunits" <> 0
         OR "paymentAmountSubunits" <> 0 OR "paymentCaptured" OR lower("paymentStatus") = 'captured'))
  ) AS invoice_or_coverage,
  EXISTS (SELECT FROM "OrganizationOfferGrant"
    WHERE status IN ('ELIGIBLE', 'RESERVED')) AS outstanding_offer_grant,
  EXISTS (SELECT FROM "RazorpayPlanProvisioning"
    WHERE status <> 'READY' OR "leaseToken" IS NOT NULL OR "leaseUntil" IS NOT NULL
       OR "razorpayPlanId" IS NULL OR "catalogKey" NOT LIKE 'razorpay-plan:v1:%')
    OR EXISTS (SELECT FROM "SaasRazorpayPlan"
      WHERE "catalogKey" NOT LIKE 'razorpay-plan:v1:%') AS provisioning_or_catalogue_identity;
