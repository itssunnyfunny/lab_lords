import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import * as health from "@/app/api/cron/whatsapp/health/route";
import * as maintenance from "@/app/api/cron/whatsapp/maintenance/route";
import * as plan from "@/app/api/cron/whatsapp/plan/route";
import * as reports from "@/app/api/cron/whatsapp/reports/route";
import * as send from "@/app/api/cron/whatsapp/send/route";
import {
  areWhatsAppMessageWritesEnabled,
  areWhatsAppOnboardingWritesEnabled,
  areWhatsAppTemplateWritesEnabled,
  isWhatsAppIntegrationEnabled,
  isWhatsAppLiveAutomationOrganizationEnabled,
  isWhatsAppOperationsUiEnabled,
  isWhatsAppReportsEnabled,
  isWhatsAppServiceNoticesEnabled,
  isWhatsAppWebhookIngestEnabled,
  WhatsAppFeatureDisabledError,
} from "@/lib/whatsappFeature";
import { WhatsAppMessageService } from "@/services/whatsappMessage.service";

const touchedDatabase = vi.hoisted(() => vi.fn());
vi.mock("@/lib/prisma", () => ({
  prisma: new Proxy({}, { get: () => touchedDatabase() }),
}));

const previouslyEnabled = {
  VERCEL_ENV: "production",
  META_WHATSAPP_MODE: "LIVE",
  WHATSAPP_INTEGRATION_ENABLED: "true",
  WHATSAPP_META_ONBOARDING_WRITES_ENABLED: "true",
  WHATSAPP_META_TEMPLATE_WRITES_ENABLED: "true",
  WHATSAPP_META_MESSAGE_WRITES_ENABLED: "true",
  WHATSAPP_AUTOMATION_PLANNER_ENABLED: "true",
  WHATSAPP_REPORTS_ENABLED: "true",
  WHATSAPP_REPORT_PLANNER_ENABLED: "true",
  WHATSAPP_SERVICE_NOTICES_ENABLED: "true",
  WHATSAPP_HEALTH_RECONCILIATION_ENABLED: "true",
  WHATSAPP_OPERATIONS_UI_ENABLED: "true",
  WHATSAPP_WEBHOOK_INGEST_ENABLED: "true",
  WHATSAPP_LIVE_CANARY_ORG_IDS: "org_1",
  WHATSAPP_LIVE_DELIVERY_CANARY_ORG_IDS: "org_1",
  WHATSAPP_LIVE_AUTOMATION_CANARY_ORG_IDS: "org_1",
  WHATSAPP_HEALTH_CANARY_ORG_IDS: "org_1",
};

describe("WhatsApp release hold with stale rollout flags and canaries", () => {
  beforeEach(() => {
    for (const [key, value] of Object.entries(previouslyEnabled)) vi.stubEnv(key, value);
    vi.stubEnv("CRON_SECRET", "synthetic-cron");
    vi.stubGlobal("fetch", vi.fn());
    touchedDatabase.mockClear();
  });

  afterEach(() => {
    vi.unstubAllEnvs();
    vi.unstubAllGlobals();
  });

  it.each(Object.entries({ health, maintenance, plan, reports, send }))(
    "authenticates and holds %s even on direct invocation",
    async (job, route) => {
      const url = `http://test.local/api/cron/whatsapp/${job}`;
      for (const method of ["GET", "POST"] as const) {
        const invoke = route[method];
        expect((await invoke(new Request(url, { method }))).status).toBe(401);
        const result = await invoke(new Request(url, {
          method, headers: { authorization: "Bearer synthetic-cron" },
        }));
        expect(result.status).toBe(200);
        expect(await result.json()).toMatchObject({ held: true });
      }
      expect(touchedDatabase).not.toHaveBeenCalled();
      expect(fetch).not.toHaveBeenCalled();
    }
  );

  it("blocks setup, manual queuing and provider writes", async () => {
    expect(isWhatsAppIntegrationEnabled()).toBe(false);
    expect(areWhatsAppOnboardingWritesEnabled("org_1")).toBe(false);
    expect(areWhatsAppTemplateWritesEnabled("org_1")).toBe(false);
    expect(areWhatsAppMessageWritesEnabled("org_1")).toBe(false);
    expect(isWhatsAppLiveAutomationOrganizationEnabled("org_1")).toBe(false);
    expect(isWhatsAppReportsEnabled()).toBe(false);
    expect(isWhatsAppServiceNoticesEnabled()).toBe(false);
    expect(isWhatsAppOperationsUiEnabled()).toBe(false);
    await expect(WhatsAppMessageService.queuePaymentReminders({
      actorUserId: "user_1",
      branchId: "branch_1",
      paymentIds: ["payment_1"],
      idempotencyKey: "held-manual-request-1",
    })).rejects.toBeInstanceOf(WhatsAppFeatureDisabledError);
    expect(touchedDatabase).not.toHaveBeenCalled();
    expect(fetch).not.toHaveBeenCalled();
  });

  it("still requires both operator flags for signed status and STOP ingestion", () => {
    expect(isWhatsAppWebhookIngestEnabled()).toBe(true);
    expect(isWhatsAppWebhookIngestEnabled({
      ...previouslyEnabled, WHATSAPP_WEBHOOK_INGEST_ENABLED: "false",
    })).toBe(false);
    expect(isWhatsAppWebhookIngestEnabled({
      ...previouslyEnabled, WHATSAPP_INTEGRATION_ENABLED: "false",
    })).toBe(false);
  });
});
