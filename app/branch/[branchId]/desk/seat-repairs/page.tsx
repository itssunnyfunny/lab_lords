import Link from "next/link";
import { notFound } from "next/navigation";
import { deskViewer } from "@/lib/deskActions";
import { deskPage } from "@/lib/deskInput";
import { DeskField } from "@/components/operations/DeskForm";
import { OwnedLabel } from "@/components/settings/LocalizedText";
import { SeatRepairButton } from "@/components/operations/SeatRepairButton";
import { AppPanel, PageShell } from "@/components/ui";
import { appActionClassName } from "@/components/ui/AppButton";
import { pageTitleClass } from "@/components/ui/pageSurface";
import { SeatRepairService } from "@/services/seatRepair.service";

export default async function SeatRepairs({ params, searchParams }: {
    params: Promise<{ branchId: string }>; searchParams: Promise<{ q?: string; page?: string }>;
}) {
    const { branchId } = await params;
    const { user, access } = await deskViewer(branchId);
    if (!access.permissions.seat_allocation) notFound();
    const query = await searchParams, page = deskPage(query.page), search = query.q ?? "";
    const result = await SeatRepairService.list(user.id, branchId, search, page);
    const href = (n: number) => "?" + new URLSearchParams({ q: search, page: String(n) });
    return <PageShell maxWidth="content" className="ui-repairs-page">
        <header className="ui-record-header flex flex-wrap items-center justify-between gap-3">
            <h1 className={pageTitleClass}><OwnedLabel text="Seat repairs" /></h1>
            <Link className={appActionClassName()} href={`/branch/${branchId}/seats`}><OwnedLabel text="Seats" /></Link>
        </header>
        <dl className="ui-repair-counts">
            {Object.entries({ "Physical seats": result.total, "Usable seats": result.total-result.blocked, "Under repair": result.blocked }).map(([key, value]) =>
                <div key={key}><dt className="text-sm"><OwnedLabel text={key} /></dt><dd className="text-xl font-semibold">{value}</dd></div>)}
        </dl>
        <AppPanel density="compact">
            <form className="ui-repair-search">
                <DeskField name="q" type="search" label="Search seat number" defaultValue={search} />
                <button className={appActionClassName()} type="submit"><OwnedLabel text="Search" /></button>
            </form>
            {!result.rows.length && <p><OwnedLabel text="No seats found." /></p>}
            <div className="divide-y divide-[color:var(--ui-table-divider)]">{result.rows.map(row =>
                <article className="ui-repair-record" key={row.id} aria-labelledby={`repair-seat-${row.id}`}>
                    <div>
                        <header className="flex flex-wrap items-center gap-x-3 gap-y-1">
                            <h2 className="font-semibold" id={`repair-seat-${row.id}`}>{row.label}</h2>
                            <span className="capacity-state" data-status={row.repairReason ? "Under repair" : row._count.seatAllocations ? "Assigned" : "Available"}>
                                <OwnedLabel text={row.repairReason ? "Under repair" : row._count.seatAllocations ? "Assigned" : "In service"} />
                            </span>
                        </header>
                        {row.repairReason && <p>{row.repairReason}</p>}
                    </div>
                    {access.canWrite && access.permissions.manage_branch && (row._count.seatAllocations
                        ? <Link className={appActionClassName("quiet")} href={`/branch/${branchId}/seats?seatId=${encodeURIComponent(row.id)}`}><OwnedLabel text="Manage current allocations" /></Link>
                        : <SeatRepairButton seatId={row.id} label={row.label} branchId={branchId} reason={row.repairReason} revision={row.repairRevision} />)}
                </article>)}</div>
        </AppPanel>
        {(page > 1 || result.more) && <nav className="flex gap-2">
            {page > 1 && <Link className={appActionClassName()} href={href(page-1)}><OwnedLabel text="Previous" /></Link>}
            {result.more && <Link className={appActionClassName()} href={href(page+1)}><OwnedLabel text="Next" /></Link>}
        </nav>}
    </PageShell>;
}
