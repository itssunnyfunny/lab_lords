import type { Metadata } from "next";
import { JoinApplication } from "@/components/admissions/JoinApplication";

export const metadata: Metadata = {
    title: "Apply to a library", robots: { index: false, follow: false }, referrer: "no-referrer",
};
export default function JoinPage() { return <JoinApplication />; }
