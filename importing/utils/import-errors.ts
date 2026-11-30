export const PDF_PARSE_ERROR = "Could not read this PDF. Please upload Excel/CSV or paste table.";

export class ImportParserError extends Error {
    constructor(message: string) {
        super(message);
        this.name = "ImportParserError";
    }
}

export class ImportValidationError extends Error {
    constructor(message: string) {
        super(message);
        this.name = "ImportValidationError";
    }
}

export class ImportRevisionConflictError extends Error {
    readonly code = "IMPORT_REVISION_CONFLICT";

    constructor() {
        super("Import revision changed");
        this.name = "ImportRevisionConflictError";
    }
}

export class ImportExperienceRetiredError extends Error {
    readonly code = "IMPORT_EXPERIENCE_RETIRED";

    constructor() {
        super("This draft uses a retired import format. Start a new import from the original records.");
        this.name = "ImportExperienceRetiredError";
    }
}

export class ImportPaymentLegendConflictError extends Error {
    readonly code = "IMPORT_PAYMENT_LEGEND_CONFLICT";

    constructor() {
        super("Correct the conflicting payment labels, then review the recalculated rows before importing.");
        this.name = "ImportPaymentLegendConflictError";
    }
}

export class ImportPaymentReviewRequiredError extends Error {
    readonly code = "IMPORT_PAYMENT_REVIEW_REQUIRED";

    constructor() {
        super("Refresh the review and confirm the affected student's payment status before importing.");
        this.name = "ImportPaymentReviewRequiredError";
    }
}

export class ImportIdempotencyConflictError extends Error {
    readonly code = "IMPORT_IDEMPOTENCY_CONFLICT";

    constructor() {
        super("Idempotency key was reused for a different import request");
        this.name = "ImportIdempotencyConflictError";
    }
}
