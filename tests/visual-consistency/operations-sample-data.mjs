// Each fixture gets fresh mutable rows. Both preview servers load the same sample records.
/** @param {ReturnType<typeof import("../../lib/billingPlans").publicBillingPlans>} plans */
export function createReviewSettings(plans) {
    const now = "2026-09-22T09:30:00.000Z";
    const account = {
        id: "pilot-owner", name: "Ananya Sharma", email: "owner@example.invalid", phone: "+91 98765 43210",
        timezone: "Asia/Kolkata", locale: "en-IN", dateFormat: "dd MMM yyyy",
        interfaceLanguage: "en", documentLanguage: "en", themePreference: "system",
        densityPreference: "comfortable", defaultMessageLanguage: "en",
        defaultLandingPage: "org", createdAt: "2025-09-01T00:00:00.000Z",
        organizations: [{ id: "org-pilot", name: "Shanti Learning Spaces", businessType: "Library", branches: [{ id: "pilot" }] }],
        staff: [],
    };
    const branch = {
        id: "pilot", name: "Shanti Study Library", city: "Lucknow", address: "Hazratganj, Lucknow",
        contactPhone: "+91 98765 43210", openingTime: "06:00", closingTime: "22:00",
        defaultFee: 1400, defaultAdmissionFee: 200, defaultMessageLanguage: "en", reminderTone: "polite",
        aiEnabled: true, createdAt: "2025-09-01T00:00:00.000Z", lastDataChange: now,
        organization: { id: "org-pilot", name: "Shanti Learning Spaces" },
        _count: { seats: 16, students: 3, shifts: 2, payments: 2, staff: 1 },
        shifts: [{ id: "shift-morning", name: "Morning", startTime: "06:00", endTime: "12:00", price: 1400, isReserved: false }],
        staff: [{ id: "staff-owner", role: "OWNER", user: { id: "pilot-owner", name: "Ananya Sharma", email: "owner@example.invalid" } }],
    };
    const org = {
        id: "org-pilot", name: "Shanti Learning Spaces", businessType: "Library", legalName: "Shanti Learning Spaces",
        contactEmail: "owner@example.invalid", contactPhone: "+91 98765 43210", address: "Hazratganj, Lucknow",
        timezone: "Asia/Kolkata", currency: "INR", weekStartsOn: 1, paymentGraceDays: 5,
        ownerId: "pilot-owner", owner: { id: "pilot-owner", name: "Ananya Sharma", email: "owner@example.invalid" },
        subscription: null, createdAt: "2025-09-01T00:00:00.000Z",
        branches: [{ id: "pilot", name: "Shanti Study Library", city: "Lucknow", billingStatus: "ACTIVE", createdAt: "2025-09-01T00:00:00.000Z" }],
        _count: { branches: 1 },
    };
    const experience = {
        organizationId: "org-pilot", accessMode: "FULL", effectivePlan: "STANDARD", selectedPostTrialPlan: "STANDARD",
        independentBilling: true, billingAccessSource: "PAID", monthlyCommitmentSubunits: 29_900,
        planChangeEffectiveAt: "2027-01-22T00:00:00Z", planChangeUndoCutoffAt: "2027-01-20T00:00:00Z",
        providerStatus: "ACTIVE", customerState: "STANDARD_ACTIVE", customerMessage: "Standard workspace is active.",
        trialEndsAt: null, trialDaysRemaining: null, paidThrough: "2026-10-22T00:00:00.000Z",
        confirmedQuantity: 1, projectedQuantity: 1, currentUnitAmount: 299, currentMonthlyTotal: 299,
        projectedUnitAmount: 299, projectedMonthlyTotal: 299, authorizationStatus: "AUTHORIZED",
        planFeeDueToday: 0, nextChargeAt: "2026-10-22T00:00:00.000Z", paymentAction: "NONE",
        entitlements: ["STAFF_MANAGEMENT", "ADVANCED_ANALYTICS"], latestOperation: null, activeOperation: null,
        scheduledChanges: [], branch: { id: branch.id, name: branch.name, billingStatus: "ACTIVE" }, viewer: { isOwner: true, canManageBilling: true }, hasActiveOperation: false,
    };
    const current = {
        id: "subscription-pilot", organizationId: "org-pilot", position: "CURRENT", replacesSubscriptionId: null,
        plan: "STANDARD", planName: "Standard", shortName: "Standard", amount: 299, amountSubunits: 29900,
        currency: "INR", period: "monthly", interval: 1, totalCount: 120, quantity: 1, unitAmount: 299,
        monthlyTotal: 299, status: "ACTIVE", razorpaySubscriptionId: "synthetic-subscription",
        currentStart: "2026-09-22T00:00:00.000Z", currentEnd: "2026-10-22T00:00:00.000Z",
        chargeAt: "2026-10-22T00:00:00.000Z", endedAt: null, providerStartAt: null,
        authorizationExpiresAt: null, providerPaymentMethod: "CARD", paidThrough: "2026-10-22T00:00:00.000Z",
        cancelAtCycleEnd: false, cancellationRequestedAt: null, cancellationScheduledAt: null, cancelledAt: null,
        createdAt: now, updatedAt: now,
    };
    const billingOverview = {
        experience, razorpayTestMode: true, multiMethodSubscriptionsEnabled: false,
        plans,
        current, pendingReplacement: null, history: [],
        entitlements: { organizationId: "org-pilot", plan: "STANDARD", effectivePlan: "STANDARD", subscriptionStatus: "ACTIVE", fallbackAccess: false, entitlements: ["STAFF_MANAGEMENT"], limits: { maxBranches: null }, usage: { branches: 1 }, accessMode: "FULL", canWrite: true, accessReason: "" },
        billingModelVersion: "BRANCH_V3", trial: null, ownerTrialEligibility: { status: "USED", claimable: false, boundOrganizationId: "org-pilot" },
        paymentMethod: "CARD", invoices: [], scheduledChanges: [],
    };
    const operation = {
        id: "change-pilot", organizationId: "org-pilot", type: "PLAN_UPGRADE", queueStatus: "DONE",
        operationStatus: "APPLIED", returnPath: "/org/org-pilot/settings#billing", confirmationDeadlineAt: null,
        failureCategory: null, failureCode: null, providerPaymentId: "synthetic-payment", message: null,
        effectiveAt: now, createdAt: now, updatedAt: now,
    };

    return { account, branch, org, billingOverview, operation };
}

export function createReviewStaff() {
    return [
        { id: "synthetic-manager", branchId: "pilot", userId: "synthetic-user-1", role: "MANAGER", createdAt: new Date("2026-08-01T00:00:00Z"), user: { id: "synthetic-user-1", name: "Aditi Sharma", email: "aditi@example.test" }, permissionOverrides: [] },
        { id: "synthetic-desk", branchId: "pilot", userId: "synthetic-user-2", role: "STAFF", createdAt: new Date("2026-09-01T00:00:00Z"), user: { id: "synthetic-user-2", name: "Rohan Patel", email: "rohan@example.test" }, permissionOverrides: [{ id: "synthetic-override", staffId: "synthetic-desk", action: "VIEW_PAYMENTS", allowed: false, createdAt: new Date("2026-09-01T00:00:00Z"), updatedAt: new Date("2026-09-01T00:00:00Z") }] },
        { id: "synthetic-long", branchId: "pilot", userId: "synthetic-user-3", role: "STAFF", createdAt: new Date("2026-09-12T00:00:00Z"), user: { id: "synthetic-user-3", name: "सिंथेटिक सदस्य आराध्या शर्मा लंबा नाम", email: "very.long.synthetic.address.for.wrapping@example.test" }, permissionOverrides: [] },
    ];
}

export function createReviewTasks() {
    const rows = [
        { id: "synthetic-open-1", title: "Review evening shift roster", status: "OPEN", dueAt: "2026-09-23T13:00:00.000Z", assigneeId: "synthetic-owner", assigneeName: "Aditi Sharma", createdAt: "2026-09-20T08:00:00.000Z", updatedAt: "2026-09-22T09:00:00.000Z" },
        { id: "synthetic-open-2", title: "Follow up on a very long accessibility and seating request that should wrap without truncating any words", status: "OPEN", dueAt: null, assigneeId: null, assigneeName: null, createdAt: "2026-09-21T08:00:00.000Z", updatedAt: "2026-09-22T10:00:00.000Z" },
        { id: "synthetic-done-1", title: "Check entry desk supplies", status: "DONE", dueAt: "2026-09-24T05:30:00.000Z", assigneeId: "synthetic-manager", assigneeName: "Rohan Patel", createdAt: "2026-09-18T08:00:00.000Z", updatedAt: "2026-09-22T11:00:00.000Z" },
    ];
    const sourceItems = [
        { key: "overdue-synthetic", kind: "OVERDUE", count: 2, href: "/branch/pilot/overdue", read: false, snoozedUntil: null, dismissed: false },
        { key: "task-synthetic", kind: "TASK", count: 1, href: "/branch/pilot/tasks", read: false, snoozedUntil: null, dismissed: false },
        { key: "attendance-synthetic", kind: "ATTENDANCE", count: 1, href: "/branch/pilot/attendance", read: false, snoozedUntil: null, dismissed: false },
    ];
    return { rows, sourceItems };
}

export function createDashboardSetup() {
    const expectations = [{ id: "expectation-a", studentId: "student-aarav", studentName: "Aarav Mehta", weekdays: [1, 3, 5], expectedBy: "09:00", enabled: true }];
    const students = [{ id: "student-aarav", name: "Aarav Mehta" }, { id: "student-nisha", name: "Nisha Verma" }];
    const terms = [{ id: "term-a", studentId: "student-aarav", studentName: "Aarav Mehta", label: "Quarterly", startDate: "2026-07-01", endDate: "2026-09-30", status: "ACTIVE", revision: 1 }];
    return { expectations, students, terms };
}

export const organizationSnapshot = {
    asOf: "2026-09-28T06:00:00.000Z",
    organization: { totalBranches: 1 },
    seats: { totalSeats: 16, occupiedSeats: 2, utilizationRatio: 0.125, physicalSeats: 8, totalSlots: 16, usedSlots: 2 },
    students: { active: 3, inactive: 0, total: 3 },
    payments: { dueCount: 2, paidCount: 2, overdueCount: 2, dueAmount: 2400, paidAmount: 1900 },
    branches: [{ branchId: "pilot", branchName: "Shanti Study Library", snapshot: {
        seats: { overall: { totalSeats: 16, occupiedSeats: 2, utilizationRatio: 0.125 } },
        students: { status: { active: 3, inactive: 0, total: 3 }, seating: { seated: 2, notSeated: 1, activeStudents: 3 } },
        payments: { dueCount: 2, paidCount: 2, overdueCount: 2, dueAmount: 2400, paidAmount: 1900 },
    } }],
};
