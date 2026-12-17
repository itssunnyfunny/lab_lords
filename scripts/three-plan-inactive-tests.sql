-- Additional guard for clearing obsolete test preferences. The common
-- obligations check separately rules out remaining coverage and open work.
SELECT
  EXISTS (
    SELECT FROM "Organization" o
    WHERE o."selectedPostTrialPlan"::text IN ('CUSTOM', 'AGENT_CONTROL')
      AND (
        -- Another tenant's Test ledger cannot classify an empty workspace.
        NOT EXISTS (
          SELECT FROM "OrganizationSubscription" s
          WHERE s."organizationId" = o.id AND s."providerMode" = 'TEST'
            AND s.status IN ('CANCELLED', 'COMPLETED', 'EXPIRED')
        )
        OR EXISTS (
          SELECT FROM "OwnerTrialGrant" g
          WHERE (g."organizationId" = o.id OR g."ownerId" = o."ownerId")
            AND (g."ownerId" <> o."ownerId" OR g.status NOT IN ('EXPIRED', 'REVOKED')
              OR (isfinite(g."trialStartedAt") AND g."trialStartedAt" < g."trialEndsAt"
                AND g."trialEndsAt" <= CURRENT_TIMESTAMP) IS NOT TRUE)
        )
      )
  ) AS unverified_inactive_test,
  -- The optional cleanup is available only on an entirely Test ledger.
  EXISTS (SELECT FROM "OrganizationSubscription" WHERE "providerMode" IS DISTINCT FROM 'TEST')
  OR EXISTS (SELECT FROM "BillingProviderAction" WHERE "providerMode" IS DISTINCT FROM 'TEST')
  OR EXISTS (SELECT FROM "OrganizationSubscriptionInvoice" WHERE "providerMode" IS DISTINCT FROM 'TEST')
  OR EXISTS (SELECT FROM "BillingOffer" WHERE "providerMode" IS DISTINCT FROM 'TEST')
  OR EXISTS (SELECT FROM "SaasRazorpayPlan" WHERE "providerMode" IS DISTINCT FROM 'TEST'
    OR "catalogKey" NOT LIKE 'razorpay-plan:v1:TEST:%')
  OR EXISTS (SELECT FROM "RazorpayPlanProvisioning" WHERE "providerMode" IS DISTINCT FROM 'TEST'
    OR "catalogKey" NOT LIKE 'razorpay-plan:v1:TEST:%')
  OR EXISTS (
    SELECT FROM "OrganizationBillingChange" c
    WHERE c."authorizedProviderMode" = 'LIVE'
      OR (c."authorizedProviderMode" IS NULL AND (
        -- A purely local branch closure or reopening has no provider mode.
        c.type NOT IN ('BRANCH_REMOVAL', 'BRANCH_REACTIVATION')
        OR c."organizationSubscriptionId" IS NOT NULL OR c."replacementSubscriptionId" IS NOT NULL
        OR c."commercialIntentVersion" IS NOT NULL OR c."provisioningIntentVersion" IS NOT NULL
        OR c."provisioningSourceSubscriptionId" IS NOT NULL OR c."providerMutationAdmittedAt" IS NOT NULL
        OR c."authorizedProviderStartAt" IS NOT NULL OR c."authorizedProviderExpireAt" IS NOT NULL
        OR c."providerInvoiceId" IS NOT NULL OR c."providerPaymentId" IS NOT NULL
        OR c."checkoutOpenedAt" IS NOT NULL OR c."verificationStartedAt" IS NOT NULL
        OR c."providerConfirmedAt" IS NOT NULL
        OR EXISTS (SELECT FROM "BillingProviderAction" a WHERE a."changeId" = c.id)
      ))
  )
  -- Receipts without their own mode must identify the same tenant's Test subscription.
  OR EXISTS (
    SELECT FROM (
      SELECT "organizationId", "organizationSubscriptionId", "razorpaySubscriptionId" FROM "RazorpayWebhookEvent"
      UNION ALL
      SELECT "organizationId", "organizationSubscriptionId", "razorpaySubscriptionId" FROM "OrganizationSubscriptionHistory"
    ) r
    WHERE NOT EXISTS (
      SELECT FROM "OrganizationSubscription" s
      WHERE s.id = r."organizationSubscriptionId" AND s."organizationId" = r."organizationId"
        AND s."razorpaySubscriptionId" = r."razorpaySubscriptionId" AND s."providerMode" = 'TEST'
    )
  )
  OR EXISTS (
    SELECT FROM "OrganizationBillingChangeAudit" a
    WHERE a."providerSubscriptionId" IS NOT NULL AND NOT EXISTS (
      SELECT FROM "OrganizationSubscription" s
      WHERE s."organizationId" = a."organizationId"
        AND s."razorpaySubscriptionId" = a."providerSubscriptionId" AND s."providerMode" = 'TEST'
    )
  ) AS live_or_unclassified_billing;
