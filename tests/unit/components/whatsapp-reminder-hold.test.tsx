import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";

import { ApprovedPaymentReminderReview } from "@/components/whatsapp/ApprovedPaymentReminderReview";

describe("Approved WhatsApp reminders during the release hold", () => {
  it.each([true, false])("hides the provider panel with canSend=%s", canSend => {
    const html = renderToStaticMarkup(
      <ApprovedPaymentReminderReview
        branchId="branch_1"
        paymentIds={["payment_1"]}
        canSend={canSend}
      />
    );
    expect(html).toBe("");
  });
});
