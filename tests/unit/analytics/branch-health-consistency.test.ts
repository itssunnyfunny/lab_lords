import { beforeEach, describe, expect, it, vi } from "vitest";
import { getBranchSnapshot } from "@/analytics/branch.analytics";
import { assessBranch, generateReport } from "@/ai/branchReport";
import type { ReportSnapshot } from "@/ai/contracts/branchReport";

const mocks = vi.hoisted(() => ({
  groupStudents: vi.fn(), countStudents: vi.fn(), stats: vi.fn(), overdue: vi.fn(), gemini: vi.fn(),
}));
vi.mock("@/lib/prisma", () => ({ prisma: {
  branch: { findUniqueOrThrow: async () => ({ name: "Fixture", organization: { timezone: "UTC", paymentGraceDays: 7 } }) },
  student: { groupBy: mocks.groupStudents, count: mocks.countStudents },
  $transaction: (reads: Promise<unknown>[]) => Promise.all(reads),
} }));
vi.mock("@/analytics/seat.analytics", () => ({ getSeatOccupancySnapshot: async () => ({
  totalShiftCapacity: 4, totalUsedSlots: 4, totalOccupancyPercent: 100, shifts: [],
}) }));
vi.mock("@/analytics/payment.analytics", () => ({ getPaymentStats: mocks.stats, getOverduePayments: mocks.overdue }));
vi.mock("@/ai/llm/gemini.client", () => ({ callGeminiJson: mocks.gemini }));

const asOf = new Date(2026, 10, 18, 12);
const dueDate = new Date(2026, 10, 1, 12);

describe("branch health risk evidence", () => {
  beforeEach(() => {
    vi.resetAllMocks();
    mocks.groupStudents.mockResolvedValue([{ status: "ACTIVE", _count: { _all: 4 } }]);
    mocks.countStudents.mockResolvedValue(0);
    mocks.stats.mockResolvedValue({ dueCount: 0, paidCount: 4, overdueCount: 0 });
    mocks.overdue.mockResolvedValue({ payments: [] });
  });

  it("counts active students with at least one overdue fee, independently of the number of overdue rows", async () => {
    const studentIds = ["active-1", "active-1", "active-1", "inactive"];
    mocks.groupStudents.mockResolvedValue([{ status: "ACTIVE", _count: { _all: 4 } }, { status: "INACTIVE", _count: { _all: 1 } }]);
    mocks.stats.mockResolvedValue({ dueCount: 4, paidCount: 0, overdueCount: 4 });
    mocks.overdue.mockResolvedValue({ payments: studentIds.map(studentId => ({ studentId, amount: 500, dueDate })) });
    mocks.countStudents.mockResolvedValue(1);
    const snapshot = await getBranchSnapshot("branch", asOf);
    expect(mocks.groupStudents).toHaveBeenCalledWith({ by: ["status"], where: { branchId: "branch" }, _count: { _all: true } });
    expect(mocks.countStudents).toHaveBeenCalledWith({ where: {
      branchId: "branch", status: "ACTIVE", payments: { some: {
        branchId: "branch", status: "DUE", amount: { gt: 0 }, dueDate: { lt: new Date("2026-11-11T00:00:00Z") },
      } },
    } });
    expect(snapshot.payments).toMatchObject({ overdueCount: 4, activeStudentsWithOverdueFees: 1 });
  });

  const snapshot: ReportSnapshot = {
    students: { active: 10, inactive: 4, unseated: 1 },
    seats: { capacity: 12, used: 9, shifts: [
      { name: "Private morning label", used: 6, capacity: 6 }, { name: "Evening", used: 3, capacity: 6 },
    ] },
    fees: { outstanding: 8888, overdue: 4321, overdueStudents: 3, activeOverdueStudents: 3,
      overdueFees: 4, oldestDaysBeyondGrace: 22, upcoming: 1500, upcomingFees: 1 },
    collections: { month: 12345, recent: 8800, previous: 9020 }, followUpsDue: 7,
  };
  const commentary = {
    observation: "One shift is full while the other still has room.",
    question: "Do the available slots match the times students need?",
  };

  it("uses distinct active debtors for the strict thirty percent threshold and preserves the fee count trigger", () => {
    expect(assessBranch(snapshot)).toEqual({ health: "REVIEW", priorities: ["OVERDUE", "FOLLOW_UPS", "SEATING", "UPCOMING"] });
    for (const change of [{ activeOverdueStudents: 4, overdueStudents: 4 }, { overdueFees: 6 }]) {
      expect(assessBranch({ ...snapshot, fees: { ...snapshot.fees, ...change } }).health).toBe("URGENT");
    }
    expect(assessBranch({ ...snapshot, students: { ...snapshot.students, unseated: 0 } }).priorities).toContain("SHIFT_MIX");
  });

  it("limits provider input to existing counts and anonymous shift totals and preserves the assessment", async () => {
    mocks.gemini.mockResolvedValue({ ok: true, data: commentary });
    expect(await generateReport(snapshot)).toEqual({ ...assessBranch(snapshot), commentary });
    const payload = JSON.parse(mocks.gemini.mock.calls[0][0].split("\n").at(-1));
    expect(payload).toEqual({ activeStudents: 10, inactiveStudents: 4, overdueFeeCount: 4,
      slots: 12, occupied: 9, shifts: [{ used: 6, capacity: 6 }, { used: 3, capacity: 6 }] });
    expect(mocks.gemini.mock.calls[0][0]).not.toMatch(/Private morning label|Evening|4321|8800|12345/);
  });

  it("discards invalid commentary, invented figures, action overrides and links without losing the report", async () => {
    for (const data of [null, { ...commentary, priorities: [] }, { ...commentary, health: "STEADY" },
      ...["<script>alert()</script>", "You owe ₹5000.", "See https://example.org", "Send a reminder.", "x".repeat(230)]
        .map(observation => ({ ...commentary, observation }))]) {
      mocks.gemini.mockResolvedValue({ ok: true, data });
      expect(await generateReport(snapshot)).toEqual({ ...assessBranch(snapshot), commentary: null });
    }
    mocks.gemini.mockRejectedValue(new Error("provider failed"));
    expect(await generateReport(snapshot)).toEqual({ ...assessBranch(snapshot), commentary: null });
  });

  it("does not rate an empty branch as healthy or spend a provider call on it", async () => {
    const empty = {
      students: { active: 0, inactive: 0, unseated: 0 }, seats: { capacity: 0, used: 0, shifts: [] },
      fees: { outstanding: 0, overdue: 0, overdueStudents: 0, activeOverdueStudents: 0,
        overdueFees: 0, oldestDaysBeyondGrace: 0, upcoming: 0, upcomingFees: 0 },
      collections: { month: 0, recent: 0, previous: 0 }, followUpsDue: 0,
    };
    expect(await generateReport(empty)).toEqual({ health: "EMPTY", priorities: [], commentary: null });
    expect(mocks.gemini).not.toHaveBeenCalled();
  });
});
