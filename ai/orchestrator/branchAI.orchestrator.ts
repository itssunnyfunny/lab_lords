import { isDeepStrictEqual } from "node:util";
import { AccessPolicy, type BranchAccessContext } from "@/services/accessPolicy.service";
import { claimGeneration, publishGeneration, releaseGeneration } from "@/ai/generationLease";
import { branchReportSchema, type BranchAIResponse, type BranchReport } from "@/ai/contracts/branchReport";
import { generateReport } from "@/ai/branchReport";
import { prisma } from "@/lib/prisma";
import type { Prisma } from "@/app/generated/prisma/client";
import { dashboardToday } from "@/lib/dashboardMath";
import { attendanceTimezone } from "@/lib/attendance";
import { PAYMENT_OVERDUE_POLICY_SELECT } from "@/services/paymentOverduePolicy";
import { readReportSnapshot } from "@/services/branchReportSnapshot.service";

const COOLDOWN = 5 * 60_000;
const LEGACY_TIMEOUT = 10 * 60_000;

export async function runBranchAI(access: BranchAccessContext): Promise<BranchAIResponse> {
    const { branchId } = await AccessPolicy.recheckCapability(access, "aiGenerate");
    const now = new Date();
    const branch = await prisma.branch.findUnique({
        where: { id: branchId },
        select: { lastDataChange: true, name: true, aiLastCalledAt: true, aiStatus: true, aiEnabled: true,
            organization: { select: PAYMENT_OVERDUE_POLICY_SELECT } },
    });
    if (!branch?.aiEnabled) throw new Error("AI is disabled for this branch");

    const { paymentGraceDays } = branch.organization;
    const timezone = attendanceTimezone(branch.organization.timezone);
    const [last, lease] = await Promise.all([
        prisma.branchAIReport.findFirst({ where: { branchId }, orderBy: { createdAt: "desc" } }),
        prisma.branchGenerationLease.findUnique({ where: { branchId_kind: { branchId, kind: "REPORT" } } }),
    ]);

    // Apply the same admission checks to every return path, including a lost
    // generation race. A legacy row stays in history and is never served here.
    const parsed = branchReportSchema.safeParse(last?.data).data;
    const today = dashboardToday(now, timezone);
    const cached = parsed && parsed.meta.branchId === branchId &&
        parsed.meta.timezone === timezone && parsed.meta.paymentGraceDays === paymentGraceDays &&
        last && dashboardToday(last.createdAt, timezone) === today &&
        dashboardToday(new Date(parsed.meta.asOf), timezone) === today ? parsed : null;
    const started = branch.aiLastCalledAt?.getTime() ?? 0;
    const cooldownEnd = started + COOLDOWN;
    const runningUntil = lease ? (lease.token ? lease.leaseUntil?.getTime() ?? 0 : 0)
        : branch.aiStatus === "RUNNING" ? started + LEGACY_TIMEOUT : 0;
    const response = (data: BranchReport | null, pending: boolean, retryAt: number): BranchAIResponse => {
        if (!data) throw new Error("AI report generation in progress");
        return { ...data, hasPendingChanges: pending,
            nextAllowedCallAt: new Date(Math.max(now.getTime(), retryAt)).toISOString() };
    };
    if (runningUntil > now.getTime()) return response(cached, true, Math.max(runningUntil, cooldownEnd));

    // Follow-up changes and effective dates can move independently of the
    // branch timestamp. Compare aggregate facts before reusing today's report.
    const snapshot = await readReportSnapshot(branchId, now, { timezone, paymentGraceDays });
    if (cached) {
        const changed = branch.name !== cached.meta.branchName ||
            branch.lastDataChange.getTime() > Date.parse(cached.meta.asOf) ||
            !isDeepStrictEqual(snapshot, cached.snapshot);
        if (cooldownEnd > now.getTime() || (!changed && branch.aiStatus !== "RUNNING")) {
            return response(cached, changed, cooldownEnd);
        }
    }

    const token = await claimGeneration(branchId, "REPORT", 0, now, branch.aiLastCalledAt);
    if (!token) return response(cached, true, now.getTime() + COOLDOWN);

    async function recheckSettings(client: Prisma.TransactionClient) {
        const current = await client.branch.findUnique({
            where: { id: branchId },
            select: { aiEnabled: true, lastDataChange: true, organization: { select: PAYMENT_OVERDUE_POLICY_SELECT } },
        });
        if (!current?.aiEnabled) throw new Error("AI is disabled for this branch");
        if (attendanceTimezone(current.organization.timezone) !== timezone || current.organization.paymentGraceDays !== paymentGraceDays ||
            dashboardToday(new Date(), timezone) !== today) throw new Error("Report period changed");
        return current.lastDataChange > now;
    }
    try {
        await AccessPolicy.recheckCapability(access, "aiGenerate");
        await recheckSettings(prisma);
        const report = await generateReport(snapshot);
        const data: BranchReport = {
            version: "2.0",
            meta: { branchId, branchName: branch.name, asOf: now.toISOString(), timezone, paymentGraceDays },
            snapshot, report,
        };
        const pending = await publishGeneration(branchId, "REPORT", token, async tx => {
            await AccessPolicy.recheckCapability(access, "aiGenerate", tx);
            const changed = await recheckSettings(tx);
            await tx.branchAIReport.create({ data: { branchId, data } });
            return changed;
        });
        return response(data, pending, now.getTime() + COOLDOWN);
    } finally {
        await releaseGeneration(branchId, "REPORT", token);
    }
}
