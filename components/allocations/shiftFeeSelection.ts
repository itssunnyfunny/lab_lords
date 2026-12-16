// Only a single shift or a priced bundle can own the recurring fee.
// Independent shifts must never silently use the first shift's price.
export function shiftFeeSelection(shiftIds: readonly string[], multiShiftId: string | null, linked: boolean) {
    if (multiShiftId) {
        return {
            feeLinkLabel: "selected multi-shift" as const,
            feeLink: linked ? { feeLinkedShiftId: null, feeLinkedMultiShiftId: multiShiftId } : null,
        };
    }
    if (shiftIds.length === 1) {
        return {
            feeLinkLabel: "selected shift" as const,
            feeLink: linked ? { feeLinkedShiftId: shiftIds[0], feeLinkedMultiShiftId: null } : null,
        };
    }
    return { feeLinkLabel: null, feeLink: null };
}
