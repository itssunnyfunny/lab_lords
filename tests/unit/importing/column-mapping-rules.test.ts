import { describe, expect, it } from "vitest";
import { buildFallbackMappings } from "@/importing/utils/column-normalizer";

describe("first-pass import mapping", () => {
    it.each([false, true])("reserves only student and collected-payment fields (reverse order %s)", reverse => {
        const headers = ["Guardian phone", "Phone", "Member ID", "Member Name", "Amount Due", "Paid Amount", "Photo"];
        const mappings = buildFallbackMappings(reverse ? headers.reverse() : headers);
        expect(Object.fromEntries(mappings.map(m => [m.sourceColumn, m.targetField]))).toEqual({
            "Guardian phone": "ignore", Phone: "student.phone", "Member ID": "ignore", "Member Name": "student.name",
            "Amount Due": "ignore", "Paid Amount": "payment.amount", Photo: "ignore",
        });
        expect(mappings.filter(m => m.targetField === "ignore").every(m => m.needsReview)).toBe(true);
    });

    it("distinguishes shift names, start times and end times", () => {
        expect(buildFallbackMappings(["Start Time", "Shift Name", "End Time"]).map(m => m.targetField))
            .toEqual(["shift.startTime", "shift.name", "shift.endTime"]);
    });

    it("matches common Hindi labels locally while leaving unknown labels for review", () => {
        expect(buildFallbackMappings(["विद्यार्थी का नाम", "मोबाइल नंबर", "प्रवेश तिथि", "मासिक शुल्क", "दाखिला संख्या"])
            .map(m => m.targetField)).toEqual(["student.name", "student.phone", "student.joinedAt", "student.monthlyFee", "ignore"]);
    });

    it("recognizes unambiguous Hinglish fields without treating a parent's name or a balance as student data", () => {
        expect(buildFallbackMappings(["Pita ka naam", "Vidyarthi ka naam", "Pravesh ki taarikh", "Baaki fees", "Mahine ki fees"])
            .map(m => m.targetField)).toEqual(["ignore", "student.name", "student.joinedAt", "ignore", "student.monthlyFee"]);
    });
});
