"use client";
import { LocalizedError } from "@/components/settings/LocalizedText";
import { useTranslation } from "@/components/settings/LocalizedText";

import { useCallback, useEffect, useRef, useState } from "react";
import { useParams, useSearchParams } from "next/navigation";
import Link from "next/link";
import { appActionClassName } from "@/components/ui/AppButton";
import type { ShiftImpactAnalysis } from "@/services/shift.service";
import { AppButton, AppPanel, AppSelect, Dialog, PageLoadingSkeleton, PageShell, useToast } from "@/components/ui";
import { Button } from "@/components/ui/Button";
import { ConfirmDialog } from "@/components/ui/ConfirmDialog";
import { RowActionsMenu, type RowActionsMenuItem } from "@/components/ui/RowActionsMenu";
import {
    formCompactLabelClass,
    formControlClass,
    formErrorBannerClass,
    formHelpTextClass,
    formIconClass,
    formSurfaceClass,
    formWarningActionClass,
    formWarningBannerClass,
} from "@/components/ui/formSurface";
import {
    pageDescriptionClass,
    pageEmptyStateClass,
    pageEyebrowClass,
    pageErrorIconClass,
    pageErrorStateClass,
    pageInsetHoverClass,
    pageInsetSurfaceClass,
    pageMutedTextClass,
    pageSubtleTextClass,
    pageTableBodyDividerClass,
    pageTableHeadClass,
    pageTableRowClass,
    pageTitleClass,
} from "@/components/ui/pageSurface";
import { FieldError, fieldErrorClass, fieldErrorProps, useInlineFieldErrors } from "@/components/ui/InlineFieldError";
import { BranchAccessGuard } from "@/components/auth/BranchAccessGuard";
import {
    Pencil, Trash2,
    Loader2, AlertCircle, Clock, IndianRupee,
    CheckCircle2, AlertTriangle,
    Users, ArrowRight, RefreshCw, Ban, Layers,
} from "lucide-react";
import { cn } from "@/lib/utils";
import { notifyWorkspaceEdit } from "@/lib/workspaceNavigationGuard";
import { parseNullableTime, timesOverlap } from "@/utils/shiftTime";
import {
    FORM_LIMITS,
    parseIntegerField,
    validateOptionalTime,
    validateRequiredText,
} from "@/lib/formValidation";
import { BRANCH_PAGE_ACCESS } from "@/lib/branchPageAccess";
import { getPermissionHelpText } from "@/lib/permissionMessages";
import { getBranchCapabilityDecision } from "@/lib/branchCapabilities";
import { useUserPreferences } from "@/components/settings/UserPreferencesApplier";
import type { CapabilityDecision } from "@/types";

function formatMins(mins: number) {
    let raw = mins;
    if (raw < 0) raw += 1440;
    raw = raw % 1440;
    const h = Math.floor(raw / 60);
    const m = raw % 60;
    return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
}

// ─── Types ─────────────────────────────────────────────────────────────────────

interface Shift {
    id: string;
    name: string;
    startTime: string | null;
    endTime: string | null;
    isReserved: boolean;
    price: number;
}

interface MultiShift {
    id: string;
    name: string;
    price: number;
    components: {
        shiftId: string;
        shiftName: string;
        startTime: string | null;
        endTime: string | null;
        order: number;
    }[];
}

// ─── Add/Edit Dialog ────────────────────────────────────────────────────────────

type DeleteResolution =
    | { type: "END_ALL" }
    | { type: "REALLOCATE_BULK"; targetShiftId: string }
    | { type: "REALLOCATE_MANUAL"; assignments: { allocationId: string; targetShiftId: string }[] };

function getErrorMessage(err: unknown, fallback = "Something went wrong.") {
    return err instanceof Error ? err.message : fallback;
}

interface ShiftDialogProps {
    isOpen: boolean;
    mode: "add" | "edit";
    initial?: Shift;
    branchId: string;
    existingShifts: Shift[];
    onClose: () => void;
    onSuccess: (shift: Shift) => void;
}

function ShiftDialog({ isOpen, mode, initial, branchId, existingShifts, onClose, onSuccess }: ShiftDialogProps) {
    const t = useTranslation();
    const [name, setName] = useState("");
    const [startTime, setStartTime] = useState("");
    const [endTime, setEndTime] = useState("");
    const [price, setPrice] = useState("0");
    const [isReserved, setIsReserved] = useState(false);
    const [loading, setLoading] = useState(false);
    const [error, setError] = useState<string | null>(null);
    // Only activate the overlap guard when the user has actually touched a time
    // field in this session (or when adding a brand-new shift).
    const [timesTouched, setTimesTouched] = useState(false);
    const {
        markTouched,
        markSubmitted,
        resetFieldErrors,
        visibleError,
    } = useInlineFieldErrors<"name" | "startTime" | "endTime" | "timePair" | "price" | "overlap">();

    useEffect(() => {
        if (isOpen) {
            setName(initial?.name ?? "");
            setStartTime(initial?.startTime ?? "");
            setEndTime(initial?.endTime ?? "");
            setPrice(String(initial?.price ?? 0));
            setIsReserved(initial?.isReserved ?? false);
            setError(null);
            setTimesTouched(false); // reset every time the dialog opens
            resetFieldErrors();
        }
    }, [isOpen, initial, resetFieldErrors]);

    const hasChanges = name !== (initial?.name ?? "") || startTime !== (initial?.startTime ?? "")
        || endTime !== (initial?.endTime ?? "") || price !== String(initial?.price ?? 0)
        || isReserved !== (initial?.isReserved ?? false);

    // In "add" mode we always check (no saved times to defer from).
    // In "edit" mode we only check after the user touches a time input.
    const shouldCheckOverlap = mode === "add" || timesTouched;

    const overlapWith = shouldCheckOverlap
        ? existingShifts.find(s => {
            if (s.id === initial?.id) return false;
            if (!s.startTime || !s.endTime || !startTime || !endTime) return false;
            const start1 = parseNullableTime(startTime);
            const end1 = parseNullableTime(endTime);
            const start2 = parseNullableTime(s.startTime);
            const end2 = parseNullableTime(s.endTime);
            return timesOverlap(start1, end1, start2, end2);
        })
        : null;

    if (!isOpen) return null;

    const validateForm = () => {
        const errors: Partial<Record<"name" | "startTime" | "endTime" | "timePair" | "price" | "overlap", string>> = {};
        const nameResult = validateRequiredText(name, "Shift name", 50);
        const startResult = validateOptionalTime(startTime, "Start time");
        const endResult = validateOptionalTime(endTime, "End time");
        const priceResult = parseIntegerField(price, "Monthly price", { min: 0, max: FORM_LIMITS.moneyMax });
        if (!nameResult.ok) errors.name = nameResult.error;
        if (!startResult.ok) errors.startTime = startResult.error;
        if (!endResult.ok) errors.endTime = endResult.error;
        const startValue = startResult.ok ? startResult.value : null;
        const endValue = endResult.ok ? endResult.value : null;
        if ((startValue && !endValue) || (!startValue && endValue)) {
            errors.timePair = "Shift must have both start and end time, or neither.";
        }
        if (!priceResult.ok) errors.price = priceResult.error;
        if (overlapWith) errors.overlap = "Resolve the shift time overlap.";
        if (!nameResult.ok || !startResult.ok || !endResult.ok || !!errors.timePair || !priceResult.ok || !!overlapWith) {
            return { errors, values: null };
        }
        return { errors, values: { nameResult, startResult, endResult, priceResult } };
    };

    const validation = validateForm();
    const nameError = visibleError("name", validation.errors);
    const startTimeError = visibleError("startTime", validation.errors);
    const endTimeError = visibleError("endTime", validation.errors);
    const timePairError = visibleError("timePair", validation.errors);
    const priceError = visibleError("price", validation.errors);
    const overlapError = visibleError("overlap", validation.errors);
    const timeGroupError = startTimeError || endTimeError || timePairError || overlapError;

    const handleSubmit = async () => {
        markSubmitted();
        setError(null);
        const result = validateForm();
        if (Object.values(result.errors).some(Boolean) || !result.values) return;
        const { nameResult, startResult, endResult, priceResult } = result.values;
        setLoading(true);
        try {
            const url = mode === "edit" && initial
                ? `/api/branches/${branchId}/shifts/${initial.id}`
                : `/api/branches/${branchId}/shifts`;
            const method = mode === "edit" ? "PATCH" : "POST";
            const payload: {
                name: string;
                price: number;
                isReserved: boolean;
                startTime?: string | null;
                endTime?: string | null;
            } = {
                name: nameResult.value,
                price: priceResult.value ?? 0,
                isReserved,
            };

            if (mode === "add" || timesTouched) {
                payload.startTime = startResult.value;
                payload.endTime = endResult.value;
            }

            const res = await fetch(url, {
                method,
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify(payload),
            });
            if (!res.ok) {
                const d = await res.json().catch(() => ({}));
                throw new Error(d.error || "Operation failed");
            }
            const saved = await res.json();
            onSuccess(saved);
            onClose();
        } catch (err: unknown) {
            setError(getErrorMessage(err));
        } finally {
            setLoading(false);
        }
    };

    return (
        <Dialog
            open={isOpen}
            onClose={onClose}
            title={mode === "add" ? t("Add shift") : t("Edit shift")}
            description={mode === "add" ? t("Create a new time window.") : t("Update this shift's details.")}
            closeDisabled={loading}
            className="max-w-sm ui-mobile-form ui-seat-flow ui-shift-form"
            density="compact"
            languagePlacement="header"
            footer={(
                <>
                    <Button type="button" variant="ghost" onClick={onClose} disabled={loading} className="h-11 px-4 text-sm">
                        {t("Cancel")}</Button>
                    <Button
                        type="button"
                        onClick={handleSubmit}
                        disabled={loading}
                        className="h-11 min-w-[100px] justify-center px-4 text-sm"
                    >
                        {loading
                            ? <><Loader2 size={12} className="mr-1.5 animate-spin" aria-hidden="true" /> {mode === "add" ? t("Adding...") : t("Saving...")}</>
                            : mode === "add" ? t("Add shift") : t("Save changes")
                        }
                    </Button>
                </>
            )}
        >
                <div className="space-y-4" data-workspace-editor data-workspace-dirty={hasChanges} aria-describedby={error ? "shift-submit-error" : undefined}>
                    <div className="space-y-1.5">
                        <label htmlFor="shift-name" className={formCompactLabelClass}>{t("Shift name *")}</label>
                        <input
                            id="shift-name"
                            type="text"
                            value={name}
                            onChange={e => { setName(e.target.value); setError(null); }}
                            onBlur={() => {
                                // Auto-focus alone must not insert an error and move the next click target.
                                if (name !== (initial?.name ?? "")) markTouched("name");
                            }}
                            placeholder={t("e.g. Morning, Afternoon")}
                            data-dialog-initial-focus
                            className={cn(formControlClass, "px-4 py-2.5 text-sm", fieldErrorClass(nameError))}
                            {...fieldErrorProps("shift-name-error", nameError)}
                        />
                        <FieldError id="shift-name-error" error={nameError} />
                    </div>

                    <div className="ui-shift-times grid grid-cols-1 gap-3 sm:grid-cols-2">
                        <div className="space-y-1.5">
                            <label htmlFor="shift-start-time" className={formCompactLabelClass}>{t("Start time")}</label>
                            <input
                                id="shift-start-time"
                                type="time"
                                value={startTime}
                                onChange={e => { setStartTime(e.target.value); setTimesTouched(true); setError(null); markTouched("timePair"); markTouched("overlap"); }}
                                onBlur={() => markTouched("startTime")}
                                className={cn(formControlClass, "px-3 py-2.5 text-sm", fieldErrorClass(startTimeError || timePairError || overlapError))}
                                {...fieldErrorProps("shift-time-error", timeGroupError)}
                            />
                        </div>
                        <div className="space-y-1.5">
                            <label htmlFor="shift-end-time" className={formCompactLabelClass}>{t("End time")}</label>
                            <input
                                id="shift-end-time"
                                type="time"
                                value={endTime}
                                onChange={e => { setEndTime(e.target.value); setTimesTouched(true); setError(null); markTouched("timePair"); markTouched("overlap"); }}
                                onBlur={() => markTouched("endTime")}
                                className={cn(formControlClass, "px-3 py-2.5 text-sm", fieldErrorClass(endTimeError || timePairError || overlapError))}
                                {...fieldErrorProps("shift-time-error", timeGroupError)}
                            />
                        </div>
                    </div>
                    <FieldError id="shift-time-error" error={timeGroupError} />

                    <div className="space-y-1.5">
                        <label htmlFor="shift-price" className={formCompactLabelClass}>{t("Monthly price")}</label>
                        <div className="relative">
                            <IndianRupee size={13} className={cn("absolute left-3 top-1/2 -translate-y-1/2", formIconClass)} aria-hidden="true" />
                            <input
                                id="shift-price"
                                type="number"
                                value={price}
                                onChange={e => { setPrice(e.target.value); setError(null); }}
                                onBlur={() => markTouched("price")}
                                min="0"
                                max={FORM_LIMITS.moneyMax}
                                step="1"
                                inputMode="numeric"
                                placeholder="0"
                                className={cn(formControlClass, "py-2.5 pl-8 pr-4 text-sm", fieldErrorClass(priceError))}
                                {...fieldErrorProps("shift-price-error", priceError)}
                            />
                        </div>
                        <FieldError id="shift-price-error" error={priceError} />
                    </div>

                    {/* Reserved toggle */}
                    <div className="flex items-center justify-between py-1">
                        <div>
                            <p id="shift-reserved-label" className="text-sm font-medium text-[color:var(--text-primary)]">{t("Reserved shift")}</p>
                            <p id="shift-reserved-help" className={cn("text-xs", formHelpTextClass)}>{t("Seats in this shift require manual allocation")}</p>
                        </div>
                        <button
                            type="button"
                            role="switch"
                            aria-checked={isReserved}
                            aria-labelledby="shift-reserved-label"
                            aria-describedby="shift-reserved-help"
                            onClick={event => {
                                setIsReserved(v => !v);
                                notifyWorkspaceEdit(event.currentTarget);
                            }}
                            className={cn(
                                "ui-shift-reserved w-10 h-5 rounded-full relative transition-colors",
                                isReserved ? "bg-[color:var(--ui-form-toggle-checked-bg)]" : "bg-[color:var(--ui-form-toggle-bg)]"
                            )}
                        >
                            <div className={cn(
                                "absolute top-0.5 h-4 w-4 rounded-full bg-[color:var(--ui-form-toggle-thumb)] shadow-sm transition-transform",
                                isReserved ? "translate-x-5" : "translate-x-0.5"
                            )} />
                        </button>
                    </div>

                    {error && (
                        <div id="shift-submit-error" role="alert" className={cn("flex items-center gap-2 px-3 py-2 text-sm", formErrorBannerClass)}>
                            <AlertCircle size={13} aria-hidden="true" /> <LocalizedError error={error} />
                        </div>
                    )}

                    {overlapWith && (
                        <div role="alert" className={cn("mt-2 flex flex-col gap-1.5 px-3 py-2 text-xs", formWarningBannerClass)}>
                            <div className="flex items-center gap-1.5">
                                <AlertTriangle size={13} aria-hidden="true" />
                                <span>{t("Time overlaps with “{name}” ({startTime} - {endTime}).", { name: overlapWith.name, startTime: overlapWith.startTime ?? "", endTime: overlapWith.endTime ?? "" })}</span>
                            </div>
                            <div className="flex flex-col gap-1 mt-1">
                                <button type="button" onClick={() => setEndTime(formatMins(parseNullableTime(overlapWith.startTime)! - 1))} className={cn("px-2 py-1.5 text-left", formWarningActionClass)}>{t("Set End Time to {formatMins}", { formatMins: formatMins(parseNullableTime(overlapWith.startTime)! - 1) })}</button>
                                <button type="button" onClick={() => setStartTime(formatMins(parseNullableTime(overlapWith.endTime)! + 1))} className={cn("px-2 py-1.5 text-left", formWarningActionClass)}>{t("Set Start Time to {formatMins}", { formatMins: formatMins(parseNullableTime(overlapWith.endTime)! + 1) })}</button>
                            </div>
                        </div>
                    )}
                </div>
        </Dialog>
    );
}

// ─── Delete Shift Dialog ────────────────────────────────────────────────────────

type ResolutionMode = "END_ALL" | "REALLOCATE_BULK" | "REALLOCATE_MANUAL" | "RENAME";

interface DeleteShiftDialogProps {
    shift: Shift;
    branchId: string;
    existingShifts: Shift[];
    onClose: () => void;
    onDeleted: (shiftId: string) => void;
    onRenamed: (shift: Shift) => void;
}

function DeleteShiftDialog({ shift, branchId, existingShifts, onClose, onDeleted, onRenamed }: DeleteShiftDialogProps) {
    const t = useTranslation();
    const [step, setStep] = useState<"loading" | "failed" | "blocked" | "confirm-empty" | "resolve">("loading");
    const [analysis, setAnalysis] = useState<ShiftImpactAnalysis | null>(null);
    const [analyzeError, setAnalyzeError] = useState<string | null>(null);

    // Resolution state
    const [mode, setMode] = useState<ResolutionMode | null>(null);
    const [attempt, setAttempt] = useState(0);
    const review = useRef<HTMLDivElement>(null);
    const errorBanner = useRef<HTMLDivElement>(null);
    const [bulkTargetId, setBulkTargetId] = useState("");
    const [manualAssignments, setManualAssignments] = useState<Record<string, string>>({}); // allocationId → targetShiftId

    // Rename state
    const [renameName, setRenameName] = useState(shift.name);
    const [renameStart, setRenameStart] = useState(shift.startTime ?? "");
    const [renameEnd, setRenameEnd] = useState(shift.endTime ?? "");

    const [submitting, setSubmitting] = useState(false);
    const [submitError, setSubmitError] = useState<string | null>(null);
    const {
        markTouched,
        markSubmitted,
        visibleError,
    } = useInlineFieldErrors<"renameName" | "renameStart" | "renameEnd" | "renameTimePair" | "renameOverlap">();

    // A failed impact check must never offer a deletion path.
    useEffect(() => {
        const controller = new AbortController();
        const run = async () => {
            try {
                const res = await fetch(`/api/branches/${branchId}/shifts/${shift.id}/analyze`, { signal: controller.signal });
                if (!res.ok) {
                    const body = await res.json().catch(() => ({}));
                    throw new Error(body.error || "Failed to analyze shift.");
                }
                const data: ShiftImpactAnalysis = await res.json();
                if (controller.signal.aborted) return;
                setAnalysis(data);
                setStep(data.isLastActiveShift ? "blocked" : data.studentsInShift === 0 ? "confirm-empty" : "resolve");
            } catch (error) {
                if (controller.signal.aborted) return;
                setAnalyzeError(getErrorMessage(error, "Could not load shift analysis."));
                setStep("failed");
            }
        };
        void run();
        return () => controller.abort();
    }, [attempt, branchId, shift.id]);

    useEffect(() => {
        if (step === "loading") return;
        const panel = review.current;
        panel?.focus({ preventScroll: true });
        if (panel?.parentElement) panel.parentElement.scrollTop = 0;
    }, [mode, step]);

    useEffect(() => {
        if (submitError) errorBanner.current?.focus();
    }, [submitError]);

    const handleDelete = async () => {
        if (submitting || !canDelete) return;
        setSubmitting(true);
        setSubmitError(null);
        try {
            let resolution: DeleteResolution | undefined;
            if (step === "confirm-empty" || mode === "END_ALL") {
                resolution = { type: "END_ALL" };
            } else if (mode === "REALLOCATE_BULK") {
                if (!bulkTargetId) throw new Error("Please select a target shift.");
                resolution = { type: "REALLOCATE_BULK", targetShiftId: bulkTargetId };
            } else if (mode === "REALLOCATE_MANUAL") {
                const assignments = analysis?.allocations.map(a => ({
                    allocationId: a.allocationId,
                    targetShiftId: manualAssignments[a.allocationId] ?? "",
                })) ?? [];
                if (assignments.some(a => !a.targetShiftId)) throw new Error("Assign a shift for every student.");
                resolution = { type: "REALLOCATE_MANUAL", assignments };
            }

            const res = await fetch(`/api/branches/${branchId}/shifts/${shift.id}`, {
                method: "DELETE",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({ resolution }),
            });
            if (!res.ok) {
                const d = await res.json().catch(() => ({}));
                throw new Error(d.error || "Delete failed.");
            }
            onDeleted(shift.id);
            onClose();
        } catch (e: unknown) {
            setSubmitError(getErrorMessage(e));
        } finally {
            setSubmitting(false);
        }
    };

    const getRenameOverlap = () => existingShifts.find(s => {
        if (s.id === shift.id) return false;
        if (!s.startTime || !s.endTime || !renameStart || !renameEnd) return false;
        if (s.name.toLowerCase() === "full time" || renameName.trim().toLowerCase() === "full time") return false;
        return timesOverlap(
            parseNullableTime(renameStart),
            parseNullableTime(renameEnd),
            parseNullableTime(s.startTime),
            parseNullableTime(s.endTime)
        );
    });

    const validateRenameForm = () => {
        const errors: Partial<Record<"renameName" | "renameStart" | "renameEnd" | "renameTimePair" | "renameOverlap", string>> = {};
        const nameResult = validateRequiredText(renameName, "Shift name", 50);
        const startResult = validateOptionalTime(renameStart, "Start time");
        const endResult = validateOptionalTime(renameEnd, "End time");
        const startValue = startResult.ok ? startResult.value : null;
        const endValue = endResult.ok ? endResult.value : null;

        if (!nameResult.ok) errors.renameName = nameResult.error;
        if (!startResult.ok) errors.renameStart = startResult.error;
        if (!endResult.ok) errors.renameEnd = endResult.error;
        if ((startValue && !endValue) || (!startValue && endValue)) {
            errors.renameTimePair = "Shift must have both start and end time, or neither.";
        }
        if (renameOverlapWith) errors.renameOverlap = `Time overlaps with "${renameOverlapWith.name}".`;

        if (!nameResult.ok || !startResult.ok || !endResult.ok || !!errors.renameTimePair || !!renameOverlapWith) {
            return { errors, values: null };
        }
        return { errors, values: { nameResult, startResult, endResult } };
    };

    const renameOverlapWith = getRenameOverlap();
    const renameValidation = validateRenameForm();
    const renameNameError = visibleError("renameName", renameValidation.errors);
    const renameStartError = visibleError("renameStart", renameValidation.errors);
    const renameEndError = visibleError("renameEnd", renameValidation.errors);
    const renameTimePairError = visibleError("renameTimePair", renameValidation.errors);
    const renameOverlapError = visibleError("renameOverlap", renameValidation.errors);
    const renameTimeGroupError = renameStartError || renameEndError || renameTimePairError || renameOverlapError;

    const handleRename = async () => {
        markSubmitted();
        setSubmitError(null);
        const result = validateRenameForm();
        if (Object.values(result.errors).some(Boolean) || !result.values) {
            const field = result.errors.renameName ? "name" : result.errors.renameEnd ? "end-time" : "start-time";
            review.current?.querySelector<HTMLInputElement>(`#rename-shift-${field}`)?.focus();
            return;
        }
        const { nameResult, startResult, endResult } = result.values;
        setSubmitting(true);
        try {
            const res = await fetch(`/api/branches/${branchId}/shifts/${shift.id}`, {
                method: "PATCH",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({
                    name: nameResult.value,
                    startTime: startResult.value,
                    endTime: endResult.value,
                }),
            });
            if (!res.ok) {
                const d = await res.json().catch(() => ({}));
                throw new Error(d.error || "Update failed.");
            }
            const updated: Shift = await res.json();
            onRenamed(updated);
            onClose();
        } catch (e: unknown) {
            setSubmitError(getErrorMessage(e));
        } finally {
            setSubmitting(false);
        }
    };

    // ── Check manual assignment validity
    const manualValid = analysis
        ? analysis.allocations.every(a => a.eligibleTargetShiftIds.includes(manualAssignments[a.allocationId]))
        : false;

    // ── Per-target overflow detection for manual mode
    const manualTargetCounts = Object.values(manualAssignments).reduce<Record<string, number>>((acc, sid) => {
        acc[sid] = (acc[sid] ?? 0) + 1;
        return acc;
    }, {});
    const manualOverflow = analysis
        ? Object.entries(manualTargetCounts).some(([sid, count]) => {
            const t = analysis.otherShifts.find(s => s.shiftId === sid);
            return t ? count > t.emptySeats : false;
        })
        : false;

    const choosing = step === "resolve" && !mode;
    const editing = mode === "RENAME";
    const canDelete = step === "confirm-empty" || (step === "resolve" && (
        mode === "END_ALL" ||
        (mode === "REALLOCATE_BULK" && analysis?.shiftsWithEnoughCapacity.includes(bulkTargetId)) ||
        (mode === "REALLOCATE_MANUAL" && manualValid && !manualOverflow)
    ));
    const targetOption = (target: ShiftImpactAnalysis["otherShifts"][number]) => ({
        value: target.shiftId,
        label: t("{name} · {count} free", { name: target.name, count: target.emptySeats }),
    });

    function choose(next: ResolutionMode | null) {
        setSubmitError(null);
        setMode(next);
    }

    const footer = <>
        <Button type="button" variant="ghost" disabled={submitting}
            onClick={mode ? () => choose(null) : onClose}>
            {mode ? t("Back") : step === "blocked" ? t("Close") : t("Cancel")}
        </Button>
        {step === "failed" && (
            <Button type="button" onClick={() => {
                setStep("loading");
                setAttempt(previous => previous + 1);
            }}>{t("Retry")}</Button>
        )}
        {editing && (
            <Button type="button" onClick={handleRename} isLoading={submitting}>{t("Save Changes")}</Button>
        )}
        {(step === "confirm-empty" || (mode && !editing)) && (
            <Button type="button" variant="danger" onClick={handleDelete} disabled={!canDelete} isLoading={submitting}>
                {mode === "END_ALL" ? t("End All & Delete")
                    : mode === "REALLOCATE_BULK" ? t("Move All & Delete")
                        : mode === "REALLOCATE_MANUAL" ? t("Assign & Delete") : t("Delete Shift")}
            </Button>
        )}
    </>;

    return (
        <Dialog
            open
            onClose={onClose}
            title={editing ? t("Edit shift") : t("Delete “{name}”", { name: shift.name })}
            description={choosing ? t("Choose what happens to the students in this shift.") : undefined}
            icon={editing ? <Pencil size={20} /> : <Trash2 size={20} className="text-[color:var(--ui-tone-danger-text)]" />}
            role="alertdialog"
            closeDisabled={submitting}
            className={cn("max-w-lg ui-shift-impact", step === "resolve" && "ui-mobile-form")}
            density="compact"
            languagePlacement="header"
            footer={footer}
        >
            <div ref={review} tabIndex={-1} className="ui-shift-review space-y-3 outline-none">
                {step === "loading" && (
                    <div role="status" className="flex items-center justify-center gap-3 py-8">
                        <Loader2 size={20} className="animate-spin" aria-hidden="true" />
                        {t("Analyzing shift impact...")}
                    </div>
                )}
                {step === "failed" && (
                    <div role="alert" className={cn("p-3 text-sm", formErrorBannerClass)}>
                        <p className="font-semibold">{t("Could not check this shift")}</p>
                        <LocalizedError error={analyzeError} />
                    </div>
                )}
                {step === "blocked" && (
                    <div role="alert" className={cn("space-y-1 p-3 text-sm", formWarningBannerClass)}>
                        <p className="font-semibold">{t("Cannot delete this shift")}</p>
                        <p>{t("This is the only active shift in the branch. A branch must have at least one active shift. Add another shift first, then you can delete this one.")}</p>
                    </div>
                )}
                {step === "confirm-empty" && (
                    <p className="text-sm">{t("This shift has no active students. It will be removed permanently.")}</p>
                )}
                {step === "resolve" && analysis && !editing && (
                    <>
                        <div className={cn("space-y-2 p-3 text-sm", formSurfaceClass)}>
                            <div className="flex flex-wrap justify-between gap-2 font-semibold">
                                <span>{t("Students affected: {count}", { count: analysis.studentsInShift })}</span>
                                {choosing && <span>{t("Empty seats elsewhere: {count}", { count: analysis.totalEmptyElsewhere })}</span>}
                            </div>
                            <p className={pageSubtleTextClass}>{t("Removing this shift also ends affected bundle allocations on each student's current seat. Reallocation assigns only the selected target shift.")}</p>
                            {analysis.willOverflowBy > 0 && mode !== "END_ALL" && (
                                <p className="font-semibold text-[color:var(--ui-tone-warning-text)]">
                                    {t("{count} cannot be reallocated", { count: analysis.willOverflowBy })}
                                </p>
                            )}
                        </div>

                        {choosing && (
                            <div className="space-y-2">
                                {analysis.shiftsWithEnoughCapacity.length > 0 && (
                                    <ShiftAction onClick={() => choose("REALLOCATE_BULK")}
                                        icon={<RefreshCw size={18} />}
                                        title={t("Move All to One Shift")}
                                        description={t("All students are moved to a single shift in one step.")}
                                    />
                                )}
                                <ShiftAction onClick={() => choose("REALLOCATE_MANUAL")}
                                    icon={<Users size={18} />}
                                    title={t("Assign Per Student")}
                                    description={t("Choose a target shift individually for each student.")}
                                />
                                <ShiftAction onClick={() => choose("RENAME")}
                                    icon={<Pencil size={18} />}
                                    title={t("Rename / Retime Instead")}
                                    description={t("Don't delete — just change the name or time window. Students stay allocated.")}
                                />
                                <ShiftAction onClick={() => choose("END_ALL")}
                                    icon={<Ban size={18} />}
                                    title={t("End All Allocations")}
                                    description={t("End seat assignments for this shift and its affected bundles.")}
                                    danger
                                />
                            </div>
                        )}

                        {mode === "REALLOCATE_BULK" && (
                            <AppSelect id="delete-shift-bulk-target" label={t("Select target shift")}
                                disabled={submitting} value={bulkTargetId} onValueChange={setBulkTargetId}
                                placeholder={t("Choose a shift…")} menuClassName="ui-shift-target-menu"
                                options={analysis.otherShifts.filter(s => analysis.shiftsWithEnoughCapacity.includes(s.shiftId)).map(targetOption)}
                            />
                        )}
                        {mode === "END_ALL" && (
                            <p className={cn("p-3 text-sm font-semibold", formWarningBannerClass)}>
                                {t("{studentsInShift} student(s) will lose their seat assignment in this shift.", { studentsInShift: analysis.studentsInShift })}
                            </p>
                        )}
                        {mode === "REALLOCATE_MANUAL" && (
                            <div role="status" className="space-y-1 text-sm font-semibold">
                                <p>{t("Shifts selected for {count} of {total}", {
                                    count: analysis.allocations.filter(a => manualAssignments[a.allocationId]).length,
                                    total: analysis.allocations.length,
                                })}</p>
                                {manualOverflow && <p className="text-[color:var(--ui-tone-danger-text)]">
                                    {t("One or more shifts would overflow. Reassign those students.")}
                                </p>}
                            </div>
                        )}
                        {mode && (
                            <ul className="divide-y divide-[color:var(--ui-form-input-border)]">
                                {analysis.allocations.map(alloc => {
                                    const chosenId = manualAssignments[alloc.allocationId] ?? "";
                                    const target = analysis.otherShifts.find(s => s.shiftId === chosenId);
                                    const full = target && manualTargetCounts[chosenId] > target.emptySeats;
                                    return (
                                        <li key={alloc.allocationId} className="space-y-2 py-2">
                                            <div className="flex flex-wrap items-center justify-between gap-2 text-sm">
                                                <strong>{alloc.studentName}</strong>
                                                <span className={pageMutedTextClass}>{t("Seat {label}", { label: alloc.seatLabel })}</span>
                                            </div>
                                            {mode === "REALLOCATE_MANUAL" && (alloc.eligibleTargetShiftIds.length ? (
                                                <AppSelect
                                                    aria-label={t("Target shift for {name}", { name: alloc.studentName })}
                                                    value={chosenId} disabled={submitting}
                                                    onValueChange={value => setManualAssignments(prev => ({
                                                        ...prev, [alloc.allocationId]: value,
                                                    }))}
                                                    placeholder={t("Select shift…")}
                                                    options={analysis.otherShifts.map(s => ({
                                                        ...targetOption(s), disabled: !alloc.eligibleTargetShiftIds.includes(s.shiftId),
                                                    }))}
                                                    menuClassName="ui-shift-target-menu"
                                                    error={full ? t("Choose another shift. This one is over capacity.") : undefined}
                                                />
                                            ) : <p className="text-sm text-[color:var(--ui-tone-warning-text)]">{t("No eligible shift for this student.")}</p>)}
                                        </li>
                                    );
                                })}
                            </ul>
                        )}
                    </>
                )}

                {editing && (
                    <fieldset className="space-y-3" disabled={submitting}>
                        <legend className="mb-2 text-sm">{t("Don't delete — just change the name or time window. Students stay allocated.")}</legend>
                        <div>
                            <label htmlFor="rename-shift-name" className={cn("mb-1 block text-xs", formHelpTextClass)}>{t("New name")}</label>
                            <input
                                id="rename-shift-name"
                                type="text"
                                value={renameName}
                                onChange={e => { setRenameName(e.target.value); setSubmitError(null); }}
                                onBlur={() => markTouched("renameName")}
                                className={cn(formControlClass, "px-3 py-2 text-sm", fieldErrorClass(renameNameError))}
                                {...fieldErrorProps("rename-shift-name-error", renameNameError)}
                            />
                            <FieldError id="rename-shift-name-error" error={renameNameError} />
                        </div>
                        <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                            <div>
                                <label htmlFor="rename-shift-start-time" className={cn("mb-1 block text-xs", formHelpTextClass)}>{t("Start time")}</label>
                                <input
                                    id="rename-shift-start-time"
                                    type="time"
                                    value={renameStart}
                                    onChange={e => { setRenameStart(e.target.value); markTouched("renameTimePair"); markTouched("renameOverlap"); }}
                                    onBlur={() => markTouched("renameStart")}
                                    className={cn(formControlClass, "px-3 py-2 text-sm", fieldErrorClass(renameStartError || renameTimePairError || renameOverlapError))}
                                    {...fieldErrorProps("rename-shift-time-error", renameTimeGroupError)}
                                />
                            </div>
                            <div>
                                <label htmlFor="rename-shift-end-time" className={cn("mb-1 block text-xs", formHelpTextClass)}>{t("End time")}</label>
                                <input
                                    id="rename-shift-end-time"
                                    type="time"
                                    value={renameEnd}
                                    onChange={e => { setRenameEnd(e.target.value); markTouched("renameTimePair"); markTouched("renameOverlap"); }}
                                    onBlur={() => markTouched("renameEnd")}
                                    className={cn(formControlClass, "px-3 py-2 text-sm", fieldErrorClass(renameEndError || renameTimePairError || renameOverlapError))}
                                    {...fieldErrorProps("rename-shift-time-error", renameTimeGroupError)}
                                />
                            </div>
                        </div>
                        <FieldError id="rename-shift-time-error" error={renameTimeGroupError} />
                        {renameOverlapWith && (
                            <div role="alert" className={cn("flex items-center gap-2 px-3 py-2 text-xs", formWarningBannerClass)}>
                                <AlertTriangle size={13} aria-hidden="true" />
                                <span>{t("Time overlaps with “{name}” ({startTime} – {endTime}). Adjust the times before saving.", { name: renameOverlapWith.name, startTime: renameOverlapWith.startTime ?? "", endTime: renameOverlapWith.endTime ?? "" })}</span>
                            </div>
                        )}
                    </fieldset>
                )}
                {submitError && (
                    <div role="alert" ref={errorBanner} tabIndex={-1} className={cn("p-3 text-sm", formErrorBannerClass)}>
                        <LocalizedError error={submitError} />
                    </div>
                )}
            </div>
        </Dialog>
    );
}

function ShiftAction({ title, description, icon, onClick, danger }: {
    title: string;
    description: string;
    icon: React.ReactNode;
    onClick: () => void;
    danger?: boolean;
}) {
    return (
        <button type="button" onClick={onClick}
            className={cn("flex w-full items-center gap-3 p-3 text-left", pageInsetSurfaceClass, pageInsetHoverClass,
                danger && "text-[color:var(--ui-tone-danger-text)]")}>
            <span aria-hidden="true">{icon}</span>
            <span className="min-w-0 flex-1">
                <span className="block text-sm font-semibold">{title}</span>
                <span className={cn("mt-1 block text-sm", pageSubtleTextClass)}>{description}</span>
            </span>
            <ArrowRight aria-hidden="true" size={16} className="shrink-0" />
        </button>
    );
}

// ─── Row dropdown ──────────────────────────────────────────────────────────────

type RowAction = RowActionsMenuItem;

function RowActions({ actions }: { actions: RowAction[] }) {
    return <RowActionsMenu actions={actions} menuWidthClassName="w-40" menuClassName="ui-shift-actions-menu" />;
}

// ─── Type Picker Dialog ────────────────────────────────────────────────────────

interface TypePickerDialogProps {
    isOpen: boolean;
    onClose: () => void;
    onSelect: (type: "primary" | "multi") => void;
}

function TypePickerDialog({ isOpen, onClose, onSelect }: TypePickerDialogProps) {
    const t = useTranslation();
    if (!isOpen) return null;

    return (
        <Dialog
            open={isOpen}
            onClose={onClose}
            title={t("What type of shift?")}
            description={t("Select the kind of allocation window to create.")}
            className="max-w-md ui-shift-types"
            density="compact"
            languagePlacement="header"
        >
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 sm:gap-4">
                    <button
                        type="button"
                        onClick={() => onSelect("primary")}
                        data-dialog-initial-focus
                        className="ui-panel--compact group flex min-h-11 cursor-pointer flex-col items-center gap-3 p-6 text-center transition-colors hover:border-[color:var(--ui-card-hover-border)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[color:var(--ui-focus-ring)]"
                    >
                        <div className="flex h-12 w-12 items-center justify-center rounded-[var(--ui-radius-control)] bg-[color:var(--ui-tone-warning-bg)] text-[color:var(--ui-tone-warning-text)] transition-transform group-hover:scale-105">
                            <Clock size={24} aria-hidden="true" />
                        </div>
                        <div className="text-center">
                            <p className="text-sm font-semibold text-[color:var(--text-primary)]">{t("Primary")}</p>
                            <p className={cn("mt-1 text-[10px] font-semibold uppercase tracking-wider", formHelpTextClass)}>{t("Single Time Slot")}</p>
                        </div>
                    </button>

                    <button
                        type="button"
                        onClick={() => onSelect("multi")}
                        className="ui-panel--compact group flex min-h-11 cursor-pointer flex-col items-center gap-3 p-6 text-center transition-colors hover:border-[color:var(--ui-card-hover-border)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[color:var(--ui-focus-ring)]"
                    >
                        <div className="flex h-12 w-12 items-center justify-center rounded-[var(--ui-radius-control)] bg-[color:var(--ui-tone-info-bg)] text-[color:var(--ui-tone-info-text)] transition-transform group-hover:scale-105">
                            <Layers size={24} aria-hidden="true" />
                        </div>
                        <div className="text-center">
                            <p className="text-sm font-semibold text-[color:var(--text-primary)]">{t("Multi-shift")}</p>
                            <p className={cn("mt-1 text-[10px] font-semibold uppercase tracking-wider", formHelpTextClass)}>{t("Bundle of 2+ Primary")}</p>
                        </div>
                    </button>
                </div>
        </Dialog>
    );
}

// ─── Multi-Shift Dialog ─────────────────────────────────────────────────────────

interface MultiShiftDialogProps {
    isOpen: boolean;
    mode: "add" | "edit";
    initial?: MultiShift;
    branchId: string;
    primaryShifts: Shift[];
    existingMultiShifts: MultiShift[];
    onClose: () => void;
    onSuccess: (ms: MultiShift) => void;
}

function MultiShiftDialog({ isOpen, mode, initial, branchId, primaryShifts, existingMultiShifts, onClose, onSuccess }: MultiShiftDialogProps) {
    const t = useTranslation();
    const [name, setName] = useState("");
    const [price, setPrice] = useState("0");
    const [selectedShiftIds, setSelectedShiftIds] = useState<string[]>([]);
    const [loading, setLoading] = useState(false);
    const [error, setError] = useState<string | null>(null);
    const {
        markTouched,
        markSubmitted,
        resetFieldErrors,
        visibleError,
    } = useInlineFieldErrors<"name" | "price" | "components">();

    useEffect(() => {
        if (isOpen) {
            setName(initial?.name ?? "");
            setPrice(String(initial?.price ?? 0));
            setSelectedShiftIds(initial?.components.map(c => c.shiftId) ?? []);
            setError(null);
            resetFieldErrors();
        }
    }, [isOpen, initial, resetFieldErrors]);

    // Validation
    const selectedSorted = [...selectedShiftIds].sort().join(",");
    const hasChanges = name !== (initial?.name ?? "") || price !== String(initial?.price ?? 0)
        || selectedSorted !== (initial?.components ?? []).map(c => c.shiftId).sort().join(",");
    const duplicateCombo = existingMultiShifts.find(ms => {
        if (ms.id === initial?.id) return false;
        return [...ms.components].map(c => c.shiftId).sort().join(",") === selectedSorted;
    });

    const duplicateName = existingMultiShifts.find(ms => {
        if (ms.id === initial?.id) return false;
        return ms.name.toLowerCase() === name.trim().toLowerCase();
    });

    if (!isOpen) return null;

    const validateForm = () => {
        const errors: Partial<Record<"name" | "price" | "components", string>> = {};
        const nameResult = validateRequiredText(name, "Multi-shift name", 50);
        const priceResult = parseIntegerField(price, "Bundle monthly price", { min: 0, max: FORM_LIMITS.moneyMax });
        if (!nameResult.ok) errors.name = nameResult.error;
        if (!priceResult.ok) errors.price = priceResult.error;
        if (selectedShiftIds.length < 2) errors.components = "Select at least 2 primary shifts.";
        if (duplicateCombo) errors.components = `A multi-shift with this exact combination already exists: "${duplicateCombo.name}".`;
        if (duplicateName) errors.name = `A multi-shift named "${name.trim()}" already exists.`;
        if (!nameResult.ok || !priceResult.ok || selectedShiftIds.length < 2 || !!duplicateCombo || !!duplicateName) {
            return { errors, values: null };
        }
        return { errors, values: { nameResult, priceResult } };
    };

    const validation = validateForm();
    const nameError = visibleError("name", validation.errors);
    const priceError = visibleError("price", validation.errors);
    const componentsError = visibleError("components", validation.errors);

    const handleSubmit = async () => {
        markSubmitted();
        setError(null);
        const result = validateForm();
        if (Object.values(result.errors).some(Boolean) || !result.values) return;
        const { nameResult, priceResult } = result.values;

        setLoading(true);
        try {
            const url = mode === "edit" && initial
                ? `/api/branches/${branchId}/multi-shifts/${initial.id}`
                : `/api/branches/${branchId}/multi-shifts`;
            const method = mode === "edit" ? "PATCH" : "POST";

            const res = await fetch(url, {
                method,
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({
                    name: nameResult.value,
                    price: priceResult.value ?? 0,
                    shiftIds: selectedShiftIds,
                }),
            });
            if (!res.ok) {
                const d = await res.json().catch(() => ({}));
                throw new Error(d.error || "Operation failed");
            }
            const saved = await res.json();
            onSuccess(saved);
        } catch (err: unknown) {
            setError(getErrorMessage(err));
        } finally {
            setLoading(false);
        }
    };

    const toggleShift = (id: string) => {
        markTouched("components");
        setSelectedShiftIds(prev =>
            prev.includes(id) ? prev.filter(x => x !== id) : [...prev, id]
        );
        setError(null);
    };

    return (
        <Dialog
            open={isOpen}
            onClose={onClose}
            title={mode === "add" ? t("Add multi-shift") : t("Edit multi-shift")}
            description={t("Bundle two or more primary shifts under one monthly price.")}
            closeDisabled={loading}
            className="max-w-md ui-mobile-form ui-seat-flow ui-shift-form"
            density="compact"
            languagePlacement="header"
            footer={(
                <>
                    <Button type="button" variant="ghost" onClick={onClose} disabled={loading} className="h-11 px-4 text-sm">{t("Cancel")}</Button>
                    <Button
                        type="button"
                        onClick={handleSubmit}
                        disabled={loading}
                        className="h-11 min-w-[100px] justify-center px-4 text-sm"
                    >
                        {loading ? <Loader2 size={14} className="animate-spin" aria-hidden="true" /> : mode === "add" ? t("Create bundle") : t("Save changes")}
                    </Button>
                </>
            )}
        >
                <div className="space-y-5" data-workspace-editor data-workspace-dirty={hasChanges} aria-describedby={error ? "multi-shift-submit-error" : undefined}>
                    <div className="space-y-1.5">
                        <label htmlFor="multi-shift-name" className={formCompactLabelClass}>{t("Bundle name *")}</label>
                        <input
                            id="multi-shift-name"
                            type="text"
                            value={name}
                            onChange={e => { setName(e.target.value); setError(null); }}
                            onBlur={() => { if (name !== (initial?.name ?? "")) markTouched("name"); }}
                            placeholder={t("e.g. Full Time")}
                            data-dialog-initial-focus
                            className={cn(formControlClass, "px-4 py-2.5 text-sm", fieldErrorClass(nameError))}
                            {...fieldErrorProps("multi-shift-name-error", nameError)}
                        />
                        <FieldError id="multi-shift-name-error" error={nameError} />
                    </div>

                    <div className="space-y-1.5">
                        <label htmlFor="multi-shift-price" className={formCompactLabelClass}>{t("Bundle monthly price")}</label>
                        <div className="relative">
                            <IndianRupee size={13} className={cn("absolute left-3 top-1/2 -translate-y-1/2", formIconClass)} aria-hidden="true" />
                            <input
                                id="multi-shift-price"
                                type="number"
                                value={price}
                                onChange={e => { setPrice(e.target.value); setError(null); }}
                                onBlur={() => markTouched("price")}
                                min="0"
                                max={FORM_LIMITS.moneyMax}
                                step="1"
                                inputMode="numeric"
                                className={cn(formControlClass, "py-2.5 pl-8 pr-4 text-sm", fieldErrorClass(priceError))}
                                {...fieldErrorProps("multi-shift-price-error", priceError)}
                            />
                        </div>
                        <FieldError id="multi-shift-price-error" error={priceError} />
                    </div>

                    <div role="group" aria-labelledby="multi-shift-components-label" aria-describedby={componentsError ? "multi-shift-components-error" : undefined} className="space-y-2.5">
                        <p id="multi-shift-components-label" className={cn("block", formCompactLabelClass)}>{t("Component shifts *")}</p>
                        <div className="ui-shift-components grid max-h-48 grid-cols-1 gap-2 overflow-y-auto pr-1">
                            {primaryShifts.map(s => (
                                <button
                                    key={s.id}
                                    type="button"
                                    onClick={event => {
                                        toggleShift(s.id);
                                        notifyWorkspaceEdit(event.currentTarget);
                                    }}
                                    aria-pressed={selectedShiftIds.includes(s.id)}
                                    className={cn(
                                        "flex cursor-pointer items-center justify-between rounded-[var(--ui-radius-control)] border px-3 py-2 text-left transition-all",
                                        selectedShiftIds.includes(s.id)
                                            ? "border-[color:var(--ui-badge-warning-border)] bg-[color:var(--ui-badge-warning-bg)] text-[color:var(--ui-badge-warning-text)]"
                                            : "border-[color:var(--ui-form-surface-border)] bg-[color:var(--ui-form-surface-bg)] text-[color:var(--ui-form-label)] hover:border-[color:var(--ui-form-input-border)]"
                                    )}
                                >
                                    <div className="flex flex-col">
                                        <span className="text-sm font-medium">{s.name}</span>
                                        <span className="text-[10px] opacity-60 font-mono">{s.startTime} - {s.endTime}</span>
                                    </div>
                                    <div className={cn(
                                        "flex h-4 w-4 items-center justify-center rounded border transition-all",
                                        selectedShiftIds.includes(s.id)
                                            ? "border-[color:var(--ui-tone-warning-progress)] bg-[color:var(--ui-tone-warning-progress)]"
                                            : "border-[color:var(--ui-form-input-border)]"
                                    )}>
                                        {selectedShiftIds.includes(s.id) && <CheckCircle2 size={10} className="text-[color:var(--bg-app)]" aria-hidden="true" />}
                                    </div>
                                </button>
                            ))}
                        </div>
                        <FieldError id="multi-shift-components-error" error={componentsError} />
                    </div>

                    {error && (
                        <div id="multi-shift-submit-error" role="alert" className={cn("flex items-center gap-2 px-3 py-2 text-sm", formErrorBannerClass)}>
                            <AlertCircle size={13} aria-hidden="true" /> <LocalizedError error={error} />
                        </div>
                    )}
                </div>
        </Dialog>
    );
}

// ─── Main Page ─────────────────────────────────────────────────────────────────

export default function ShiftsPage() {
    const params = useParams();
    const branchId = params?.branchId as string;

    return (
        <BranchAccessGuard branchId={branchId} permission={BRANCH_PAGE_ACCESS.shifts}>
            {access => (
                <ShiftsContent
                    branchId={branchId}
                    manageDecision={getBranchCapabilityDecision(access, "shiftsManage")}
                    showWaitingList={access.permissions.students}
                />
            )}
        </BranchAccessGuard>
    );
}

function ShiftsContent({
    branchId,
    manageDecision,
    showWaitingList,
}: {
    branchId: string;
    manageDecision: CapabilityDecision;
    showWaitingList: boolean;
}) {
    const t = useTranslation();
    const searchParams = useSearchParams();
    const targetShiftId = searchParams.get("shiftId");
    const waitingListPath = `/branch/${branchId}/desk/waiting-list`;
    const shiftQueue = (shift: Shift) => showWaitingList && (
        <Link href={waitingListPath + "?shift=" + encodeURIComponent(shift.id)} className="inline-flex min-h-11 items-center text-sm font-medium underline underline-offset-4"
            aria-label={t.owned("Shift waiting list") + " · " + shift.name}>
            {t.owned("Shift waiting list")}
        </Link>
    );
    const { formatNumber } = useUserPreferences();
    const formatPrice = (value: number) => formatNumber(value, {
        style: "currency",
        currency: "INR",
        maximumFractionDigits: 0,
    });
    const canManageBranch = manageDecision.allowed;
    const showManageActions = manageDecision.blocker !== "permission";
    const shiftManageHelpText = manageDecision.reason ?? getPermissionHelpText("manage_branch");
    const toastApi = useToast();
    const [shifts, setShifts] = useState<Shift[]>([]);
    const [multiShifts, setMultiShifts] = useState<MultiShift[]>([]);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState<string | null>(null);

    // Dialog state
    const [dialog, setDialog] = useState<{
        open: boolean;
        mode: "type-picker" | "add-primary" | "add-multi" | "edit-primary" | "edit-multi";
        shift?: Shift;
        multiShift?: MultiShift;
    }>({
        open: false, mode: "add-primary",
    });

    // Delete dialog state
    const [deleteTarget, setDeleteTarget] = useState<Shift | null>(null);
    const [deleteMultiTarget, setDeleteMultiTarget] = useState<MultiShift | null>(null);
    const [deletingMultiShift, setDeletingMultiShift] = useState(false);

    const showToast = (msg: string, type: "success" | "error" = "success") => {
        toastApi.show({ title: msg, tone: type });
    };

    const loadShifts = useCallback(async () => {
        if (!branchId) return;
        setLoading(true);
        try {
            const [shiftsRes, multiRes] = await Promise.all([
                fetch(`/api/branches/${branchId}/shifts`),
                fetch(`/api/branches/${branchId}/multi-shifts`)
            ]);
            
            if (!shiftsRes.ok || !multiRes.ok) throw new Error("Failed to load shifts");
            
            const [shiftsData, multiData] = await Promise.all([
                shiftsRes.json(),
                multiRes.json()
            ]);
            
            setShifts(shiftsData);
            setMultiShifts(multiData);
            setError(null);
        } catch (err: unknown) {
            setError(getErrorMessage(err, "Failed to load shifts"));
        } finally {
            setLoading(false);
        }
    }, [branchId]);

    useEffect(() => { loadShifts(); }, [loadShifts]);

    useEffect(() => {
        if (loading || !targetShiftId) return;

        const desktop = window.matchMedia("(min-width: 1024px)").matches;
        const destinationIds = desktop
            ? [`shift-row-${targetShiftId}`, `shift-card-${targetShiftId}`]
            : [`shift-card-${targetShiftId}`, `shift-row-${targetShiftId}`];
        const target = destinationIds
            .map(id => document.getElementById(id))
            .find((element): element is HTMLElement => element !== null);
        if (!target) return;

        const focusFrame = window.requestAnimationFrame(() => {
            const reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
            target.scrollIntoView({ behavior: reduceMotion ? "auto" : "smooth", block: "center" });
            target.focus({ preventScroll: true });
        });
        return () => window.cancelAnimationFrame(focusFrame);
    }, [loading, multiShifts, shifts, targetShiftId]);

    const handleDialogSuccess = (saved: Shift) => {
        setShifts(prev => {
            const idx = prev.findIndex(s => s.id === saved.id);
            if (idx >= 0) { const next = [...prev]; next[idx] = saved; return next; }
            return [...prev, saved];
        });
        showToast(dialog.mode === "add-primary" ? `"${saved.name}" added.` : `"${saved.name}" updated.`);
    };

    const handleDeleted = (shiftId: string) => {
        const deleted = shifts.find(s => s.id === shiftId);
        setShifts(prev => prev.filter(s => s.id !== shiftId));
        showToast(`"${deleted?.name}" deleted.`);
    };

    const handleRenamed = (updated: Shift) => {
        setShifts(prev => prev.map(s => s.id === updated.id ? updated : s));
        showToast(`"${updated.name}" updated.`);
    };

    // ── Loading
    if (loading) return <PageLoadingSkeleton label={t("Loading shifts")} variant="table" rows={6} />;

    // ── Error
    if (error) return (
        <div className={pageErrorStateClass}>
            <AlertCircle className={pageErrorIconClass} />
            <p className={pageMutedTextClass}><LocalizedError error={error} /></p>
        </div>
    );

    const handleDeleteMultiShift = async () => {
        if (!deleteMultiTarget) return;
        if (!manageDecision.allowed) {
            showToast(manageDecision.reason ?? "Shift changes are unavailable.", "error");
            return;
        }

        setDeletingMultiShift(true);
        try {
            const res = await fetch(`/api/branches/${branchId}/multi-shifts/${deleteMultiTarget.id}`, { method: "DELETE" });
            if (!res.ok) {
                const data = await res.json().catch(() => ({}));
                throw new Error(data.error || "Failed to delete multi-shift bundle.");
            }

            const deletedName = deleteMultiTarget.name;
            setMultiShifts(prev => prev.filter(x => x.id !== deleteMultiTarget.id));
            setDeleteMultiTarget(null);
            showToast(`"${deletedName}" deleted.`);
        } catch (err: unknown) {
            showToast(getErrorMessage(err, "Failed to delete multi-shift bundle."), "error");
        } finally {
            setDeletingMultiShift(false);
        }
    };

    const primaryShiftActions = (shift: Shift): RowAction[] => [
        {
            label: "Edit",
            icon: Pencil,
            onClick: () => setDialog({ open: true, mode: "edit-primary", shift }),
            disabled: !canManageBranch,
            description: canManageBranch ? undefined : shiftManageHelpText,
        },
        {
            label: "Delete",
            icon: Trash2,
            variant: "danger",
            onClick: () => setDeleteTarget(shift),
            disabled: !canManageBranch,
            description: canManageBranch ? undefined : shiftManageHelpText,
        },
    ];

    const multiShiftActions = (ms: MultiShift): RowAction[] => [
        {
            label: "Edit",
            icon: Pencil,
            onClick: () => setDialog({ open: true, mode: "edit-multi", multiShift: ms }),
            disabled: !canManageBranch,
            description: canManageBranch ? undefined : shiftManageHelpText,
        },
        {
            label: "Delete",
            icon: Trash2,
            variant: "danger",
            onClick: () => setDeleteMultiTarget(ms),
            disabled: !canManageBranch,
            description: canManageBranch ? undefined : shiftManageHelpText,
        },
    ];

    const records = [...shifts, ...multiShifts];
    const shiftsById = new Map(shifts.map(shift => [shift.id, shift]));
    const shiftKind = (record: Shift | MultiShift) =>
        "components" in record ? t("Multi-shift") : record.isReserved ? t("Reserved shift") : t("Primary");
    const timeWindow = (slot: Pick<Shift, "startTime" | "endTime">) =>
        slot.startTime && slot.endTime ? `${slot.startTime} – ${slot.endTime}` : t("No time limit");

    const renderTimings = (record: Shift | MultiShift) => (
        <div className="capacity-shift-lines">
            {"components" in record ? record.components.map(slot => {
                const primary = shiftsById.get(slot.shiftId);
                return (
                    <div className="capacity-shift-window" key={slot.shiftId}>
                        <span>{primary?.name ?? slot.shiftName}</span>
                        <span>{timeWindow(primary ?? slot)}</span>
                    </div>
                );
            }) : <span className="capacity-time">{timeWindow(record)}</span>}
        </div>
    );

    const renderActions = (record: Shift | MultiShift) => showManageActions ? (
        <RowActions actions={"components" in record ? multiShiftActions(record) : primaryShiftActions(record)} />
    ) : (
        <span className="capacity-kind" title={shiftManageHelpText}>{t("View only")}</span>
    );

    const shiftCards = (
        <div className="ui-shift-cards capacity-shifts">
            {records.map(record => (
                <article
                    key={record.id}
                    id={`shift-card-${record.id}`}
                    tabIndex={targetShiftId === record.id ? -1 : undefined}
                    aria-current={targetShiftId === record.id ? "true" : undefined}
                    aria-label={targetShiftId === record.id ? `${record.name}, selected search result` : undefined}
                    className="ui-panel--compact capacity-shift"
                >
                    <header>
                        <div>
                            <h2>{record.name}</h2>
                            <p className="capacity-kind">{shiftKind(record)}</p>
                            {!("components" in record) && shiftQueue(record)}
                        </div>
                        {renderActions(record)}
                    </header>
                    <div className="capacity-shift-details">
                        {renderTimings(record)}
                        <p className="capacity-plan-price">
                            <strong>{formatPrice(record.price)}</strong>
                            <span>{t("Monthly fee")}</span>
                        </p>
                    </div>
                </article>
            ))}
        </div>
    );

    return (
        <PageShell className="ui-shifts-page relative">
            <header className="ui-record-header flex flex-col gap-4 lg:flex-row lg:items-end lg:justify-between">
                <div className="min-w-0">
                    <p className={pageEyebrowClass}>{t("Branch setup")}</p>
                    <h1 className={cn(pageTitleClass, "mt-2")}>{t("Shifts")}</h1>
                    <p className={pageDescriptionClass}>
                        {t("Keep allocation windows simple: primary shifts first, multi-shift bundles only when students need combined access.")}</p>
                </div>
                <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
                    <span className="capacity-tally">
                        {t("Primary shifts")} {shifts.length} · {t("Multi-shifts")} {multiShifts.length}
                    </span>
                    {showWaitingList && <Link className={appActionClassName()} href={waitingListPath}>{t.owned("Shift waiting list")}</Link>}
                    {showManageActions && (
                        <AppButton
                            density="compact"
                            variant="primary"
                            icon={Clock}
                            onClick={() => setDialog({ open: true, mode: "type-picker" })}
                            disabled={!canManageBranch}
                            title={canManageBranch ? undefined : shiftManageHelpText}
                        >
                            {t("Add shift")}</AppButton>
                    )}
                </div>
            </header>

            {!canManageBranch && (
                <div className={cn("px-4 py-3 text-sm", formWarningBannerClass)}>
                    {t("Shift changes are disabled.")} {shiftManageHelpText}
                    {manageDecision.recoveryHref ? (
                        <a
                            href={manageDecision.recoveryHref}
                            className="ml-2 inline-flex min-h-11 items-center font-semibold underline underline-offset-4"
                        >
                            {t("Review billing")}</a>
                    ) : null}
                </div>
            )}

            {shifts.length === 0 && multiShifts.length === 0 ? (
                <div className={pageEmptyStateClass}>
                    <Clock size={36} className="mx-auto mb-3 opacity-30" />
                    <p>{t("No shifts found.")}</p>
                    {showManageActions && (
                        <AppButton
                            variant="secondary"
                            size="sm"
                            icon={Clock}
                            onClick={() => setDialog({ open: true, mode: "type-picker" })}
                            disabled={!canManageBranch}
                            title={canManageBranch ? undefined : shiftManageHelpText}
                            className="mt-3"
                        >
                            {t("Add your first shift")}</AppButton>
                    )}
                </div>
            ) : (
                <>
                <div className="lg:hidden">{shiftCards}</div>
                <AppPanel density="compact" padding="none" title={t("Branch shifts")} className="hidden lg:block">
                    <div
                        className="w-full overflow-x-auto"
                        role="region"
                        aria-label={t("Branch shifts")}
                        tabIndex={0}
                    >
                    <table className="ui-table--compact capacity-table capacity-shifts-table w-full text-left">
                        <caption className="sr-only">{t("Primary shifts and multi-shift bundles for this branch")}</caption>
                        <thead className={pageTableHeadClass}>
                            <tr className="border-b border-[color:var(--ui-table-divider)] text-[color:var(--ui-table-muted)]">
                                <th scope="col" className="px-6 py-4 font-semibold">{t("Shift Name")}</th>
                                <th scope="col" className="px-6 py-4 font-semibold">{t("Type")}</th>
                                <th scope="col" className="px-6 py-4 font-semibold">{t("Time Window")}</th>
                                <th scope="col" className="px-6 py-4 text-right font-semibold">{t("Monthly student fee")}</th>
                                <th scope="col" className="px-6 py-4 text-right font-semibold">{t("Actions")}</th>
                            </tr>
                        </thead>
                        <tbody className={pageTableBodyDividerClass}>
                            {records.map(record => (
                                <tr
                                    key={record.id}
                                    id={`shift-row-${record.id}`}
                                    tabIndex={targetShiftId === record.id ? -1 : undefined}
                                    aria-current={targetShiftId === record.id ? "true" : undefined}
                                    aria-label={targetShiftId === record.id ? `${record.name}, selected search result` : undefined}
                                    className={pageTableRowClass}
                                >
                                    <th scope="row"><div>{record.name}</div>{!("components" in record) && shiftQueue(record)}</th>
                                    <td>{shiftKind(record)}</td>
                                    <td>{renderTimings(record)}</td>
                                    <td className="text-right"><strong>{formatPrice(record.price)}</strong></td>
                                    <td className="text-right">{renderActions(record)}</td>
                                </tr>
                            ))}
                        </tbody>
                    </table>
                    </div>
                </AppPanel>
                </>
            )}

            {canManageBranch && (
                <>
                    <TypePickerDialog
                        isOpen={dialog.open && dialog.mode === "type-picker"}
                        onClose={() => setDialog({ ...dialog, open: false })}
                        onSelect={(type) => setDialog({ open: true, mode: type === "primary" ? "add-primary" : "add-multi" })}
                    />

                    <ShiftDialog
                        isOpen={dialog.open && (dialog.mode === "add-primary" || dialog.mode === "edit-primary")}
                        mode={dialog.mode === "add-primary" ? "add" : "edit"}
                        initial={dialog.shift}
                        branchId={branchId}
                        existingShifts={shifts}
                        onClose={() => setDialog({ ...dialog, open: false })}
                        onSuccess={handleDialogSuccess}
                    />

                    <MultiShiftDialog
                        isOpen={dialog.open && (dialog.mode === "add-multi" || dialog.mode === "edit-multi")}
                        mode={dialog.mode === "add-multi" ? "add" : "edit"}
                        initial={dialog.multiShift}
                        branchId={branchId}
                        primaryShifts={shifts}
                        existingMultiShifts={multiShifts}
                        onClose={() => setDialog({ ...dialog, open: false })}
                        onSuccess={(ms) => {
                            if (dialog.mode === "add-multi") setMultiShifts([...multiShifts, ms]);
                            else setMultiShifts(multiShifts.map(x => x.id === ms.id ? ms : x));
                            showToast(dialog.mode === "add-multi" ? `"${ms.name}" added.` : `"${ms.name}" updated.`);
                            setDialog({ ...dialog, open: false });
                        }}
                    />

                    {deleteTarget && (
                        <DeleteShiftDialog
                            shift={deleteTarget}
                            branchId={branchId}
                            existingShifts={shifts}
                            onClose={() => setDeleteTarget(null)}
                            onDeleted={handleDeleted}
                            onRenamed={handleRenamed}
                        />
                    )}

                    <ConfirmDialog
                        isOpen={deleteMultiTarget !== null}
                        onClose={() => {
                            if (!deletingMultiShift) setDeleteMultiTarget(null);
                        }}
                        onConfirm={handleDeleteMultiShift}
                        title={t("Delete multi-shift bundle?")}
                        description={deleteMultiTarget
                            ? t("“{name}” will be removed. Student allocations remain, but their bundle grouping will be lost.", { name: deleteMultiTarget.name })
                            : t("This multi-shift bundle will be removed.")
                        }
                        confirmText="Delete bundle"
                        loading={deletingMultiShift}
                        variant="danger"
                    />
                </>
            )}
        </PageShell>
    );
}
