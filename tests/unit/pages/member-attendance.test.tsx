import type { ComponentProps } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import { MemberVisitCard } from "@/components/attendance/MemberAttendancePage";
import { attendanceTime } from "@/lib/attendance";

vi.mock("@clerk/nextjs", () => ({ SignInButton: vi.fn(), useUser: vi.fn() }));
vi.mock("@/components/settings/LocalizedText", () => ({
    useTranslation: () => Object.assign((key: string, values: { time: string }) => key.replace("{time}", values.time), { owned: (key: string) => key }),
}));

const member = { studentName: "Sample student", branchName: "Sample branch", active: true, openVisit: null };
const openVisit = { id: "visit", version: 1, checkIn: "2026-12-12T03:30:00.000Z", timezone: "Asia/Kolkata" };
function render(props: Partial<ComponentProps<typeof MemberVisitCard>>) {
    return renderToStaticMarkup(<MemberVisitCard state={member} linked={false} retry={false} busy={false} onConfirm={vi.fn()} {...props} />);
}

describe("student phone attendance", () => {
    it("distinguishes linking from attendance and waits for a reception scan", () => {
        const linked = render({ linked: true });
        expect(linked).toContain("Scan the reception QR now to check in.");
        expect(linked).not.toContain("<button");
        expect(render({ purpose: "invite" })).not.toContain("<button");
    });

    it("offers one action for the current visit and shows the student's branch", () => {
        const arrival = render({ purpose: "desk" });
        expect(arrival).toContain("Sample branch");
        expect(arrival).toContain("Sample student");
        expect(arrival).toContain("Confirm check in");
        expect(arrival).not.toContain("You are checked out.");
        const departure = render({ purpose: "desk", state: { ...member, openVisit } });
        expect(departure).toContain(attendanceTime(openVisit.checkIn, openVisit.timezone));
        expect(departure).toContain("Confirm check out");
        expect(departure).not.toContain("Confirm check in");
    });

    it("guides the next scan after a completed action without another confirmation", () => {
        const checkedIn = render({ state: { ...member, openVisit } });
        expect(checkedIn).toContain("Scan the reception QR again when you leave.");
        expect(checkedIn).not.toContain("<button");
        const checkedOut = render({});
        expect(checkedOut).toContain("You are checked out.");
        expect(checkedOut).not.toContain("<button");
    });

    it("allows inactive members to finish a visit or resolve an uncertain action only", () => {
        const inactive = { ...member, active: false };
        expect(render({ purpose: "desk", state: inactive })).not.toContain("<button");
        expect(render({ purpose: "desk", state: { ...inactive, openVisit } })).toContain("Confirm check out");
        const retry = render({ purpose: "desk", state: inactive, retry: true });
        expect(retry).toContain("Retry same action");
        expect(retry).not.toContain("Confirm check in");
    });
});
