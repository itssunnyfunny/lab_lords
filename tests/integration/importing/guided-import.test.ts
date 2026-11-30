import { afterAll, afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { format } from "date-fns";
import { randomUUID } from "node:crypto";
const provider = vi.hoisted(() => ({ call: vi.fn() }));
vi.mock("@/importing/ai/openai-import.client", async importOriginal => ({
    ...await importOriginal<typeof import("@/importing/ai/openai-import.client")>(),
    requestOpenAIImportMapping: (_model: string, prompt: { input: string }) => provider.call(prompt.input),
}));
import { ImportSetupService } from "@/importing/services/import-setup.service";
import { ImportSessionService } from "@/importing/services/import-session.service";
import { ImportPlanService } from "@/importing/services/import-plan.service";
import { ImportRunService } from "@/importing/services/import-run.service";
import { ImportRunRunner } from "@/importing/services/import-runner.service";
import { ImportRunExecutor } from "@/importing/services/import-run-executor.service";
import { ImportWiringService } from "@/importing/services/import-wiring.service";
import { PaymentService } from "@/services/payment.service";
import { SeatAllocationService } from "@/services/seatAllocation.service";
import { createTestWorld, createSaasSubscription, createSeat, createShift, createStudent, createUser, createBranch, createStaff } from "@/tests/factories";
import { resetDatabase, disconnectDatabase, testPrisma as db } from "@/tests/setup/db";
import { prisma } from "@/lib/prisma";
import { draftFromImportRowWithFallback, normalizedFromImportDraft } from "@/importing/utils/manual-row-draft";
import { paymentLegendForRowReview } from "@/importing/utils/import-wizard-view-model";
import { freezeTime, restoreTime } from "@/tests/setup/time";
import type { ImportNormalizedRow } from "@/importing/contracts/import-session.contract";
import type { ImportPlanSnapshot } from "@/importing/contracts/import-v2.contract";

type World = Awaited<ReturnType<typeof createTestWorld>>;
async function draft(f: World, lines: string[]) {
    const created = await ImportSessionService.createSession(f.user.id, f.branch.id, { sourceType: "PASTED_TABLE", fileName: "synthetic.tsv", goal: "FULL", pastedTable: ["Name\tPhone\tJoined Date\tMonthly Fee\tShift\tSeat\tPayment Status\tPayment Method\tPaid Amount", ...lines].join("\n") });
    const detail = await ImportSessionService.analyzeSession(f.user.id, f.branch.id, created.id, 0);
    await ImportRunRunner.setAnalysisStatus({ importRunId: created.analysisRun.id, status: "COMPLETED" });
    return detail;
}
async function deferSeating(f: World, detail: Awaited<ReturnType<typeof draft>>) {
    return ImportSetupService.resolve(f.user.id, f.branch.id, detail.id, {
        expectedRevision: detail.draftRevision, action: "DEFER_UNRESOLVED",
    });
}
async function commit(f: World, detail: Awaited<ReturnType<typeof draft>>) {
    const plan = await ImportPlanService.compilePlan({ userId: f.user.id, branchId: f.branch.id, sessionId: detail.id, targetRevision: detail.draftRevision, readinessPolicy: "READY_ROWS_ONLY" });
    const input = { userId: f.user.id, branchId: f.branch.id, sessionId: detail.id, kind: "COMMIT" as const, targetRevision: detail.draftRevision, importPlanId: plan.id, confirmedPlanVersion: plan.planVersion, idempotencyKey: randomUUID() };
    const run = await ImportRunService.createOrGetRun(input);
    expect((await ImportRunService.createOrGetRun(input)).id).toBe(run.id);
    for (let i = 0; i < 10; i++) {
        const items = await ImportRunRunner.claimBatch({ importRunId: run.id, workerId: "guided-fixture", limit: 25 });
        if (!items.length) break;
        for (const item of items) {
            await ImportRunExecutor.executeClaimedItem(item);
            expect(await ImportRunExecutor.executeClaimedItem(item)).toEqual({ alreadyCompleted: true });
        }
    }
    await ImportRunRunner.finalizeRun(run.id);
    return { plan, run, input };
}
describe("guided import uses real parsing, policy, immutable plans and domain mutations", () => {
    beforeEach(async () => {
        await resetDatabase(); freezeTime(new Date(2026, 10, 2, 12));
        vi.stubEnv("IMPORT_AI_PROVIDER", "openai"); vi.stubEnv("OPENAI_IMPORT_MODEL", "gpt-5.4-mini");
        vi.stubEnv("OPENAI_IMPORT_PROMPT", "contextual"); vi.stubEnv("IMPORT_MAX_PLANNED_MUTATIONS", "1000");
        provider.call.mockReset().mockResolvedValue({ ok: false, status: "unavailable", error: "Deterministic provider unavailable" });
    });
    afterEach(() => { vi.restoreAllMocks(); vi.unstubAllEnvs(); restoreTime(); });
    afterAll(disconnectDatabase);
    async function world(plan: "BASIC" | "STANDARD" | "PRO" = "BASIC") {
        const f = await createTestWorld({ trialPlan: null, shiftName: "Full Day" });
        await createSaasSubscription({ organizationId: f.org.id, agreementBranchId: f.branch.id, plan, paidThrough: new Date(2027, 0, 1) }); return f;
    }
    async function chooseRowPaymentStatus(f: World, detail: Awaited<ReturnType<typeof draft>>, status: "DUE" | "PAID") {
        const row = detail.rows[0];
        const editorRow = { normalizedData: row.normalizedData as ImportNormalizedRow, rawData: row.rawData as Record<string, string>, mappedData: row.mappedData };
        const editor = draftFromImportRowWithFallback(editorRow, detail.mapping.columnMappings);
        const normalizedData = normalizedFromImportDraft(editorRow, { ...editor, paymentStatus: status }, detail.branchContext);
        return ImportSessionService.updateRows(f.user.id, f.branch.id, detail.id, {
            expectedRevision: detail.draftRevision, edits: [{ rowId: row.id, normalizedData }],
        });
    }
    it("requires a new review before the first commit of an old contradictory payment legend", async () => {
        const f = await world();
        const source = await draft(f, [`Legend Student\t9876509012\t2026-01-01\t900\tFD\t${f.seat.label}\tX\tCASH\t900`]);
        const paidLegend = { confirmed: true, paidValues: ["X"], unpaidValues: [], waivedValues: [], unclearValues: [] };
        const paid = await ImportSessionService.updateMapping(f.user.id, f.branch.id, source.id, {
            expectedRevision: source.draftRevision, importOptions: { paymentMapping: paidLegend },
        });
        const shifted = await ImportSessionService.confirmShiftInterpretation(f.user.id, f.branch.id, paid.id, {
            expectedRevision: paid.draftRevision, source: "FD", targetId: f.shift.id,
        });
        expect(shifted.rows[0].normalizedData).toMatchObject({ allocation: { shiftName: f.shift.name }, payment: { status: "PAID", rawStatus: "X" } });
        // Under the old classifier this conflicting legend produced the same PAID evaluation.
        const legacyLegend = { ...paidLegend, unpaidValues: [" x "] };
        await db.importSession.update({ where: { id: shifted.id }, data: { mapping: JSON.parse(JSON.stringify({
            ...shifted.mapping, importOptions: { ...shifted.mapping.importOptions, paymentMapping: legacyLegend },
        })) } });
        const oldPlan = await ImportPlanService.compilePlan({ userId: f.user.id, branchId: f.branch.id,
            sessionId: shifted.id, targetRevision: shifted.draftRevision, readinessPolicy: "READY_ROWS_ONLY" });
        expect(oldPlan.canRun).toBe(true);
        expect((oldPlan.snapshot as unknown as ImportPlanSnapshot).items).toContainEqual(expect.objectContaining({
            kind: "PAYMENT_CYCLE", payload: expect.objectContaining({ status: "PAID" }),
        }));
        const request = { userId: f.user.id, branchId: f.branch.id, sessionId: shifted.id, kind: "COMMIT" as const,
            targetRevision: shifted.draftRevision, importPlanId: oldPlan.id, confirmedPlanVersion: oldPlan.planVersion, idempotencyKey: randomUUID() };
        await expect(ImportRunService.createOrGetRun(request)).rejects.toMatchObject({ code: "IMPORT_PAYMENT_LEGEND_CONFLICT" });
        expect(await db.importRun.count({ where: { importSessionId: paid.id, kind: "COMMIT" } })).toBe(0);
        expect(await db.payment.count({ where: { branchId: f.branch.id } })).toBe(0);

        const corrected = await ImportSessionService.updateMapping(f.user.id, f.branch.id, shifted.id, {
            expectedRevision: shifted.draftRevision, importOptions: { paymentMapping: paymentLegendForRowReview(legacyLegend)! },
        });
        await expect(ImportRunService.createOrGetRun(request)).rejects.toMatchObject({ code: "IMPORT_REVISION_CONFLICT" });
        const row = corrected.rows[0];
        expect(row.normalizedData).toMatchObject({ allocation: { shiftName: f.shift.name }, payment: { amount: 900, status: "UNCLEAR" } });
        expect(row.issues).toContainEqual(expect.objectContaining({ field: "payment.status", severity: "error" }));
        const held = await ImportPlanService.compilePlan({ userId: f.user.id, branchId: f.branch.id,
            sessionId: corrected.id, targetRevision: corrected.draftRevision, readinessPolicy: "READY_ROWS_ONLY" });
        expect(held.canRun).toBe(false);
        expect((held.snapshot as unknown as ImportPlanSnapshot).items.some(item => item.kind === "PAYMENT_CYCLE")).toBe(false);
        expect(await db.payment.count({ where: { branchId: f.branch.id } })).toBe(0);

        const due = await chooseRowPaymentStatus(f, corrected, "DUE");
        const { plan } = await commit(f, due);
        expect((plan.snapshot as unknown as ImportPlanSnapshot).items).toContainEqual(expect.objectContaining({
            kind: "PAYMENT_CYCLE", payload: expect.objectContaining({ status: "DUE" }),
        }));
        expect(await db.payment.findMany({ where: { branchId: f.branch.id }, select: { amount: true, status: true } })).toEqual([{ amount: 900, status: "DUE" }]);
        expect(await db.seatAllocation.findMany({ where: { branchId: f.branch.id }, select: { seatId: true, shiftId: true } }))
            .toEqual([{ seatId: f.seat.id, shiftId: f.shift.id }]);
    });
    it("preserves a payment status explicitly chosen for a student through a shift edit and payment legend change", async () => {
        const f = await world();
        const source = await draft(f, [`Reviewed Student\t9876509013\t2026-01-01\t900\tFD\t${f.seat.label}\tX\tCASH\t900`]);
        const dueLegend = { confirmed: true, paidValues: [], unpaidValues: ["X"], waivedValues: [], unclearValues: [] };
        let detail = await ImportSessionService.updateMapping(f.user.id, f.branch.id, source.id, {
            expectedRevision: source.draftRevision, importOptions: { paymentMapping: dueLegend },
        });
        expect(detail.rows[0].normalizedData).toMatchObject({ payment: { status: "DUE" } });
        detail = await chooseRowPaymentStatus(f, detail, "PAID");
        detail = await ImportSessionService.confirmShiftInterpretation(f.user.id, f.branch.id, detail.id, {
            expectedRevision: detail.draftRevision, source: "FD", targetId: f.shift.id,
        });
        detail = await ImportSessionService.updateMapping(f.user.id, f.branch.id, detail.id, {
            expectedRevision: detail.draftRevision, importOptions: { paymentMapping: { ...dueLegend, unpaidValues: [], unclearValues: ["X"] } },
        });
        expect(detail.rows[0].normalizedData).toMatchObject({ allocation: { shiftName: f.shift.name }, payment: { status: "PAID", amount: 900 } });
        await commit(f, detail);
        expect(await db.payment.findMany({ where: { branchId: f.branch.id }, select: { status: true, amount: true } })).toEqual([{ status: "PAID", amount: 900 }]);
    });
    it("blocks an already-reviewed plan whose corrected legend still has a stale paid evaluation", async () => {
        const f = await world();
        const source = await draft(f, [`Historical Student\t9876509014\t2026-01-01\t900\tFD\t${f.seat.label}\tX\tCASH\t900`]);
        const paidLegend = { confirmed: true, paidValues: ["X"], unpaidValues: [], waivedValues: [], unclearValues: [] };
        const paid = await ImportSessionService.updateMapping(f.user.id, f.branch.id, source.id, {
            expectedRevision: source.draftRevision, importOptions: { paymentMapping: paidLegend },
        });
        const shifted = await ImportSessionService.confirmShiftInterpretation(f.user.id, f.branch.id, paid.id, {
            expectedRevision: paid.draftRevision, source: "FD", targetId: f.shift.id,
        });
        // The previous release could publish a corrected mapping alongside this unchanged manual evaluation.
        const clearedLegend = paymentLegendForRowReview({ ...paidLegend, unpaidValues: ["X"] })!;
        await db.importSession.update({ where: { id: shifted.id }, data: { mapping: JSON.parse(JSON.stringify({
            ...shifted.mapping, importOptions: { ...shifted.mapping.importOptions, paymentMapping: clearedLegend },
        })) } });
        const input = { userId: f.user.id, branchId: f.branch.id, sessionId: shifted.id, targetRevision: shifted.draftRevision };
        const plan = await ImportPlanService.compilePlan({ ...input, readinessPolicy: "READY_ROWS_ONLY" });
        expect(plan.canRun).toBe(true);
        expect((plan.snapshot as unknown as ImportPlanSnapshot).items).toContainEqual(expect.objectContaining({
            kind: "PAYMENT_CYCLE", payload: expect.objectContaining({ amount: 900, status: "PAID" }),
        }));
        await expect(ImportRunService.createOrGetRun({ ...input, kind: "COMMIT", importPlanId: plan.id,
            confirmedPlanVersion: plan.planVersion, idempotencyKey: randomUUID() })).rejects.toMatchObject({ code: "IMPORT_PAYMENT_REVIEW_REQUIRED" });
        expect(await db.importRun.count({ where: { importSessionId: shifted.id, kind: "COMMIT" } })).toBe(0);
        expect(await db.payment.count({ where: { branchId: f.branch.id } })).toBe(0);
        // Refresh review republishes the same columns on a fresh revision.
        const refreshed = await ImportSessionService.updateMapping(f.user.id, f.branch.id, shifted.id, {
            expectedRevision: shifted.draftRevision, columnMappings: shifted.mapping.columnMappings,
        });
        expect(refreshed.rows[0].normalizedData).toMatchObject({ allocation: { shiftName: f.shift.name }, payment: { status: "UNCLEAR", amount: 900 } });
    });
    it("keeps saved progress visible when an early recorded payment is rechecked", async () => {
        const f = await world();
        const prepared = await draft(f, [
            "Saved Student\t\t2026-01-01\t500\t\t\t\t\t",
            "Pending Student\t\t2026-01-15\t600\t\t\tPAID\tCASH\t600",
        ]);
        const detail = await deferSeating(f, prepared);
        await commit(f, detail);
        const before = await ImportSessionService.getSessionDetail(f.user.id, f.branch.id, detail.id);
        const facts = before.rows.map(row => ({ id: row.id, normalizedData: row.normalizedData, createdEntityIds: row.createdEntityIds }));
        const after = await ImportSessionService.updateMapping(f.user.id, f.branch.id, detail.id, {
            expectedRevision: before.draftRevision, columnMappings: before.mapping.columnMappings,
        });
        expect(after.status).toBe("VALIDATED");
        expect(after.guidance?.needsHelp).toBe(1);
        expect(after.summary.importedRows).toBe(1);
        expect(after.rows.map(row => ({ id: row.id, normalizedData: row.normalizedData, createdEntityIds: row.createdEntityIds }))).toEqual(facts);
        const legacySummary = { ...after.summary };
        delete legacySummary.importedRows;
        await db.importSession.update({ where: { id: detail.id }, data: { summary: JSON.parse(JSON.stringify(legacySummary)) } });
        const history = await ImportSessionService.listSessions(f.user.id, f.branch.id);
        expect(history.find(session => session.id === detail.id)?.summary?.importedRows).toBe(1);
        const reanalysis = await ImportRunService.createOrGetRun({ userId: f.user.id, branchId: f.branch.id, sessionId: detail.id,
            kind: "ANALYSIS", targetRevision: after.draftRevision, idempotencyKey: randomUUID() });
        await ImportRunRunner.setAnalysisStatus({ importRunId: reanalysis.id, status: "COMPLETED" });
        const refreshed = await ImportSessionService.getSessionDetail(f.user.id, f.branch.id, detail.id);
        expect(refreshed.latestRun?.id).toBe(reanalysis.id);
        expect(refreshed.guidance?.savedFinancials?.due).toEqual({ count: 1, amount: 500 });
        expect(await db.student.count()).toBe(1);
        expect(await db.payment.count()).toBe(1);
    });
    it.each(["BASIC", "STANDARD", "PRO"] as const)("prepares structured records on %s without a column approval step, and never backfills", async tier => {
        const f = await world(tier);
        const prepared = await draft(f, ["Past Student\t9876501001\t2026-01-01\t1000\t\t\t\t\t", "Today Student\t9876501002\t2026-01-02\t1000\t\t\t\t\t", "Future Student\t9876501003\t2026-01-15\t1000\t\t\tDUE\t\t1000", "New Student\t9876501004\t2026-11-01\t1000\t\t\t\t\t"]);
        const detail = await deferSeating(f, prepared);
        expect(detail.questions).toEqual([]); expect(detail.guidance?.needsHelp).toBe(0);
        expect(detail.rows.map(row => row.paymentOutcome?.state)).toEqual(["CREATE_NOW", "CREATE_NOW", "GENERATE_LATER", "NO_DUE"]);
        expect(await db.student.count()).toBe(0);
        await commit(f, detail);
        const students = await db.student.findMany({ where: { branchId: f.branch.id }, orderBy: { name: "asc" } });
        expect(students).toHaveLength(4); expect(students.every(student => !!student.billingStartAt)).toBe(true);
        expect(await db.payment.count()).toBe(2);
        await PaymentService.generateDuePaymentsForBranch(f.user.id, f.branch.id, new Date(2026, 10, 20, 12));
        expect(await db.payment.count()).toBe(3);
        await PaymentService.generateDuePaymentsForBranch(f.user.id, f.branch.id, new Date(2026, 11, 20, 12));
        await PaymentService.generateDuePaymentsForBranch(f.user.id, f.branch.id, new Date(2026, 11, 20, 12));
        const payments = await db.payment.findMany(); expect(payments).toHaveLength(7);
        expect(payments.every(payment => format(payment.dueDate, "yyyy-MM") >= "2026-11")).toBe(true);
        expect(payments.every(payment => payment.status === "DUE")).toBe(true);
        expect(format(students.find(student => student.name === "Past Student")!.joinedAt, "yyyy-MM-dd")).toBe("2026-01-01");
    });
    it("reviews distinct fee outcomes and reports only the operations actually saved", async () => {
        const f = await world();
        const prepared = await draft(f, [
            "Due Student\t9876509001\t2026-01-01\t1000\t\t\t\t\t",
            "Paid Student\t9876509002\t2026-01-01\t1200\t\t\tPAID\tCASH\t1200",
            "Waived Student\t9876509003\t2026-01-01\t800\t\t\tWAIVED\t\t800",
            "Future Student\t9876509004\t2026-01-15\t1500\t\t\t\t\t",
            "New Student\t9876509005\t2026-11-01\t1000\t\t\t\t\t",
            "Held Student\t9876509006\t2026-01-01\t1000\t\t\tPAID\tCASH\t300",
            "Missing Fee\t9876509007\t2026-01-01\t\t\t\t\t\t",
            "Invalid Fee\t9876509008\t2026-01-01\tunknown\t\t\t\t\t",
        ]);
        const detail = await deferSeating(f, prepared);
        expect(detail.guidance?.preparation.canImprove).toBe(false);
        expect(detail.guidance?.financialNeedsHelp).toBe(3);
        const { plan, run } = await commit(f, detail);
        expect((plan.snapshot as unknown as ImportPlanSnapshot).currentMonthReview).toMatchObject({ heldFinancialRows: 3, seatingDeferredRows: 5 });
        const saved = await ImportSessionService.getSessionDetail(f.user.id, f.branch.id, detail.id);
        // Frozen time gives analysis and commit the same creation timestamp.
        // The later draft revision must win the tie and preserve result recovery.
        expect(saved.latestRun?.id).toBe(run.id);
        expect(saved.guidance?.savedFinancials).toMatchObject({
            due: { count: 1, amount: 1000 }, paid: { count: 1, amount: 1200 }, waived: { count: 1, amount: 800 },
            future: { count: 1, amount: 1500 }, none: { count: 1, amount: 0 },
        });
        expect(await db.payment.count()).toBe(3);
        expect(await db.student.count()).toBe(5);
    });
    it("does not report a recorded payment when only the student operation succeeded", async () => {
        const f = await world();
        const detail = await draft(f, [`Payment Recovery\t9876509011\t2026-01-01\t1200\tFull Day\t${f.seat.label}\tPAID\tCASH\t1200`]);
        const plan = await ImportPlanService.compilePlan({ userId: f.user.id, branchId: f.branch.id, sessionId: detail.id, targetRevision: detail.draftRevision, readinessPolicy: "READY_ROWS_ONLY" });
        const run = await ImportRunService.createOrGetRun({ userId: f.user.id, branchId: f.branch.id, sessionId: detail.id, kind: "COMMIT", targetRevision: detail.draftRevision, importPlanId: plan.id, confirmedPlanVersion: plan.planVersion, idempotencyKey: randomUUID() });
        for (let pass = 0; pass < 10; pass++) {
            const items = await ImportRunRunner.claimBatch({ importRunId: run.id, workerId: "financial-recovery-fixture", limit: 25 });
            if (!items.length) break;
            for (const item of items) {
                if (item.kind === "PAYMENT_CYCLE") await ImportRunRunner.failItem({ importRunId: run.id, itemId: item.id, leaseToken: item.leaseToken, error: { code: "FIXTURE_PAYMENT_FAILURE", message: "Synthetic payment operation failure", retryable: false } });
                else await ImportRunExecutor.executeClaimedItem(item);
            }
        }
        await ImportRunRunner.finalizeRun(run.id);
        const saved = await ImportSessionService.getSessionDetail(f.user.id, f.branch.id, detail.id);
        expect(saved.guidance?.createdStudents).toBe(1);
        expect(saved.guidance?.createdAllocations).toBe(1);
        expect(saved.guidance?.savedFinancials?.paid).toEqual({ count: 0, amount: 0 });
        expect(await db.payment.count()).toBe(0);
    });
    it("applies repeated ambiguity across pages, sends updated structural context, preserves manual fields and bounds passes", async () => {
        const f = await world();
        let detail = await draft(f, Array.from({ length: 30 }, (_, i) => `Student ${i}\t98765${String(i).padStart(5, "0")}\t${i < 3 ? "" : "2026-01-15"}\t1000\tFD\t\t\t\t`));
        expect(detail.guidance?.groups).toEqual([{ source: "FD", count: 30, suggestionId: f.shift.id }]);
        const page = await ImportSessionService.getSessionDetail(f.user.id, f.branch.id, detail.id, { limit: 5 });
        expect(page.rows).toHaveLength(5); expect(page.guidance?.groups[0].count).toBe(30);
        detail = await ImportSessionService.confirmShiftInterpretation(f.user.id, f.branch.id, detail.id, { expectedRevision: detail.draftRevision, source: "FD", targetId: f.shift.id });
        expect(detail.rows.every(row => (row.normalizedData as ImportNormalizedRow).allocation?.shiftName === "Full Day")).toBe(true);
        const manual = { ...(detail.rows[0].normalizedData as ImportNormalizedRow), student: { ...(detail.rows[0].normalizedData as ImportNormalizedRow).student, name: "Confirmed Name", monthlyFee: 1250 } };
        detail = await ImportSessionService.updateRows(f.user.id, f.branch.id, detail.id, { expectedRevision: detail.draftRevision, edits: [{ rowId: detail.rows[0].id, normalizedData: manual }] });
        detail = await ImportSessionService.analyzeSession(f.user.id, f.branch.id, detail.id);
        const prompt = provider.call.mock.calls.at(-1)![0] as string;
        expect(prompt).toContain("confirmedAnswers"); expect(prompt).toContain('"affectedRecords":30'); expect(prompt).toContain("unresolvedRows");
        expect(prompt).not.toContain("Confirmed Name"); expect(prompt).not.toContain("Full Day"); expect(prompt).not.toContain("9876500000");
        expect(detail.rows[0].normalizedData).toMatchObject({ student: { name: "Confirmed Name", monthlyFee: 1250 } });
        expect(detail.mapping.guidance?.answers[0].affected).toBe(30);
        // Force a new explicit review revision before another bounded pass.
        detail = await ImportSessionService.updateMapping(f.user.id, f.branch.id, detail.id, { expectedRevision: detail.draftRevision, columnMappings: detail.mapping.columnMappings });
        await ImportSessionService.analyzeSession(f.user.id, f.branch.id, detail.id);
        detail = await ImportSessionService.getSessionDetail(f.user.id, f.branch.id, detail.id);
        detail = await ImportSessionService.updateMapping(f.user.id, f.branch.id, detail.id, { expectedRevision: detail.draftRevision, columnMappings: detail.mapping.columnMappings });
        await expect(ImportSessionService.analyzeSession(f.user.id, f.branch.id, detail.id)).rejects.toThrow("limit");
    });
    it("uses a confirmed meaning on another preparation pass to improve unresolved records with correct columns", async () => {
        const f = await world();
        let detail = await draft(f, ["First Meaning\t9876501101\t2026-01-01\t1000\tFD\t\t\t\t",
            "Remaining One\t9876501102\t2026-01-01\t1000\tF.D.\t\t\t\t", "Remaining Two\t9876501103\t2026-01-01\t1000\tF D\t\t\t\t",
            "Manual Student\t9876501104\t2026-01-01\t1000\tF.D.\t\t\t\t"]);
        expect(detail.mapping.columnMappings.every(column => !column.needsReview)).toBe(true);
        const originalMappings = detail.mapping.columnMappings;
        const manual = detail.rows[3];
        const confirmed = { ...(manual.normalizedData as ImportNormalizedRow), student: { ...(manual.normalizedData as ImportNormalizedRow).student, name: "Owner Confirmed", monthlyFee: 1400 } };
        detail = await ImportSessionService.updateRows(f.user.id, f.branch.id, detail.id, { expectedRevision: detail.draftRevision, edits: [{ rowId: manual.id, normalizedData: confirmed }] });
        detail = await ImportSessionService.confirmShiftInterpretation(f.user.id, f.branch.id, detail.id, { expectedRevision: detail.draftRevision, source: "FD", targetId: f.shift.id });
        expect(detail.rows[1].normalizedData).toMatchObject({ allocation: { shiftName: "F.D." } });
        provider.call.mockImplementationOnce(async (prompt: string) => {
            const current = JSON.parse(prompt).draft;
            const assistance = current.shiftAssistance;
            expect(JSON.parse(prompt).columns).toEqual([]);
            for (const value of ["Owner Confirmed", "Remaining One", "9876501102", "Full Day", "F.D.", f.shift.id, detail.id]) expect(prompt).not.toContain(value);
            return { ok: true, data: { entityTypesDetected: ["STUDENT"], columnMappings: [], questions: [], warnings: [],
                draftShiftProposals: assistance.groups.map((group: { sourceAlias: string; meaningAlias: string }) => {
                    const answer = assistance.answers.find((answer: { meaningAlias: string }) => answer.meaningAlias === group.meaningAlias);
                    return { sourceAlias: group.sourceAlias, choiceAlias: answer.choiceAlias, answerAlias: answer.answerAlias };
                }) } };
        });
        detail = await ImportSessionService.analyzeSession(f.user.id, f.branch.id, detail.id);
        expect(detail.mapping.columnMappings).toEqual(originalMappings);
        expect(detail.mapping.guidance?.preparedRows).toBe(2);
        expect(detail.rows.slice(0, 3).every(row => (row.normalizedData as ImportNormalizedRow).allocation?.shiftName === "Full Day")).toBe(true);
        expect(detail.rows[3].normalizedData).toEqual(confirmed);
        expect(detail.rows.slice(1, 3).every(row => !(row.issues as Array<{ code: string }>).some(issue => issue.code.includes("SHIFT")))).toBe(true);
        expect(detail.guidance?.setup.counts.decision).toBe(4);
        expect(await db.student.count()).toBe(0);
    });
    it.each(["300", "300.50"])("retains newly interpreted financial source %s while preparing a remaining shift", async receipt => {
        const f = await world();
        const created = await ImportSessionService.createSession(f.user.id, f.branch.id, { sourceType: "PASTED_TABLE", goal: "FULL",
            pastedTable: `Name\tJoined Date\tMonthly Fee\tShift\tUnknown Receipt\nFirst Meaning\t2026-01-01\t1000\tFD\t\nRemaining\t2026-01-01\t1000\tF.D.\t${receipt}` });
        let detail = await ImportSessionService.analyzeSession(f.user.id, f.branch.id, created.id);
        await ImportRunRunner.setAnalysisStatus({ importRunId: created.analysisRun.id, status: "COMPLETED" });
        detail = await ImportSessionService.confirmShiftInterpretation(f.user.id, f.branch.id, detail.id, { expectedRevision: detail.draftRevision, source: "FD", targetId: f.shift.id });
        provider.call.mockImplementationOnce(async (prompt: string) => {
            const aliases = JSON.parse(prompt).columns;
            const context = JSON.parse(prompt).draft.shiftAssistance;
            return { ok: true, data: { entityTypesDetected: ["STUDENT", "PAYMENT"], columnMappings: [{ sourceColumn: aliases[0], targetField: "payment.amount", confidence: 99 }],
                questions: [], warnings: [], draftShiftProposals: [{ sourceAlias: context.groups[0].sourceAlias, choiceAlias: context.answers[0].choiceAlias, answerAlias: context.answers[0].answerAlias }] } };
        });
        detail = await ImportSessionService.analyzeSession(f.user.id, f.branch.id, detail.id);
        const row = detail.rows[1];
        expect(row.normalizedData).toMatchObject({ allocation: { shiftName: "Full Day" } });
        expect(row.issues).toEqual(expect.arrayContaining([expect.objectContaining({ code: receipt === "300" ? "PARTIAL_PAYMENT_REVIEW" : "INVALID_PAYMENT_AMOUNT" })]));
        if (receipt === "300") expect(row.normalizedData).toMatchObject({ payment: { amount: 300 } });
        expect(detail.mapping.guidance?.preparedRows).toBe(1);
    });
    it.each(["300", "300.50"])("preserves explicitly clearing source amount %s through the real save and reload path", async receipt => {
        const f = await world();
        let detail = await draft(f, [`Student\t9876501201\t2026-01-01\t1000\t\t\t\t\t${receipt}`]);
        const row = detail.rows[0];
        const editorRow = { normalizedData: row.normalizedData as ImportNormalizedRow, rawData: row.rawData as Record<string, string>, mappedData: row.mappedData };
        const editor = draftFromImportRowWithFallback(editorRow, detail.mapping.columnMappings);
        expect(editor.paymentAmount).toBe(receipt);
        detail = await ImportSessionService.updateRows(f.user.id, f.branch.id, detail.id, { expectedRevision: detail.draftRevision,
            edits: [{ rowId: row.id, normalizedData: normalizedFromImportDraft(editorRow, { ...editor, paymentAmount: "" }, detail.branchContext) }] });
        const reloaded = detail.rows[0];
        const reopened = draftFromImportRowWithFallback({ normalizedData: reloaded.normalizedData as ImportNormalizedRow, rawData: reloaded.rawData as Record<string, string>, mappedData: reloaded.mappedData }, detail.mapping.columnMappings);
        expect(reopened.paymentAmount).toBe("");
        expect(reloaded.issues).toEqual([expect.objectContaining({ code: "ALLOCATION_DECISION_REQUIRED" })]);
    });
    it("rejects a stale provider publication and leaves manual correction usable", async () => {
        const f = await world(); let detail = await draft(f, ["Student\t9876501001\t2026-01-01\t1000\tFD\t\t\t\t"]);
        let finish!: (result: unknown) => void; let entered!: () => void;
        const started = new Promise<void>(resolve => { entered = resolve; });
        provider.call.mockImplementationOnce(() => { entered(); return new Promise(resolve => { finish = resolve; }); });
        detail = await ImportSessionService.updateMapping(f.user.id, f.branch.id, detail.id, { expectedRevision: detail.draftRevision, columnMappings: detail.mapping.columnMappings });
        const pending = ImportSessionService.analyzeSession(f.user.id, f.branch.id, detail.id);
        const rejected = expect(pending).rejects.toMatchObject({ code: "IMPORT_ANALYSIS_OWNERSHIP_LOST" });
        await started;
        await ImportSessionService.updateRows(f.user.id, f.branch.id, detail.id, { expectedRevision: detail.draftRevision, edits: [{ rowId: detail.rows[0].id, normalizedData: { student: { name: "Owner Confirmed", joinedAt: "2026-01-01T00:00:00.000Z", monthlyFee: 1400 } } }] });
        finish({ ok: false, status: "unavailable", error: "Provider failed" }); await rejected;
        const current = await ImportSessionService.getSessionDetail(f.user.id, f.branch.id, detail.id);
        expect(current.rows[0].normalizedData).toMatchObject({ student: { name: "Owner Confirmed", monthlyFee: 1400 } });
        expect(current.rows[0].issues).toEqual([expect.objectContaining({ code: "ALLOCATION_DECISION_REQUIRED" })]);
    });
    it("applies confidence-validated provider mappings and requires an explicit decision for unrecognized values", async () => {
        const f = await world();
        provider.call.mockImplementation(async (prompt: string) => {
            const columns = JSON.parse(prompt).columns as string[];
            return { ok: true, data: { entityTypesDetected: ["STUDENT"], columnMappings: columns.map(sourceColumn => ({ sourceColumn, targetField: "student.phone", confidence: 99 })) } };
        });
        const created = await ImportSessionService.createSession(f.user.id, f.branch.id, { sourceType: "PASTED_TABLE", goal: "FULL", pastedTable: "Name\tJoined Date\tMonthly Fee\tReach Me\nSynthetic Student\t2026-01-01\t1000\t9876501001" });
        const prepared = await ImportSessionService.analyzeSession(f.user.id, f.branch.id, created.id);
        expect(prepared.rows[0].normalizedData).toMatchObject({ student: { phone: "+91 98765 01001" } });
        expect(prepared.rows[0].issues).toEqual([expect.objectContaining({ code: "ALLOCATION_DECISION_REQUIRED" })]);
        expect(prepared.mapping.columnMappings.find(column => column.sourceColumn === "Reach Me")).toMatchObject({ source: "AI", targetField: "student.phone", needsReview: false });
        expect(provider.call.mock.calls[0][0]).not.toContain("Synthetic Student");
        provider.call.mockResolvedValue({ ok: false, status: "unavailable", error: "Provider unavailable" });
        const ambiguous = await ImportSessionService.createSession(f.user.id, f.branch.id, { sourceType: "PASTED_TABLE", goal: "FULL", pastedTable: "Name\tJoined Date\tMonthly Fee\tUnrecognized\nAnother Student\t2026-01-01\t1000\t300" });
        const held = await ImportSessionService.analyzeSession(f.user.id, f.branch.id, ambiguous.id);
        expect(held.guidance?.needsHelp).toBe(1);
        expect(held.rows[0].issues).toEqual(expect.arrayContaining([expect.objectContaining({ code: "SOURCE_COLUMN_REVIEW" })]));
        const confirmed = await ImportSessionService.updateMapping(f.user.id, f.branch.id, held.id, { expectedRevision: held.draftRevision,
            columnMappings: held.mapping.columnMappings.map(column => ({ ...column, needsReview: false })) });
        provider.call.mockImplementation(async (prompt: string) => ({ ok: true, data: { entityTypesDetected: ["STUDENT"],
            columnMappings: (JSON.parse(prompt).columns as string[]).map(sourceColumn => ({ sourceColumn, targetField: "student.phone", confidence: 99 })) } }));
        const reanalyzed = await ImportSessionService.analyzeSession(f.user.id, f.branch.id, held.id, confirmed.draftRevision);
        expect(reanalyzed.mapping.columnMappings.find(column => column.sourceColumn === "Unrecognized")?.targetField).toBe("ignore");
    });
    it("holds partial facts and duplicate existing identities, preserving paid and waived truth", async () => {
        const f = await world(); const existing = await createStudent({ branchId: f.branch.id, name: "Existing", phone: "9876501004", monthlyFee: 900, billingStartAt: new Date("2026-02-01T00:00:00Z") });
        const prepared = await draft(f, ["Paid\t9876501001\t2026-01-01\t1000\t\t\tPAID\tUPI\t1000", "Waived\t9876501002\t2026-01-01\t1000\t\t\tWAIVED\t\t", "Partial\t9876501003\t2026-01-01\t1000\t\t\tPAID\tCASH\t300", "Existing\t9876501004\t2026-01-01\t1000\t\t\tDUE\t\t"]);
        const detail = await deferSeating(f, prepared);
        expect(detail.guidance?.needsHelp).toBe(2);
        const { run } = await commit(f, detail);
        expect((await db.importRun.findUniqueOrThrow({ where: { id: run.id } })).status).toBe("COMPLETED_WITH_ISSUES");
        expect(await db.student.count()).toBe(3);
        expect(await db.student.findUniqueOrThrow({ where: { id: existing.id } })).toEqual(existing);
        const payments = await db.payment.findMany({ where: { student: { name: { in: ["Paid", "Waived"] } } } });
        expect(payments.map(payment => payment.status).sort()).toEqual(["PAID", "WAIVED"]);
        expect(await db.payment.count({ where: { studentId: existing.id } })).toBe(0);
    });
    it("covers every bundle component and detects intra-import and newly occupied seats at execution", async () => {
        const f = await world(); const evening = await createShift({ branchId: f.branch.id, name: "Evening", startTime: "18:00", endTime: "23:00" });
        const bundle = await db.multiShift.create({ data: { branchId: f.branch.id, name: "Combo", price: 1500, components: { create: [{ shiftId: f.shift.id, order: 0 }, { shiftId: evening.id, order: 1 }] } } });
        const free = await createSeat({ branchId: f.branch.id });
        let detail = await draft(f, [`First\t9876501001\t2026-01-15\t1000\tFull Day\t${f.seat.label}\t\t\t`, `Second\t9876501002\t2026-01-15\t1000\tFull Day\t${f.seat.label}\t\t\t`]);
        expect(detail.guidance?.needsHelp).toBe(2);
        const available = await ImportWiringService.getAvailability(f.user.id, f.branch.id, detail.id, { rowId: detail.rows[0].id, multiShiftId: bundle.id });
        expect(available.seatMap?.seats.find(seat => seat.seatId === f.seat.id)?.source).toBe("staged");
        detail = await ImportSessionService.updateRows(f.user.id, f.branch.id, detail.id, { expectedRevision: detail.draftRevision, skipRowIds: [detail.rows[1].id], edits: [{ rowId: detail.rows[0].id, normalizedData: { student: { name: "First", phone: "9876501001", joinedAt: "2026-01-15T00:00:00Z", monthlyFee: 1000 }, allocation: { seatLabel: free.label, multiShiftName: bundle.name }, multiShift: { name: bundle.name, componentShiftNames: [f.shift.name, evening.name] } } }] });
        const plan = await ImportPlanService.compilePlan({ userId: f.user.id, branchId: f.branch.id, sessionId: detail.id, targetRevision: detail.draftRevision, readinessPolicy: "READY_ROWS_ONLY" });
        const occupant = await createStudent({ branchId: f.branch.id });
        await SeatAllocationService.assignSeatToShifts(f.user.id, free.id, occupant.id, [evening.id]);
        const run = await ImportRunService.createOrGetRun({ userId: f.user.id, branchId: f.branch.id, sessionId: detail.id, kind: "COMMIT", targetRevision: detail.draftRevision, importPlanId: plan.id, confirmedPlanVersion: plan.planVersion, idempotencyKey: randomUUID() });
        const [studentItem] = await ImportRunRunner.claimBatch({ importRunId: run.id, workerId: "late-seat", limit: 10 }); await ImportRunExecutor.executeClaimedItem(studentItem);
        const [allocation] = await ImportRunRunner.claimBatch({ importRunId: run.id, workerId: "late-seat", limit: 10 });
        await expect(ImportRunExecutor.executeClaimedItem(allocation)).rejects.toThrow();
        expect(await db.seatAllocation.count({ where: { seatId: free.id, studentId: { not: occupant.id } } })).toBe(0);
    });
    it("fences date-crossing commits and rejects foreign branches and insufficient permissions", async () => {
        const f = await world(); const prepared = await draft(f, ["Student\t9876501001\t2026-01-15\t1000\t\t\t\t\t"]);
        const detail = await deferSeating(f, prepared);
        const plan = await ImportPlanService.compilePlan({ userId: f.user.id, branchId: f.branch.id, sessionId: detail.id, targetRevision: detail.draftRevision, readinessPolicy: "READY_ROWS_ONLY" });
        vi.setSystemTime(new Date(2026, 10, 15, 12));
        await expect(ImportPlanService.getPlanForCommit(f.user.id, f.branch.id, detail.id, plan.id)).rejects.toMatchObject({ code: "IMPORT_BUSINESS_DATE_CHANGED" });
        const foreign = await createBranch({ organizationId: f.org.id });
        await createSaasSubscription({organizationId: f.org.id, agreementBranchId: foreign.id, plan: "BASIC"});
        await expect(ImportSessionService.confirmShiftInterpretation(f.user.id, foreign.id, detail.id, { expectedRevision: detail.draftRevision, source: "FD", targetId: f.shift.id })).rejects.toThrow("not found");
        const user = await createUser(); const staff = await createStaff({ branchId: f.branch.id, userId: user.id });
        await db.staffPermissionOverride.create({ data: { staffId: staff.id, action: "STUDENTS", allowed: false } });
        await expect(ImportSessionService.updateRows(user.id, f.branch.id, detail.id, { expectedRevision: detail.draftRevision, skipRowIds: [detail.rows[0].id] })).rejects.toThrow();
    });
    it("repairs seating in a later month without resetting the successful student or reapplying old paid facts to a new cycle", async () => {
        const f = await world(); const destination = await createSeat({ branchId: f.branch.id });
        let detail = await draft(f, [`Recover Student\t9876501001\t2026-01-01\t1000\tFD\t${f.seat.label}\tX\tUPI\t1000`]);
        const paidLegend = { confirmed: true, paidValues: ["X"], unpaidValues: [], waivedValues: [], unclearValues: [] };
        detail = await ImportSessionService.updateMapping(f.user.id, f.branch.id, detail.id, {
            expectedRevision: detail.draftRevision, importOptions: { paymentMapping: paidLegend },
        });
        detail = await ImportSessionService.confirmShiftInterpretation(f.user.id, f.branch.id, detail.id, {
            expectedRevision: detail.draftRevision, source: "FD", targetId: f.shift.id,
        });
        const plan = await ImportPlanService.compilePlan({ userId: f.user.id, branchId: f.branch.id, sessionId: detail.id, targetRevision: detail.draftRevision, readinessPolicy: "READY_ROWS_ONLY" });
        const run = await ImportRunService.createOrGetRun({ userId: f.user.id, branchId: f.branch.id, sessionId: detail.id, kind: "COMMIT", targetRevision: detail.draftRevision, importPlanId: plan.id, confirmedPlanVersion: plan.planVersion, idempotencyKey: randomUUID() });
        const [studentItem] = await ImportRunRunner.claimBatch({ importRunId: run.id, workerId: "month-repair", limit: 25 });
        await ImportRunExecutor.executeClaimedItem(studentItem);
        for (let pass = 0; pass < 5; pass++) {
            const batch = await ImportRunRunner.claimBatch({ importRunId: run.id, workerId: "month-repair", limit: 25 });
            if (!batch.length) break;
            for (const item of batch) {
                if (item.kind === "ALLOCATION") await ImportRunRunner.failItem({ importRunId: run.id, itemId: item.id, leaseToken: item.leaseToken, error: { code: "FIXTURE_CONFLICT", message: "Choose another seat", retryable: false } });
                else await ImportRunExecutor.executeClaimedItem(item);
            }
        }
        await ImportRunRunner.finalizeRun(run.id);
        expect((await db.importSession.findUniqueOrThrow({ where: { id: detail.id } })).status).toBe("PARTIAL");
        const student = await db.student.findFirstOrThrow({ where: { name: "Recover Student" } });
        const paid = await db.payment.findFirstOrThrow({ where: { branchId: f.branch.id, studentId: student.id } });
        expect(paid).toMatchObject({ status: "PAID", amount: 1000, paymentMethod: "UPI" });
        vi.setSystemTime(new Date(2026, 11, 2, 12));
        detail = await ImportSessionService.updateMapping(f.user.id, f.branch.id, detail.id, {
            expectedRevision: detail.draftRevision, importOptions: { paymentMapping: { ...paidLegend, paidValues: [], unclearValues: ["X"] } },
        });
        expect(detail.rows[0].normalizedData).toMatchObject({ payment: { status: "PAID" }, allocation: { shiftName: f.shift.name } });
        const data = JSON.parse(JSON.stringify(detail.rows[0].normalizedData)) as ImportNormalizedRow;
        data.allocation!.seatLabel = destination.label; data.seat!.label = destination.label;
        detail = await ImportSessionService.updateRows(f.user.id, f.branch.id, detail.id, { expectedRevision: detail.draftRevision, edits: [{ rowId: detail.rows[0].id, normalizedData: data }] });
        const repaired = await commit(f, detail);
        expect(repaired.plan.canRun).toBe(true);
        expect(await db.student.count()).toBe(1);
        expect((await db.student.findUniqueOrThrow({ where: { id: student.id } })).billingStartAt).toEqual(student.billingStartAt);
        expect((repaired.plan.snapshot as unknown as ImportPlanSnapshot).items.map(item => item.kind)).toEqual(["ALLOCATION"]);
        expect(await db.seatAllocation.findMany({ where: { branchId: f.branch.id, studentId: student.id }, select: { seatId: true, shiftId: true } }))
            .toEqual([{ seatId: destination.id, shiftId: f.shift.id }]);
        expect(await db.payment.findMany({ where: { branchId: f.branch.id, studentId: student.id } })).toEqual([paid]);
        await PaymentService.generateDuePaymentsForBranch(f.user.id, f.branch.id, new Date(2026, 11, 2, 12));
        const payments = await db.payment.findMany({ orderBy: { dueDate: "asc" } });
        expect(payments.map(payment => payment.status)).toEqual(["PAID", "DUE"]);
    });
    it("cancels preparation while retaining an editable guided draft", async () => {
        const f = await world();
        const created = await ImportSessionService.createSession(f.user.id, f.branch.id, { sourceType: "PASTED_TABLE", goal: "FULL", pastedTable: "Name\tJoined Date\tMonthly Fee\nStudent\t2026-01-01\t1000" });
        await ImportRunService.requestCancel(f.user.id, f.branch.id, created.analysisRun.id);
        const current = await ImportSessionService.getSessionDetail(f.user.id, f.branch.id, created.id);
        expect(current.status).toBe("NEEDS_MAPPING"); expect(current.draftRevision).toBe(1);
        const prepared = await ImportSessionService.analyzeSession(f.user.id, f.branch.id, created.id, current.draftRevision);
        expect(prepared.rows[0].issues).toEqual([expect.objectContaining({ code: "ALLOCATION_DECISION_REQUIRED" })]);
    });
    it.each(["new", "conflicting"] as const)("keeps %s financial interpretation visible after a grouped answer and reanalysis", async kind => {
        const f = await world();
        const created = await ImportSessionService.createSession(f.user.id, f.branch.id, { sourceType: "PASTED_TABLE", goal: "FULL",
            pastedTable: `Name\tPhone\tJoined Date\tMonthly Fee\tShift\tReceipt Detail\tPaid Amount\tPayment Status\tPayment Method\nStudent\t9876501001\t2026-01-01\t1000\tFD\t300\t${kind === "conflicting" ? "1000" : ""}\tPAID\tCASH` });
        let detail = await ImportSessionService.analyzeSession(f.user.id, f.branch.id, created.id);
        await ImportRunRunner.setAnalysisStatus({ importRunId: created.analysisRun.id, status: "COMPLETED" });
        detail = await ImportSessionService.confirmShiftInterpretation(f.user.id, f.branch.id, detail.id, { expectedRevision: detail.draftRevision, source: "FD", targetId: f.shift.id });
        detail = await ImportSessionService.updateMapping(f.user.id, f.branch.id, detail.id, { expectedRevision: detail.draftRevision,
            columnMappings: detail.mapping.columnMappings.map(column => ({ ...column, targetField: column.sourceColumn === "Receipt Detail" ? "payment.amount" as const : column.sourceColumn === "Paid Amount" ? "ignore" as const : column.targetField, needsReview: false })) });
        const data = detail.rows[0].normalizedData as ImportNormalizedRow;
        expect(data.allocation?.shiftName).toBe("Full Day");
        expect(data.payment?.amount).toBe(kind === "new" ? 300 : 1000);
        expect(detail.guidance?.needsHelp).toBe(1);
        const code = kind === "new" ? "PARTIAL_PAYMENT_REVIEW" : "SOURCE_INTERPRETATION_CONFLICT";
        expect(detail.rows[0].issues).toEqual(expect.arrayContaining([expect.objectContaining({ code })]));
        detail = await ImportSessionService.analyzeSession(f.user.id, f.branch.id, detail.id);
        expect(detail.rows[0].issues).toEqual(expect.arrayContaining([expect.objectContaining({ code })]));
        const preview = await ImportWiringService.previewRowDraft(f.user.id, f.branch.id, detail.id, { rowId: detail.rows[0].id, normalizedData: data });
        expect(preview.issues).toEqual(expect.arrayContaining([expect.objectContaining({ code })]));
        if (kind === "conflicting") {
            data.payment!.amount = 300;
            detail = await ImportSessionService.updateRows(f.user.id, f.branch.id, detail.id, { expectedRevision: detail.draftRevision, edits: [{ rowId: detail.rows[0].id, normalizedData: data }] });
            expect(detail.rows[0].issues).not.toEqual(expect.arrayContaining([expect.objectContaining({ code: "SOURCE_INTERPRETATION_CONFLICT" })]));
            expect(detail.rows[0].issues).toEqual(expect.arrayContaining([expect.objectContaining({ code: "PARTIAL_PAYMENT_REVIEW" })]));
        }
        expect(await db.student.count()).toBe(0); expect(await db.payment.count()).toBe(0);
    });
    it.each(["Paid Amount", "Monthly Fee"])("preserves invalid %s source facts through shift confirmation", async field => {
        const f = await world();
        const detail = await draft(f, [`Student\t9876501001\t2026-01-01\t${field === "Monthly Fee" ? "300.50" : "1000"}\tFD\t\tPAID\tCASH\t${field === "Paid Amount" ? "300.50" : ""}`]);
        const answered = await ImportSessionService.confirmShiftInterpretation(f.user.id, f.branch.id, detail.id, { expectedRevision: detail.draftRevision, source: "FD", targetId: f.shift.id });
        expect(answered.guidance?.needsHelp).toBe(1);
        expect(answered.rows[0].issues).toEqual(expect.arrayContaining([expect.objectContaining({ code: field === "Paid Amount" ? "INVALID_PAYMENT_AMOUNT" : "INVALID_MONTHLY_FEE" })]));
    });
    it("applies a validated new AI amount mapping to the corrected draft without overwriting the confirmed shift", async () => {
        const f = await world();
        const created = await ImportSessionService.createSession(f.user.id, f.branch.id, { sourceType: "PASTED_TABLE", goal: "FULL",
            pastedTable: "Name\tJoined Date\tMonthly Fee\tShift\tReceipt Detail\tPayment Status\tPayment Method\nStudent\t2026-01-01\t1000\tFD\t300\tPAID\tCASH" });
        let detail = await ImportSessionService.analyzeSession(f.user.id, f.branch.id, created.id);
        await ImportRunRunner.setAnalysisStatus({ importRunId: created.analysisRun.id, status: "COMPLETED" });
        detail = await ImportSessionService.confirmShiftInterpretation(f.user.id, f.branch.id, detail.id, { expectedRevision: detail.draftRevision, source: "FD", targetId: f.shift.id });
        provider.call.mockImplementation(async (prompt: string) => ({ ok: true, data: { entityTypesDetected: ["STUDENT", "PAYMENT"],
            columnMappings: (JSON.parse(prompt).columns as string[]).map(sourceColumn => ({ sourceColumn, targetField: "payment.amount", confidence: 99 })) } }));
        detail = await ImportSessionService.analyzeSession(f.user.id, f.branch.id, detail.id);
        expect(detail.rows[0].normalizedData).toMatchObject({ allocation: { shiftName: "Full Day" }, payment: { amount: 300 } });
        expect(detail.rows[0].issues).toEqual(expect.arrayContaining([expect.objectContaining({ code: "PARTIAL_PAYMENT_REVIEW" })]));
        expect(provider.call.mock.calls.at(-1)![0]).toContain('"affectedRecords":1');
    });
    it("rejects duplicate financial column meanings instead of discarding one source amount", async () => {
        const f = await world();
        const created = await ImportSessionService.createSession(f.user.id, f.branch.id, { sourceType: "PASTED_TABLE", goal: "FULL",
            pastedTable: "Name\tJoined Date\tMonthly Fee\tReceipt Detail\tPaid Amount\tPayment Status\tPayment Method\nStudent\t2026-01-01\t1000\t300\t1000\tPAID\tCASH" });
        const detail = await ImportSessionService.analyzeSession(f.user.id, f.branch.id, created.id);
        await expect(ImportSessionService.updateMapping(f.user.id, f.branch.id, detail.id, { expectedRevision: detail.draftRevision,
            columnMappings: detail.mapping.columnMappings.map(column => ({ ...column, targetField: column.sourceColumn === "Receipt Detail" ? "payment.amount" as const : column.targetField, needsReview: false })) })).rejects.toThrow("one source column");
        expect((await db.importSession.findUniqueOrThrow({ where: { id: detail.id } })).draftRevision).toBe(detail.draftRevision);
    });
    it("does not change a row imported between the mapping read and the publication lock", async () => {
        const f = await world();
        const created = await ImportSessionService.createSession(f.user.id, f.branch.id, { sourceType: "PASTED_TABLE", goal: "FULL",
            pastedTable: "Name\tJoined Date\tMonthly Fee\tShift\tReceipt Detail\nReady Student\t2026-01-01\t1000\tFD\t300\nHeld Student\t\t1000\tFD\t300" });
        let detail = await ImportSessionService.analyzeSession(f.user.id, f.branch.id, created.id);
        await ImportRunRunner.setAnalysisStatus({ importRunId: created.analysisRun.id, status: "COMPLETED" });
        detail = await ImportSessionService.updateMapping(f.user.id, f.branch.id, detail.id, { expectedRevision: detail.draftRevision, columnMappings: detail.mapping.columnMappings.map(column => ({ ...column, needsReview: false })) });
        detail = await ImportSessionService.confirmShiftInterpretation(f.user.id, f.branch.id, detail.id, { expectedRevision: detail.draftRevision, source: "FD", targetId: f.shift.id });
        detail = await deferSeating(f, detail);
        const rowId = detail.rows[0].id;
        let saved: Awaited<ReturnType<typeof db.importRow.findUniqueOrThrow>> | undefined;
        const findFirst = prisma.importSession.findFirst.bind(prisma.importSession);
        vi.spyOn(prisma.importSession, "findFirst").mockImplementationOnce(args => findFirst(args).then(async found => {
            await commit(f, detail);
            saved = await db.importRow.findUniqueOrThrow({ where: { id: rowId } });
            return found;
        }) as ReturnType<typeof findFirst>);
        await ImportSessionService.updateMapping(f.user.id, f.branch.id, detail.id, { expectedRevision: detail.draftRevision,
            columnMappings: detail.mapping.columnMappings.map(column => ({ ...column, targetField: column.sourceColumn === "Receipt Detail" ? "payment.amount" as const : column.targetField, needsReview: false })) });
        expect(saved?.status).toBe("IMPORTED");
        expect(await db.importRow.findUniqueOrThrow({ where: { id: rowId } })).toMatchObject({ status: "IMPORTED", normalizedData: saved!.normalizedData, mappedData: saved!.mappedData });
    });
});
