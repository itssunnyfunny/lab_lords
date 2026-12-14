import { randomUUID } from "node:crypto";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ListOrdered, Phone } from "lucide-react";
import { DeskField } from "@/components/operations/DeskForm";
import { DeskAction } from "@/components/operations/DeskAction";
import { WaitingApplicantFields } from "@/components/operations/WaitingApplicantFields";
import { WaitingListSeatDialog } from "@/components/operations/WaitingListDialog";
import { OwnedLabel } from "@/components/settings/LocalizedText";
import { AppPanel, PageShell } from "@/components/ui";
import { Badge } from "@/components/ui/Badge";
import { appActionClassName } from "@/components/ui/AppButton";
import { pageDescriptionClass, pageTitleClass } from "@/components/ui/pageSurface";
import { deskViewer, deskMutation } from "@/lib/deskActions";
import { deskPage } from "@/lib/deskInput";
import { attendanceDay } from "@/lib/attendance";
import { ShiftWaitlistService as Waitlist } from "@/services/shiftWaitlist.service";

const statusLabels: Record<string, string> = { WAITING: "Waiting", OFFERED: "Offered", SEATED: "Seated", CLOSED: "Closed" };
const dateLabel = (date: string) => date.split("-").reverse().join("/");

export default async function WaitingList({ params, searchParams }: {
    params: Promise<{ branchId: string }>; searchParams: Promise<{ shift?: string; history?: string; page?: string }>;
}) {
    const { branchId } = await params;
    const { user, access } = await deskViewer(branchId);
    if (!access.permissions.students) notFound();
    const query = await searchParams, page = deskPage(query.page), history = query.history === "1";
    const { shifts, rows, today, timezone, more } = await Waitlist.list(user.id, branchId, query.shift, history, page);
    const href = (shift: string, archive: boolean, p = 1) =>
        "?" + new URLSearchParams({ shift, history: archive ? "1" : "0", page: String(p) });
    const keys = (r: { id: string; version: number }) => <>
        <input type="hidden" name="id" value={r.id} /><input type="hidden" name="version" value={r.version} />
    </>;
    async function join(f: FormData) {
        "use server";
        return deskMutation(branchId, "waiting-list", actor => Waitlist.join(actor, branchId, Object.fromEntries(f)));
    }
    async function offer(f: FormData) {
        "use server";
        return deskMutation(branchId, "waiting-list", actor => Waitlist.offer(actor, branchId, Object.fromEntries(f)));
    }
    async function close(f: FormData) {
        "use server";
        return deskMutation(branchId, "waiting-list", actor => Waitlist.close(actor, branchId, Object.fromEntries(f)));
    }
    async function prepare(id: string, version: number) {
        "use server";
        const viewer = await deskViewer(branchId);
        return Waitlist.offeredStudent(viewer.user.id, branchId, { id, version });
    }
    async function assign(id: string, version: number, seatId: string) {
        "use server";
        return deskMutation(branchId, "waiting-list", actor => Waitlist.seat(actor, branchId, { id, version, seatId }));
    }
    return <PageShell maxWidth="content" className="ui-waiting-page">
        <header className="ui-record-header flex flex-wrap items-end justify-between gap-4">
            <div><h1 className={pageTitleClass}><OwnedLabel text="Shift waiting list" /></h1>
                <p className={pageDescriptionClass}><OwnedLabel text="Call applicants in order, record an offer, then assign an available seat." /></p></div>
            {access.canWrite && shifts.length > 0 && <DeskAction label="Join waiting list" submit="Join waiting list" variant="primary" action={join}
                destination={history ? href("", false) : undefined} success="Added to the waiting list">
                <input type="hidden" name="id" value={randomUUID()} />
                <WaitingApplicantFields branchId={branchId} />
                <DeskField name="shiftId" label="Preferred shift" defaultValue={query.shift ?? ""} required>
                    <option disabled value=""><OwnedLabel text="Choose a shift" /></option>
                    {shifts.map(s => <option key={s.id} value={s.id}>{s.name}{s.startTime && s.endTime ? ` · ${s.startTime}–${s.endTime}` : ""}</option>)}
                </DeskField>
                <DeskField label="Acceptable alternatives" name="alternatives" maxLength={160} />
            </DeskAction>}
        </header>
        <nav aria-labelledby="queue-filters" className="ui-waiting-filters flex flex-wrap items-center gap-2">
            <span className="sr-only" id="queue-filters"><OwnedLabel text="Queue filters" /></span>
            {[{ id: "", name: "" }, ...shifts].map(s => {
                const active = (query.shift ?? "") === s.id;
                return <Link key={s.id} href={href(s.id, history)} aria-current={active ? "page" : undefined} className={appActionClassName(active ? "primary" : "secondary")}>{s.id ? s.name : <OwnedLabel text="All shifts" />}</Link>;
            })}
            <Link href={href(query.shift ?? "", !history)} className={appActionClassName("quiet")}><OwnedLabel text={history ? "Current queue" : "History"} /></Link>
        </nav>
        <AppPanel density="compact" title={<span className="flex items-center gap-2"><ListOrdered size={18} aria-hidden="true" /><OwnedLabel text={history ? "History" : "Current queue"} /></span>}>
            {!shifts.length && !history && <div className="mb-3 text-sm"><OwnedLabel text="Add an active shift before opening a waiting list." />
                {access.permissions.seat_allocation && <Link className="ml-2 underline" href={`/branch/${branchId}/shifts`}><OwnedLabel text="Shifts" /></Link>}</div>}
            {!rows.length && <div className="grid justify-items-start gap-3 py-5"><p><OwnedLabel text="No entries in this queue." /></p>
                {!history && (query.shift || page > 1) && <Link className={appActionClassName()} href={href("", false)}><OwnedLabel text="Show all waiting applicants" /></Link>}
            </div>}
            <div className="ui-waiting-list">{rows.map(r => {
                const expired = r.status === "OFFERED" && (!r.offerUntil || r.offerUntil < today);
                const room = r.name + " · " + r.shift.name;
                const joined = attendanceDay(r.createdAt, timezone);
                return <article key={r.id} aria-labelledby={`applicant-${r.id}`} className="ui-waiting-record">
                    <div className="flex flex-wrap items-start justify-between gap-2">
                        <div><h2 id={`applicant-${r.id}`} className="text-base font-semibold">{r.name}</h2>
                            <span className="ui-waiting-phone"><Phone size={14} aria-hidden="true" />{r.phone}</span></div>
                        <Badge variant={expired ? "danger" : r.status === "OFFERED" ? "warning" : r.status === "SEATED" ? "success" : "default"}>
                            <OwnedLabel text={expired ? "Offer expired" : statusLabels[r.status] ?? r.status} />
                        </Badge>
                    </div>
                    <dl className="ui-waiting-facts">
                        <div><dt><OwnedLabel text="Preferred shift" /></dt><dd>{r.shift.name}</dd></div>
                        <div><dt><OwnedLabel text="Joined waiting list" /></dt><dd><time dateTime={joined}>{dateLabel(joined)}</time></dd></div>
                        {r.offerUntil && <div><dt><OwnedLabel text="Reply by" /></dt>
                            <dd className={expired ? "text-[color:var(--ui-tone-danger-text)]" : undefined}><time dateTime={r.offerUntil}>{dateLabel(r.offerUntil)}</time></dd>
                        </div>}
                    </dl>
                    {r.alternatives && <p className="text-sm"><strong><OwnedLabel text="Acceptable alternatives" /></strong> · {r.alternatives}</p>}
                    {r.outcome && <p className="text-sm"><strong><OwnedLabel text="Desk note" /></strong> · {r.outcome}</p>}
                    {!history && access.canWrite && <div className="ui-waiting-actions">
                        {access.permissions.seat_allocation && <WaitingListSeatDialog
                            branchId={branchId} entryId={r.id} version={r.version} shiftId={r.shiftId} name={r.name} phone={r.phone} shiftName={r.shift.name}
                            currentOffer={r.status === "OFFERED" && !expired} today={today} saveOffer={offer}
                            prepare={prepare.bind(null, r.id)} confirm={assign.bind(null, r.id)} />}
                        <DeskAction label={r.status === "OFFERED" ? "Renew offer" : "Record offer"} submit="Save offer" action={offer}
                            description={room} variant={!access.permissions.seat_allocation && (r.status === "WAITING" || expired) ? "primary" : "secondary"} success="Offer saved">
                            {keys(r)}
                            <p className="text-sm"><OwnedLabel text="An offer keeps the applicant in the queue until you assign a seat." /></p>
                            <DeskField label="Reply by" name="until" type="date" today={today} min={today} defaultValue={r.offerUntil && r.offerUntil >= today ? r.offerUntil : today} required />
                            <DeskField label="Contact outcome or reason for skipping ahead" name="note" maxLength={240} />
                        </DeskAction>
                        <DeskAction label="Close entry" submit="Close entry" variant="quiet" danger action={close} description={room} success="Entry closed">
                            {keys(r)}<DeskField label="Reason" name="note" maxLength={240} required />
                        </DeskAction>
                    </div>}
                    {history && r.studentId && <Link className="inline-flex min-h-11 w-fit items-center text-sm underline" href={`/branch/${branchId}/students/${r.studentId}`}><OwnedLabel text="Open student record" /></Link>}
                </article>;
            })}</div>
        </AppPanel>
        {(page > 1 || more) && <nav className="flex flex-wrap gap-2">
            {page > 1 && <Link className={appActionClassName()} href={href(query.shift ?? "", history, page-1)}><OwnedLabel text="Previous" /></Link>}
            {more && <Link className={appActionClassName()} href={href(query.shift ?? "", history, page+1)}><OwnedLabel text="Next" /></Link>}
        </nav>}
    </PageShell>;
}
