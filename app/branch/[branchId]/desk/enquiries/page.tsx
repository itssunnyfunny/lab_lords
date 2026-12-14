import { Phone } from "lucide-react";
import { appActionClassName } from "@/components/ui/AppButton";
import { Badge } from "@/components/ui/Badge";
import { RecordListPage, RecordListSurface, RecordListState } from "@/components/ui/RecordList";
import { DeskAction } from "@/components/operations/DeskAction";
import { CallbackPlan } from "@/components/operations/CallbackPlan";
import { randomUUID } from "node:crypto";
import Link from "next/link";
import { notFound } from "next/navigation";
import { DeskField, DeskForm } from "@/components/operations/DeskForm";
import { OwnedLabel } from "@/components/settings/LocalizedText";
import { deskMutation, deskViewer } from "@/lib/deskActions";
import { deskPage } from "@/lib/deskInput";
import { FORM_LIMITS } from "@/lib/formValidation";
import { attendanceDay } from "@/lib/attendance";
import { ENQUIRY_SOURCES, EnquiryService } from "@/services/enquiry.service";

const views = { due: "Callbacks due", mine: "My callbacks due", open: "All open", closed: "Closed", admitted: "Admitted" };
const dateLabel = (day: string) => new Intl.DateTimeFormat("en-IN", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" }).format(new Date(day));

export default async function Enquiries({ params, searchParams }: {
    params: Promise<{ branchId: string }>; searchParams: Promise<{ view?: string; page?: string; match?: string }>;
}) {
    const { branchId } = await params;
    const { user, access } = await deskViewer(branchId);
    if (!access.permissions.students) notFound();
    const query = await searchParams;
    const view = Object.hasOwn(views, query.view ?? "") ? query.view! : "due";
    const page = deskPage(query.page);
    const data = await EnquiryService.list(user.id, branchId, view, page);
    const review = access.canWrite ? data.rows.find(row => row.status === "OPEN" && row.id === query.match) : undefined;
    const matches = review ? await EnquiryService.matchingStudents(user.id, branchId, review.id) : [];
    const staffOptions = data.staff.map(person => <option key={person.id} value={person.id}>
        {person.name ?? <OwnedLabel text={person.id === data.staff[0]?.id ? "Branch owner" : "Branch staff"} />}
    </option>);
    async function record(form: FormData) {
        "use server";
        return deskMutation(branchId, "enquiries", actor => EnquiryService.record(actor, branchId, Object.fromEntries(form)));
    }
    async function change(form: FormData) {
        "use server";
        return deskMutation(branchId, "enquiries", actor => EnquiryService.change(actor, branchId, Object.fromEntries(form)));
    }
    async function admit(form: FormData) {
        "use server";
        return deskMutation(branchId, "enquiries", actor => EnquiryService.convert(actor, branchId, Object.fromEntries(form)));
    }
    async function linkExisting(form: FormData) {
        "use server";
        return deskMutation(branchId, "enquiries", actor => EnquiryService.linkExisting(actor, branchId, Object.fromEntries(form)));
    }
    const root = "/branch/" + branchId;
    const t = (text: string) => <OwnedLabel text={text} />;
    const actions = (id: string, version: number) => <>
        <input type="hidden" name="id" value={id} />
        <input type="hidden" name="version" value={version} />
    </>;
    return <RecordListPage className="ui-enquiries" eyebrow={t("Students")} title={t("Enquiry callbacks")}
        description={t("Track people who ask about joining. Set a call date, record their decision and admit them when they are ready.")}
        actions={<>
            <Link href={root + "/students"} className={appActionClassName()}>{t("Students")}</Link>
            {access.canWrite && <DeskAction label="Add enquiry" submit="Save enquiry" variant="primary" action={record}
                destination="?view=open" success="Enquiry saved in All open."
                description={t("Choose who will call and when. This contact stays outside the student list until admission.")}>
                <input type="hidden" name="id" value={randomUUID()} />
                <DeskField label="Name" name="name" maxLength={FORM_LIMITS.nameMax} required />
                <DeskField label="Phone" type="tel" name="phone" required />
                <div className="grid gap-4 sm:grid-cols-2">
                    <DeskField label="Preferred shift" name="preference" />
                    <DeskField label="Source" name="source">
                        {ENQUIRY_SOURCES.map(source => <option key={source} value={source}>{t(source)}</option>)}
                    </DeskField>
                    <DeskField label="Callback date" name="nextContact" type="date" today={data.today} defaultValue={data.today} required />
                    <DeskField label="Assigned to" name="assigneeId" defaultValue={user.id} required>{staffOptions}</DeskField>
                </div>
            </DeskAction>}
        </>}>
        <RecordListSurface label="Enquiry callbacks" toolbar={
            <nav aria-labelledby="enquiry-status" className="ui-enquiry-views">
                <span className="sr-only" id="enquiry-status">{t("Enquiry status")}</span>
                {Object.entries(views).map(([key, label]) => <Link key={key} href={"?view=" + key}
                    aria-current={view === key ? "page" : undefined} className={appActionClassName(view === key ? "primary" : "quiet")}>
                    {t(label)}
                </Link>)}
            </nav>
        } footer={(page > 1 || data.more) && <nav className="flex gap-3">
            {page > 1 && <Link className={appActionClassName()} href={`?view=${view}&page=${page - 1}`}>{t("Previous")}</Link>}
            {data.more && <Link className={appActionClassName()} href={`?view=${view}&page=${page + 1}`}>{t("Next")}</Link>}
        </nav>}>
            {!data.rows.length && <RecordListState kind="empty" title="No enquiries in this view."
                action={view !== "open" && <Link className={appActionClassName()} href="?view=open">{t("All open")}</Link>} />}
            <div className="grid gap-3 md:grid-cols-2">
                {data.rows.map(row => {
                    const open = row.status === "OPEN";
                    const late = row.nextContact < data.today;
                    const status = open ? late ? "Callback overdue" : row.nextContact === data.today ? "Due today" : "Scheduled"
                        : row.studentId ? "Admitted" : "Closed";
                    return <article key={row.id} id={"enquiry-" + row.id} className="ui-panel--compact ui-record-card ui-enquiry-card flex min-w-0 flex-col gap-3 p-4">
                        <header className="flex flex-wrap items-start justify-between gap-2">
                            <div className="min-w-0">
                                <h2 className="ui-record-card-name break-words">{row.name}</h2>
                                <a className="inline-flex min-h-11 items-center gap-1.5 text-sm font-medium text-primary hover:underline" href={"tel:" + row.phone.replaceAll(" ", "")}>
                                    <Phone size={14} aria-hidden="true" />{row.phone}
                                </a>
                            </div>
                            <div className="ui-enquiry-due">
                                <Badge variant={open ? late ? "danger" : "warning" : row.studentId ? "success" : "default"}>{t(status)}</Badge>
                                {open && <time dateTime={row.nextContact}>{dateLabel(row.nextContact)}</time>}
                            </div>
                        </header>
                        <dl className="ui-enquiry-facts">
                            <div><dt className="text-xs text-textSecondary">{t("Preferred shift")}</dt><dd className="break-words">{row.preference || "—"}</dd></div>
                            <div><dt className="text-xs text-textSecondary">{t("Assigned to")}</dt><dd>{row.assignee.name ?? t("Branch staff")}</dd></div>
                        </dl>
                        <div className="grid gap-1 rounded-lg bg-app p-3 text-sm">
                            <p className="text-xs text-textSecondary">{t(row.outcome ? "Last call" : "Source")} · {t(row.source)}</p>
                            {row.outcome && <p className="break-words">{row.outcome}</p>}
                            {!!row.callbacks.length && <details>
                                <summary className="min-h-11 cursor-pointer py-3 text-sm font-semibold text-primary">{t("Recent callback notes")}</summary>
                                <ol>{row.callbacks.map(note => <li key={note.version} className="py-1">
                                    <time dateTime={note.createdAt.toISOString()}>{dateLabel(attendanceDay(note.createdAt, data.timezone))}</time>
                                    {" · "}{note.actor.name ?? t("Branch staff")} · {note.outcome}
                                </li>)}</ol>
                            </details>}
                        </div>
                        {row.studentId && <Link className={appActionClassName()} href={root + "/students/" + row.studentId}>{t("Open student record")}</Link>}
                        {access.canWrite && open && <>
                            <div className="ui-admission-actions mt-auto">
                                <DeskAction label="Record callback" action={change} submit="Save callback" variant="primary"
                                    description={<>{row.name} · {row.phone}</>}>
                                    {actions(row.id, row.version)}
                                    <CallbackPlan date={row.nextContact} today={data.today}>
                                        <DeskField name="assigneeId" label="Assigned to"
                                            defaultValue={data.staff.some(s => s.id === row.assigneeId) ? row.assigneeId : user.id} required>{staffOptions}</DeskField>
                                    </CallbackPlan>
                                </DeskAction>
                                <DeskAction label="Review admission" action={admit} submit="Confirm admission" destination="?view=admitted"
                                    description={<>{row.name} · {row.phone}</>}>
                                    {actions(row.id, row.version)}
                                    <p className="text-sm">{t("Confirm the fees with the applicant. You can assign a seat from the saved student record.")}</p>
                                    <DeskField name="monthlyFee" label="Monthly fee (₹)" type="number" min="0" max={String(FORM_LIMITS.moneyMax)} defaultValue={String(data.monthlyFee)} required />
                                    <DeskField name="admissionFee" label="Admission fee (₹)" type="number" min="0" max={String(FORM_LIMITS.moneyMax)} defaultValue={String(data.admissionFee)} required />
                                </DeskAction>
                            </div>
                            {review?.id === row.id ? <section className="space-y-2 text-sm">
                                <h3 className="font-semibold">{t("Link an existing admission")}</h3>
                                <p>{t(matches.length ? "Check the student record and joining date. Linking records the admission against this enquiry without charging a fee." : "No active student matches both the name and phone.")}</p>
                                {matches.map(student => <DeskForm key={student.id} label="Confirm student link" action={linkExisting}>
                                    <Link className="underline" href={root + "/students/" + student.id}>{student.name}</Link>
                                    <p>{t("Joining date")} · {dateLabel(attendanceDay(student.joinedAt, data.timezone))}</p>
                                    {actions(row.id, row.version)}
                                    <input type="hidden" name="studentId" value={student.id} />
                                </DeskForm>)}
                            </section> : <Link className="inline-flex min-h-11 items-center text-sm font-medium text-primary hover:underline" href={`?view=${view}&page=${page}&match=${row.id}#enquiry-${row.id}`}>{t("Already admitted? Find a matching student")}</Link>}
                        </>}
                    </article>;
                })}
            </div>
        </RecordListSurface>
    </RecordListPage>;
}
