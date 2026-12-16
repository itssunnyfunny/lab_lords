import { beforeEach, describe, expect, it, vi } from "vitest";
import { hashOnboardingRequest } from "@/lib/onboardingRequest";
import { OnboardingService } from "@/services/onboarding.service";
import { BranchService } from "@/services/branch.service";
import { OwnerTrialService } from "@/services/ownerTrial.service";

const tx = vi.hoisted(() => ({
  $queryRaw: vi.fn(),
  onboardingRequest: { findUnique: vi.fn() },
  organizationBillingChange: { findUnique: vi.fn() },
  branch: { findFirst: vi.fn(), create: vi.fn() },
  organization: { create: vi.fn() },
  ownerTrialGrant: { create: vi.fn() },
}));
vi.mock("@/lib/prisma", () => ({
  prisma: { $transaction: (run: (client: typeof tx) => unknown) => run(tx) },
}));

const setup = {
  userId: "owner", idempotencyKey: "11111111-1111-4111-8111-111111111111",
  selectedPostTrialPlan: "PRO" as const, ownerPhone: "9876543210", seatCount: 1,
  orgData: { name: "Study Room" }, branchData: { name: "Main" },
};

describe("Pro sales hold", () => {
  beforeEach(() => {
    vi.resetAllMocks();
    tx.$queryRaw.mockResolvedValue([{ id: "owner" }]);
  });

  it.each([
    { selectedPostTrialPlan: "PRO" },
    { selectedPostTrialPlan: "BASIC", trialPlan: "PRO" },
  ] as const)("rejects new setup with a held trial or future plan before creating any records", async plans => {
    await expect(OnboardingService.createNetwork({ ...setup, ...plans,
      shifts: [{ name: "Daily", startTime: "06:00", endTime: "22:00", price: 0 }], multiShifts: [],
    })).rejects.toMatchObject({ code: "ONBOARDING_INVALID_REQUEST", message: expect.stringContaining("coming soon") });
    expect(tx.organization.create).not.toHaveBeenCalled();
    expect(tx.ownerTrialGrant.create).not.toHaveBeenCalled();
  });

  it("returns only the original result for a Pro setup saved before the hold", async () => {
    const requestHash = hashOnboardingRequest({
      selectedPostTrialPlan: "PRO", orgName: "Study Room", branchName: "Main",
      ownerPhone: "+91 98765 43210", seatLabels: ["1"],
    });
    tx.onboardingRequest.findUnique.mockResolvedValue({ organizationId: "org", branchId: "branch", requestHash });
    tx.branch.findFirst.mockResolvedValue({ id: "branch", organizationId: "org" });
    await expect(OnboardingService.createNetwork(setup)).resolves.toEqual({ org: { id: "org" }, branch: { id: "branch" } });
    await expect(OnboardingService.createNetwork({ ...setup, selectedPostTrialPlan: "STANDARD" }))
      .rejects.toMatchObject({ code: "ONBOARDING_KEY_CONFLICT" });
    expect(tx.ownerTrialGrant.create).not.toHaveBeenCalled();
  });

  it("denies direct Pro trial grants and new branch selections while allowing an exact branch replay", async () => {
    await expect(OwnerTrialService.startOnboardingTrial(tx as unknown as Parameters<typeof OwnerTrialService.startOnboardingTrial>[0],
      "owner", "org", new Date(), "PRO")).rejects.toThrow("Choose Basic or Standard");
    const input = { userId: "owner", organizationId: "org", name: "Main", contactPhone: "9876543210",
      idempotencyKey: "add-branch", futurePlan: "PRO" as const };
    await expect(BranchService.createBranchForOrg(input)).rejects.toThrow("Pro is coming soon");
    tx.organizationBillingChange.findUnique.mockResolvedValue({
      id: "receipt", organizationId: "org", agreementBranchId: "branch", createdByUserId: "owner",
      fromQuantity: 0, toQuantity: 1, type: "LEGACY_TRANSITION", toPlan: "PRO",
      branch: { id: "branch", organizationId: "org", name: "Main", contactPhone: "+91 98765 43210", city: null, defaultFee: 0 },
    });
    await expect(BranchService.createBranchForOrg(input)).resolves.toMatchObject({ id: "branch", billingChangeId: "receipt" });
    expect(tx.branch.create).not.toHaveBeenCalled();
    expect(tx.ownerTrialGrant.create).not.toHaveBeenCalled();
  });
});
