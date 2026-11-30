import type {
    ImportAITrace,
    ImportPaymentMapping,
} from "@/importing/contracts/import-session.contract";
import type { ImportReadinessPolicy } from "@/importing/contracts/import-v2.contract";
import { compactImportText, indexPaymentLegend } from "./row-normalizer";

export type ImportWizardTone = "success" | "warning" | "danger" | "default" | "cyan" | "purple";

const importStatusLabels: Record<string, string> = {
    UPLOADED: "Uploaded",
    ANALYZING: "Analyzing",
    NEEDS_MAPPING: "Needs mapping",
    NEEDS_INFO: "Needs info",
    VALIDATED: "Validated",
    READY_TO_COMMIT: "Ready",
    COMMITTING: "Importing",
    COMMITTED: "Committed",
    PARTIAL: "Partial",
    FAILED: "Failed",
    CANCELLED: "Cancelled",
    READY: "Ready",
    NEEDS_REVIEW: "Needs review",
    WARNING: "Warning",
    BLOCKED: "Blocked",
    DUPLICATE: "Possible duplicate",
    CONFLICT: "Conflict",
    SKIPPED: "Skipped",
    IMPORTED: "Imported",
    QUEUED: "Queued",
    RUNNING: "Running",
    WAITING_FOR_USER: "Waiting for confirmation",
    COMPLETED: "Completed",
    COMPLETED_WITH_ISSUES: "Completed with issues",
    RETRYABLE_FAILURE: "Retry available",
    PERMANENT_FAILURE: "Failed",
    CANCEL_REQUESTED: "Cancelling",
    SUPERSEDED: "Replaced by newer run",
};

export function labelImportStatus(status: string | undefined | null) {
    if (!status) return "Unknown";
    return importStatusLabels[status] ?? status.replace(/_/g, " ").toLowerCase();
}

export function statusTone(status: string | undefined | null): ImportWizardTone {
    if (!status) return "default";
    if (["READY", "READY_TO_COMMIT", "IMPORTED", "COMMITTED", "SUCCESS", "COMPLETED"].includes(status)) return "success";
    if (["WARNING", "NEEDS_REVIEW", "DUPLICATE", "VALIDATED", "NEEDS_INFO", "PARTIAL", "COMPLETED_WITH_ISSUES", "RETRYABLE_FAILURE", "CANCEL_REQUESTED"].includes(status)) return "warning";
    if (["BLOCKED", "CONFLICT", "FAILED", "PERMANENT_FAILURE"].includes(status)) return "danger";
    if (["SKIPPED", "CANCELLED", "SUPERSEDED"].includes(status)) return "default";
    return "cyan";
}

export function paymentLegendForRowReview(mapping?: ImportPaymentMapping) {
    if (!mapping?.confirmed) return null;
    const { conflictingLabels } = indexPaymentLegend(mapping);
    if (!conflictingLabels.size) return null;
    const unambiguous = (value: string) => !conflictingLabels.has(compactImportText(value).toLowerCase());
    // Unlisted words in a confirmed legend already resolve to UNCLEAR.
    return {
        ...mapping,
        paidValues: mapping.paidValues.filter(unambiguous),
        unpaidValues: mapping.unpaidValues.filter(unambiguous),
        waivedValues: mapping.waivedValues.filter(unambiguous),
    };
}

export function isImportPlanFresh(
    plan: { planVersion?: string; readinessPolicy?: ImportReadinessPolicy; revision?: number } | null | undefined,
    readinessPolicy: ImportReadinessPolicy,
    revision?: number
) {
    return Boolean(
        plan?.planVersion &&
        plan.readinessPolicy === readinessPolicy &&
        (revision === undefined || plan.revision === revision)
    );
}

export function aiAssistanceState(input: {
    ai?: ImportAITrace;
    usedFallback?: boolean;
    mappingNeedsReview?: boolean;
}) {
    const status = input.ai?.status;
    const fallbackReason = input.ai?.fallbackReason ?? input.ai?.error;
    if (!status && !input.usedFallback) {
        return {
            tone: "cyan" as const,
            title: "Manual review ready",
            message: "Column meanings can be reviewed manually before any import runs.",
            needsMappingReview: Boolean(input.mappingNeedsReview),
        };
    }

    if (status === "success" && !input.usedFallback) {
        return {
            tone: input.mappingNeedsReview ? "warning" as const : "success" as const,
            title: input.mappingNeedsReview ? "AI suggestions need review" : "AI suggestions available",
            message: input.mappingNeedsReview
                ? "Some suggested column meanings were left for manual confirmation."
                : "AI suggested column meanings, and deterministic checks will still decide what is importable.",
            needsMappingReview: Boolean(input.mappingNeedsReview),
        };
    }

    return {
        tone: "warning" as const,
        title: "AI unavailable, import can continue",
        message: fallbackReason
            ? `${fallbackReason} Deterministic matching is in use.`
            : "Deterministic matching is in use, and manual review remains available.",
        // AI availability is advisory. Once every suggestion has been explicitly
        // reviewed, including columns intentionally mapped to "ignore", the
        // mapping step is complete even if the original suggestion used fallback.
        needsMappingReview: input.mappingNeedsReview ?? true,
    };
}
