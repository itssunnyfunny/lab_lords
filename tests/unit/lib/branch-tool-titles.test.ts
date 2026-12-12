import { describe, expect, it } from "vitest";
import { titleForPath } from "@/components/layout/RouteTitleUpdater";
import { translateOwnedText } from "@/lib/i18n";

describe("branch tool route titles for the Next route announcer", () => {
    it.each([
        ["desk/enquiries", "Enquiry callbacks"],
        ["desk/waiting-list", "Shift waiting list"],
        ["desk/seat-repairs", "Seat repairs"],
        ["desk/expenses", "Branch expenses"],
        ["lockers", "Lockers"],
    ])("uses the localized destination name on %s", (path, label) => {
        for (const language of ["en", "hi", "hinglish"] as const) {
            const t = (value: string) => translateOwnedText(language, value);
            expect(t(titleForPath("/branch/test/" + path))).toBe(t(label));
            if (language === "hi") expect(t(label)).not.toBe(label);
        }
    });

    it("leaves nested and unrelated destinations with their existing titles", () => {
        expect(titleForPath("/branch/test/desk/enquiries/extra")).toBe("Branch workspace");
        expect(titleForPath("/branch/test/desk/unknown")).toBe("Branch workspace");
        expect(titleForPath("/branch/test/payments")).toBe("Payments");
        expect(titleForPath("/branch/test/fees", true)).toBe("Fees");
        expect(titleForPath("/branch/test/fees", false)).toBe("Payments");
        expect(titleForPath("/branch/test/onboarding/import/session")).toBe("Import review");
    });
});
