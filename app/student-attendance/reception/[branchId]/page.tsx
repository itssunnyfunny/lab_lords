import { notFound } from "next/navigation";
import { getSessionUser } from "@/lib/auth";
import { AccessPolicy } from "@/services/accessPolicy.service";
import { ReceptionDisplay } from "@/components/attendance/ReceptionTools";
import type { Metadata } from "next";

export const metadata: Metadata = { title: "Reception QR", robots: { index: false, follow: false }, referrer: "no-referrer" };

export default async function ReceptionPage({ params }: { params: Promise<{ branchId: string }> }) {
    const { branchId } = await params;
    const actor = await getSessionUser();
    if (!actor) notFound();
    let branchName: string;
    try { branchName = (await AccessPolicy.authorizeCapability(actor.id, branchId, "attendanceRecord")).branchName; }
    catch { notFound(); }
    return <ReceptionDisplay branchId={branchId} branchName={branchName} />;
}
