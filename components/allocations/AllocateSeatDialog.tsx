"use client";
import { LocalizedError } from "@/components/settings/LocalizedText";
import { useTranslation } from "@/components/settings/LocalizedText";

import { useUserPreferences } from "@/components/settings/UserPreferencesApplier";

import { useEffect, useRef, useState } from "react";
import { Loader2 } from "lucide-react";
import { Button } from "@/components/ui/Button";
import { Dialog } from "@/components/ui/Dialog";
import {
    formCheckboxClass,
    formControlClass,
    formErrorBannerClass,
    formHelpTextClass,
    formLabelClass,
    formSurfaceClass,
    formSurfaceHoverClass,
} from "@/components/ui/formSurface";
import { FieldError, useInlineFieldErrors } from "@/components/ui/InlineFieldError";
import { SeatPicker, shiftSelectionLabel, type ShiftCapacity } from "./SeatPicker";
import { cn } from "@/lib/utils";
import { getStudentDisplayName } from "@/lib/studentRoster";
import { notifyWorkspaceEdit } from "@/lib/workspaceNavigationGuard";

interface StudentOption {
    id: string;
    name: string;
}

interface AllocateSeatDialogProps {
    isOpen: boolean;
    branchId: string;
    preselectedStudentId?: string;
    preselectedSeatId?: string;
    preselectedShiftIds?: string[];
    preselectedShiftNames?: string[];
    preselectedMultiShiftId?: string;
    preselectedMultiShiftName?: string;
    onClose: () => void;
    onSuccess: () => void;
}

export function AllocateSeatDialog({
    isOpen,
    branchId,
    preselectedStudentId,
    preselectedSeatId,
    preselectedShiftIds,
    preselectedShiftNames,
    preselectedMultiShiftId,
    preselectedMultiShiftName,
    onClose,
    onSuccess,
}: AllocateSeatDialogProps) {
    const t = useTranslation();
    const { ownerKey } = useUserPreferences();
    // Student picking
    const [students, setStudents] = useState<StudentOption[] | null>(null);
    const [studentOptionsError, setStudentOptionsError] = useState<string | null>(null);
    const [studentOptionsAttempt, setStudentOptionsAttempt] = useState(0);
    const [canLinkFee, setCanLinkFee] = useState(false);
    const [studentId, setStudentId] = useState(preselectedStudentId ?? "");
    const [studentName, setStudentName] = useState("");
    const [studentSearch, setStudentSearch] = useState("");
    const searchField = useRef<HTMLInputElement>(null);
    const selectionGroup = useRef<HTMLFieldSetElement>(null);
    const choosingStudent = useRef(false);

    useEffect(() => {
        if (!choosingStudent.current || !isOpen) return;
        choosingStudent.current = false;
        if (studentId && selectionGroup.current) {
            selectionGroup.current.focus();
            notifyWorkspaceEdit(selectionGroup.current);
        } else searchField.current?.focus();
    }, [studentId, isOpen]);

    // Shift selection state
    const [selectedShiftIds, setSelectedShiftIds] = useState<string[]>(preselectedShiftIds ?? []);
    const [shiftChoices, setShiftChoices] = useState<ShiftCapacity[] | null>(null);
    const [selectedSeatId, setSelectedSeatId] = useState<string | null>(preselectedSeatId ?? null);
    // Multi-shift tracking
    const [selectedMultiShiftId, setSelectedMultiShiftId] = useState<string | null>(preselectedMultiShiftId ?? null);
    const [linkFeeToSelection, setLinkFeeToSelection] = useState(false);

    // Submission
    const [submitting, setSubmitting] = useState(false);
    const [pendingFeeBody, setPendingFeeBody] = useState<string | null>(null);
    const submission = useRef<{ busy: boolean } | null>(null);
    useEffect(() => {
        submission.current = isOpen ? { busy: false } : null;
        setSubmitting(false);
        setPendingFeeBody(null);
        return () => { submission.current = null; };
    }, [isOpen, ownerKey, branchId, preselectedStudentId, preselectedSeatId]);
    const [submitError, setSubmitError] = useState<string | null>(null);
    const {
        markTouched,
        markSubmitted,
        resetFieldErrors,
        visibleError,
    } = useInlineFieldErrors<"student" | "selection">();

    useEffect(() => {
        if (!isOpen) {
            setShiftChoices(null);
            return;
        }
        setSelectedShiftIds(preselectedShiftIds ?? []);
        setSelectedSeatId(preselectedSeatId ?? null);
        setSelectedMultiShiftId(preselectedMultiShiftId ?? null);
        setLinkFeeToSelection(false);
        setSubmitError(null);
        setStudentId(preselectedStudentId ?? "");
        setStudentName("");
        setStudentSearch("");
        resetFieldErrors();
    }, [
        isOpen,
        preselectedSeatId,
        preselectedShiftIds,
        preselectedMultiShiftId,
        preselectedStudentId,
        resetFieldErrors,
    ]);

    const feeLinkLabel = selectedMultiShiftId
        ? t("selected multi-shift")
        : selectedShiftIds.length === 1
            ? t("selected shift")
            : null;

    useEffect(() => {
        if (!feeLinkLabel) setLinkFeeToSelection(false);
    }, [feeLinkLabel]);

    useEffect(() => {
        if (!isOpen) return;
        let cancelled = false;
        setStudents(null);
        setStudentOptionsError(null);
        setCanLinkFee(false);
        setLinkFeeToSelection(false);

        fetch(`/api/branches/${branchId}/seat-allocations/students`)
            .then(async response => {
                const body = await response.json();
                if (!response.ok || !Array.isArray(body?.items)) {
                    throw new Error(body?.error ?? "Failed to load students");
                }
                if (cancelled) return;
                setStudents(body.items);
                setCanLinkFee(body.canLinkFee === true);
                if (preselectedStudentId) {
                    const resolvedName = getStudentDisplayName(body.items, preselectedStudentId);
                    if (!resolvedName) {
                        throw new Error("The selected student is no longer active in this branch.");
                    }
                    setStudentName(resolvedName);
                }
            })
            .catch(error => {
                if (cancelled) return;
                setStudents([]);
                setCanLinkFee(false);
                setStudentName("");
                setStudentOptionsError(error instanceof Error ? error.message : "Failed to load students");
            });

        return () => { cancelled = true; };
    }, [isOpen, branchId, ownerKey, preselectedStudentId, studentOptionsAttempt]);

    const handleToggleShift = (shift: ShiftCapacity) => {
        markTouched("selection");
        setSelectedSeatId(prev => preselectedSeatId && prev === preselectedSeatId ? preselectedSeatId : null);
        setSubmitError(null);

        if (shift.type === "MULTISHIFT") {
            if (selectedMultiShiftId === shift.shiftId) {
                // deselect
                setSelectedMultiShiftId(null);
                setSelectedShiftIds([]);
            } else {
                // select multishift - store component IDs for the submission payload
                setSelectedMultiShiftId(shift.shiftId);
                setSelectedShiftIds(shift.componentShiftIds ?? []);
            }
        } else {
            // Primary shift toggle - clear any active multi-shift selection first
            setSelectedMultiShiftId(null);
            if (selectedShiftIds.includes(shift.shiftId)) {
                setSelectedShiftIds(selectedShiftIds.filter(id => id !== shift.shiftId));
            } else {
                setSelectedShiftIds([...selectedShiftIds, shift.shiftId]);
            }
        }
    };

    const validateForm = () => {
        const errors: Partial<Record<"student" | "selection", string>> = {};
        const sid = preselectedStudentId ?? studentId;
        if (!students?.some(student => student.id === sid)) errors.student = "Select an active student.";
        if (!selectedSeatId || selectedShiftIds.length === 0) {
            errors.selection = "Select at least one shift and a seat.";
        }
        return { errors, sid };
    };

    const handleClose = () => {
        if (submission.current?.busy) return;
        if (pendingFeeBody) onSuccess();
        onClose();
    };

    function changeStudent() {
        if (preselectedStudentId || submission.current?.busy || pendingFeeBody) return;
        // Carry forward only the original seat/shift context from the launch
        // point. A fee choice or draft made for a student never follows them.
        choosingStudent.current = true;
        setStudentId("");
        setStudentName("");
        setStudentSearch("");
        setSelectedSeatId(preselectedSeatId ?? null);
        setSelectedShiftIds(preselectedShiftIds ?? []);
        setShiftChoices(null);
        setSelectedMultiShiftId(preselectedMultiShiftId ?? null);
        setLinkFeeToSelection(false);
        setSubmitError(null);
        resetFieldErrors();
    }

    const handleConfirm = async () => {
        const session = submission.current;
        if (!session || session.busy) return;
        markSubmitted();
        setSubmitError(null);
        const { errors, sid } = validateForm();
        if (!pendingFeeBody && (Object.values(errors).some(Boolean) || !sid)) return;

        session.busy = true;
        setSubmitting(true);
        try {
            let feeBody = pendingFeeBody;
            if (!feeBody) {
                const res = await fetch(`/api/branches/${branchId}/seat-allocations`, {
                    method: "POST",
                    headers: { "Content-Type": "application/json" },
                    body: JSON.stringify({
                        studentId: sid,
                        seatId: selectedSeatId,
                        shiftIds: selectedShiftIds,
                        ...(selectedMultiShiftId ? { multiShiftId: selectedMultiShiftId } : {}),
                    }),
                });

                if (submission.current !== session) return;
                if (!res.ok) {
                    const data = await res.json().catch(() => ({}));
                    throw new Error(data.error || "Failed to allocate seat");
                }
                if (canLinkFee && linkFeeToSelection) {
                    feeBody = JSON.stringify({
                        id: sid,
                        feeLinkedShiftId: selectedMultiShiftId ? null : selectedShiftIds[0],
                        feeLinkedMultiShiftId: selectedMultiShiftId,
                    });
                    setPendingFeeBody(feeBody);
                }
            }

            if (feeBody) {
                const feeRes = await fetch(`/api/branches/${branchId}/students`, {
                    method: "PATCH",
                    headers: { "Content-Type": "application/json" },
                    body: feeBody,
                });
                if (submission.current !== session) return;
                if (!feeRes.ok) {
                    const data = await feeRes.json().catch(() => ({}));
                    throw new Error(data.error || "Seat allocated, but fee link failed.");
                }
            }

            setPendingFeeBody(null);
            onSuccess();
            resetFieldErrors();
            onClose();
        } catch (e: unknown) {
            if (submission.current === session) setSubmitError(e instanceof Error ? e.message : "Something went wrong.");
        } finally {
            session.busy = false;
            if (submission.current === session) setSubmitting(false);
        }
    };

    if (!isOpen) return null;

    const effectiveStudentId = preselectedStudentId ?? studentId;
    const effectiveStudentName = studentName;
    const hasStudent = !!effectiveStudentId;
    const hasChanges = submitting || !!pendingFeeBody || linkFeeToSelection ||
        effectiveStudentId !== (preselectedStudentId ?? "") ||
        selectedSeatId !== (preselectedSeatId ?? null) ||
        selectedMultiShiftId !== (preselectedMultiShiftId ?? null) ||
        selectedShiftIds.length !== (preselectedShiftIds?.length ?? 0) ||
        selectedShiftIds.some(id => !preselectedShiftIds?.includes(id));
    const validation = validateForm();
    const studentError = visibleError("student", validation.errors);
    const selectionError = visibleError("selection", validation.errors);

    const filteredStudents = (students ?? []).filter(s =>
        s.name.toLowerCase().includes(studentSearch.toLowerCase())
    );

    const shiftSummary = shiftChoices
        ? shiftSelectionLabel(shiftChoices, selectedShiftIds, selectedMultiShiftId)
        : preselectedMultiShiftName || preselectedShiftNames?.join(", ");

    return (
        <Dialog
            open={isOpen}
            onClose={handleClose}
            title={t("Allocate seat")}
            description={effectiveStudentName ? (
                <span className="ui-allocation-student">
                    <span><strong>{effectiveStudentName}</strong>{shiftSummary && <> · {shiftSummary}</>}</span>
                    {!preselectedStudentId && !pendingFeeBody && (
                        <Button density="compact" variant="ghost" disabled={submitting} onClick={changeStudent}>
                            {t("Change")}
                        </Button>
                    )}
                </span>
            ) : t("Select an active student, shifts, and an available seat.")}
            closeLabel={t("Close allocate seat dialog")}
            closeDisabled={submitting}
            className="max-w-2xl ui-mobile-form ui-seat-flow"
            density="compact"
            languagePlacement="header"
            footer={(
                <>
                    <Button density="compact" variant="ghost" onClick={handleClose} disabled={submitting}>
                        {pendingFeeBody ? t("Close") : t("Cancel")}</Button>
                    <Button density="compact" variant="primary" onClick={handleConfirm} disabled={submitting || (!pendingFeeBody && (!hasStudent || !students?.length))}>
                        {submitting
                            ? <><Loader2 size={12} className="mr-1.5 animate-spin" aria-hidden="true" />  {pendingFeeBody ? t("Saving...") : t("Allocating...")}</>
                            : pendingFeeBody ? t("Retry fee update") : t("Confirm")
                        }
                    </Button>
                </>
            )}
        >
                <div key={effectiveStudentId} data-workspace-editor data-workspace-dirty={hasChanges}>
                    {students === null && <p role="status" className={formHelpTextClass}>{t("Loading students")}</p>}
                    {studentOptionsError && (
                        <div role="alert" className={cn("flex items-center justify-between gap-3 p-3 text-sm", formErrorBannerClass)}>
                            <LocalizedError error={studentOptionsError} />
                            <Button density="compact" variant="ghost" onClick={() => setStudentOptionsAttempt(attempt => attempt + 1)}>{t("Retry")}</Button>
                        </div>
                    )}
                    {!hasStudent && students && !studentOptionsError && !pendingFeeBody && (
                        <div
                            className="mb-6 space-y-3"
                            role="group"
                            aria-labelledby="allocate-seat-student-label"
                            aria-describedby={studentError ? "allocate-seat-student-error" : undefined}
                        >
                            <p id="allocate-seat-student-label" className={formLabelClass}>{t("Select an active student:")}</p>
                            <label htmlFor="allocate-seat-student-search" className="sr-only">{t("Search active students")}</label>
                            <input
                                ref={searchField}
                                id="allocate-seat-student-search"
                                data-workspace-filter
                                type="text"
                                enterKeyHint="search"
                                placeholder={t("Search active students")}
                                value={studentSearch}
                                onChange={e => setStudentSearch(e.target.value)}
                                className={cn(formControlClass, "px-3 py-2 text-sm")}
                                data-dialog-initial-focus
                            />
                            <div className="ui-allocation-students max-h-48 space-y-1.5 overflow-y-auto pr-2" role="group" aria-label={t("Active students")}>
                                {filteredStudents.map(s => (
                                    <button
                                        key={s.id}
                                        type="button"
                                        onClick={() => { choosingStudent.current = true; markTouched("student"); setStudentId(s.id); setStudentName(s.name); }}
                                        className={cn("w-full cursor-pointer px-3 py-2.5 text-left", formSurfaceClass, formSurfaceHoverClass)}
                                        aria-pressed={studentId === s.id}
                                    >
                                        <p className="text-sm font-medium text-[color:var(--ui-form-label-strong)]">{s.name}</p>
                                    </button>
                                ))}
                                {filteredStudents.length === 0 && (
                                    <p className={cn("py-4 text-center text-sm", formHelpTextClass)}>{t("No active students found.")}</p>
                                )}
                            </div>
                            <FieldError id="allocate-seat-student-error" error={studentError} />
                        </div>
                    )}

                    {hasStudent && students && !studentOptionsError && !pendingFeeBody && (
                        <fieldset
                            ref={selectionGroup}
                            tabIndex={-1}
                            disabled={submitting}
                            className="space-y-4"
                            role="group"
                            aria-label={t("Seat and shift selection")}
                            aria-describedby={selectionError ? "allocate-seat-selection-error" : undefined}
                        >
                            <SeatPicker
                                branchId={branchId}
                                studentId={effectiveStudentId}
                                selectedShiftIds={selectedShiftIds}
                                selectedMultiShiftId={selectedMultiShiftId}
                                selectedSeatId={selectedSeatId}
                                onShiftsLoaded={setShiftChoices}
                                onToggleShift={handleToggleShift}
                                onSelectSeat={(seatId) => { markTouched("selection"); setSelectedSeatId(seatId); }}
                            />
                            <FieldError id="allocate-seat-selection-error" error={selectionError} />

                            {canLinkFee && feeLinkLabel && (
                                <label className={cn("ui-seat-fee-link group flex w-max cursor-pointer items-center gap-3 px-4 py-3", formSurfaceClass, formSurfaceHoverClass)}>
                                    <input
                                        type="checkbox"
                                        checked={linkFeeToSelection}
                                        onChange={(e) => setLinkFeeToSelection(e.target.checked)}
                                        className={formCheckboxClass}
                                    />
                                    <span className="text-sm font-medium text-[color:var(--ui-form-label-strong)] transition-colors group-hover:text-[color:var(--ui-form-accent-hover)]">{t("Link monthly fee to {feeLinkLabel} price", { feeLinkLabel: feeLinkLabel })}</span>
                                </label>
                            )}
                        </fieldset>
                    )}
                    {pendingFeeBody && (
                        <p role="status" className={formHelpTextClass}>
                            {t("Seat assignment confirmed.")}
                            {submitError && <> {t("The fee update could not be confirmed. Retry applies only the requested fee change.")}</>}
                        </p>
                    )}
                    {submitError && (
                        <div role="alert" className={cn("p-3 text-sm", formErrorBannerClass)}>
                            <LocalizedError error={submitError} />
                        </div>
                    )}
                </div>
        </Dialog>
    );
}
