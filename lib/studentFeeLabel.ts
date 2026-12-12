/** Stored receipt identifiers remain untouched. Locker names are customer data. */
export function studentFeeLabel(type: string | undefined) {
    if (type === "LOCKER_RENT") return "Locker rent";
    return type === "ADMISSION" ? "Admission fee" : "Monthly fee";
}

export function receiptFeeLabel(type: string, lockerLabel: string | undefined, translate: (key: string) => string) {
    if (type !== "LOCKER_RENT") return translate(type);
    return [translate("Locker rent"), lockerLabel].filter(Boolean).join(" · ");
}
