import type { ButtonHTMLAttributes, MouseEvent, ReactElement } from "react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { PlanCTA, SignInCTA, WorkspaceCTA } from "@/components/landing/MarketingActions";
import { getBillingOnboardingPath, getBillingSignUpPath, getOrganizationBillingPath } from "@/lib/billingFlow";
import { publicCatalog } from "@/lib/public-i18n/catalog";
import { messagesFor, publicTranslator } from "@/lib/public-i18n/translate";
import { publicLocales } from "@/lib/public-i18n/routes";

const mocks = vi.hoisted(() => ({
  locale: "en" as "en" | "hi" | "hinglish",
  user: { isLoaded: true, isSignedIn: false },
  pending: false,
  setPending: vi.fn(),
  push: vi.fn(),
  getAll: vi.fn(),
  trackEvent: vi.fn(),
}));

vi.mock("@/components/landing/PublicLanguageProvider", () => ({ usePublicText: () => ({ t: publicTranslator(messagesFor(publicCatalog, mocks.locale)) }) }));
vi.mock("@clerk/nextjs", () => ({ useUser: () => mocks.user }));
vi.mock("next/navigation", () => ({ useRouter: () => ({ push: mocks.push }) }));
vi.mock("@/lib/api/organizations", () => ({ organizations: { getAll: mocks.getAll } }));
vi.mock("@/lib/tracking", () => ({ trackEvent: mocks.trackEvent }));
vi.mock("react", async importOriginal => ({
  ...await importOriginal<typeof import("react")>(),
  useState: () => [mocks.pending, mocks.setPending],
}));

type ActionButton = ReactElement<ButtonHTMLAttributes<HTMLButtonElement>>;

async function activate(button: ActionButton) {
  if (!button.props.disabled) {
    await button.props.onClick?.({} as MouseEvent<HTMLButtonElement>);
  }
}

beforeEach(() => {
  mocks.locale = "en";
  vi.clearAllMocks();
  mocks.user.isLoaded = true;
  mocks.user.isSignedIn = false;
  mocks.pending = false;
  mocks.getAll.mockResolvedValue([]);
});

describe.each(publicLocales)("%s public action language", locale => {
  it.each([false, true])("keeps Pro unavailable even with a stale label (signed in %s)", async signedIn => {
    mocks.locale = locale;
    mocks.user.isSignedIn = signedIn;
    const t = publicTranslator(messagesFor(publicCatalog, locale));
    const button = PlanCTA({ planId: "PRO", label: "Choose Pro" });
    expect(button.props.children).toContain(t("Coming soon"));
    expect(button.props.disabled).toBe(true);
    await button.props.onClick?.({} as MouseEvent<HTMLButtonElement>);
    expect(mocks.push).not.toHaveBeenCalled();
    expect(mocks.getAll).not.toHaveBeenCalled();
    expect(mocks.trackEvent).not.toHaveBeenCalled();
    expect(mocks.setPending).not.toHaveBeenCalled();
  });

  it("changes labels without changing anonymous or owner destinations", async () => {
    mocks.locale = locale;
    const t = publicTranslator(messagesFor(publicCatalog, locale));
    const button = WorkspaceCTA({});
    expect(button.props.children).toContain(t("Start free trial"));
    await activate(button);
    expect(mocks.push).toHaveBeenLastCalledWith("/sign-up");
    for (const planId of ["BASIC", "STANDARD"] as const) {
      const label = t("Choose {plan}", { plan: planId === "STANDARD" ? "Standard" : "Basic" });
      await activate(PlanCTA({ planId, label }));
      expect(mocks.push).toHaveBeenLastCalledWith(getBillingSignUpPath(planId));
      mocks.user.isSignedIn = true;
      mocks.getAll.mockResolvedValue([{ id: "org_example" }]);
      await activate(PlanCTA({ planId, label }));
      expect(mocks.push).toHaveBeenLastCalledWith(getOrganizationBillingPath("org_example", planId));
      mocks.user.isSignedIn = false;
    }
    mocks.user.isSignedIn = true;
    expect(WorkspaceCTA({}).props.children).toContain(t("Open workspace"));
  });
});

describe("public marketing account actions", () => {
  it("takes signed-out trial and sign-in actions to their existing routes", async () => {
    const trial = WorkspaceCTA({ source: "landing_hero_primary", label: "Start your free trial" });
    expect(trial.props.children).toContain("Start your free trial");
    await activate(trial);
    expect(mocks.push).toHaveBeenLastCalledWith("/sign-up");
    expect(mocks.trackEvent).toHaveBeenCalledWith("landing_cta_clicked", {
      source: "landing_hero_primary", signed_in: false,
    });
    await activate(SignInCTA());
    expect(mocks.push).toHaveBeenLastCalledWith("/sign-in");
    expect(mocks.getAll).not.toHaveBeenCalled();
  });

  it("takes both account actions to the workspace for a signed-in visitor", async () => {
    mocks.user.isSignedIn = true;
    const trial = WorkspaceCTA({ label: "Start your free trial" });
    expect(trial.props.children).toContain("Open workspace");
    await activate(trial);
    await activate(SignInCTA());
    expect(mocks.push.mock.calls).toEqual([["/app"], ["/app"]]);
  });

  it("disables account and plan actions until authentication finishes loading", async () => {
    mocks.user.isLoaded = false;
    const buttons = [WorkspaceCTA({}), SignInCTA(), PlanCTA({ planId: "BASIC", label: "Choose Basic" })];
    for (const button of buttons) {
      expect(button.props.disabled).toBe(true);
      await activate(button);
    }
    expect(mocks.push).not.toHaveBeenCalled();
    expect(mocks.getAll).not.toHaveBeenCalled();
    expect(mocks.trackEvent).not.toHaveBeenCalled();
  });
});

describe.each(["BASIC", "STANDARD"] as const)("%s selected-plan continuation", planId => {
  function planButton() {
    return PlanCTA({ planId, label: planId === "BASIC" ? "Choose Basic" : "Choose Standard" });
  }

  it("preserves the selected plan through signed-out signup", async () => {
    await activate(planButton());
    expect(mocks.push).toHaveBeenCalledWith(getBillingSignUpPath(planId));
    expect(mocks.getAll).not.toHaveBeenCalled();
    expect(mocks.trackEvent).toHaveBeenCalledWith("landing_cta_clicked", {
      source: `landing_pricing_${planId.toLowerCase()}`, signed_in: false,
    });
  });

  it("takes a signed-in owner without organizations to onboarding with the selected plan", async () => {
    mocks.user.isSignedIn = true;
    await activate(planButton());
    expect(mocks.getAll).toHaveBeenCalledOnce();
    expect(mocks.setPending).toHaveBeenCalledWith(true);
    expect(mocks.push).toHaveBeenCalledWith(getBillingOnboardingPath(planId));
  });

  it("continues to the existing organization's billing page", async () => {
    mocks.user.isSignedIn = true;
    mocks.getAll.mockResolvedValue([{ id: "org_example" }, { id: "org_other" }]);
    await activate(planButton());
    expect(mocks.push).toHaveBeenCalledWith(getOrganizationBillingPath("org_example", planId));
  });

  it("retains the selected plan in onboarding when organization lookup fails", async () => {
    mocks.user.isSignedIn = true;
    mocks.getAll.mockRejectedValue(new Error("Network unavailable"));
    await activate(planButton());
    expect(mocks.push).toHaveBeenCalledWith(getBillingOnboardingPath(planId));
  });

  it("keeps pending plan actions disabled", async () => {
    mocks.pending = true;
    const pending = planButton();
    expect(pending.props.disabled).toBe(true);
    expect(pending.props["aria-busy"]).toBe(true);
    await activate(pending);
    expect(mocks.push).not.toHaveBeenCalled();
    expect(mocks.getAll).not.toHaveBeenCalled();
    expect(mocks.trackEvent).not.toHaveBeenCalled();
  });
});
