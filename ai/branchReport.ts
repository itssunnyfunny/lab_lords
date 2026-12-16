import { callGeminiJson } from "./llm/gemini.client";
import { commentarySchema, type BranchReport, type Priority, type ReportSnapshot } from "./contracts/branchReport";

type Report = BranchReport["report"];

export function assessBranch({ fees, students, seats, followUpsDue, collections }: ReportSnapshot): Omit<Report, "commentary"> {
    const priorities: Priority[] = [];
    if (fees.overdueFees) priorities.push("OVERDUE");
    if (followUpsDue) priorities.push("FOLLOW_UPS");
    if (students.unseated) priorities.push("SEATING");
    if (fees.upcomingFees) priorities.push("UPCOMING");
    if (!students.unseated && seats.used < seats.capacity &&
        seats.shifts.some(shift => shift.capacity > 0 && shift.used === shift.capacity)) priorities.push("SHIFT_MIX");

    // An overdue period is not a person. Multiple periods for one student
    // must never inflate the share of active students with overdue fees.
    const urgent = fees.overdueFees > 5 || fees.activeOverdueStudents * 10 > students.active * 3;
    const empty = !students.active && !students.inactive && !fees.outstanding && !seats.used &&
        !collections.month && !collections.recent && !collections.previous;
    const health = urgent ? "URGENT" : priorities.length ? "REVIEW" : empty ? "EMPTY" : "STEADY";
    return { health, priorities };
}

async function explain({ students, seats, fees }: ReportSnapshot): Promise<Report["commentary"]> {
    // Explicit allowlist. Keep local money, dates, follow-ups, roster gaps,
    // names, identifiers and all other user-entered content out of the prompt.
    const context = {
        activeStudents: students.active, inactiveStudents: students.inactive,
        overdueFeeCount: fees.overdueFees, slots: seats.capacity, occupied: seats.used,
        shifts: seats.shifts.slice(0, 20).map(({ capacity, used }) => ({ capacity, used })),
    };
    const prompt = [
        "Write a short reading for an Indian study library manager in plain English.",
        "Return an observation connecting the most relevant counts and one specific question to check in the branch records.",
        "Consider whether a full shift can be hidden by spare capacity elsewhere, or several fees may belong to one student.",
        "Slots are seat and shift combinations. Allocations are not attendance. Inactive records do not show dropouts.",
        "Zero capacity means occupancy is unknown. Shift detail covers at most twenty shifts.",
        "Use only these facts. No figures, names, links, instructions, forecasts, causes, headings or markdown.",
        "Use one sentence per field under two hundred characters. End the question with a question mark.",
        JSON.stringify(context),
    ].join("\n");
    try {
        const response = await callGeminiJson<unknown>(prompt, {
            // Use one time budget across model fallbacks. A slow provider
            // should still leave time to publish the local report.
            abortSignal: AbortSignal.timeout(15_000),
            responseJsonSchema: {
                type: "object", properties: { observation: { type: "string" }, question: { type: "string" } },
                required: ["observation", "question"], additionalProperties: false,
            },
        });
        if (!response.ok) return null;
        return commentarySchema.safeParse(response.data).data ?? null;
    } catch {
        return null;
    }
}

export async function generateReport(snapshot: ReportSnapshot): Promise<Report> {
    const assessment = assessBranch(snapshot);
    const commentary = assessment.health === "EMPTY" ? null : await explain(snapshot);
    return { ...assessment, commentary };
}
