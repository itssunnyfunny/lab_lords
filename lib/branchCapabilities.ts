import { accountBillingHref } from "@/lib/accountNavigation";
import { getBillingPlan, type BillingEntitlement } from "@/lib/billingPlans";
import type { BranchAccess, CapabilityDecision, StaffAction } from "@/types";

type CapabilityRequirement = {
    permissions?: readonly StaffAction[];
    entitlement?: BillingEntitlement;
    mutation?: boolean;
    fullWorkspace?: boolean;
};

export const BRANCH_CAPABILITIES = {
    dashboard: { fullWorkspace: true },
    basicOverview: {},
    fullWorkspace: { fullWorkspace: true },
    importView: { permissions: ["students"] },
    studentsView: { permissions: ["students"] },
    attendanceView: { fullWorkspace: true, permissions: ["students"] },
    attendanceRecord: { fullWorkspace: true, permissions: ["students"], mutation: true },
    attendanceCorrect: { fullWorkspace: true, permissions: ["students", "manage_branch"], mutation: true },
    studentsManage: { permissions: ["students"], mutation: true },
    importStudents: { permissions: ["students"], mutation: true },
    allocationsView: { permissions: ["seat_allocation"] },
    allocationsManage: { permissions: ["seat_allocation"], mutation: true },
    seatsView: { permissions: ["seat_allocation"] },
    lockersView: { fullWorkspace: true, permissions: ["seat_allocation", "students"] },
    lockersIssue: { fullWorkspace: true, permissions: ["seat_allocation", "students"], mutation: true },
    lockersCreate: { fullWorkspace: true, permissions: ["seat_allocation", "students", "manage_branch"], mutation: true },
    seatsManage: { permissions: ["manage_branch"], mutation: true },
    shiftsView: { permissions: ["seat_allocation"] },
    shiftsManage: { permissions: ["manage_branch"], mutation: true },
    paymentsView: { permissions: ["view_payments"] },
    paymentsGenerate: { permissions: ["view_payments", "generate_payments"], mutation: true },
    paymentsRecord: { permissions: ["view_payments", "mark_payment_paid"], mutation: true },
    paymentsWaive: { permissions: ["view_payments", "waive_payments"], mutation: true },
    overdueView: { fullWorkspace: true, permissions: ["view_payments"] },
    analyticsView: { permissions: ["analytics"], entitlement: "ADVANCED_ANALYTICS" },
    analyticsFinanceView: { permissions: ["analytics", "view_payments"], entitlement: "ADVANCED_ANALYTICS" },
    staffView: { permissions: ["manage_branch"], entitlement: "STAFF_MANAGEMENT" },
    staffManage: { permissions: ["staff_management"], entitlement: "STAFF_MANAGEMENT", mutation: true },
    aiUse: { permissions: ["analytics", "view_payments"], entitlement: "AI_ACCESS" },
    aiGenerate: { permissions: ["analytics", "view_payments"], entitlement: "AI_ACCESS", mutation: true },
    whatsappView: { permissions: ["view_whatsapp"], entitlement: "WHATSAPP_AUTOMATION" },
    whatsappSend: { permissions: ["view_whatsapp", "send_whatsapp"], entitlement: "WHATSAPP_AUTOMATION", mutation: true },
    whatsappManage: { permissions: ["manage_whatsapp"], entitlement: "WHATSAPP_AUTOMATION", mutation: true },
    whatsappReportReceive: {
        permissions: ["view_whatsapp", "receive_whatsapp_reports", "view_payments", "analytics"],
        entitlement: "WHATSAPP_AUTOMATION",
    },
    whatsappReportOperate: {
        permissions: ["view_whatsapp", "receive_whatsapp_reports", "view_payments", "analytics"],
        entitlement: "WHATSAPP_AUTOMATION",
        mutation: true,
    },
    whatsappServiceNotice: {
        permissions: ["view_whatsapp", "send_whatsapp", "manage_whatsapp"],
        entitlement: "WHATSAPP_AUTOMATION",
        mutation: true,
    },
    whatsappServiceNoticeView: {
        permissions: ["view_whatsapp", "send_whatsapp", "manage_whatsapp"],
        entitlement: "WHATSAPP_AUTOMATION",
    },
    settingsManage: { permissions: ["manage_branch"], mutation: true },
} as const satisfies Record<string, CapabilityRequirement>;

export type BranchCapabilityKey = keyof typeof BRANCH_CAPABILITIES;

const ALLOWED_BRANCH_STATES = new Set(["ACTIVE"]);

function billingRecoveryHref(access: BranchAccess) {
    if (!access.isOwner && !access.billingExperience?.viewer.canManageBilling) return null;
    return accountBillingHref(access.organizationId, access.branchId, `/branch/${access.branchId}`);
}

export function getBranchCapabilityDecision(
    access: BranchAccess | null | undefined,
    capability: BranchCapabilityKey
): CapabilityDecision {
    const requirement: CapabilityRequirement = BRANCH_CAPABILITIES[capability];

    if (!access) {
        return {
            allowed: false,
            blocker: "permission",
            reason: "Branch access is unavailable.",
            recoveryHref: null,
        };
    }

    const missingPermission = requirement.permissions?.find(
        permission => !access.permissions[permission]
    );
    if (missingPermission) {
        return {
            allowed: false,
            blocker: "permission",
            reason: "Your role does not include this action.",
            recoveryHref: null,
        };
    }

    const fullWorkspace = ["STANDARD", "STANDARD_TRIAL", "PRO"].includes(
        access.branchStatus ? access.effectivePlan : access.billingExperience?.effectivePlan ?? access.effectivePlan
    );
    const needsUpgrade = (requirement.fullWorkspace && !fullWorkspace)
        || (requirement.entitlement && !access.entitlements.includes(requirement.entitlement));
    if (requirement.mutation || (access.canWrite === false && needsUpgrade)) {
        const branchStatus = access.branchStatus ?? access.billingExperience?.branch?.billingStatus;
        if (branchStatus && !ALLOWED_BRANCH_STATES.has(branchStatus)) {
            return {
                allowed: false,
                blocker: "branch_state",
                reason: branchStatus === "PENDING_ACTIVATION"
                    ? "Activate this branch before making changes."
                    : branchStatus === "REMOVAL_SCHEDULED"
                        ? "Changes are unavailable while branch removal is scheduled."
                        : "This branch is archived and cannot be changed.",
                recoveryHref: billingRecoveryHref(access),
            };
        }

        if (access.canWrite === false || access.billingExperience?.accessMode === "READ_ONLY") {
            return {
                allowed: false,
                blocker: "read_only",
                reason: access.billingExperience?.customerMessage || access.accessReason || "This workspace is read-only.",
                recoveryHref: billingRecoveryHref(access),
            };
        }
    }

    if (requirement.fullWorkspace && !fullWorkspace) {
        return { allowed: false, blocker: "entitlement", reason: `${access.branchName} needs the Standard plan for this feature.`, recoveryHref: billingRecoveryHref(access) };
    }

    if (requirement.entitlement && !access.entitlements.includes(requirement.entitlement)) {
        const requiredPlan = requirement.entitlement === "WHATSAPP_AUTOMATION" ? "Pro" : "Standard";
        if (requiredPlan === "Pro" && getBillingPlan("PRO")?.comingSoon) {
            return { allowed: false, blocker: "entitlement", reason: "Pro is coming soon. WhatsApp automation is on hold.", recoveryHref: null };
        }
        return {
            allowed: false,
            blocker: "entitlement",
            reason: access.isOwner
                ? `${access.branchName} needs the ${requiredPlan} plan for this feature.`
                : `The owner needs to enable the ${requiredPlan} plan for ${access.branchName}.`,
            recoveryHref: billingRecoveryHref(access),
        };
    }

    return { allowed: true, blocker: null, reason: null, recoveryHref: null };
}

export function hasBranchCapability(
    access: BranchAccess | null | undefined,
    capability: BranchCapabilityKey
) {
    return getBranchCapabilityDecision(access, capability).allowed;
}
