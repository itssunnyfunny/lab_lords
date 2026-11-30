import type { ImportColumnMapping, ImportTargetField } from "@/importing/contracts/import-session.contract";

const VARIANT_MAP: Array<{ target: ImportTargetField; patterns: RegExp[]; reason: string }> = [
    {
        target: "student.name",
        patterns: [/^(?:(?:student|candidate|member|full) )?name$/, /^(candidate|member)$/,
            /^(?:विद्यार्थी|छात्र) का नाम$/, /^नाम$/, /^(?:vidyarthi|chhatra|student) ka naam$/],
        reason: "Looks like the student name column.",
    },
    { target: "student.phone", patterns: [/^(?:(?:student|member|candidate) )?(?:mobile|phone|contact|whatsapp)(?: (?:no|number))?$/, /^मोबाइल(?: नंबर)?$/], reason: "Looks like a phone or mobile column." },
    {
        target: "student.joinedAt",
        patterns: [/^(?:(?:student )?(?:joining|joined|admission|start) date|date of (?:joining|admission)|joined|member since|date)$/,
            /^प्रवेश तिथि$/, /^(?:dakhila|pravesh|admission)(?: ki)? (?:taarikh|tarikh|tithi)$/],
        reason: "Looks like a joining or admission date.",
    },
    {
        target: "student.monthlyFee",
        patterns: [/^(?:monthly (?:fees?|rent)|fees?|rent)$/, /^मासिक शुल्क$/,
            /^(?:mahine ki|maasik|masik) (?:fees?|shulk)$/],
        reason: "Looks like a monthly fee amount.",
    },
    { target: "seat.label", patterns: [/^(?:seat|desk|table)(?: (?:no|number))?$/], reason: "Looks like a seat label." },
    { target: "allocation.seatLabel", patterns: [/^(?:allocated seat|seat label)$/], reason: "Looks like the allocation seat." },
    { target: "shift.name", patterns: [/^(?:shift|batch|slot)(?: name)?$/, /^(?:timing|time)$/], reason: "Looks like a shift or batch name." },
    { target: "allocation.shiftName", patterns: [/^allocated (?:shift|batch|slot)$/], reason: "Looks like the allocation shift." },
    { target: "shift.startTime", patterns: [/^(?:shift )?(?:start time|from)$/], reason: "Looks like shift start time." },
    { target: "shift.endTime", patterns: [/^(?:shift )?(?:end time|to)$/], reason: "Looks like shift end time." },
    { target: "multiShift.name", patterns: [/^(?:multi ?shift|bundle|combo|package)(?: name)?$/], reason: "Looks like a multi-shift bundle." },
    { target: "multiShift.componentShiftNames", patterns: [/^(?:component|included) shifts?(?: names?)?$/], reason: "Looks like component shifts." },
    { target: "payment.amount", patterns: [/^(?:(?:paid|payment|received) amount|amount (?:paid|received)|received)$/], reason: "Looks like a payment amount." },
    { target: "payment.status", patterns: [/^(?:paid|unpaid|due|cleared|paid unpaid|payment status)$/], reason: "Looks like paid/unpaid status." },
    { target: "payment.method", patterns: [/^(?:payment )?(?:method|mode)$/], reason: "Looks like payment method." },
    { target: "payment.referenceId", patterns: [/^(?:payment )?(?:reference|ref|txn|transaction)(?: (?:id|no|number))?$/], reason: "Looks like payment reference." },
];

export function normalizeColumnName(value: string) {
    return value
        .trim()
        .toLowerCase()
        .replace(/[_-]+/g, " ")
        .replace(/[^\p{L}\p{N}\s]/gu, "")
        .replace(/\s+/g, " ");
}

export function suggestMappingForColumn(column: string): ImportColumnMapping {
    // Preserve vowel marks in Devanagari labels. Recipe signatures use the
    // historical normalizeColumnName function above for stored recipe compatibility.
    const normalized = column.normalize("NFKC").toLowerCase()
        .replace(/[^\p{L}\p{M}\p{N}]+/gu, " ").trim();
    const match = VARIANT_MAP.find(item => item.patterns.some(pattern => pattern.test(normalized)));

    if (!match) {
        return {
            sourceColumn: column,
            targetField: "ignore",
            confidence: 35,
            reason: "No safe deterministic match.",
            source: "DETERMINISTIC",
            autoApplied: false,
            needsReview: true,
        };
    }

    return {
        sourceColumn: column,
        targetField: match.target,
        confidence: 82,
        reason: match.reason,
        source: "DETERMINISTIC",
        autoApplied: true,
        needsReview: false,
    };
}

const NORMALIZED_TARGETS: Partial<Record<ImportTargetField, ImportTargetField>> = {
    "seat.label": "allocation.seatLabel",
    "shift.name": "allocation.shiftName",
    "multiShift.name": "allocation.multiShiftName",
};

export function normalizedImportTarget(target: ImportTargetField): ImportTargetField {
    return NORMALIZED_TARGETS[target] ?? target;
}

export function buildFallbackMappings(
    columns: string[],
    confirmed: ReadonlyMap<string, ImportColumnMapping> = new Map(),
): ImportColumnMapping[] {
    const seenTargets = new Set(Array.from(confirmed.values(), column => normalizedImportTarget(column.targetField)));

    return columns.map(column => {
        const previous = confirmed.get(column);
        if (previous) return previous;
        const mapping = suggestMappingForColumn(column);
        const target = normalizedImportTarget(mapping.targetField);
        if (target !== "ignore" && seenTargets.has(target)) {
            return {
                ...mapping,
                targetField: "ignore",
                confidence: 40,
                reason: "Another column already maps to this field.",
                source: "DETERMINISTIC",
                autoApplied: false,
                needsReview: true,
            };
        }
        seenTargets.add(target);
        return mapping;
    });
}
