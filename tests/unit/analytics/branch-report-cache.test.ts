import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { branchReportSchema, type BranchReport } from "@/ai/contracts/branchReport";
import { runBranchAI } from "@/ai/orchestrator/branchAI.orchestrator";
import type { BranchAccessContext } from "@/services/accessPolicy.service";

const mocks = vi.hoisted(() => ({
    access: vi.fn(), branch: vi.fn(), latest: vi.fn(), lease: vi.fn(), snapshot: vi.fn(),
    claim: vi.fn(), generate: vi.fn(), publish: vi.fn(), create: vi.fn(), release: vi.fn(),
}));
vi.mock("@/services/accessPolicy.service", () => ({ AccessPolicy: { recheckCapability: mocks.access } }));
vi.mock("@/lib/prisma", () => ({ prisma: {
    branch: { findUnique: mocks.branch }, branchAIReport: { findFirst: mocks.latest },
    branchGenerationLease: { findUnique: mocks.lease },
} }));
vi.mock("@/ai/generationLease", () => ({
    claimGeneration: mocks.claim, publishGeneration: mocks.publish, releaseGeneration: mocks.release,
}));
vi.mock("@/services/branchReportSnapshot.service", () => ({ readReportSnapshot: mocks.snapshot }));
vi.mock("@/ai/branchReport", () => ({ generateReport: mocks.generate }));

const access = { branchId: "pilot", branchName: "Library" } as BranchAccessContext;
const policy = { timezone: "Asia/Kolkata", paymentGraceDays: 3 };
const now = new Date("2026-12-11T18:45:00.000Z"); // 00:15 on the 12th in the organization.
const started = new Date("2026-12-11T18:35:00.000Z");
const branch = {
    aiEnabled: true, aiStatus: "IDLE", name: access.branchName, organization: policy,
    aiLastCalledAt: started, lastDataChange: new Date("2026-12-11T18:00:00.000Z"),
};
const cached: BranchReport = {
    version: "2.0", meta: { ...policy, branchId: access.branchId, branchName: access.branchName, asOf: started.toISOString() },
    snapshot: {
        students: { active: 2, inactive: 0, unseated: 0 },
        seats: { capacity: 2, used: 2, shifts: [{ name: "Morning", used: 2, capacity: 2 }] },
        fees: { outstanding: 0, overdue: 0, overdueFees: 0, overdueStudents: 0, activeOverdueStudents: 0,
            oldestDaysBeyondGrace: 0, upcoming: 0, upcomingFees: 0 },
        collections: { month: 1200, recent: 1200, previous: 800 }, followUpsDue: 0,
    },
    report: { health: "STEADY", priorities: [], commentary: null },
};
const tx = { branch: { findUnique: mocks.branch }, branchAIReport: { create: mocks.create } };

describe("branch report admission and cache", () => {
    beforeEach(() => {
        vi.resetAllMocks();
        vi.useFakeTimers();
        vi.setSystemTime(now);
        mocks.access.mockResolvedValue(access);
        mocks.branch.mockResolvedValue(branch);
        mocks.latest.mockResolvedValue({ createdAt: started, data: cached });
        mocks.lease.mockResolvedValue(null);
        mocks.snapshot.mockResolvedValue(cached.snapshot);
        mocks.claim.mockResolvedValue("owner");
        mocks.generate.mockResolvedValue(cached.report);
        mocks.publish.mockImplementation((_id, _kind, _owner, publish) => publish(tx));
    });
    afterEach(() => { vi.useRealTimers(); });

    it("requires current access and branch AI enablement before reading a cached report", async () => {
        mocks.access.mockRejectedValueOnce(new Error("Unauthorized"));
        await expect(runBranchAI(access)).rejects.toThrow("Unauthorized");
        expect(mocks.access).toHaveBeenCalledWith(access, "aiGenerate");
        expect(mocks.branch).not.toHaveBeenCalled();
        mocks.branch.mockResolvedValue({ ...branch, aiEnabled: false });
        await expect(runBranchAI(access)).rejects.toThrow(/disabled/i);
        expect(mocks.latest).not.toHaveBeenCalled();
        expect(mocks.generate).not.toHaveBeenCalled();
    });

    it("reuses an unchanged report after cooldown without calling the provider", async () => {
        await expect(runBranchAI(access)).resolves.toMatchObject({ ...cached, hasPendingChanges: false });
        expect(mocks.latest).toHaveBeenCalledWith(expect.objectContaining({ where: { branchId: access.branchId } }));
        expect(mocks.claim).not.toHaveBeenCalled();
        expect(mocks.generate).not.toHaveBeenCalled();
    });

    it("serves only the last verified report while another owner is generating", async () => {
        const leaseUntil = new Date("2026-12-11T18:47:00Z");
        mocks.lease.mockResolvedValue({ token: "other", leaseUntil });
        await expect(runBranchAI(access)).resolves.toMatchObject({
            ...cached, hasPendingChanges: true, nextAllowedCallAt: leaseUntil.toISOString(),
        });
        expect(mocks.claim).not.toHaveBeenCalled();
        expect(mocks.generate).not.toHaveBeenCalled();
    });

    it("flags changes during cooldown without replacing the stored figures", async () => {
        const recent = new Date("2026-12-11T18:43:00.000Z");
        mocks.branch.mockResolvedValue({ ...branch, aiLastCalledAt: recent, lastDataChange: new Date("2026-12-11T18:44:00Z") });
        mocks.snapshot.mockResolvedValue({ ...cached.snapshot, followUpsDue: 1 });
        await expect(runBranchAI(access)).resolves.toMatchObject({
            snapshot: cached.snapshot, hasPendingChanges: true, nextAllowedCallAt: "2026-12-11T18:48:00.000Z",
        });
        expect(mocks.claim).not.toHaveBeenCalled();
    });

    it("refreshes changed follow-ups even when lastDataChange did not move and reports the new cooldown", async () => {
        const snapshot = { ...cached.snapshot, followUpsDue: 1 };
        mocks.snapshot.mockResolvedValue(snapshot);
        mocks.generate.mockResolvedValue({ ...cached.report, health: "REVIEW", priorities: ["FOLLOW_UPS"] });
        await expect(runBranchAI(access)).resolves.toMatchObject({
            version: "2.0", snapshot, hasPendingChanges: false, nextAllowedCallAt: "2026-12-11T18:50:00.000Z",
        });
        expect(mocks.generate).toHaveBeenCalledWith(snapshot);
        expect(mocks.claim).toHaveBeenCalledBefore(mocks.generate);
        expect(mocks.access).toHaveBeenCalledWith(access, "aiGenerate", tx);
        expect(mocks.create).toHaveBeenCalledOnce();
        expect(branchReportSchema.parse(mocks.create.mock.calls[0][0].data.data)).toMatchObject({
            meta: { branchId: access.branchId, asOf: now.toISOString() }, snapshot,
        });
        expect(mocks.release).toHaveBeenCalledWith(access.branchId, "REPORT", "owner");
    });

    it("rechecks access after claiming and stops before sending any data if access was revoked", async () => {
        mocks.latest.mockResolvedValue(null);
        mocks.access.mockResolvedValueOnce(access).mockRejectedValueOnce(new Error("Revoked"));
        await expect(runBranchAI(access)).rejects.toThrow("Revoked");
        expect(mocks.generate).not.toHaveBeenCalled();
        expect(mocks.publish).not.toHaveBeenCalled();
        expect(mocks.release).toHaveBeenCalledWith(access.branchId, "REPORT", "owner");
    });

    it("uses the effective organization timezone and flags edits made during generation", async () => {
        mocks.latest.mockResolvedValue(null);
        const legacy = { ...branch, organization: { ...policy, timezone: "invalid" } };
        mocks.branch.mockResolvedValue(legacy);
        mocks.generate.mockImplementationOnce(async () => {
            mocks.branch.mockResolvedValue({ ...legacy, lastDataChange: new Date(now.getTime() + 1) });
            return cached.report;
        });
        await expect(runBranchAI(access)).resolves.toMatchObject({
            meta: { timezone: "Asia/Kolkata" }, hasPendingChanges: true,
        });
        expect(mocks.snapshot).toHaveBeenCalledWith(access.branchId, now, policy);
    });

    it("rejects a report if the branch disables AI during generation", async () => {
        mocks.latest.mockResolvedValue(null);
        mocks.generate.mockImplementationOnce(async () => {
            mocks.branch.mockResolvedValue({ ...branch, aiEnabled: false });
            return cached.report;
        });
        await expect(runBranchAI(access)).rejects.toThrow(/disabled/);
        expect(mocks.create).not.toHaveBeenCalled();
        expect(mocks.release).toHaveBeenCalledOnce();
    });

    it("releases its claim without publishing if access is revoked before publication", async () => {
        mocks.latest.mockResolvedValue(null);
        mocks.access.mockImplementation(async (_access, _capability, client) => {
            if (client === tx) throw new Error("Revoked");
            return access;
        });
        await expect(runBranchAI(access)).rejects.toThrow("Revoked");
        expect(mocks.create).not.toHaveBeenCalled();
        expect(mocks.release).toHaveBeenCalledWith(access.branchId, "REPORT", "owner");
    });

    it.each([
        ["legacy", { ...cached, version: "1.0" }],
        ["malformed", { ...cached, snapshot: { ...cached.snapshot, followUpsDue: -1 } }],
        ["foreign", { ...cached, meta: { ...cached.meta, branchId: "other" } }],
        ["previous local day", { ...cached, meta: { ...cached.meta, asOf: "2026-12-11T18:29:00.000Z" } }],
        ["old grace period", { ...cached, meta: { ...cached.meta, paymentGraceDays: 7 } }],
        ["old timezone", { ...cached, meta: { ...cached.meta, timezone: "UTC" } }],
    ])("never serves a %s report during active generation or after a lost claim", async (_label, data) => {
        mocks.latest.mockResolvedValue({ createdAt: started, data });
        mocks.lease.mockResolvedValueOnce({ token: "other", leaseUntil: new Date("2026-12-11T18:47:00Z") });
        await expect(runBranchAI(access)).rejects.toThrow("AI report generation in progress");
        expect(mocks.claim).not.toHaveBeenCalled();
        mocks.claim.mockResolvedValue(null);
        await expect(runBranchAI(access)).rejects.toThrow("AI report generation in progress");
        expect(mocks.claim).toHaveBeenCalledOnce();
        expect(mocks.generate).not.toHaveBeenCalled();
        expect(mocks.release).not.toHaveBeenCalled();
    });
});
