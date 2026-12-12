import type { Metadata } from "next";
import { MemberAttendancePage } from "@/components/attendance/MemberAttendancePage";

export const metadata: Metadata = { title: "Student attendance", robots: { index: false, follow: false }, referrer: "no-referrer" };

export default function Page() {
    return <MemberAttendancePage />;
}
