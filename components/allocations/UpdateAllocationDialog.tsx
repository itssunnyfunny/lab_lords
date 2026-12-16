"use client";
import { LocalizedError } from "@/components/settings/LocalizedText";
import { useTranslation } from "@/components/settings/LocalizedText";

import { useEffect, useRef, useState } from "react";
import { Loader2, ArrowRightLeft } from "lucide-react";
import { Button } from "@/components/ui/Button";
import { Dialog } from "@/components/ui/Dialog";
import {
    formCheckboxClass,
    formControlClass,
    formErrorBannerClass,
    formHelpTextClass,
    formIconClass,
    formLabelClass,
    formSurfaceClass,
    formSuccessBannerClass,
} from "@/components/ui/formSurface";
import { FieldError, fieldErrorClass, fieldErrorProps, useInlineFieldErrors } from "@/components/ui/InlineFieldError";
import { SeatPicker, shiftSelectionLabel, type ShiftCapacity } from "./SeatPicker";
import { FORM_LIMITS, parseIntegerField } from "@/lib/formValidation";
import { cn } from "@/lib/utils";
import { useUserPreferences } from "@/components/settings/UserPreferencesApplier";

interface UpdateAllocationDialogProps {
    isOpen: boolean;
    branchId: string;
    allocationId: string;
    allocationIds: string[];
    studentId: string;
    studentName: string;
    currentSeatId: string;
    currentFee: number | null;
    currentShiftIds?: string[];
    currentMultiShiftId?: string | null;
    canManageStudentFees: boolean;
    onClose: () => void;
    /** Refresh committed changes without closing a partially completed workflow. */
    onSuccess: () => void;
}

const EMPTY_SHIFT_IDS: string[] = [];

export function UpdateAllocationDialog({
    isOpen,
    branchId,
    allocationId,
    allocationIds,
    studentId,
    studentName,
    currentSeatId,
    currentFee,
    currentShiftIds = EMPTY_SHIFT_IDS,
    currentMultiShiftId = null,
    canManageStudentFees,
    onClose,
    onSuccess,
}: UpdateAllocationDialogProps) {
    const t = useTranslation();
    const { ownerKey } = useUserPreferences();
    const currentOwner = useRef(ownerKey);
    currentOwner.current = ownerKey;
    const active = useRef(isOpen);
    active.current = isOpen;
    useEffect(() => () => { active.current = false; }, []);
    const [selectedShiftIds, setSelectedShiftIds] = useState<string[]>(currentShiftIds);
    const [shiftChoices, setShiftChoices] = useState<ShiftCapacity[] | null>(null);
    const [selectedSeatId, setSelectedSeatId] = useState<string | null>(null);
    const [selectedMultiShiftId, setSelectedMultiShiftId] = useState<string | null>(currentMultiShiftId);
    const [newFee, setNewFee] = useState<string>("");
    const [linkFeeToSelection, setLinkFeeToSelection] = useState(false);

    const [submitting, setSubmitting] = useState(false);
    const [submitError, setSubmitError] = useState<string | null>(null);
    const [allocationUpdated, setAllocationUpdated] = useState(false);
    const [moveUncertain, setMoveUncertain] = useState(false);
    const moveCommand = useRef<{ key: string; body: string; ownerKey: string } | null>(null);
    const moveCompleted = useRef(false);
    const inFlight = useRef(false);
    const pendingFeeBody = useRef<string | null>(null);
    const {
        markTouched,
        markSubmitted,
        resetFieldErrors,
        visibleError,
    } = useInlineFieldErrors<"selection" | "fee">();

    useEffect(() => {
        if (!isOpen) {
            moveCompleted.current = false;
            pendingFeeBody.current = null;
            setShiftChoices(null);
            setAllocationUpdated(false);
            moveCommand.current = null;
            setMoveUncertain(false);
            return;
        }
        // A parent reload must not turn a committed move back into an editable
        // operation with the ended allocation IDs.
        if (moveCompleted.current || moveCommand.current) return;
        setSelectedShiftIds(currentShiftIds);
        setSelectedSeatId(null);
        setSelectedMultiShiftId(currentMultiShiftId);
        setNewFee("");
        setLinkFeeToSelection(false);
        setSubmitError(null);
        resetFieldErrors();
    }, [isOpen, currentShiftIds, currentMultiShiftId, resetFieldErrors]);

    const feeLinkLabel = selectedMultiShiftId
        ? t("selected multi-shift")
        : selectedShiftIds.length === 1
            ? t("selected shift")
            : null;

    useEffect(() => {
        if (!feeLinkLabel) setLinkFeeToSelection(false);
    }, [feeLinkLabel]);

    const handleToggleShift = (shift: ShiftCapacity) => {
        markTouched("selection");
        setSelectedSeatId(null);
        setSubmitError(null);

        if (shift.type === "MULTISHIFT") {
            if (selectedMultiShiftId === shift.shiftId) {
                setSelectedMultiShiftId(null);
                setSelectedShiftIds([]);
            } else {
                setSelectedMultiShiftId(shift.shiftId);
                setSelectedShiftIds(shift.componentShiftIds ?? []);
            }
        } else {
            setSelectedMultiShiftId(null);
            if (selectedShiftIds.includes(shift.shiftId)) {
                setSelectedShiftIds(selectedShiftIds.filter(id => id !== shift.shiftId));
            } else {
                setSelectedShiftIds([...selectedShiftIds, shift.shiftId]);
            }
        }
    };

    const validateForm = () => {
        const errors: Partial<Record<"selection" | "fee", string>> = {};
        if (!selectedSeatId || selectedShiftIds.length === 0) {
            errors.selection = "Select at least one shift and a seat.";
        }
        const newFeeResult = newFee.trim() !== ""
            ? parseIntegerField(newFee, "Monthly fee", { min: 0, max: FORM_LIMITS.moneyMax })
            : null;
        if (newFeeResult && !newFeeResult.ok) errors.fee = newFeeResult.error;
        if (Object.values(errors).some(Boolean)) return { errors, newFeeResult: null };
        return { errors, newFeeResult };
    };

    const validation = validateForm();
    const selectionError = visibleError("selection", validation.errors);
    const feeError = visibleError("fee", validation.errors);

    const handleConfirm = async () => {
        if (inFlight.current) return;
        if (moveCommand.current && moveCommand.current.ownerKey !== ownerKey) {
            setSubmitError("Your account changed. Close this dialog and reopen it before making changes.");
            return;
        }
        const actorKey = ownerKey;
        markSubmitted();
        setSubmitError(null);
        if (!moveCompleted.current && !moveCommand.current) {
            const result = validateForm();
            if (Object.values(result.errors).some(Boolean)) return;
            pendingFeeBody.current = canManageStudentFees && (linkFeeToSelection || newFee.trim() !== "")
                ? JSON.stringify({
                    id: studentId,
                    ...(linkFeeToSelection && selectedMultiShiftId
                        ? { feeLinkedShiftId: null, feeLinkedMultiShiftId: selectedMultiShiftId }
                        : linkFeeToSelection && selectedShiftIds.length === 1
                            ? { feeLinkedShiftId: selectedShiftIds[0], feeLinkedMultiShiftId: null }
                            : {
                                monthlyFee: result.newFeeResult?.ok ? result.newFeeResult.value : undefined,
                                feeLinkedShiftId: null,
                                feeLinkedMultiShiftId: null,
                            }),
                })
                : null;
            moveCommand.current = {
                key: crypto.randomUUID(),
                ownerKey,
                body: JSON.stringify({ branchId, seatId: selectedSeatId, studentId, shiftIds: selectedShiftIds,
                    allocationIds, ...(selectedMultiShiftId ? { multiShiftId: selectedMultiShiftId } : {}) }),
            };
        }

        inFlight.current = true;
        setSubmitting(true);

        try {
            if (!moveCompleted.current) {
                const res = await fetch(`/api/seat-allocations/${allocationId}`, {
                    method: "PATCH",
                    headers: { "Content-Type": "application/json", "Idempotency-Key": moveCommand.current!.key },
                    body: moveCommand.current!.body,
                });

                if (!res.ok) {
                    const data = await res.json().catch(() => ({}));
                    if (res.status >= 400 && res.status < 500) {
                        moveCommand.current = null;
                        pendingFeeBody.current = null;
                        setMoveUncertain(false);
                    }
                    throw new Error(data.error || "Failed to update allocation");
                }
                const outcome = await res.json();
                if (!active.current || currentOwner.current !== actorKey) return;
                if (!outcome || typeof outcome !== "object" || typeof outcome.current !== "boolean"
                    || typeof outcome.replayed !== "boolean" || !Array.isArray(outcome.allocations)) {
                    throw new Error("The seat change could not be confirmed. Check the saved change before making another selection.");
                }
                moveCompleted.current = true;
                setAllocationUpdated(true);
                setMoveUncertain(false);
                if (outcome.current === false) {
                    pendingFeeBody.current = null;
                    setSubmitError("This move was recorded, but the allocation has changed since. Close and review the current allocation before changing fees.");
                    return;
                }
            }

            if (pendingFeeBody.current) {
                if (!active.current || currentOwner.current !== actorKey) return;
                const feeRes = await fetch(`/api/branches/${branchId}/students`, {
                    method: "PATCH",
                    headers: { "Content-Type": "application/json" },
                    body: pendingFeeBody.current,
                });

                if (!feeRes.ok) {
                    const data = await feeRes.json().catch(() => ({}));
                    throw new Error(data.error || "Allocation updated, but fee update failed.");
                }
                pendingFeeBody.current = null;
            }

            resetFieldErrors();
            onClose();
        } catch (e: unknown) {
            if (!moveCompleted.current && moveCommand.current) setMoveUncertain(true);
            setSubmitError(e instanceof Error ? e.message : "Something went wrong.");
        } finally {
            inFlight.current = false;
            setSubmitting(false);
            // The allocation is already durable, even when the optional fee
            // request failed or its response was lost. Reload both outcomes.
            if (active.current && currentOwner.current === actorKey && (moveCompleted.current || moveCommand.current)) onSuccess();
        }
    };

    if (!isOpen) return null;

    const shiftSummary = shiftSelectionLabel(shiftChoices ?? [], selectedShiftIds, selectedMultiShiftId);
    // No proposed seat and the existing seat both leave the allocation in place.
    // A bundle is distinct from selecting the same primary shifts independently.
    const selectionChanged = (selectedSeatId !== null && selectedSeatId !== currentSeatId) ||
        selectedMultiShiftId !== currentMultiShiftId ||
        selectedShiftIds.length !== currentShiftIds.length ||
        selectedShiftIds.some(id => !currentShiftIds.includes(id));
    const hasChanges = submitting || moveUncertain || (allocationUpdated
        ? !!pendingFeeBody.current
        : selectionChanged || linkFeeToSelection || newFee !== "");

    return (
        <Dialog
            open={isOpen}
            onClose={onClose}
            title={t("Change seat or shift")}
            description={<><strong>{studentName}</strong>{shiftSummary && <> · {shiftSummary}</>}</>}
            closeLabel={t("Close change allocation dialog")}
            closeDisabled={submitting}
            className="max-w-2xl ui-mobile-form ui-seat-flow"
            density="compact"
            languagePlacement="header"
            icon={<ArrowRightLeft size={18} className="text-[color:var(--ui-badge-cyan-text)]" aria-hidden="true" />}
            footer={(
                <>
                    <Button density="compact" variant="ghost" onClick={onClose} disabled={submitting}>
                        {t(allocationUpdated ? "Close" : "Cancel")}</Button>
                    <Button density="compact" variant="primary" onClick={handleConfirm} disabled={submitting}>
                        {submitting
                            ? <><Loader2 size={12} className="mr-1.5 animate-spin" aria-hidden="true" />  {t("Updating...")}</>
                            : moveUncertain ? t("Check seat change")
                                : allocationUpdated ? t(pendingFeeBody.current ? "Retry fee update" : "Close") : t("Save changes")
                        }
                    </Button>
                </>
            )}
        >
            <div data-workspace-editor data-workspace-dirty={hasChanges}>
                {moveUncertain && <p role="status" className={formHelpTextClass}>
                    {t("The seat change could not be confirmed. Check the saved change before making another selection.")}
                </p>}
                {allocationUpdated && (
                    <div role="status" className={cn("p-3 text-sm", formSuccessBannerClass)}>
                        {t("Seat and shifts updated.")}
                    </div>
                )}
                {!allocationUpdated && <fieldset
                    disabled={submitting || moveUncertain}
                    role="group"
                    aria-label={t("Seat and shift selection")}
                    aria-describedby={selectionError ? "update-allocation-selection-error" : undefined}
                >
                    <SeatPicker
                        branchId={branchId}
                        studentId={studentId}
                        selectedShiftIds={selectedShiftIds}
                        selectedMultiShiftId={selectedMultiShiftId}
                        selectedSeatId={selectedSeatId}
                        onShiftsLoaded={setShiftChoices}
                        onToggleShift={handleToggleShift}
                        onSelectSeat={(seatId) => { markTouched("selection"); setSelectedSeatId(seatId); }}
                        excludeAllocationIds={allocationIds}
                        currentSeatId={currentSeatId}
                    />
                    <FieldError id="update-allocation-selection-error" error={selectionError} />

                    {canManageStudentFees && feeLinkLabel && (
                        <div className={cn("ui-seat-fee-edit mt-5 space-y-3 p-4", formSurfaceClass)}>
                            <div className="flex items-center gap-3">
                                <label htmlFor="update-allocation-fee" className={cn("whitespace-nowrap text-xs", formHelpTextClass)}>
                                    {t("Monthly fee:")}{" "}
                                    <span className="font-medium text-[color:var(--ui-form-label-strong)]">
                                        {currentFee != null ? `Rs.${currentFee}` : "--"}
                                    </span>
                                </label>
                                <div className="relative flex-1">
                                    <span className={cn("absolute left-3 top-1/2 -translate-y-1/2 select-none text-sm", formIconClass)}>Rs.</span>
                                    <input
                                        id="update-allocation-fee"
                                        type="number"
                                        min={0}
                                        max={FORM_LIMITS.moneyMax}
                                        step={1}
                                        inputMode="numeric"
                                        value={newFee}
                                        disabled={linkFeeToSelection}
                                        onChange={e => { setNewFee(e.target.value); setSubmitError(null); }}
                                        onBlur={() => markTouched("fee")}
                                        placeholder={linkFeeToSelection ? t("Linked to shift price") : t("Update fee (optional)")}
                                        className={cn(formControlClass, "py-2 pl-10 pr-3 text-sm", fieldErrorClass(feeError))}
                                        {...fieldErrorProps("update-allocation-fee-error", feeError)}
                                    />
                                </div>
                            </div>
                            <FieldError id="update-allocation-fee-error" error={feeError} />

                            <label className="ui-seat-fee-link group flex w-max cursor-pointer items-center gap-3">
                                <input
                                    type="checkbox"
                                    checked={linkFeeToSelection}
                                    onChange={(e) => setLinkFeeToSelection(e.target.checked)}
                                    className={formCheckboxClass}
                                />
                                <span className={cn("text-sm font-medium transition-colors group-hover:text-[color:var(--ui-form-accent-hover)]", formLabelClass)}>{t("Link monthly fee to {feeLinkLabel} price", { feeLinkLabel: feeLinkLabel })}</span>
                            </label>
                        </div>
                    )}

                </fieldset>}
                    {submitError && (
                        <div role="alert" className={cn("mt-4 p-3 text-sm", formErrorBannerClass)}>
                            {allocationUpdated && <p className="mb-2">
                                {t("The fee update could not be confirmed. Retry applies only the requested fee change.")}
                            </p>}
                            <LocalizedError error={submitError} />
                        </div>
                    )}
            </div>
        </Dialog>
    );
}
