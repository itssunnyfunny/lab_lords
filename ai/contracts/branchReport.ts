import { z } from "zod";

const count = z.number().int().nonnegative();

export const reportSnapshotSchema = z.strictObject({
    students: z.strictObject({ active: count, inactive: count, unseated: count }),
    seats: z.strictObject({
        capacity: count, used: count,
        shifts: z.array(z.strictObject({ name: z.string(), used: count, capacity: count })),
    }),
    fees: z.strictObject({
        outstanding: count, overdue: count, overdueFees: count, overdueStudents: count,
        activeOverdueStudents: count, oldestDaysBeyondGrace: count, upcoming: count, upcomingFees: count,
    }),
    collections: z.strictObject({ month: count, recent: count, previous: count }),
    followUpsDue: count,
});

export type ReportSnapshot = z.infer<typeof reportSnapshotSchema>;

// Keep model text separate from metrics and actions. Reject digits, markup,
// links and common calls to action. Prose still requires human review.
const prose = z.string().trim().min(12).max(220)
    .regex(/^[A-Za-z ,.'’“”‘?!()-]+$/)
    .refine(value => !/www\.|[a-z]\.[a-z]|\b(?:send|charge|waive|refund|pay|guarantee|must|delete|contact|call|message)\b/i.test(value));

export const commentarySchema = z.strictObject({
    observation: prose,
    question: prose.refine(value => value.endsWith("?")),
});

const priority = z.enum(["OVERDUE", "FOLLOW_UPS", "SEATING", "UPCOMING", "SHIFT_MIX"]);
export type Priority = z.infer<typeof priority>;

export const branchReportSchema = z.strictObject({
    version: z.literal("2.0"),
    meta: z.strictObject({
        branchId: z.string().min(1), branchName: z.string(), asOf: z.iso.datetime(),
        timezone: z.string().refine(zone => {
            try { new Intl.DateTimeFormat("en", { timeZone: zone }); return true; }
            catch { return false; }
        }), paymentGraceDays: count,
    }),
    snapshot: reportSnapshotSchema,
    report: z.strictObject({
        health: z.enum(["EMPTY", "URGENT", "REVIEW", "STEADY"]),
        priorities: z.array(priority),
        commentary: commentarySchema.nullable(),
    }),
});

export const reportResponseSchema = branchReportSchema.extend({
    hasPendingChanges: z.boolean(),
    nextAllowedCallAt: z.iso.datetime(),
});

export type BranchReport = z.infer<typeof branchReportSchema>;
export type BranchAIResponse = z.infer<typeof reportResponseSchema>;
